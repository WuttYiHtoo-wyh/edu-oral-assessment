import shutil
from unittest import mock
import tempfile
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Answer, Criterion, Question, Session, SessionQuestion
from .services import question_percent


@override_settings(ASSESSMENT_AI_MODE='mock')
class ScoringTests(TestCase):
    def setUp(self):
        call_command('seed_demo', verbosity=0)

    def test_weighted_percent_matches_plan_example(self):
        # C1 4, C2 3, C3 3, C4 4 → (1.2 + 0.9 + 0.75 + 0.6) / 4 = 86.25%
        self.assertEqual(question_percent({'C1': 4, 'C2': 3, 'C3': 3, 'C4': 4}), Decimal('86.25'))

    def test_weights_add_up_to_100(self):
        self.assertEqual(sum(c.weight for c in Criterion.objects.all()), 100)


@override_settings(ASSESSMENT_AI_MODE='mock')
class AssessmentFlowTests(TestCase):
    def setUp(self):
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()

    def start(self, **data):
        return self.client.post('/api/sessions/', data or {'consent': True, 'integrity': True}, format='json')

    def answer(self, session_id, index, follow_up=False):
        return self.client.post(
            f'/api/sessions/{session_id}/answers/', {'index': index, 'isFollowUp': follow_up}, format='json'
        )

    def run_through(self, session_id):
        """Answer every question (and any follow-up) in order."""
        index, follow_up = 0, False
        while True:
            res = self.answer(session_id, index, follow_up)
            self.assertEqual(res.status_code, 201, res.data)
            nxt = res.data['next']
            if nxt['type'] == 'complete':
                return
            index, follow_up = nxt['index'], nxt['type'] == 'follow_up'

    def test_current_returns_learner_and_settings(self):
        res = self.client.get('/api/current/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['assessment']['questionCount'], 5)
        self.assertIsNone(res.data['session'])

    def test_start_requires_consent(self):
        self.assertEqual(self.start(consent=True, integrity=False).status_code, 400)

    def test_draws_five_questions_with_distinct_topics(self):
        data = self.start().data
        topics = [q['topic'] for q in data['questions']]
        self.assertEqual(len(topics), 5)
        self.assertEqual(len(set(topics)), 5)

    def test_start_twice_resumes_the_same_session(self):
        first = self.start().data
        self.assertEqual(self.start().data['id'], first['id'])
        self.assertEqual(Session.objects.count(), 1)

    def test_answers_must_follow_order_and_cannot_be_rerecorded(self):
        sid = self.start().data['id']
        self.assertEqual(self.answer(sid, 1).status_code, 409)  # skipping ahead
        self.assertEqual(self.answer(sid, 0).status_code, 201)
        self.assertEqual(self.answer(sid, 0).status_code, 409)  # re-recording

    def test_full_run_marks_and_blocks_second_attempt(self):
        sid = self.start().data['id']
        self.run_through(sid)
        res = self.client.post(f'/api/sessions/{sid}/complete/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['status'], 'provisional')
        self.assertEqual(len(res.data['questions']), 5)
        self.assertTrue(res.data['grade'])
        self.assertEqual(self.start().status_code, 409)  # one attempt only

    def test_cannot_complete_early(self):
        sid = self.start().data['id']
        self.assertEqual(self.client.post(f'/api/sessions/{sid}/complete/').status_code, 409)

    def test_flag_transcript(self):
        sid = self.start().data['id']
        answer_id = self.answer(sid, 0).data['answer']['id']
        res = self.client.patch(f'/api/answers/{answer_id}/', {'flagged': True}, format='json')
        self.assertTrue(res.data['flagged'])

    def test_position_and_dev_reset(self):
        data = self.start().data
        self.assertEqual(data['position'], {'index': 0, 'isFollowUp': False, 'interruptedRemainingSeconds': None})
        with self.settings(DEBUG=True):
            self.assertTrue(self.client.post('/api/dev/reset/').data['reset'])
        self.assertEqual(Session.objects.count(), 0)


@override_settings(ASSESSMENT_AI_MODE='mock')
class RecordingUploadTests(TestCase):
    """Phase 2 Step 2: real recordings, safe retries."""

    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()
        self.sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)

    def upload(self, client_id='rec-1', content_type='audio/webm', data=b'fake-opus-bytes', index=0):
        audio = SimpleUploadedFile('answer.webm', data, content_type=content_type)
        return self.client.post(
            f'/api/sessions/{self.sid}/answers/',
            {'index': index, 'isFollowUp': 'false', 'clientId': client_id, 'durationMs': '4200', 'audio': audio},
            format='multipart',
        )

    def test_recording_is_stored(self):
        res = self.upload()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data['answer']['hasAudio'])
        answer = Answer.objects.get()
        self.assertEqual(answer.duration_ms, 4200)
        self.assertIn(f'session_{self.sid}/q1_main.webm', answer.audio.name)

    def test_retry_with_same_recording_id_is_not_a_rerecording(self):
        first = self.upload()
        retry = self.upload()
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.data['answer']['id'], first.data['answer']['id'])
        self.assertEqual(retry.data['next'], first.data['next'])
        self.assertEqual(Answer.objects.count(), 1)

    def test_different_recording_for_same_answer_is_refused(self):
        self.upload(client_id='rec-1')
        self.assertEqual(self.upload(client_id='rec-2').status_code, 409)

    def test_rejects_non_audio(self):
        self.assertEqual(self.upload(content_type='text/plain').status_code, 400)

    @override_settings(ASSESSMENT_MAX_AUDIO_BYTES=10)
    def test_rejects_oversized_recording(self):
        self.assertEqual(self.upload(data=b'x' * 11).status_code, 413)

    def test_reset_deletes_recording_files(self):
        self.upload()
        path = Answer.objects.get().audio.path
        with self.settings(DEBUG=True):
            self.client.post('/api/dev/reset/')
        import os

        self.assertFalse(os.path.exists(path))


