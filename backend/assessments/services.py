"""Assessment session logic.

The functions marked MOCK are the seams where OpenAI plugs in later:
- transcribe()        → OpenAI transcription (Phase 2, Step 3)
- decide_follow_up()  → fast model checks must-have key points (Phase 3, plan.md §6.1)
- mark_session()      → rubric marking, run twice (Phase 4, plan.md §7.4)
"""

import random
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import IntegrityError, models, transaction
from django.utils import timezone

from . import ai, marking
from .demo_content import DEMO_RESPONSES, DEMO_SUMMARY, FALLBACK_RESPONSE
from .models import Answer, Criterion, GradeBand, Question, QuestionMark, Result, Session, SessionQuestion


class FlowError(Exception):
    """A request that breaks the assessment rules (order, one attempt, one recording)."""

    def __init__(self, message, status=409):
        super().__init__(message)
        self.status = status


# --- Scoring (plan.md §7.2) ---------------------------------------------------


def question_percent(scores: dict, criteria=None) -> Decimal:
    criteria = criteria if criteria is not None else list(Criterion.objects.all())
    total = sum(Decimal(scores.get(c.code, 0)) / 4 * c.weight for c in criteria)
    return total.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def grade_for(percent: Decimal) -> str:
    for band in GradeBand.objects.order_by('-min_percent'):
        if percent >= band.min_percent:
            return band.label
    return 'Ungraded'


# --- Question draw (D8, plan.md §7.3) ---------------------------------------


def _pick(pool, count, topics, distinct):
    """Picks `count` questions from `pool`, preferring topics not used yet."""
    chosen = []
    for q in pool:
        if len(chosen) == count:
            break
        if not distinct or q.topic not in topics:
            chosen.append(q)
            topics.add(q.topic)
    for q in pool:  # not enough new topics: top up so the learner still gets a full exam
        if len(chosen) == count:
            break
        if q not in chosen:
            chosen.append(q)
    return chosen


def draw_questions(assessment) -> list[Question]:
    """Random draw following the assessment's draw rules (difficulty mix, distinct topics)."""
    pool = list(assessment.questions.filter(is_active=True))
    random.shuffle(pool)
    problems = bank_problems(assessment, pool)
    if problems:
        raise FlowError('The question bank cannot fill this assessment: ' + ' '.join(problems), status=500)
    topics: set[str] = set()
    if not assessment.uses_difficulty_mix:
        return _pick(pool, assessment.question_count, topics, assessment.distinct_topics)
    chosen = []
    # Hardest first: they are usually the scarcest, so they get first choice of topics.
    for level, count in (('Hard', assessment.hard_count), ('Medium', assessment.medium_count), ('Easy', assessment.easy_count)):
        chosen += _pick([q for q in pool if q.difficulty == level], count, topics, assessment.distinct_topics)
    order = {'Easy': 0, 'Medium': 1, 'Hard': 2}
    random.shuffle(chosen)
    chosen.sort(key=lambda q: order[q.difficulty])  # easier questions first, to settle the learner in
    return chosen


def bank_problems(assessment, pool=None) -> list[str]:
    """Plain-language reasons why the bank cannot fill the draw rules (empty = fine)."""
    pool = list(pool if pool is not None else assessment.questions.filter(is_active=True))
    problems = []
    if assessment.uses_difficulty_mix:
        total = assessment.easy_count + assessment.medium_count + assessment.hard_count
        if total != assessment.question_count:
            problems.append(
                f'The difficulty mix adds up to {total} questions, but the assessment asks {assessment.question_count}.'
            )
        for level, count in (('Easy', assessment.easy_count), ('Medium', assessment.medium_count), ('Hard', assessment.hard_count)):
            have = sum(q.difficulty == level for q in pool)
            if have < count:
                problems.append(f'You need {count - have} more active {level} question{"s" if count - have > 1 else ""} '
                                f'({have} of {count}).')
    elif len(pool) < assessment.question_count:
        missing = assessment.question_count - len(pool)
        problems.append(f'You need {missing} more active question{"s" if missing > 1 else ""} '
                        f'({len(pool)} of {assessment.question_count}).')
    return problems


def bank_warnings(assessment) -> list[str]:
    """Advice that does not block the draw."""
    pool = list(assessment.questions.filter(is_active=True))
    warnings = []
    topics = {q.topic for q in pool}
    if assessment.distinct_topics and len(topics) < assessment.question_count:
        warnings.append(f'Only {len(topics)} different topics are active, so some learners will get two questions '
                        f'on the same topic.')
    if pool and len(pool) < assessment.question_count * 2:
        warnings.append('A bank at least twice the number of questions asked gives learners more varied exams.')
    return warnings


