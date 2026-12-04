from django.contrib import admin, messages
from django.utils.html import format_html

from . import services
from .models import (
    AIUsage,
    Answer,
    Assessment,
    Criterion,
    GradeBand,
    Learner,
    Question,
    QuestionMark,
    Result,
    Session,
    SessionQuestion,
    SpeechClip,
)


@admin.register(Criterion)
class CriterionAdmin(admin.ModelAdmin):
    list_display = ['code', 'name', 'weight', 'description', 'order']
    list_editable = ['weight', 'order']


@admin.register(GradeBand)
class GradeBandAdmin(admin.ModelAdmin):
    list_display = ['label', 'min_percent']
    list_editable = ['min_percent']


class QuestionInline(admin.TabularInline):
    model = Question
    fields = ['code', 'subject', 'topic', 'difficulty', 'is_active']
    extra = 0
    show_change_link = True


@admin.register(Assessment)
class AssessmentAdmin(admin.ModelAdmin):
    list_display = ['code', 'module', 'assessment_type', 'is_open', 'question_count']
    list_editable = ['is_open']
    inlines = [QuestionInline]
    fieldsets = [
        (None, {'fields': ['code', 'title', 'module', 'assessment_type', 'is_open']}),
        (
            'Settings',
            {
                'fields': [
                    'question_count',
                    'thinking_seconds',
                    'answer_seconds',
                    'follow_up_seconds',
                    'total_minutes',
                    'replays_per_question',
                    'typed_answers_enabled',
                ]
            },
        ),
    ]


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ['code', 'subject', 'topic', 'difficulty', 'is_active', 'assessment']
    list_filter = ['assessment', 'subject', 'difficulty', 'is_active']
    search_fields = ['code', 'text', 'topic']
    list_editable = ['is_active']


@admin.register(Learner)
class LearnerAdmin(admin.ModelAdmin):
    list_display = ['learner_id', 'name', 'email']
    search_fields = ['learner_id', 'name', 'email']


class AnswerInline(admin.TabularInline):
    model = Answer
    fields = [
        'is_follow_up',
        'recording',
        'transcript',
        'transcription_status',
        'transcript_flagged',
        'was_interrupted',
        'duration_ms',
        'created_at',
    ]
    readonly_fields = ['recording', 'transcription_status', 'was_interrupted', 'duration_ms', 'created_at']
    extra = 0

    @admin.display(description='Recording')
    def recording(self, obj):
        if not obj.audio:
            return 'No recording'
        return format_html('<audio controls preload="none" src="{}" style="width:240px"></audio>', obj.audio.url)


@admin.register(SessionQuestion)
class SessionQuestionAdmin(admin.ModelAdmin):
    list_display = ['__str__', 'session', 'follow_up_asked', 'follow_up_reason']
    list_filter = ['follow_up_asked']
    readonly_fields = ['decided_at', 'follow_up_detail']
    inlines = [AnswerInline]


class SessionQuestionInline(admin.TabularInline):
    model = SessionQuestion
    fields = ['order', 'question', 'follow_up_asked', 'follow_up_reason']
    readonly_fields = fields
    extra = 0
    show_change_link = True
    can_delete = False


@admin.action(description='Reset attempt: delete the session so the learner can start again (testing)')
def reset_attempt(modeladmin, request, queryset):
    n = queryset.count()
    queryset.delete()
    messages.success(request, f'Reset {n} attempt(s). The learner can now start the assessment again.')


@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ['learner', 'assessment', 'status', 'started_at', 'completed_at', 'flagged_answers', 'interrupted_answers']
    list_filter = ['status', 'assessment']
    readonly_fields = ['started_at', 'completed_at', 'consent_given', 'integrity_declared']
    inlines = [SessionQuestionInline]
    actions = [reset_attempt]

    @admin.display(description='Flagged transcripts')
    def flagged_answers(self, obj):
        return Answer.objects.filter(session_question__session=obj, transcript_flagged=True).count()

    @admin.display(description='Interrupted answers')
    def interrupted_answers(self, obj):
        return Answer.objects.filter(session_question__session=obj, was_interrupted=True).count()


class QuestionMarkInline(admin.TabularInline):
    model = QuestionMark
    fields = ['session_question', 'scores', 'percent', 'needs_review', 'review_reasons', 'good', 'missing', 'audit']
    readonly_fields = ['review_reasons', 'audit']
    extra = 0


@admin.register(Result)
class ResultAdmin(admin.ModelAdmin):
    list_display = ['session', 'overall_percent', 'grade', 'status', 'created_at']
    list_filter = ['status', 'grade']
    readonly_fields = ['created_at', 'marked_by']
    inlines = [QuestionMarkInline]


@admin.action(description='Retry transcription with OpenAI')
def retry_transcription(modeladmin, request, queryset):
    ok = sum(services.retry_transcription(a) for a in queryset if a.audio)
    messages.info(request, f'Transcribed {ok} of {queryset.count()} answer(s).')


@admin.register(Answer)
class AnswerAdmin(admin.ModelAdmin):
    list_display = ['__str__', 'transcription_status', 'transcript_flagged', 'was_interrupted', 'created_at']
    list_filter = ['transcription_status', 'transcript_flagged', 'was_interrupted']
    readonly_fields = ['session_question', 'is_follow_up', 'audio', 'mime_type', 'duration_ms', 'client_id', 'created_at']
    actions = [retry_transcription]


@admin.register(SpeechClip)
class SpeechClipAdmin(admin.ModelAdmin):
    list_display = ['text', 'voice', 'model', 'created_at']
    search_fields = ['text']
    readonly_fields = ['text_hash', 'text', 'audio', 'model', 'voice', 'created_at']


@admin.register(AIUsage)
class AIUsageAdmin(admin.ModelAdmin):
    list_display = ['created_at', 'kind', 'model', 'session', 'audio_seconds', 'characters', 'succeeded']
    list_filter = ['kind', 'model', 'succeeded']