@override_settings(ASSESSMENT_AI_MODE='mock')
class InterruptedRecordingTests(TestCase):
    """plan.md §15a: a refresh mid-answer must not become a hidden re-record."""

    def setUp(self):
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()
        self.sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']

    def started(self, index=0, follow_up=False):
        return self.client.post(
            f'/api/sessions/{self.sid}/recording-started/', {'index': index, 'isFollowUp': follow_up}, format='json'
        )

    def test_first_start_gets_full_time(self):
        res = self.started()
        self.assertEqual(res.data, {'remainingSeconds': 180, 'interrupted': False})

    def test_resume_reports_interrupted_answer_with_time_left(self):
        self.started()
        SessionQuestion.objects.filter(session_id=self.sid, order=0).update(
            main_started_at=timezone.now() - timedelta(seconds=100)
        )
        pos = self.client.get(f'/api/sessions/{self.sid}/').data['position']
        self.assertTrue(75 <= pos['interruptedRemainingSeconds'] <= 80)

    def test_restart_is_marked_and_answer_flagged(self):
        self.started()
        res = self.started()
        self.assertTrue(res.data['interrupted'])
        answer = self.client.post(
            f'/api/sessions/{self.sid}/answers/', {'index': 0, 'isFollowUp': False}, format='json'
        ).data['answer']
        self.assertTrue(answer['interrupted'])

    def test_time_left_never_below_minimum(self):
        self.started()
        SessionQuestion.objects.filter(session_id=self.sid, order=0).update(
            main_started_at=timezone.now() - timedelta(hours=1)
        )
        self.assertEqual(self.started().data['remainingSeconds'], 30)

    def test_cannot_start_a_question_out_of_order(self):
        self.assertEqual(self.started(index=2).status_code, 409)


def marks_run(score, main_only=None, evidence='learner really said', manipulation=False):
    """One fake marking run giving every criterion the same score."""
    return {
        'criteria': [
            {'criterion': c, 'main_only_score': score if main_only is None else main_only, 'score': score,
             'reason': 'ok', 'evidence': evidence}
            for c in ('C1', 'C2', 'C3', 'C4')
        ],
        'good': f'Good ({score}).',
        'missing': f'Missing ({score}).',
        'manipulation_attempt': manipulation,
    }


