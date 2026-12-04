"""Educator question bank: validation, spreadsheet import and the "Try it" check (plan.md D28).

No login yet (D29): every educator endpoint is refused unless DEBUG is on.
"""

import csv
import io
import logging
import threading

from django.conf import settings
from django.db import transaction

from . import ai
from .models import Criterion, Question

logger = logging.getLogger(__name__)

DIFFICULTIES = ['Easy', 'Medium', 'Hard']
TEMPLATE_COLUMNS = [
    'code', 'subject', 'topic', 'difficulty', 'question', 'must_have_points', 'good_to_have_points',
    'misconceptions', 'follow_up_prompt', 'active',
]
TEMPLATE_HELP = (
    'One question per row. Put several points in one cell on separate lines (Alt+Enter in Excel) or separated by '
    'semicolons. difficulty: Easy, Medium or Hard. active: yes or no. A row whose code already exists updates that '
    'question.'
)


def split_points(value) -> list[str]:
    if isinstance(value, list):
        items = value
    else:
        text = str(value or '').replace('\r', '\n')
        items = [part for line in text.split('\n') for part in line.split(';')]
    return [i.strip().lstrip('-•').strip() for i in items if str(i).strip().lstrip('-•').strip()]


def question_json(q: Question, times_drawn: int | None = None) -> dict:
    return {
        'id': q.id,
        'code': q.code,
        'subject': q.subject,
        'topic': q.topic,
        'difficulty': q.difficulty,
        'text': q.text,
        'mustHavePoints': split_points(q.must_have_points),
        'goodToHavePoints': split_points(q.good_to_have_points),
        'misconceptions': split_points(q.misconceptions),
        'followUpPrompt': q.follow_up_prompt,
        'isActive': q.is_active,
        'timesDrawn': times_drawn if times_drawn is not None else q.sessionquestion_set.count(),
    }


def clean_question(data: dict, assessment, instance: Question | None = None) -> tuple[dict, dict]:
    """Validates educator input. Returns (model fields, errors keyed by field name)."""
    errors = {}
    get = lambda key: str(data.get(key) or '').strip()  # noqa: E731
    fields = {
        'code': get('code').upper(),
        'subject': get('subject'),
        'topic': get('topic'),
        'difficulty': get('difficulty').capitalize(),
        'text': get('text'),
        'must_have_points': '\n'.join(split_points(data.get('mustHavePoints'))),
        'good_to_have_points': '\n'.join(split_points(data.get('goodToHavePoints'))),
        'misconceptions': '\n'.join(split_points(data.get('misconceptions'))),
        'follow_up_prompt': get('followUpPrompt'),
        'is_active': data.get('isActive', True) not in (False, 'false', 'no', 'No', '0', 0),
    }
    for key, label, limit in (('code', 'Code', 20), ('subject', 'Subject', 80), ('topic', 'Topic', 80)):
        if not fields[key]:
            errors[key] = f'{label} is required.'
        elif len(fields[key]) > limit:
            errors[key] = f'{label} must be at most {limit} characters.'
    if fields['difficulty'] not in DIFFICULTIES:
        errors['difficulty'] = 'Choose Easy, Medium or Hard.'
    if len(fields['text']) < 10:
        errors['text'] = 'Write the question (at least 10 characters).'
    if not fields['must_have_points']:
        errors['mustHavePoints'] = 'Add at least one must-have point: follow-ups and marking depend on them.'
    if fields['code'] and 'code' not in errors:
        clash = assessment.questions.filter(code=fields['code'])
        if instance:
            clash = clash.exclude(pk=instance.pk)
        if clash.exists():
            errors['code'] = f'Another question already uses the code {fields["code"]}.'
    return fields, errors


def prepare_voice(*texts: str) -> None:
    """Generate the assessor voice for new or changed text in the background (D25)."""
    texts = [t for t in texts if t]
    if not texts or not ai.ai_enabled() or not settings.ASSESSMENT_BACKGROUND_VOICE:
        return

    def run():
        from django.db import connection

        try:
            for t in texts:
                try:
                    ai.get_or_create_speech(t)
                except ai.AIUnavailable:
                    logger.warning('Could not prepare voice for: %s', t[:60])
        finally:
            connection.close()

    threading.Thread(target=run, daemon=True).start()


def voice_ready(q: Question) -> bool:
    from .models import SpeechClip

    texts = [q.text] + ([q.follow_up_prompt] if q.follow_up_prompt else [])
    return all(SpeechClip.objects.filter(text_hash=ai.speech_hash(t)).exists() for t in texts)


# --- Spreadsheet import ---------------------------------------------------------


def read_rows(upload) -> list[dict]:
    """Rows of an uploaded .xlsx or .csv file as dicts keyed by template column."""
    name = (upload.name or '').lower()
    if name.endswith('.xlsx'):
        from openpyxl import load_workbook

        ws = load_workbook(upload, read_only=True, data_only=True).active
        values = list(ws.iter_rows(values_only=True))
    elif name.endswith('.csv'):
        text = upload.read().decode('utf-8-sig', errors='replace')
        values = list(csv.reader(io.StringIO(text)))
    else:
        raise ValueError('Upload an Excel (.xlsx) or CSV (.csv) file made from the template.')
    if not values:
        raise ValueError('The file is empty.')
    header = [str(h or '').strip().lower().replace(' ', '_') for h in values[0]]
    missing = [c for c in ('code', 'question', 'must_have_points') if c not in header]
    if missing:
        raise ValueError('The first row must contain the template column names. Missing: ' + ', '.join(missing) + '.')
    rows = []
    for number, row in enumerate(values[1:], start=2):
        cells = {header[i]: ('' if v is None else str(v)) for i, v in enumerate(row) if i < len(header)}
        if any(v.strip() for v in cells.values()):
            rows.append({'row': number, **cells})
    return rows


