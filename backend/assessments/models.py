"""Data model for the AI Online Assessor (plan.md §7, §8).

Content (set up by educators): Criterion, GradeBand, Assessment, Question.
Learner activity: Learner, Session, SessionQuestion, Answer.
Marking output: Result, QuestionMark.
"""

from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver


# --- Rubric (plan.md §7.1, §7.2) -------------------------------------------


class Criterion(models.Model):
    code = models.CharField(max_length=8, unique=True, help_text='For example C1.')
    name = models.CharField(max_length=80)
    weight = models.PositiveSmallIntegerField(help_text='Percentage weight. All criteria should add up to 100.')
    description = models.CharField(max_length=255)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['order', 'code']
        verbose_name_plural = 'criteria'

    def __str__(self):
        return f'{self.code} {self.name} ({self.weight}%)'


class GradeBand(models.Model):
    label = models.CharField(max_length=40, unique=True)
    min_percent = models.PositiveSmallIntegerField(help_text='Lowest overall percentage for this grade.')

    class Meta:
        ordering = ['-min_percent']

    def __str__(self):
        return f'{self.label} (≥{self.min_percent}%)'


# --- Assessment content ------------------------------------------------------


class Assessment(models.Model):
    code = models.CharField(max_length=20, unique=True)
    title = models.CharField(max_length=120, default='Oral Assessment')
    module = models.CharField(max_length=160)
    assessment_type = models.CharField(max_length=20, default='Summative')
    is_open = models.BooleanField(default=True)

    # Settings, not hard-coded (D17, A2).
    question_count = models.PositiveSmallIntegerField(default=5)
    thinking_seconds = models.PositiveSmallIntegerField(default=30)
    answer_seconds = models.PositiveSmallIntegerField(default=180)
    follow_up_seconds = models.PositiveSmallIntegerField(default=120)
    total_minutes = models.PositiveSmallIntegerField(default=35)
    replays_per_question = models.PositiveSmallIntegerField(default=2)
    typed_answers_enabled = models.BooleanField(
        default=False, help_text='Placeholder only for now (D7): the UI shows typing as "Coming soon".'
    )

    # Draw rules (blueprint, D8, plan.md §7.3). All three 0 = any difficulty mix.
    easy_count = models.PositiveSmallIntegerField(default=0)
    medium_count = models.PositiveSmallIntegerField(default=0)
    hard_count = models.PositiveSmallIntegerField(default=0)
    distinct_topics = models.BooleanField(default=True, help_text='Every drawn question comes from a different topic.')

    @property
    def uses_difficulty_mix(self) -> bool:
        return bool(self.easy_count or self.medium_count or self.hard_count)

    def __str__(self):
        return f'{self.code} · {self.module}'


class Question(models.Model):
    class Difficulty(models.TextChoices):
        EASY = 'Easy'
        MEDIUM = 'Medium'
        HARD = 'Hard'

    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name='questions')
    code = models.CharField(max_length=20, help_text='Question bank ID, for example ML-031.')
    subject = models.CharField(max_length=80)
    topic = models.CharField(max_length=80)
    difficulty = models.CharField(max_length=10, choices=Difficulty.choices, default=Difficulty.MEDIUM)
    text = models.TextField()
    must_have_points = models.TextField(help_text='One key point per line. Used for follow-ups and marking.')
    good_to_have_points = models.TextField(blank=True, help_text='One point per line.')
    misconceptions = models.TextField(blank=True, help_text='One per line.')
    follow_up_prompt = models.TextField(blank=True, help_text='Preferred follow-up wording (plan.md §6.1).')
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['assessment', 'code']
        constraints = [models.UniqueConstraint(fields=['assessment', 'code'], name='unique_question_code')]

    def __str__(self):
        return f'{self.code}: {self.text[:60]}'


# --- Learner activity --------------------------------------------------------


class Learner(models.Model):
    learner_id = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    # Created by the demo guest sign-in (plan.md D31); deleted with "Delete all demo learners".
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, null=True)

    def __str__(self):
        return f'{self.name} ({self.learner_id})'


class Session(models.Model):
    """One learner's single attempt at an assessment."""

    class Status(models.TextChoices):
        IN_PROGRESS = 'in_progress', 'In progress'
        COMPLETED = 'completed', 'Completed'

    learner = models.ForeignKey(Learner, on_delete=models.CASCADE, related_name='sessions')
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name='sessions')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.IN_PROGRESS)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    consent_given = models.BooleanField(default=False)
    integrity_declared = models.BooleanField(default=False)
    marking_started_at = models.DateTimeField(null=True, blank=True, help_text='Set while AI marking runs.')

    class Meta:
        ordering = ['-started_at']
        # One attempt per learner per assessment (FR1). Reset by deleting the session in the admin.
        constraints = [models.UniqueConstraint(fields=['learner', 'assessment'], name='one_attempt_per_learner')]

    def __str__(self):
        return f'{self.learner} · {self.assessment.code} · {self.get_status_display()}'