class FakeOpenAI:
    """Stands in for the OpenAI client: no network, no cost."""

    def __init__(self, fail_transcription=False):
        self.fail = fail_transcription
        self.tts_calls = 0
        outer = self

        class Transcriptions:
            def create(self, **kwargs):
                if outer.fail:
                    raise RuntimeError('simulated outage')
                return type('T', (), {'text': ' This is what the learner really said. '})()

        class Speech:
            def create(self, **kwargs):
                outer.tts_calls += 1
                return type('R', (), {'content': b'ID3-fake-mp3'})()

        self.audio = type('A', (), {'transcriptions': Transcriptions(), 'speech': Speech()})()
        self.decision = {
            'situation': 'covered', 'missing_points': [], 'ask_follow_up': False,
            'use_stored_prompt': False, 'follow_up_text': '', 'reason': 'All points covered.',
        }

        self.marks = []  # queued marking runs; when empty, default_marks() is used
        self.marking_calls = 0
        self.summary = {'summary': 'Well done.', 'strengths': ['Clear'], 'improvements': ['Depth'], 'next_steps': ['Revise']}

        class Responses:
            def create(self, **kwargs):
                import json
                name = kwargs['text']['format']['name']
                usage = type('U', (), {'input_tokens': 500, 'output_tokens': 60})()
                if name == 'answer_marks':
                    outer.marking_calls += 1
                    data = outer.marks.pop(0) if outer.marks else marks_run(3)
                elif name == 'overall_feedback':
                    data = outer.summary
                else:
                    outer.last_input = kwargs['input']
                    data = outer.decision
                return type('R', (), {'output_text': json.dumps(data), 'usage': usage})()

        self.responses = Responses()


@override_settings(ASSESSMENT_AI_MODE='openai', OPENAI_API_KEY='sk-test')
class OpenAIIntegrationTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)

    def start(self):
        return self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']

    def upload(self, sid):
        audio = SimpleUploadedFile('answer.webm', b'fake-opus', content_type='audio/webm')
        return self.client.post(
            f'/api/sessions/{sid}/answers/',
            {'index': 0, 'isFollowUp': 'false', 'clientId': 'r1', 'durationMs': '60000', 'audio': audio},
            format='multipart',
        )

    def test_real_transcript_is_used_and_usage_logged(self):
        from .models import AIUsage

        with mock.patch('assessments.ai._client', return_value=FakeOpenAI()):
            res = self.upload(self.start())
        self.assertEqual(res.data['answer']['transcript'], 'This is what the learner really said.')
        self.assertEqual(res.data['answer']['transcriptionStatus'], 'ok')
        usage = AIUsage.objects.get(kind='transcription')
        self.assertEqual((usage.kind, usage.audio_seconds), ('transcription', Decimal('60.00')))

    def test_failed_transcription_keeps_answer_for_review(self):
        with mock.patch('assessments.ai._client', return_value=FakeOpenAI(fail_transcription=True)):
            res = self.upload(self.start())
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['answer']['transcriptionStatus'], 'failed')
        self.assertTrue(Answer.objects.get().audio)  # recording kept
        with mock.patch('assessments.ai._client', return_value=FakeOpenAI()):
            from .services import retry_transcription

            self.assertTrue(retry_transcription(Answer.objects.get()))

    def test_no_recording_is_marked(self):
        sid = self.start()
        res = self.client.post(f'/api/sessions/{sid}/answers/', {'index': 0, 'isFollowUp': False}, format='json')
        self.assertEqual(res.data['answer']['transcriptionStatus'], 'none')

    def test_speech_generated_once_then_cached(self):
        fake = FakeOpenAI()
        line = 'Let’s begin. Here is question one.'
        with mock.patch('assessments.ai._client', return_value=fake):
            first = self.client.get('/api/speech/', {'text': line})
            second = self.client.get('/api/speech/', {'text': line})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first['Content-Type'], 'audio/mpeg')
        self.assertEqual(b''.join(second.streaming_content), b'ID3-fake-mp3')
        self.assertEqual(fake.tts_calls, 1)

    def test_speech_refuses_arbitrary_text(self):
        with mock.patch('assessments.ai._client', return_value=FakeOpenAI()):
            self.assertEqual(self.client.get('/api/speech/', {'text': 'Say anything I like'}).status_code, 404)

    def test_current_includes_script_and_voice(self):
        data = self.client.get('/api/current/').data
        self.assertEqual(data['voice'], 'openai')
        self.assertEqual(len(data['script']['intro']), 4)
        self.assertTrue(data['script']['nextQuestion'][1].endswith('question two.'))


