from types import SimpleNamespace

from django.core.management.base import BaseCommand, CommandError

from assessments import ai, marking
from assessments.calibration import CALIBRATION_ANSWERS
from assessments.models import Criterion, Question

# Expected percentage ranges for each kind of calibration answer.
EXPECTED = {
    'strong': (75, 100),
    'partial': (35, 75),
    'partial + follow-up': (50, 100),
    'weak': (0, 35),
}


def fake_sq(question, main, follow_up_answer=''):
    """A stand-in for a SessionQuestion, so calibration answers can be marked without a session."""
    answers = [SimpleNamespace(is_follow_up=False, transcript=main, transcription_status='ok',
                               transcript_flagged=False, was_interrupted=False)]
    if follow_up_answer:
        answers.append(SimpleNamespace(is_follow_up=True, transcript=follow_up_answer, transcription_status='ok',
                                       transcript_flagged=False, was_interrupted=False))
    return SimpleNamespace(question=question, follow_up_asked=bool(follow_up_answer),
                           follow_up_text=question.follow_up_prompt if follow_up_answer else '',
                           answers=SimpleNamespace(all=lambda: answers))


class Command(BaseCommand):
    help = ('Marks the calibration answers (docs/test-answers.md) with the real AI, double marking included, and '
            'checks strong > partial > weak. Uses OpenAI: about 64 marking requests.')

    def add_arguments(self, parser):
        parser.add_argument('--code', help='Only this question code, for example ML-031')

    def handle(self, *args, **options):
        if not ai.ai_enabled():
            raise CommandError('OpenAI is not configured. Add OPENAI_API_KEY to backend/.env first.')
        criteria = list(Criterion.objects.all())
        codes = [options['code']] if options.get('code') else list(CALIBRATION_ANSWERS)
        jobs = []
        for code in codes:
            q = Question.objects.get(code=code)
            a = CALIBRATION_ANSWERS[code]
            jobs += [
                (code, 'strong', fake_sq(q, a['strong'])),
                (code, 'partial', fake_sq(q, a['partial'])),
                (code, 'partial + follow-up', fake_sq(q, a['partial'], a['follow_up_answer'])),
                (code, 'weak', fake_sq(q, a['weak'])),
            ]
        results = marking.mark_all([sq for _, _, sq in jobs], criteria)
        ok = third_runs = 0
        current = None
        for (code, kind, _), m in zip(jobs, results):
            if code != current:
                current = code
                self.stdout.write(self.style.MIGRATE_HEADING(f'\n{code}'))
            pct = float(marking.percent(m['scores'], criteria))
            lo, hi = EXPECTED[kind]
            good = lo <= pct <= hi
            ok += good
            third_runs += len(m['audit']['runs']) > 2
            scores = ' '.join(f'{k}:{v}' for k, v in m['scores'].items())
            review = f'  REVIEW: {"; ".join(m["review_reasons"])}' if m['needs_review'] else ''
            self.stdout.write(f'  {"✓" if good else "✗"} {kind:<20} {pct:6.1f}%  ({scores}){review}')
        style = self.style.SUCCESS if ok == len(jobs) else self.style.WARNING
        self.stdout.write(style(
            f'\nIn expected range: {ok}/{len(jobs)}. Answers needing a third marking (disagreement): {third_runs}/{len(jobs)}.\n'
            f'Expected ranges: ' + ', '.join(f'{k} {lo}-{hi}%' for k, (lo, hi) in EXPECTED.items())))