@transaction.atomic
def start_or_resume(learner, assessment, consent: bool, integrity: bool) -> Session:
    existing = Session.objects.filter(learner=learner, assessment=assessment).first()
    if existing:
        if existing.status == Session.Status.COMPLETED:
            raise FlowError('You have already completed this assessment.')
        return existing
    if not assessment.is_open:
        raise FlowError('This assessment is not open.', status=403)
    if not (consent and integrity):
        raise FlowError('Consent and the integrity declaration are required before starting.', status=400)
    session = Session.objects.create(
        learner=learner, assessment=assessment, consent_given=consent, integrity_declared=integrity
    )
    SessionQuestion.objects.bulk_create(
        SessionQuestion(session=session, question=q, order=i) for i, q in enumerate(draw_questions(assessment))
    )
    return session


MIN_RESUME_SECONDS = 30  # an interrupted learner always gets at least this long to finish


def _started_field(is_follow_up: bool) -> str:
    return 'follow_up_started_at' if is_follow_up else 'main_started_at'


def _interrupted_field(is_follow_up: bool) -> str:
    return 'follow_up_interrupted' if is_follow_up else 'main_interrupted'


def remaining_seconds(session, sq, is_follow_up: bool) -> int:
    """Answer time left. The clock keeps running while the page is closed (wall-clock time)."""
    limit = session.assessment.follow_up_seconds if is_follow_up else session.assessment.answer_seconds
    started = getattr(sq, _started_field(is_follow_up))
    if started is None:
        return limit
    used = (timezone.now() - started).total_seconds()
    return int(max(limit - used, MIN_RESUME_SECONDS))


def resume_info(session) -> dict | None:
    """If the current answer was started but never submitted, it was interrupted: return the time left."""
    pos = current_position(session)
    if pos is None:
        return None
    sq = session.session_questions.get(order=pos['index'])
    if getattr(sq, _started_field(pos['is_follow_up'])) is None:
        return None
    return {'remaining_seconds': remaining_seconds(session, sq, pos['is_follow_up'])}


@transaction.atomic
def recording_started(session, index: int, is_follow_up: bool) -> dict:
    """Called when the learner presses Start answer.

    The first call records the start time. A second call for the same answer
    means the recording was interrupted and restarted: the answer is marked as
    interrupted for educator review and only the remaining time is allowed.
    """
    if session.status != Session.Status.IN_PROGRESS:
        raise FlowError('This assessment has already been completed.')
    if current_position(session) != {'index': index, 'is_follow_up': is_follow_up}:
        raise FlowError('That answer is not the current one.')
    sq = session.session_questions.select_for_update().get(order=index)
    started, interrupted = _started_field(is_follow_up), _interrupted_field(is_follow_up)
    if getattr(sq, started) is None:
        setattr(sq, started, timezone.now())
        sq.save(update_fields=[started])
        limit = session.assessment.follow_up_seconds if is_follow_up else session.assessment.answer_seconds
        return {'remaining_seconds': limit, 'interrupted': False}
    setattr(sq, interrupted, True)
    sq.save(update_fields=[interrupted])
    return {'remaining_seconds': remaining_seconds(session, sq, is_follow_up), 'interrupted': True}


def current_position(session) -> dict | None:
    """The next answer expected, in the fixed order (D6). None when every answer is in."""
    for sq in session.session_questions.prefetch_related('answers'):
        kinds = {a.is_follow_up for a in sq.answers.all()}
        if False not in kinds:
            return {'index': sq.order, 'is_follow_up': False}
        if sq.follow_up_asked and True not in kinds:
            return {'index': sq.order, 'is_follow_up': True}
    return None


# --- MOCK AI ---------------------------------------------------------------


def _demo(question) -> dict:
    return DEMO_RESPONSES.get(question.code, FALLBACK_RESPONSE)


def mock_transcript(session_question, is_follow_up: bool) -> str:
    demo = _demo(session_question.question)
    if is_follow_up and demo['follow_up']:
        return demo['follow_up']['answer']
    return demo['answer']


def transcribe(answer) -> None:
    """Fills answer.transcript and answer.transcription_status (does not save).

    OpenAI mode: transcribes the real recording. A failure never loses the answer:
    the recording is kept, the status is 'failed' and an educator can retry it.
    Mock mode: uses the sample transcript.
    """
    sq = answer.session_question
    if not ai.ai_enabled():
        answer.transcript = mock_transcript(sq, answer.is_follow_up)
        answer.transcription_status = 'mock'
        return
    if not answer.audio:
        answer.transcript = ''
        answer.transcription_status = 'none'
        return
    question_text = sq.follow_up_text if answer.is_follow_up else sq.question.text
    try:
        answer.transcript = ai.transcribe_audio(
            answer.audio, prompt=question_text, session=sq.session, duration_ms=answer.duration_ms
        )
        answer.transcription_status = 'ok'
    except ai.AIUnavailable:
        answer.transcript = ''
        answer.transcription_status = 'failed'


