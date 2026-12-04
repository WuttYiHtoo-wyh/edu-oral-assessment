from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Count, Sum

from assessments.models import AIUsage, Session


def _price(value):
    try:
        return Decimal(value) if value else None
    except Exception:
        return None


class Command(BaseCommand):
    help = 'Summarise OpenAI usage: transcription minutes and text-to-speech characters, overall and per session.'

    def handle(self, *args, **options):
        per_minute = _price(settings.OPENAI_PRICE_PER_TRANSCRIBED_MINUTE)
        per_1k_chars = _price(settings.OPENAI_PRICE_PER_1K_TTS_CHARACTERS)

        def line(label, qs):
            agg = qs.filter(succeeded=True).aggregate(sec=Sum('audio_seconds'), chars=Sum('characters'), n=Count('id'))
            minutes = (agg['sec'] or Decimal(0)) / 60
            chars = agg['chars'] or 0
            cost = ''
            if per_minute is not None and per_1k_chars is not None:
                est = minutes * per_minute + Decimal(chars) / 1000 * per_1k_chars
                cost = f'  ≈ ${est:.4f}'
            self.stdout.write(f'{label:<34} {agg["n"]:>4} calls  {minutes:>7.2f} min transcribed  {chars:>7} TTS chars{cost}')

        line('All usage', AIUsage.objects.all())
        line('  of which transcription', AIUsage.objects.filter(kind='transcription'))
        line('  of which assessor voice (TTS)', AIUsage.objects.filter(kind='tts'))
        failed = AIUsage.objects.filter(succeeded=False).count()
        if failed:
            self.stdout.write(self.style.WARNING(f'{failed} failed call(s) not counted.'))
        self.stdout.write('')
        for s in Session.objects.filter(ai_usage__isnull=False).distinct():
            line(f'Session {s.id} ({s.learner.learner_id})', s.ai_usage.all())
        if per_minute is None or per_1k_chars is None:
            self.stdout.write(
                '\nTip: set OPENAI_PRICE_PER_TRANSCRIBED_MINUTE and OPENAI_PRICE_PER_1K_TTS_CHARACTERS in .env '
                '(from OpenAI\'s pricing page) to see cost estimates. Voice lines are generated once and reused, '
                'so TTS cost is mostly one-off.'
            )
