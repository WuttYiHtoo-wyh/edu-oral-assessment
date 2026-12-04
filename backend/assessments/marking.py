"""AI rubric marking with double marking (plan.md §7.4).

Each answer is marked twice independently. If the two runs differ by more than
one band on any criterion, a third run settles it (median) and the answer is
flagged for educator review. Every score must be backed by a quote that really
appears in the transcript; a run that fails this check is repeated once.
"""

import re
import statistics
from concurrent.futures import ThreadPoolExecutor
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings

from . import ai


class MarkingFailed(Exception):
    pass


def _parallel_map(fn, items, workers: int):
    """map() across threads (OpenAI calls are slow, so parallel runs keep marking under a minute)."""
    items = list(items)
    if not settings.ASSESSMENT_MARKING_PARALLEL or workers <= 1:
        return [fn(i) for i in items]

    def run(item):
        from django.db import connection

        try:
            return fn(item)
        finally:
            connection.close()  # each worker thread has its own database connection

    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(run, items))


def _normalise(text: str) -> str:
    return re.sub(r'[^a-z0-9 ]+', '', re.sub(r'\s+', ' ', text.lower())).strip()


def evidence_found(evidence: str, transcripts: str) -> bool:
    """Every quoted fragment (fragments may be joined with "..." or "…") must appear in the transcripts."""
    text = _normalise(transcripts)
    fragments = [_normalise(f) for f in re.split(r'\.{3,}|…', evidence)]
    return all(f in text for f in fragments if f)


def by_code(run: dict, codes: list[str]) -> dict:
    """Criterion results keyed by code, accepting labels such as "C1 Accuracy"."""
    found = {}
    for c in run.get('criteria', []):
        label = str(c.get('criterion', '')).strip().upper()
        for code in codes:
            if label == code.upper() or label.startswith(code.upper() + ' ') or label.startswith(code.upper() + '.'):
                found.setdefault(code, c)
    return found


def validate_run(run: dict, codes: list[str], transcripts: str) -> list[str]:
    """Returns the problems with one marking run (empty list = valid)."""
    problems = []
    by_code_ = by_code(run, codes)
    for code in codes:
        c = by_code_.get(code)
        if c is None:
            problems.append(f'{code}: missing')
            continue
        if c['score'] > 0 and not c['evidence'].strip():
            problems.append(f'{code}: score without evidence')
        elif not evidence_found(c['evidence'], transcripts):
            problems.append(f'{code}: evidence not in transcript')
    return problems


def final_scores(run: dict, codes: list[str]) -> dict:
    """The follow-up can only add credit: take the higher of main-only and combined."""
    found = by_code(run, codes)
    # A criterion the run left out scores 0 here; such a run is also flagged by validate_run.
    return {code: max(found[code]['score'], found[code]['main_only_score']) if code in found else 0 for code in codes}


def _valid_run(payload, codes, transcripts, session):
    for _ in range(2):
        run = ai.mark_answer_once(payload, codes, session=session)
        problems = validate_run(run, codes, transcripts)
        if not problems:
            return run, []
    return run, problems  # still invalid after a retry: keep it but flag for review


def mark_question(sq, criteria, session=None) -> dict:
    """Marks one drawn question (main + follow-up). Returns scores, feedback and an audit record."""
    codes = [c.code for c in criteria]
    answers = {a.is_follow_up: a for a in sq.answers.all()}
    main = answers.get(False)
    follow = answers.get(True)
    main_text = main.transcript.strip() if main else ''
    follow_text = follow.transcript.strip() if follow else ''
    review = []
    if main and main.transcription_status == 'failed' or follow and follow.transcription_status == 'failed':
        review.append('A recording could not be transcribed automatically.')

    if not main_text and not follow_text:
        return {
            'scores': {code: 0 for code in codes},
            'good': '',
            'missing': 'No spoken answer was captured for this question.'
            + (' An educator will listen to your recording.' if review else ''),
            'needs_review': bool(review),
            'review_reasons': review,
            'audit': {'runs': [], 'note': 'no transcript'},
        }

    payload = ai.marking_payload(sq.question, criteria, main_text, sq.follow_up_text if sq.follow_up_asked else '',
                                 follow_text)
    transcripts = f'{main_text} {follow_text}'
    first, second = _parallel_map(lambda _: _valid_run(payload, codes, transcripts, session), range(2), 2)
    runs = [first, second]
    s1, s2 = final_scores(first[0], codes), final_scores(second[0], codes)
    disagreement = [code for code in codes if abs(s1[code] - s2[code]) > 1]
    if disagreement:
        runs.append(_valid_run(payload, codes, transcripts, session))
        all_scores = [final_scores(r[0], codes) for r in runs]
        scores = {code: statistics.median(s[code] for s in all_scores) for code in codes}
        review.append('The two independent markings disagreed by more than one band on ' + ', '.join(disagreement) + '.')
    else:
        scores = {code: (s1[code] + s2[code]) / 2 for code in codes}
    scores = {code: (int(v) if float(v).is_integer() else float(v)) for code, v in scores.items()}

    if any(problems for _, problems in runs):
        review.append('A marking could not be fully backed by quotes from the transcript.')
    if any(r.get('manipulation_attempt') for r, _ in runs):
        review.append('The answer contained an instruction to the marker, which was ignored.')
    if (main and main.transcript_flagged) or (follow and follow.transcript_flagged):
        review.append('The learner flagged a transcript as inaccurate.')
    if (main and main.was_interrupted) or (follow and follow.was_interrupted):
        review.append('A recording was interrupted.')

    # Learner feedback from the run whose scores are closest to the final scores.
    def distance(run):
        s = final_scores(run, codes)
        return sum(abs(s[c] - scores[c]) for c in codes)

    best = min((r for r, _ in runs), key=distance)
    return {
        'scores': scores,
        'good': best['good'],
        'missing': best['missing'],
        'needs_review': bool(review),
        'review_reasons': review,
        'audit': {
            'model': settings.OPENAI_MARKING_MODEL,
            'prompt_version': ai.MARKING_PROMPT_VERSION,
            'runs': [{'result': r, 'problems': p} for r, p in runs],
            'criteria': {code: {'reason': c['reason'], 'evidence': c['evidence']} for code, c in by_code(best, codes).items()},
        },
    }


def mark_all(sqs, criteria, session=None) -> list[dict]:
    """Marks every question in parallel (each with its own two runs). Raises MarkingFailed on an AI outage."""
    try:
        return _parallel_map(lambda sq: mark_question(sq, criteria, session), sqs, 5)
    except ai.AIUnavailable as e:
        raise MarkingFailed(str(e)) from e


def summarise(sqs, marks, session=None) -> dict:
    lines = []
    for sq, m in zip(sqs, marks):
        lines.append(f'- {sq.question.topic}: what was good: {m["good"] or "(nothing)"} | what was missing: {m["missing"]}')
    return ai.write_summary('PER-QUESTION FEEDBACK:\n' + '\n'.join(lines), session=session)


def percent(scores: dict, criteria) -> Decimal:
    total = sum(Decimal(str(scores.get(c.code, 0))) / 4 * c.weight for c in criteria)
    return total.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
