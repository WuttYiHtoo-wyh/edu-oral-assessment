"""JSON API for the learner app. See urls.py for the endpoint list."""

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from django.http import FileResponse

from . import ai, services
from .models import Answer, Assessment, Criterion, Learner, Session, SessionQuestion
from .script import assessor_script, script_lines


DEMO_HEADER = 'HTTP_X_DEMO_LEARNER'


def _demo_learner_and_assessment(request=None):
    """The learner for this request, and the assessment.

    Demo guest sign-in (D31): the browser sends its demo learner id in the X-Demo-Learner
    header; no valid id means "not signed in" (learner None). Otherwise the single
    pre-loaded test learner is used (D15).
    """
    assessment = Assessment.objects.order_by('id').first()
    if settings.ASSESSMENT_DEMO_SIGNIN:
        learner_id = (request.META.get(DEMO_HEADER, '') if request is not None else '').strip()
        learner = Learner.objects.filter(learner_id=learner_id, is_demo=True).first() if learner_id else None
        return learner, assessment
    return Learner.objects.filter(is_demo=False).order_by('id').first(), assessment


def _assessment_json(a: Assessment) -> dict:
    return {
        'code': a.code,
        'title': a.title,
        'module': a.module,
        'type': a.assessment_type,
        'isOpen': a.is_open,
        'questionCount': a.question_count,
        'thinkingSeconds': a.thinking_seconds,
        'answerSeconds': a.answer_seconds,
        'followUpSeconds': a.follow_up_seconds,
        'totalMinutes': a.total_minutes,
        'replaysPerQuestion': a.replays_per_question,
        'typedAnswersEnabled': a.typed_answers_enabled,
    }


def _answer_json(a: Answer) -> dict:
    return {
        'id': a.id,
        'isFollowUp': a.is_follow_up,
        'transcript': a.transcript,
        'flagged': a.transcript_flagged,
        'interrupted': a.was_interrupted,
        'transcriptionStatus': a.transcription_status,
        'hasAudio': bool(a.audio),
    }


def _session_json(s: Session) -> dict:
    sqs = s.session_questions.select_related('question').prefetch_related('answers')
    return {
        'id': s.id,
        'status': s.status,
        'elapsedSeconds': int((timezone.now() - s.started_at).total_seconds()),
        'questions': [
            {
                'index': sq.order,
                'code': sq.question.code,
                'subject': sq.question.subject,
                'topic': sq.question.topic,
                'text': sq.question.text,
                'followUpText': sq.follow_up_text if sq.follow_up_asked else None,
                'answers': [_answer_json(a) for a in sq.answers.all()],
            }
            for sq in sqs
        ],
        'position': _position_json(s),
    }


def _position_json(s: Session):
    pos = services.current_position(s)
    if not pos:
        return None
    resume = services.resume_info(s)
    return {
        'index': pos['index'],
        'isFollowUp': pos['is_follow_up'],
        # Set when the current answer was started but never submitted (page refreshed or closed mid-answer).
        'interruptedRemainingSeconds': resume['remaining_seconds'] if resume else None,
    }


def _error(e: services.FlowError) -> Response:
    return Response({'detail': str(e)}, status=e.status)


@api_view(['GET'])
def current(request):
    """Learner, assessment settings, rubric and any existing attempt."""
    learner, assessment = _demo_learner_and_assessment(request)
    if not assessment or (not learner and not settings.ASSESSMENT_DEMO_SIGNIN):
        return Response(
            {'detail': 'No sample data. Run: python manage.py seed_demo'}, status=status.HTTP_503_SERVICE_UNAVAILABLE
        )
    session = Session.objects.filter(learner=learner, assessment=assessment).first() if learner else None
    return Response(
        {
            'learner': {'id': learner.learner_id, 'name': learner.name, 'email': learner.email} if learner else None,
            'demoSignin': settings.ASSESSMENT_DEMO_SIGNIN,
            'assessment': _assessment_json(assessment),
            'criteria': [
                {'id': c.code, 'name': c.name, 'weight': c.weight, 'description': c.description}
                for c in Criterion.objects.all()
            ],
            'session': {'id': session.id, 'status': session.status} if session else None,
            'script': assessor_script(assessment),
            'voice': 'openai' if ai.ai_enabled() else 'browser',
        }
    )


