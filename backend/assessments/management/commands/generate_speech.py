from django.core.management.base import BaseCommand, CommandError

from assessments import ai
from assessments.models import Assessment
from assessments.script import script_lines


class Command(BaseCommand):
    help = (
        'Pre-generate the assessor voice (OpenAI text-to-speech) for every fixed line, question and '
        'follow-up prompt, so it plays instantly during the assessment. Already generated lines are skipped.'
    )

    def handle(self, *args, **options):
        if not ai.ai_enabled():
            raise CommandError('OpenAI is not configured. Add OPENAI_API_KEY to backend/.env first.')
        texts = []
        for assessment in Assessment.objects.all():
            texts += script_lines(assessment)
            for q in assessment.questions.filter(is_active=True):
                texts.append(q.text)
                if q.follow_up_prompt:
                    texts.append(q.follow_up_prompt)
        texts = list(dict.fromkeys(texts))  # unique, keep order
        failed = 0
        for i, text in enumerate(texts, 1):
            try:
                ai.get_or_create_speech(text)
                self.stdout.write(f'[{i}/{len(texts)}] ok  {text[:70]}')
            except ai.AIUnavailable as e:
                failed += 1
                self.stderr.write(f'[{i}/{len(texts)}] FAILED  {text[:70]}  ({e})')
        style = self.style.WARNING if failed else self.style.SUCCESS
        self.stdout.write(style(f'Done: {len(texts) - failed} lines ready, {failed} failed.'))