def retry_transcription(answer) -> bool:
    """Educator action: transcribe a failed answer again. Returns True on success."""
    transcribe(answer)
    answer.save(update_fields=['transcript', 'transcription_status'])
    return answer.transcription_status == 'ok'


def decide_follow_up(session_question, answer) -> dict:
    """Decides whether to ask the follow-up after a main answer (plan.md §6.1, D16).

    Returns {'ask', 'text', 'reason', 'detail'}. OpenAI mode checks the transcript
    against the must-have points; mock mode uses the sample data. Any failure means
    no follow-up: the learner simply moves on (a follow-up can only add marks).
    """
    question = session_question.question
    if not ai.ai_enabled():
        follow_up = _demo(question)['follow_up']
        if follow_up and question.follow_up_prompt:
            return {'ask': True, 'text': question.follow_up_prompt, 'reason': follow_up['reason'], 'detail': {'mode': 'mock'}}
        return {'ask': False, 'text': '', 'reason': 'Answer covered the must-have points.', 'detail': {'mode': 'mock'}}

    transcript = answer.transcript.strip()
    if answer.transcription_status != 'ok' or len(transcript.split()) < 3:
        return {
            'ask': False,
            'text': '',
            'reason': 'No usable transcript (empty, too short or not transcribed), so no follow-up.',
            'detail': {'mode': 'rule', 'transcription_status': answer.transcription_status},
        }
    try:
        d = ai.decide_follow_up(question, transcript, session=session_question.session)
    except ai.AIUnavailable as e:
        return {
            'ask': False,
            'text': '',
            'reason': 'Follow-up decision unavailable; moved on.',
            'detail': {'mode': 'error', 'error': str(e)[:300]},
        }
    uncovered = [p for p in d.get('points', []) if not p.get('covered')]
    # The point-by-point check decides: any uncovered must-have point means a follow-up (unless off topic).
    ask = (bool(d.get('ask_follow_up')) or bool(uncovered)) and d.get('situation') != 'empty_or_off_topic'
    stored = question.follow_up_prompt.strip()
    written = (d.get('follow_up_text') or '').strip()
    text = (stored if d.get('use_stored_prompt') or not written else written) if ask else ''
    if ask and not text:
        ask = False
    detail = {
        'mode': 'openai',
        'model': settings.OPENAI_FOLLOW_UP_MODEL,
        'prompt_version': ai.FOLLOW_UP_PROMPT_VERSION,
        'situation': d.get('situation'),
        'missing_points': d.get('missing_points', []),
        'points': d.get('points', []),
        'used_stored_prompt': ask and text == stored,
    }
    return {'ask': ask, 'text': text, 'reason': d.get('reason', ''), 'detail': detail}


def next_step(session, sq, is_follow_up: bool) -> dict:
    """What happens after the answer to `sq`: its follow-up, the next question, or the end."""
    if not is_follow_up and sq.follow_up_asked:
        return {'type': 'follow_up', 'index': sq.order, 'text': sq.follow_up_text}
    if sq.order + 1 < session.session_questions.count():
        return {'type': 'question', 'index': sq.order + 1}
    return {'type': 'complete'}