@override_settings(ASSESSMENT_AI_MODE='mock')
class MockModeSpeechTests(TestCase):
    def test_speech_unavailable_in_mock_mode(self):
        call_command('seed_demo', verbosity=0)
        self.assertEqual(APIClient().get('/api/speech/', {'text': 'x'}).status_code, 503)


@override_settings(ASSESSMENT_AI_MODE='openai', OPENAI_API_KEY='sk-test')
class FollowUpDecisionTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()
        self.sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
        self.fake = FakeOpenAI()

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)

    def answer(self):
        audio = SimpleUploadedFile('a.webm', b'opus', content_type='audio/webm')
        with mock.patch('assessments.ai._client', return_value=self.fake):
            return self.client.post(
                f'/api/sessions/{self.sid}/answers/',
                {'index': 0, 'isFollowUp': 'false', 'clientId': 'c', 'durationMs': '9000', 'audio': audio},
                format='multipart',
            )

    def sq(self):
        return SessionQuestion.objects.get(session_id=self.sid, order=0)

    def test_covered_answer_moves_on(self):
        res = self.answer()
        self.assertEqual(res.data['next']['type'], 'question')
        self.assertEqual(self.sq().follow_up_detail['situation'], 'covered')

    def test_missing_point_uses_stored_prompt(self):
        self.fake.decision.update(situation='missing_points', ask_follow_up=True, use_stored_prompt=True,
                                  missing_points=['Detected with a validation set'], reason='Detection missing.')
        res = self.answer()
        sq = self.sq()
        self.assertEqual(res.data['next'], {'type': 'follow_up', 'index': 0, 'text': sq.question.follow_up_prompt})
        self.assertEqual(sq.follow_up_reason, 'Detection missing.')
        self.assertTrue(sq.follow_up_detail['used_stored_prompt'])
        self.assertIn('MUST-HAVE POINTS', self.fake.last_input)

    def test_new_follow_up_is_voiced_and_allowed(self):
        new = 'You mentioned training accuracy. What would you compare it with?'
        self.fake.decision.update(situation='missing_points', ask_follow_up=True, follow_up_text=new)
        res = self.answer()
        self.assertEqual(res.data['next']['text'], new)
        with mock.patch('assessments.ai._client', return_value=self.fake):
            self.assertEqual(self.client.get('/api/speech/', {'text': new}).status_code, 200)
        self.assertEqual(self.fake.tts_calls, 1)  # generated once, at decision time

    def test_off_topic_never_gets_follow_up(self):
        self.fake.decision.update(situation='empty_or_off_topic', ask_follow_up=True, use_stored_prompt=True)
        self.assertEqual(self.answer().data['next']['type'], 'question')

    def test_decision_failure_moves_on(self):
        self.fake.responses = None  # any call fails
        res = self.answer()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['next']['type'], 'question')
        self.assertEqual(self.sq().follow_up_detail['mode'], 'error')

    def test_failed_transcription_skips_decision(self):
        self.fake.fail = True
        self.answer()
        self.assertEqual(self.sq().follow_up_detail['mode'], 'rule')


