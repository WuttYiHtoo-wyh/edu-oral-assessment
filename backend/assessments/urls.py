from django.urls import path

from . import views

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
    path('dev/reset/', views.dev_reset),                              # POST: delete the attempt (DEBUG only)
]
