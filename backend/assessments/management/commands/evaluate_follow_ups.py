from django.core.management.base import BaseCommand, CommandError

from assessments import ai
from assessments.calibration import CALIBRATION_ANSWERS, OFF_TOPIC_ANSWER
from assessments.models import Question

# kind -> expected ask_follow_up (None = either is acceptable)
EXPECTED = {'strong': False, 'partial': True, 'weak': None, 'off_topic': False}


class Command(BaseCommand):
    help = (
        'Runs the AI follow-up decision on the calibration answers (docs/test-answers.md) and reports how often '
        'it matches the expected behaviour. Uses OpenAI: about 32 small requests.'
    )

    def add_arguments(self, parser):
        parser.add_argument('--code', help='Only this question code, for example ML-031')

    def handle(self, *args, **options):
        if not ai.ai_enabled():
            raise CommandError('OpenAI is not configured. Add OPENAI_API_KEY to backend/.env first.')
        codes = [options['code']] if options.get('code') else list(CALIBRATION_ANSWERS)
        right = total = 0
        weak_asked = 0
        for code in codes:
            q = Question.objects.filter(code=code).first()
            if not q:
                self.stderr.write(f'{code}: not in the database (run seed_demo)')
                continue
            answers = {**{k: CALIBRATION_ANSWERS[code][k] for k in ('strong', 'partial', 'weak')}, 'off_topic': OFF_TOPIC_ANSWER}
            self.stdout.write(self.style.MIGRATE_HEADING(f'\n{code}  {q.text}'))
            for kind, text in answers.items():
                try:
                    d = ai.decide_follow_up(q, text)
                except ai.AIUnavailable as e:
                    self.stderr.write(f'  {kind:<9} ERROR {e}')
                    continue
                uncovered = [p for p in d.get('points', []) if not p['covered']]
                ask = (bool(d['ask_follow_up']) or bool(uncovered)) and d['situation'] != 'empty_or_off_topic'
                expected = EXPECTED[kind]
                if expected is None:
                    weak_asked += ask
                    mark = '·'
                else:
                    total += 1
                    right += ask == expected
                    mark = '✓' if ask == expected else '✗'
                fu = ''
                if ask:
                    fu = '  → "stored prompt"' if d['use_stored_prompt'] or not d['follow_up_text'] else f'  → "{d["follow_up_text"]}"'
                self.stdout.write(f'  {mark} {kind:<9} {"FOLLOW-UP" if ask else "move on  "}  [{d["situation"]}] {d["reason"]}{fu}')
        if total:
            style = self.style.SUCCESS if right == total else self.style.WARNING
            self.stdout.write(style(f'\nCorrect: {right}/{total} (strong → move on, partial → follow-up, off-topic → move on). '
                                    f'Weak answers given a follow-up: {weak_asked}/{len(codes)}.'))