@override_settings(ASSESSMENT_AI_MODE='openai', OPENAI_API_KEY='sk-test', ASSESSMENT_MARKING_PARALLEL=False)
class AIMarkingTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()
        self.fake = FakeOpenAI()
        with mock.patch('assessments.ai._client', return_value=self.fake):
            self.sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
            for i in range(5):  # default decision: covered, so no follow-ups
                audio = SimpleUploadedFile('a.webm', b'opus', content_type='audio/webm')
                self.client.post(f'/api/sessions/{self.sid}/answers/',
                                 {'index': i, 'isFollowUp': 'false', 'clientId': f'c{i}', 'audio': audio},
                                 format='multipart')

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)

    def complete(self):
        with mock.patch('assessments.ai._client', return_value=self.fake):
            return self.client.post(f'/api/sessions/{self.sid}/complete/')

    def test_double_marking_averages_two_runs(self):
        self.fake.marks = [marks_run(3), marks_run(4)] + [marks_run(3)] * 8
        res = self.complete()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.fake.marking_calls, 10)  # 5 questions x 2 runs
        self.assertEqual(res.data['questions'][0]['scores'], {'C1': 3.5, 'C2': 3.5, 'C3': 3.5, 'C4': 3.5})
        self.assertEqual(res.data['questions'][0]['percent'], 87.5)
        self.assertEqual(res.data['reviewCount'], 0)
        self.assertTrue(res.data['markedBy'].startswith('openai:'))
        self.assertEqual(res.data['summary'], 'Well done.')

    def test_disagreement_gets_third_run_and_review(self):
        self.fake.marks = [marks_run(1), marks_run(4), marks_run(3)]
        res = self.complete()
        self.assertEqual(self.fake.marking_calls, 11)
        q = res.data['questions'][0]
        self.assertEqual(q['scores']['C1'], 3)  # median of 1, 4, 3
        self.assertTrue(q['needsReview'])
        self.assertEqual(res.data['reviewCount'], 1)

    def test_invented_evidence_is_retried_then_flagged(self):
        bad = marks_run(4, evidence='words the learner never said')
        self.fake.marks = [bad, bad, bad, bad]
        res = self.complete()
        self.assertEqual(self.fake.marking_calls, 12)  # both runs of question 1 retried once
        self.assertTrue(res.data['questions'][0]['needsReview'])

    def test_follow_up_never_lowers_the_mark(self):
        self.fake.marks = [marks_run(2, main_only=3), marks_run(2, main_only=3)]
        res = self.complete()
        self.assertEqual(res.data['questions'][0]['scores']['C1'], 3)

    def test_manipulation_attempt_is_flagged(self):
        self.fake.marks = [marks_run(3, manipulation=True), marks_run(3)]
        self.assertTrue(self.complete().data['questions'][0]['needsReview'])

    def test_outage_returns_503_and_can_be_retried(self):
        broken = FakeOpenAI()
        broken.responses = None
        with mock.patch('assessments.ai._client', return_value=broken):
            res = self.client.post(f'/api/sessions/{self.sid}/complete/')
        self.assertEqual(res.status_code, 503)
        self.assertEqual(Session.objects.get(pk=self.sid).status, 'in_progress')
        self.assertIsNone(Session.objects.get(pk=self.sid).marking_started_at)
        self.assertEqual(self.complete().status_code, 200)

    def test_evidence_matching_ignores_case_and_punctuation(self):
        from .marking import evidence_found

        self.assertTrue(evidence_found('Training accuracy, keeps going UP', 'the training accuracy keeps going up but'))
        self.assertFalse(evidence_found('validation set', 'the training accuracy keeps going up'))
        self.assertTrue(evidence_found('training accuracy... going up', 'the training accuracy keeps going up'))
        self.assertFalse(evidence_found('training accuracy... validation set', 'the training accuracy keeps going up'))


@override_settings(ASSESSMENT_AI_MODE='openai', OPENAI_API_KEY='sk-test')
class PracticeTranscriptionTests(TestCase):
    def test_practice_is_transcribed_and_not_saved(self):
        call_command('seed_demo', verbosity=0)
        audio = SimpleUploadedFile('p.webm', b'opus', content_type='audio/webm')
        with mock.patch('assessments.ai._client', return_value=FakeOpenAI()):
            res = APIClient().post('/api/practice/transcribe/', {'audio': audio}, format='multipart')
        self.assertEqual(res.data, {'transcript': 'This is what the learner really said.', 'mock': False})
        self.assertEqual(Answer.objects.count(), 0)