@api_view(['POST'])
def start_session(request):
    """Start the single attempt, or resume it if already in progress."""
    learner, assessment = _demo_learner_and_assessment(request)
    if learner is None:
        return Response({'detail': 'Please sign in with your name first.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        session = services.start_or_resume(
            learner,
            assessment,
            consent=bool(request.data.get('consent')),
            integrity=bool(request.data.get('integrity')),
        )
    except services.FlowError as e:
        return _error(e)
    return Response(_session_json(session))


@api_view(['GET'])
def session_detail(request, pk):
    return Response(_session_json(get_object_or_404(Session, pk=pk)))


@api_view(['POST'])
def recording_started(request, pk):
    """The learner pressed Start answer. Returns the answer time allowed and whether this is a restart."""
    session = get_object_or_404(Session, pk=pk)
    try:
        index = int(request.data.get('index'))
    except (TypeError, ValueError):
        return Response({'detail': 'index is required.'}, status=status.HTTP_400_BAD_REQUEST)
    is_follow_up = str(request.data.get('isFollowUp', 'false')).lower() in ('true', '1')
    try:
        info = services.recording_started(session, index, is_follow_up)
    except services.FlowError as e:
        return _error(e)
    return Response({'remainingSeconds': info['remaining_seconds'], 'interrupted': info['interrupted']})


ALLOWED_AUDIO_TYPES = ('audio/', 'video/webm')  # Chrome sometimes labels audio-only WebM as video/webm


@api_view(['POST'])
def submit_answer(request, pk):
    """Save one answer (once only, in order) with its recording.

    Multipart form fields: index, isFollowUp, clientId, durationMs, mimeType, audio (file).
    Returns the transcript and what happens next.
    """
    session = get_object_or_404(Session, pk=pk)
    try:
        index = int(request.data.get('index'))
    except (TypeError, ValueError):
        return Response({'detail': 'index is required.'}, status=status.HTTP_400_BAD_REQUEST)
    is_follow_up = str(request.data.get('isFollowUp', 'false')).lower() in ('true', '1')

    audio = request.FILES.get('audio')
    if audio is not None:
        if audio.size > settings.ASSESSMENT_MAX_AUDIO_BYTES:
            return Response({'detail': 'The recording is too large.'}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        content_type = (audio.content_type or '').split(';')[0]
        if not content_type.startswith(ALLOWED_AUDIO_TYPES):
            return Response({'detail': 'The upload is not an audio recording.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        duration_ms = int(request.data['durationMs']) if request.data.get('durationMs') else None
    except (TypeError, ValueError):
        duration_ms = None

    try:
        answer, nxt, created = services.submit_answer(
            session,
            index,
            is_follow_up,
            audio=audio,
            client_id=str(request.data.get('clientId', '')),
            duration_ms=duration_ms,
            mime_type=str(request.data.get('mimeType', '')),
        )
    except services.FlowError as e:
        return _error(e)
    return Response(
        {'answer': _answer_json(answer), 'next': nxt},
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(['PATCH'])
def flag_answer(request, pk):
    """The learner reports that a transcript doesn't match what they said."""
    answer = get_object_or_404(Answer, pk=pk)
    if answer.session_question.session.status != Session.Status.IN_PROGRESS:
        return Response({'detail': 'This assessment has already been completed.'}, status=status.HTTP_409_CONFLICT)
    answer.transcript_flagged = bool(request.data.get('flagged'))
    answer.save(update_fields=['transcript_flagged'])
    return Response(_answer_json(answer))


def _result_json(session: Session) -> dict:
    r = session.result
    marks = {m.session_question_id: m for m in r.marks.all()}
    questions = []
    flagged = 0
    interrupted = 0
    for sq in session.session_questions.select_related('question').prefetch_related('answers'):
        answers = {a.is_follow_up: a for a in sq.answers.all()}
        flagged += sum(a.transcript_flagged for a in answers.values())
        interrupted += sum(a.was_interrupted for a in answers.values())
        m = marks.get(sq.id)
        questions.append(
            {
                'index': sq.order,
                'code': sq.question.code,
                'subject': sq.question.subject,
                'topic': sq.question.topic,
                'text': sq.question.text,
                'answer': answers[False].transcript if False in answers else '',
                'followUp': (
                    {'text': sq.follow_up_text, 'answer': answers[True].transcript if True in answers else ''}
                    if sq.follow_up_asked
                    else None
                ),
                'scores': m.scores if m else {},
                'percent': float(m.percent) if m else 0,
                'good': m.good if m else '',
                'missing': m.missing if m else '',
                'needsReview': m.needs_review if m else False,
            }
        )
    return {
        'status': r.status,
        'overallPercent': float(r.overall_percent),
        'grade': r.grade,
        'summary': r.summary,
        'strengths': r.strengths,
        'improvements': r.improvements,
        'nextSteps': r.next_steps,
        'markedBy': r.marked_by,
        'createdAt': r.created_at,
        'flaggedCount': flagged,
        'reviewCount': sum(m.needs_review for m in marks.values()),
        'interruptedCount': interrupted,
        'questions': questions,
    }


@api_view(['POST'])
def complete_session(request, pk):
    """Mark the finished session and return the provisional result."""
    session = get_object_or_404(Session, pk=pk)
    try:
        services.mark_session(session)
    except services.FlowError as e:
        return _error(e)
    session.refresh_from_db()
    return Response(_result_json(session))


@api_view(['GET'])
def session_result(request, pk):
    session = get_object_or_404(Session, pk=pk)
    if not hasattr(session, 'result'):
        return Response({'detail': 'No result yet.'}, status=status.HTTP_404_NOT_FOUND)
    return Response(_result_json(session))


@api_view(['POST'])
def dev_reset(request):
    """Development only: delete the sample learner's attempt so the flow can be tested again."""
    if not settings.DEBUG:
        return Response({'detail': 'Not available.'}, status=status.HTTP_404_NOT_FOUND)
    learner, assessment = _demo_learner_and_assessment(request)
    deleted, _ = Session.objects.filter(learner=learner, assessment=assessment).delete() if learner else (0, None)
    return Response({'reset': bool(deleted)})


@api_view(['POST'])
def demo_signin(request):
    """Demo guest sign-in (D31): creates a new demo learner for the name typed, with its own attempt."""
    if not settings.ASSESSMENT_DEMO_SIGNIN:
        return Response({'detail': 'Not available.'}, status=status.HTTP_404_NOT_FOUND)
    name = ' '.join(str(request.data.get('name') or '').split())
    if not 2 <= len(name) <= 60:
        return Response({'detail': 'Please enter your name (2 to 60 characters).'}, status=status.HTTP_400_BAD_REQUEST)
    import secrets

    learner = Learner.objects.create(learner_id=f'DEMO-{secrets.token_hex(6).upper()}', name=name, is_demo=True)
    return Response({'learnerId': learner.learner_id, 'name': learner.name}, status=status.HTTP_201_CREATED)


@api_view(['POST'])
def clear_demo_learners(request):
    """Development only: delete every demo learner with their attempts and recordings."""
    if not settings.DEBUG:
        return Response({'detail': 'Not available.'}, status=status.HTTP_404_NOT_FOUND)
    learners = Learner.objects.filter(is_demo=True)
    count = learners.count()
    for learner in learners:  # one by one, so each recording file is deleted too
        for session in learner.sessions.all():
            for answer in Answer.objects.filter(session_question__session=session):
                answer.delete()
        learner.delete()
    return Response({'deleted': count})


def _allowed_speech(text: str) -> bool:
    """Only the assessor's own lines can be voiced, so the endpoint can't be used as a free TTS service."""
    assessment = Assessment.objects.order_by('id').first()
    if not assessment:
        return False
    if text in script_lines(assessment):
        return True
    questions = assessment.questions.filter(is_active=True)
    if questions.filter(text=text).exists() or questions.filter(follow_up_prompt=text).exists():
        return True
    # A follow-up written by the AI for an in-progress session.
    return SessionQuestion.objects.filter(follow_up_text=text, session__status=Session.Status.IN_PROGRESS).exists()


@api_view(['GET'])
def speech(request):
    """The assessor's voice for one line, as MP3 (generated by OpenAI once, then cached)."""
    text = request.query_params.get('text', '').strip()
    if not ai.ai_enabled():
        return Response({'detail': 'Assessor voice is not configured; the browser voice is used.'}, status=503)
    if not text or not _allowed_speech(text):
        return Response({'detail': 'Unknown line.'}, status=status.HTTP_404_NOT_FOUND)
    try:
        clip = ai.get_or_create_speech(text)
    except ai.AIUnavailable:
        return Response({'detail': 'The assessor voice is temporarily unavailable.'}, status=503)
    response = FileResponse(clip.audio.open('rb'), content_type='audio/mpeg')
    response['Cache-Control'] = 'public, max-age=31536000, immutable'
    return response


PRACTICE_MOCK_TRANSCRIPT = (
    'I really enjoyed the machine learning part, especially building a simple classifier and seeing how changing '
    'the features affected the accuracy.'
)


@api_view(['POST'])
def practice_transcribe(request):
    """Transcribes the practice answer so the learner can check they are heard clearly.

    The recording is processed in memory and never saved; nothing is marked.
    """
    audio = request.FILES.get('audio')
    if not ai.ai_enabled():
        return Response({'transcript': PRACTICE_MOCK_TRANSCRIPT, 'mock': True})
    if audio is None:
        return Response({'detail': 'No recording received.'}, status=status.HTTP_400_BAD_REQUEST)
    if audio.size > settings.ASSESSMENT_MAX_AUDIO_BYTES:
        return Response({'detail': 'The recording is too large.'}, status=413)
    assessment = Assessment.objects.order_by('id').first()
    prompt = assessor_script(assessment)['practiceQuestion'] if assessment else ''
    try:
        text = ai.transcribe_audio(audio, prompt=prompt)
    except ai.AIUnavailable:
        return Response({'detail': 'Transcription is temporarily unavailable.'}, status=503)
    return Response({'transcript': text, 'mock': False})
