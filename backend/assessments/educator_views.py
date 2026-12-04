"""Educator API under /api/educator/ (plan.md D28). No login yet, so DEBUG only (D29)."""

from functools import wraps

from django.conf import settings
from django.db.models import Count
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from . import ai, educator, services
from .models import Assessment, Question


def educator_only(view):
    """Refuses every request unless DEBUG is on: there is no educator login yet (D29)."""

    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not settings.DEBUG:
            raise Http404()
        return view(request, *args, **kwargs)

    return wrapped


def _assessment() -> Assessment:
    a = Assessment.objects.order_by('id').first()
    if a is None:
        raise Http404('No assessment. Run seed_demo.')
    return a


def _assessment_json(a: Assessment) -> dict:
    active = a.questions.filter(is_active=True)
    by_difficulty = {d: active.filter(difficulty=d).count() for d in educator.DIFFICULTIES}
    return {
        'code': a.code,
        'title': a.title,
        'module': a.module,
        'questionCount': a.question_count,
        'easyCount': a.easy_count,
        'mediumCount': a.medium_count,
        'hardCount': a.hard_count,
        'distinctTopics': a.distinct_topics,
        'bank': {
            'total': a.questions.count(),
            'active': active.count(),
            'byDifficulty': by_difficulty,
            'topics': sorted(set(active.values_list('topic', flat=True))),
            'subjects': sorted(set(a.questions.values_list('subject', flat=True))),
            'problems': services.bank_problems(a),
            'warnings': services.bank_warnings(a),
        },
        'aiEnabled': ai.ai_enabled(),
    }


@api_view(['GET', 'PATCH'])
@educator_only
def assessment(request):
    a = _assessment()
    if request.method == 'PATCH':
        try:
            values = {
                'question_count': int(request.data.get('questionCount', a.question_count)),
                'easy_count': int(request.data.get('easyCount', a.easy_count)),
                'medium_count': int(request.data.get('mediumCount', a.medium_count)),
                'hard_count': int(request.data.get('hardCount', a.hard_count)),
            }
        except (TypeError, ValueError):
            return Response({'detail': 'Numbers only, please.'}, status=status.HTTP_400_BAD_REQUEST)
        if not 1 <= values['question_count'] <= 20 or any(v < 0 or v > 20 for v in values.values()):
            return Response({'detail': 'Use between 1 and 20 questions.'}, status=status.HTTP_400_BAD_REQUEST)
        mix = values['easy_count'] + values['medium_count'] + values['hard_count']
        if mix and mix != values['question_count']:
            return Response(
                {'detail': f'Easy + Medium + Hard must add up to {values["question_count"]} (now {mix}), or all be 0 for any mix.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if a.sessions.filter(status='in_progress').exists() and values['question_count'] != a.question_count:
            return Response({'detail': 'A learner is in the middle of this assessment. Change the number of '
                             'questions after they finish.'}, status=status.HTTP_409_CONFLICT)
        for k, v in values.items():
            setattr(a, k, v)
        if 'distinctTopics' in request.data:
            a.distinct_topics = bool(request.data['distinctTopics'])
        a.save()
    return Response(_assessment_json(a))


@api_view(['GET', 'POST'])
@educator_only
def questions(request):
    a = _assessment()
    if request.method == 'POST':
        fields, errors = educator.clean_question(request.data, a)
        if errors:
            return Response({'detail': 'Please fix the highlighted fields.', 'errors': errors}, status=400)
        q = Question.objects.create(assessment=a, **fields)
        educator.prepare_voice(q.text, q.follow_up_prompt)
        return Response(educator.question_json(q, 0), status=status.HTTP_201_CREATED)
    qs = a.questions.annotate(drawn=Count('sessionquestion')).order_by('code')
    return Response([{**educator.question_json(q, q.drawn), 'voiceReady': educator.voice_ready(q)} for q in qs])


@api_view(['GET', 'PATCH', 'DELETE'])
@educator_only
def question_detail(request, pk):
    a = _assessment()
    q = get_object_or_404(Question, pk=pk, assessment=a)
    if request.method == 'DELETE':
        if q.sessionquestion_set.exists():
            return Response({'detail': 'Learners have already answered this question, so it is kept for their '
                             'records. Switch it off (inactive) instead.'}, status=status.HTTP_409_CONFLICT)
        q.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if request.method == 'PATCH':
        data = {**educator.question_json(q), **request.data}
        fields, errors = educator.clean_question(data, a, instance=q)
        if errors:
            return Response({'detail': 'Please fix the highlighted fields.', 'errors': errors}, status=400)
        for k, v in fields.items():
            setattr(q, k, v)
        q.save()
        educator.prepare_voice(q.text, q.follow_up_prompt)
    return Response({**educator.question_json(q), 'voiceReady': educator.voice_ready(q)})


@api_view(['POST'])
@educator_only
def try_question(request):
    """Runs a sample answer through the real follow-up decision and marking. Nothing is saved."""
    if not ai.ai_enabled():
        return Response({'detail': 'The "Try it" check needs OpenAI (OPENAI_API_KEY in backend/.env).'}, status=503)
    fields, errors = educator.clean_question({**request.data.get('question', {}), 'code': 'TRY-IT'}, _assessment())
    errors.pop('code', None)
    if errors:
        return Response({'detail': 'Complete the question first.', 'errors': errors}, status=400)
    answer = str(request.data.get('answer') or '').strip()
    if len(answer.split()) < 3:
        return Response({'detail': 'Type a sample answer of at least a few words.'}, status=400)
    try:
        return Response(educator.try_question(fields, answer, str(request.data.get('followUpAnswer') or '').strip()))
    except ai.AIUnavailable:
        return Response({'detail': 'The AI is temporarily unavailable. Try again in a moment.'}, status=503)


@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@educator_only
def import_questions(request):
    """Upload a filled-in template. commit=false returns a preview; commit=true saves (all or nothing)."""
    upload = request.FILES.get('file')
    if upload is None:
        return Response({'detail': 'Choose a file to upload.'}, status=400)
    if upload.size > 5 * 1024 * 1024:
        return Response({'detail': 'The file is too large (5 MB maximum).'}, status=413)
    commit = str(request.data.get('commit', 'false')).lower() in ('true', '1')
    try:
        return Response(educator.import_questions(upload, _assessment(), commit))
    except ValueError as e:
        return Response({'detail': str(e)}, status=400)
    except Exception:
        return Response({'detail': 'This file could not be read. Use the template and save it as .xlsx or .csv.'},
                        status=400)


@api_view(['GET'])
@educator_only
def import_template(request):
    response = HttpResponse(
        educator.template_xlsx(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = 'attachment; filename="question-bank-template.xlsx"'
    return response