@transaction.atomic
def submit_answer(
    session, index: int, is_follow_up: bool, audio=None, client_id: str = '', duration_ms=None, mime_type: str = ''
) -> tuple[Answer, dict, bool]:
    """Saves one answer and returns (answer, next step, created).

    A retried upload of the same recording (same client_id) returns the saved
    answer instead of failing, so a lost response never blocks the learner.
    """
    if session.status != Session.Status.IN_PROGRESS:
        raise FlowError('This assessment has already been completed.')
    sq = session.session_questions.select_related('question').filter(order=index).first()
    if sq is None:
        raise FlowError('Unknown question.', status=400)

    existing = sq.answers.filter(is_follow_up=is_follow_up).first()
    if existing:
        if client_id and existing.client_id == client_id:
            return existing, next_step(session, sq, is_follow_up), False
        raise FlowError('Each answer can only be recorded once.')
    if current_position(session) != {'index': index, 'is_follow_up': is_follow_up}:
        raise FlowError('Answers must be submitted in order.')

    answer = Answer(
        session_question=sq,
        is_follow_up=is_follow_up,
        client_id=client_id[:64],
        duration_ms=duration_ms,
        mime_type=mime_type[:60],
        was_interrupted=getattr(sq, _interrupted_field(is_follow_up)),
    )
    if audio is not None:
        answer.audio.save(audio.name or 'answer.webm', audio, save=False)
    transcribe(answer)
    try:
        with transaction.atomic():
            answer.save()
    except IntegrityError:
        # Two copies of the same upload arrived at once; keep the first.
        if answer.audio:
            answer.audio.delete(save=False)
        existing = sq.answers.get(is_follow_up=is_follow_up)
        if client_id and existing.client_id == client_id:
            return existing, next_step(session, sq, is_follow_up), False
        raise FlowError('Each answer can only be recorded once.')

    if not is_follow_up:
        decision = decide_follow_up(sq, answer)
        sq.follow_up_asked = decision['ask']
        sq.follow_up_reason = decision['reason']
        sq.follow_up_text = decision['text']
        sq.follow_up_detail = decision['detail']
        sq.decided_at = timezone.now()
        sq.save()
        if decision['ask'] and ai.ai_enabled():
            # Prepare the assessor's voice for a newly written follow-up now, so it plays without delay.
            try:
                ai.get_or_create_speech(decision['text'])
            except ai.AIUnavailable:
                pass  # the browser voice is used instead
    return answer, next_step(session, sq, is_follow_up), True


MARKING_LOCK_MINUTES = 5


def mark_session(session) -> Result:
    """Marks the finished session and stores the provisional result.

    OpenAI mode: double marking per answer (assessments/marking.py). Mock mode: sample marks.
    Only one marking job runs per session; a second request (a retry or a duplicate)
    waits for the first one's result instead of paying for the marking again.
    """
    import time
    from datetime import timedelta

    if hasattr(session, 'result'):
        return session.result
    if current_position(session) is not None:
        raise FlowError('The assessment is not finished yet.')

    stale = timezone.now() - timedelta(minutes=MARKING_LOCK_MINUTES)
    claimed = Session.objects.filter(pk=session.pk).filter(
        models.Q(marking_started_at__isnull=True) | models.Q(marking_started_at__lt=stale)
    ).update(marking_started_at=timezone.now())
    if not claimed:
        for _ in range(150):  # another request is marking: wait for its result (up to ~5 min)
            time.sleep(2)
            result = Result.objects.filter(session=session).first()
            if result:
                return result
            if not Session.objects.filter(pk=session.pk, marking_started_at__isnull=False).exists():
                break  # the other attempt failed; let the learner retry
        raise FlowError('Marking is still in progress. Please try again in a moment.', status=503)

    try:
        criteria = list(Criterion.objects.all())
        sqs = list(session.session_questions.select_related('question').prefetch_related('answers'))
        if ai.ai_enabled():
            try:
                marks = marking.mark_all(sqs, criteria, session=session)
                summary = marking.summarise(sqs, marks, session=session)
            except (marking.MarkingFailed, ai.AIUnavailable):
                raise FlowError(
                    'The marking service is temporarily unavailable. Your answers are saved; please try again.',
                    status=503,
                )
            marked_by = f'openai:{settings.OPENAI_MARKING_MODEL}:{ai.MARKING_PROMPT_VERSION}'
        else:
            marks = []
            for sq in sqs:
                demo = _demo(sq.question)
                marks.append({'scores': demo['scores'], 'good': demo['good'], 'missing': demo['missing'],
                              'needs_review': False, 'review_reasons': [], 'audit': {'mode': 'mock'}})
            summary = DEMO_SUMMARY
            marked_by = 'demo-mock'

        with transaction.atomic():
            percents = [marking.percent(m['scores'], criteria) for m in marks]
            overall = (sum(percents) / len(percents)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
            result = Result.objects.create(
                session=session,
                overall_percent=overall,
                grade=grade_for(overall),
                summary=summary['summary'],
                strengths=summary['strengths'],
                improvements=summary['improvements'],
                next_steps=summary['next_steps'],
                marked_by=marked_by,
            )
            for sq, m, pct in zip(sqs, marks, percents):
                QuestionMark.objects.create(
                    result=result, session_question=sq, scores=m['scores'], percent=pct, good=m['good'],
                    missing=m['missing'], needs_review=m['needs_review'], review_reasons=m['review_reasons'],
                    audit=m['audit'],
                )
            session.status = Session.Status.COMPLETED
            session.completed_at = timezone.now()
            session.marking_started_at = None
            session.save()
        return result
    finally:
        Session.objects.filter(pk=session.pk, status=Session.Status.IN_PROGRESS).update(marking_started_at=None)