def import_questions(upload, assessment, commit: bool) -> dict:
    """Validates every row; saves only when commit is true and no row has errors (all or nothing)."""
    rows = read_rows(upload)
    preview, seen = [], set()
    for r in rows:
        data = {
            'code': r.get('code'), 'subject': r.get('subject'), 'topic': r.get('topic'),
            'difficulty': r.get('difficulty') or 'Medium', 'text': r.get('question'),
            'mustHavePoints': r.get('must_have_points'), 'goodToHavePoints': r.get('good_to_have_points'),
            'misconceptions': r.get('misconceptions'), 'followUpPrompt': r.get('follow_up_prompt'),
            'isActive': (r.get('active') or 'yes').strip().lower() not in ('no', 'n', 'false', '0', 'inactive'),
        }
        code = str(data['code'] or '').strip().upper()
        existing = assessment.questions.filter(code=code).first() if code else None
        fields, errors = clean_question(data, assessment, instance=existing)
        if code and code in seen:
            errors['code'] = f'The code {code} appears more than once in the file.'
        seen.add(code)
        action = 'update' if existing else 'create'
        if existing and not errors and all(getattr(existing, k) == v for k, v in fields.items()):
            action = 'unchanged'
        preview.append({'row': r['row'], 'code': code, 'text': fields['text'], 'difficulty': fields['difficulty'],
                        'action': action, 'errors': list(errors.values()), '_fields': fields, '_existing': existing})
    error_count = sum(bool(p['errors']) for p in preview)
    saved = 0
    if commit and not error_count:
        with transaction.atomic():
            for p in preview:
                if p['action'] == 'unchanged':
                    continue
                if p['_existing']:
                    q = p['_existing']
                    for k, v in p['_fields'].items():
                        setattr(q, k, v)
                    q.save()
                else:
                    q = Question.objects.create(assessment=assessment, **p['_fields'])
                prepare_voice(q.text, q.follow_up_prompt)
                saved += 1
    for p in preview:
        del p['_fields'], p['_existing']
    return {
        'rows': preview,
        'counts': {k: sum(p['action'] == k and not p['errors'] for p in preview) for k in ('create', 'update', 'unchanged')},
        'errorCount': error_count,
        'saved': saved,
        'committed': bool(commit and not error_count),
    }


def template_xlsx() -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = 'Questions'
    ws.append(TEMPLATE_COLUMNS)
    ws.append([
        'ML-099', 'Machine Learning', 'Model evaluation', 'Medium',
        'What is cross-validation, and why is it used?',
        'Splits the data into several folds\nEach fold is used once for validation\nGives a more reliable estimate of performance',
        'k-fold as an example\nHelps detect overfitting',
        'Cross-validation improves the model itself',
        'How would you choose the number of folds?',
        'yes',
    ])
    for cell in ws[1]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor='193E6B')
    for col, width in zip('ABCDEFGHIJ', (10, 20, 22, 11, 50, 50, 40, 40, 45, 8)):
        ws.column_dimensions[col].width = width
    for cell in ws[2]:
        cell.alignment = Alignment(wrap_text=True, vertical='top')
    help_ws = wb.create_sheet('How to fill in')
    help_ws.append([TEMPLATE_HELP])
    help_ws.column_dimensions['A'].width = 120
    help_ws['A1'].alignment = Alignment(wrap_text=True)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --- "Try it" check ---------------------------------------------------------------


def try_question(fields: dict, answer: str, follow_up_answer: str = '') -> dict:
    """Runs a sample answer through the real follow-up decision and marking, without saving anything."""
    from types import SimpleNamespace

    from . import marking

    q = Question(**{k: v for k, v in fields.items() if k != 'is_active'})
    criteria = list(Criterion.objects.all())
    decision = ai.decide_follow_up(q, answer)
    uncovered = [p for p in decision.get('points', []) if not p.get('covered')]
    ask = (decision['ask_follow_up'] or bool(uncovered)) and decision['situation'] != 'empty_or_off_topic'
    follow_up_text = ''
    if ask:
        follow_up_text = q.follow_up_prompt if (decision['use_stored_prompt'] or not decision['follow_up_text']) and q.follow_up_prompt \
            else decision['follow_up_text']

    def ans(text, is_follow_up):
        return SimpleNamespace(is_follow_up=is_follow_up, transcript=text, transcription_status='ok',
                               transcript_flagged=False, was_interrupted=False)

    answers = [ans(answer, False)] + ([ans(follow_up_answer, True)] if follow_up_answer and ask else [])
    sq = SimpleNamespace(question=q, follow_up_asked=bool(follow_up_answer and ask), follow_up_text=follow_up_text,
                         answers=SimpleNamespace(all=lambda: answers))
    m = marking.mark_question(sq, criteria)
    return {
        'followUp': {
            'ask': ask,
            'text': follow_up_text,
            'situation': decision['situation'],
            'reason': decision['reason'],
            'points': decision.get('points', []),
        },
        'marks': {
            'scores': m['scores'],
            'percent': float(marking.percent(m['scores'], criteria)),
            'good': m['good'],
            'missing': m['missing'],
            'needsReview': m['needs_review'],
            'reviewReasons': m['review_reasons'],
            'criteria': m['audit'].get('criteria', {}),
            'includesFollowUp': sq.follow_up_asked,
        },
    }