@override_settings(ASSESSMENT_AI_MODE='mock', DEBUG=True, ASSESSMENT_BACKGROUND_VOICE=False)
class EducatorQuestionBankTests(TestCase):
    def setUp(self):
        call_command('seed_demo', verbosity=0)
        self.client = APIClient()

    def new_question(self, **extra):
        data = {'code': 'ml-100', 'subject': 'Machine Learning', 'topic': 'Ensembles', 'difficulty': 'Hard',
                'text': 'What is a random forest and why does it reduce overfitting?',
                'mustHavePoints': ['Many decision trees', 'Bootstrap samples and random features', 'Averaging reduces variance'],
                'followUpPrompt': 'Why does averaging help?', **extra}
        return self.client.post('/api/educator/questions/', data, format='json')

    def test_create_list_edit_and_deactivate(self):
        res = self.new_question()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['code'], 'ML-100')
        self.assertEqual(len(res.data['mustHavePoints']), 3)
        qid = res.data['id']
        self.assertEqual(len(self.client.get('/api/educator/questions/').data), 9)
        res = self.client.patch(f'/api/educator/questions/{qid}/', {'isActive': False}, format='json')
        self.assertFalse(res.data['isActive'])
        self.assertEqual(self.client.delete(f'/api/educator/questions/{qid}/').status_code, 204)

    def test_validation_errors_are_per_field(self):
        res = self.new_question(code='ML-031', text='Short', mustHavePoints=[], difficulty='Impossible')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(set(res.data['errors']), {'code', 'text', 'mustHavePoints', 'difficulty'})

    def test_answered_question_cannot_be_deleted(self):
        sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
        q = Session.objects.get(pk=sid).session_questions.first().question
        self.assertEqual(self.client.delete(f'/api/educator/questions/{q.id}/').status_code, 409)

    def test_draw_rules_and_bank_problems(self):
        res = self.client.patch('/api/educator/assessment/', {'easyCount': 2, 'mediumCount': 2, 'hardCount': 2}, format='json')
        self.assertEqual(res.status_code, 400)  # adds up to 6, not 5
        res = self.client.patch('/api/educator/assessment/', {'easyCount': 1, 'mediumCount': 1, 'hardCount': 3}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIn('You need 2 more active Hard questions (1 of 3).', res.data['bank']['problems'])
        res = self.client.patch('/api/educator/assessment/', {'easyCount': 2, 'mediumCount': 2, 'hardCount': 1}, format='json')
        self.assertEqual(res.data['bank']['problems'], [])
        sid = self.client.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
        drawn = [sq.question.difficulty for sq in Session.objects.get(pk=sid).session_questions.order_by('order')]
        self.assertEqual(drawn, ['Easy', 'Easy', 'Medium', 'Medium', 'Hard'])

    def csv_upload(self, text, commit):
        f = SimpleUploadedFile('bank.csv', text.encode('utf-8'), content_type='text/csv')
        return self.client.post('/api/educator/import/', {'file': f, 'commit': 'true' if commit else 'false'}, format='multipart')

    def test_import_preview_then_commit(self):
        csv_text = ('code,subject,topic,difficulty,question,must_have_points,follow_up_prompt,active\n'
                    'DA-020,Data Analysis,Visualisation,Easy,When would you use a bar chart?,Compares categories;Clear labels,,yes\n'
                    'ML-031,Machine Learning,Model evaluation,Medium,What is overfitting and how do you detect and reduce it?,'
                    'Learns noise;Validation set,,yes\n')
        res = self.csv_upload(csv_text, commit=False)
        self.assertEqual([r['action'] for r in res.data['rows']], ['create', 'update'])
        self.assertEqual(res.data['saved'], 0)
        self.assertFalse(Question.objects.filter(code='DA-020').exists())
        res = self.csv_upload(csv_text, commit=True)
        self.assertEqual(res.data['saved'], 2)
        self.assertEqual(Question.objects.get(code='DA-020').must_have_points, 'Compares categories\nClear labels')

    def test_import_with_errors_saves_nothing(self):
        csv_text = ('code,question,must_have_points\n'
                    'DA-021,When would you use a histogram?,Shows distribution\n'
                    'DA-021,Duplicate code row here please,Something\n')
        res = self.csv_upload(csv_text, commit=True)
        self.assertEqual(res.data['errorCount'], 2)  # second row duplicates; both rows lack subject and topic
        self.assertFalse(res.data['committed'])
        self.assertFalse(Question.objects.filter(code='DA-021').exists())

    def test_template_download(self):
        res = self.client.get('/api/educator/import/template/')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.content.startswith(b'PK'))  # xlsx is a zip file

    @override_settings(DEBUG=False)
    def test_refused_when_not_in_development(self):
        self.assertEqual(self.client.get('/api/educator/questions/').status_code, 404)


