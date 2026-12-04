from django.core.management.base import BaseCommand
from django.db import transaction

from assessments import demo_content as demo
from assessments.models import Assessment, Criterion, GradeBand, Learner, Question


class Command(BaseCommand):
    help = 'Load the sample learner, assessment, rubric and question bank. Safe to run again.'

    @transaction.atomic
    def handle(self, *args, **options):
        for i, (code, name, weight, desc) in enumerate(demo.CRITERIA):
            Criterion.objects.update_or_create(
                code=code, defaults={'name': name, 'weight': weight, 'description': desc, 'order': i}
            )
        for label, min_percent in demo.GRADE_BANDS:
            GradeBand.objects.update_or_create(label=label, defaults={'min_percent': min_percent})

        Learner.objects.update_or_create(learner_id=demo.LEARNER['learner_id'], defaults=demo.LEARNER)
        assessment, _ = Assessment.objects.update_or_create(code=demo.ASSESSMENT['code'], defaults=demo.ASSESSMENT)
        for q in demo.QUESTIONS:
            Question.objects.update_or_create(assessment=assessment, code=q['code'], defaults=q)

        if options['verbosity'] > 0:
            self.stdout.write(
                self.style.SUCCESS(
                    f'Loaded 1 learner, assessment {assessment.code}, {len(demo.CRITERIA)} criteria, '
                    f'{len(demo.GRADE_BANDS)} grade bands and {len(demo.QUESTIONS)} questions.'
                )
            )