class SessionQuestion(models.Model):
    """A question drawn for a session, in the fixed order it is asked (D6, D8)."""

    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name='session_questions')
    question = models.ForeignKey(Question, on_delete=models.PROTECT)
    order = models.PositiveSmallIntegerField()
    # Follow-up decision log (D16, plan.md §6.1).
    follow_up_asked = models.BooleanField(default=False)
    follow_up_text = models.TextField(blank=True)
    follow_up_reason = models.TextField(blank=True)
    # Audit trail of the decision: model, prompt version, situation, missing points (plan.md §6.1).
    follow_up_detail = models.JSONField(default=dict, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    # When recording started, so a page refresh mid-answer cannot become a hidden re-record (plan.md §15a).
    main_started_at = models.DateTimeField(null=True, blank=True)
    follow_up_started_at = models.DateTimeField(null=True, blank=True)
    main_interrupted = models.BooleanField(default=False)
    follow_up_interrupted = models.BooleanField(default=False)

    class Meta:
        ordering = ['session', 'order']
        constraints = [models.UniqueConstraint(fields=['session', 'order'], name='unique_question_order')]

    def __str__(self):
        return f'Q{self.order + 1} {self.question.code}'


def answer_audio_path(instance, filename):
    """media/answers/session_<id>/q<n>_<main|followup>.<ext>"""
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else 'webm'
    sq = instance.session_question
    kind = 'followup' if instance.is_follow_up else 'main'
    return f'answers/session_{sq.session_id}/q{sq.order + 1}_{kind}.{ext}'


class Answer(models.Model):
    session_question = models.ForeignKey(SessionQuestion, on_delete=models.CASCADE, related_name='answers')
    is_follow_up = models.BooleanField(default=False)
    audio = models.FileField(upload_to=answer_audio_path, null=True, blank=True)
    mime_type = models.CharField(max_length=60, blank=True)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    client_id = models.CharField(
        max_length=64, blank=True, help_text='Recording ID from the browser, so a retried upload is not a re-recording.'
    )
    transcript = models.TextField(blank=True)
    transcript_flagged = models.BooleanField(
        default=False, help_text='Learner reported the transcript does not match what they said.'
    )
    was_interrupted = models.BooleanField(
        default=False, help_text='Recording was interrupted (for example by a page refresh) and restarted.'
    )
    transcription_status = models.CharField(
        max_length=12,
        choices=[('ok', 'Transcribed'), ('failed', 'Failed: needs review'), ('none', 'No recording'), ('mock', 'Sample (mock)')],
        default='mock',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['session_question__order', 'is_follow_up']
        # One recording per answer (D5).
        constraints = [
            models.UniqueConstraint(fields=['session_question', 'is_follow_up'], name='one_recording_per_answer')
        ]

    def __str__(self):
        return f'{self.session_question} {"follow-up" if self.is_follow_up else "main"} answer'


# --- Marking output (plan.md §7.4, §8.7) -------------------------------------


class Result(models.Model):
    class Status(models.TextChoices):
        PROVISIONAL = 'provisional', 'Provisional'
        FINAL = 'final', 'Final'

    session = models.OneToOneField(Session, on_delete=models.CASCADE, related_name='result')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PROVISIONAL)
    overall_percent = models.DecimalField(max_digits=5, decimal_places=2)
    grade = models.CharField(max_length=40)
    summary = models.TextField()
    strengths = models.JSONField(default=list)
    improvements = models.JSONField(default=list)
    next_steps = models.JSONField(default=list)
    marked_by = models.CharField(max_length=60, default='demo-mock', help_text='Marking engine and version.')
    created_at = models.DateTimeField(auto_now_add=True)
    finalised_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'{self.session.learner} · {self.overall_percent}% {self.grade} ({self.get_status_display()})'


class QuestionMark(models.Model):
    result = models.ForeignKey(Result, on_delete=models.CASCADE, related_name='marks')
    session_question = models.OneToOneField(SessionQuestion, on_delete=models.CASCADE, related_name='mark')
    scores = models.JSONField(help_text='Score 0–4 per criterion code, for example {"C1": 3}.')
    percent = models.DecimalField(max_digits=5, decimal_places=2)
    good = models.TextField(blank=True)
    missing = models.TextField(blank=True)
    needs_review = models.BooleanField(default=False, help_text='Flagged for educator review (plan.md §7.4, §8.7).')
    review_reasons = models.JSONField(default=list, blank=True)
    # Every marking run, its reasons and evidence quotes, model and prompt version (audit trail).
    audit = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['session_question__order']

    def __str__(self):
        return f'{self.session_question}: {self.percent}%'


# --- AI support -------------------------------------------------------------


class SpeechClip(models.Model):
    """Cached assessor audio (OpenAI text-to-speech), generated once per text and voice."""

    text_hash = models.CharField(max_length=64, unique=True)
    text = models.TextField()
    audio = models.FileField(upload_to='speech/')
    model = models.CharField(max_length=60)
    voice = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.text[:80]


class AIUsage(models.Model):
    """One OpenAI call, for measuring the real cost per assessment (plan.md Phase 2)."""

    class Kind(models.TextChoices):
        TRANSCRIPTION = 'transcription'
        TTS = 'tts'
        FOLLOW_UP = 'follow_up', 'Follow-up decision'
        MARKING = 'marking'
        SUMMARY = 'summary'

    kind = models.CharField(max_length=20, choices=Kind.choices)
    model = models.CharField(max_length=60)
    session = models.ForeignKey(Session, null=True, blank=True, on_delete=models.SET_NULL, related_name='ai_usage')
    audio_seconds = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    characters = models.PositiveIntegerField(default=0)
    input_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    succeeded = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name_plural = 'AI usage'


@receiver(post_delete, sender=Answer)
def delete_answer_audio(sender, instance, **kwargs):
    """Remove the recording file when an answer is deleted (for example, when an attempt is reset)."""
    if instance.audio:
        instance.audio.delete(save=False)


@receiver(post_delete, sender=SpeechClip)
def delete_speech_audio(sender, instance, **kwargs):
    if instance.audio:
        instance.audio.delete(save=False)