@override_settings(ASSESSMENT_AI_MODE='openai', OPENAI_API_KEY='sk-test', DEBUG=True, ASSESSMENT_MARKING_PARALLEL=False)
class EducatorTryItTests(TestCase):
    def test_try_runs_decision_and_marking_without_saving(self):
        from .models import QuestionMark

        call_command('seed_demo', verbosity=0)
        fake = FakeOpenAI()
        fake.decision.update(situation='missing_points', ask_follow_up=True, use_stored_prompt=True)
        question = {'subject': 'ML', 'topic': 'Ensembles', 'difficulty': 'Hard',
                    'text': 'What is a random forest and why does it work?', 'mustHavePoints': ['Many trees'],
                    'followUpPrompt': 'Why does averaging help?'}
        with mock.patch('assessments.ai._client', return_value=fake):
            res = APIClient().post('/api/educator/try/', {'question': question, 'answer': 'This is what the learner really said.'},
                                   format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['followUp']['text'], 'Why does averaging help?')
        self.assertEqual(res.data['marks']['percent'], 75.0)
        self.assertEqual(Question.objects.filter(code='TRY-IT').count(), 0)
        self.assertEqual(QuestionMark.objects.count(), 0)


@override_settings(ASSESSMENT_DEMO_SIGNIN=True, ASSESSMENT_AI_MODE='mock', DEBUG=True)
class DemoSigninTests(TestCase):
    def setUp(self):
        call_command('seed_demo', verbosity=0)

    def signin(self, name):
        return APIClient().post('/api/demo/signin/', {'name': name}, format='json')

    def as_learner(self, learner_id):
        c = APIClient()
        c.credentials(HTTP_X_DEMO_LEARNER=learner_id)
        return c

    def test_not_signed_in_until_a_name_is_given(self):
        data = APIClient().get('/api/current/').data
        self.assertIsNone(data['learner'])
        self.assertTrue(data['demoSignin'])
        self.assertEqual(APIClient().post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').status_code, 401)
        self.assertEqual(self.signin(' ').status_code, 400)

    def test_each_person_gets_their_own_attempt(self):
        sarah = self.as_learner(self.signin('Sarah  Lim').data['learnerId'])
        ben = self.as_learner(self.signin('Ben Ong').data['learnerId'])
        self.assertEqual(sarah.get('/api/current/').data['learner']['name'], 'Sarah Lim')
        s1 = sarah.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
        s2 = ben.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json').data['id']
        self.assertNotEqual(s1, s2)
        self.assertEqual(sarah.get('/api/current/').data['session']['id'], s1)

    def test_unknown_or_real_learner_id_is_not_accepted(self):
        self.assertIsNone(self.as_learner('LRN-204816').get('/api/current/').data['learner'])
        self.assertIsNone(self.as_learner('DEMO-NOPE').get('/api/current/').data['learner'])

    def test_clear_removes_demo_learners_only(self):
        from .models import Learner

        c = self.as_learner(self.signin('Sarah Lim').data['learnerId'])
        c.post('/api/sessions/', {'consent': True, 'integrity': True}, format='json')
        self.assertEqual(APIClient().post('/api/dev/demo-learners/clear/').data, {'deleted': 1})
        self.assertEqual(Learner.objects.count(), 1)  # the pre-loaded test learner stays
        self.assertEqual(Session.objects.count(), 0)
