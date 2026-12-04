from django.urls import path

from . import educator_views, views

urlpatterns = [
    path('current/', views.current),                                  # GET: learner, assessment, rubric
    path('sessions/', views.start_session),                           # POST: start or resume the attempt
    path('sessions/<int:pk>/', views.session_detail),                 # GET: questions, answers, position
    path('sessions/<int:pk>/recording-started/', views.recording_started),  # POST: Start answer pressed
    path('sessions/<int:pk>/answers/', views.submit_answer),          # POST: one answer → transcript + next step
    path('sessions/<int:pk>/complete/', views.complete_session),      # POST: mark → provisional result
    path('sessions/<int:pk>/result/', views.session_result),          # GET: result
    path('answers/<int:pk>/', views.flag_answer),                     # PATCH: transcript flag
    path('practice/transcribe/', views.practice_transcribe),          # POST: practice answer, never saved
    path('speech/', views.speech),                                    # GET ?text=: assessor voice MP3
    path('dev/reset/', views.dev_reset),
    path('demo/signin/', views.demo_signin),                          # POST {name}: demo guest sign-in (D31)
    path('dev/demo-learners/clear/', views.clear_demo_learners),
    # Educator area (D28). No login yet, so DEBUG only (D29).
    path('educator/assessment/', educator_views.assessment),
    path('educator/questions/', educator_views.questions),
    path('educator/questions/<int:pk>/', educator_views.question_detail),
    path('educator/try/', educator_views.try_question),
    path('educator/import/', educator_views.import_questions),
    path('educator/import/template/', educator_views.import_template),                              # POST: delete the attempt (DEBUG only)
]
