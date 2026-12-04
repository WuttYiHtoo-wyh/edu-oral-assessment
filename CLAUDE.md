# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AI Online Assessor for eduCLaaS: a summative, spoken (oral) assessment where an AI assessor asks module questions aloud, the learner answers by voice, and answers are marked against a rubric. **`plan.md` is the source of truth** for product decisions (logged as D1, D2, …), screen designs (§5), follow-up rules (§6.1), rubric (§7) and phases (§14). Check it before changing behaviour, and record new decisions there.

Working rules agreed with the user:
- Suggest options with a recommendation before building ("suggest me first"), and ask clarification questions **one at a time**, in plain language.
- Learner experience comes before admin features.
- Get the user's approval before starting each new phase or step.

## Status

- Phase 1 (React prototype, dark "exam studio" design) is approved.
- Phase 2 Steps 1–2 are done: Django backend (sessions, random draw, rules enforced on the server) and real answer recording with upload.
- Step 3 (OpenAI transcription and cached TTS, D25) is built; it needs `OPENAI_API_KEY` in `backend/.env` (copy `.env.example`; never commit `.env`). Without a key, everything falls back to mock transcripts and the browser voice. Known gaps are listed in plan.md §15a (the interrupted-recording gap is fixed, D24).
- Phase 3 Step 1 (AI follow-up decisions, D26) and Step 2 (Educator area with the question bank, D28–D30) are done. Phase 4 Step 1 (AI double marking, D27) is done. Next in the Educator area: dashboard and review screens (Phase 6). In mock mode (no key) marking uses the sample marks.

## Commands

Backend (`backend/`, Windows venv):
```
.venv\Scripts\python manage.py runserver 127.0.0.1:8000
.venv\Scripts\python manage.py test assessments                       # all tests
.venv\Scripts\python manage.py test assessments.tests.AssessmentFlowTests.test_full_run_marks_and_blocks_second_attempt   # one test
.venv\Scripts\python manage.py seed_demo                              # (re)load sample data, idempotent
.venv\Scripts\python manage.py makemigrations assessments && .venv\Scripts\python manage.py migrate
```

Frontend (`frontend/`): `npm run dev` (http://localhost:5173, proxies `/api` and `/media` to Django on :8000), `npm run build` (type-check + build), `npm run lint` (oxlint). There are no frontend tests yet.

Both servers must run together for the app to work.

## Backend architecture (`backend/assessments/`)

- `models.py`: content (`Criterion`, `GradeBand`, `Assessment` with timing settings, `Question` with must-have points and a follow-up prompt), activity (`Learner`, `Session` = the single attempt, `SessionQuestion` = drawn question + order + follow-up decision log, `Answer`), and output (`Result`, `QuestionMark`). Product rules are DB constraints: one session per learner and assessment, one answer per (question, main/follow-up).
- `services.py`: all flow logic. `start_or_resume` (draws questions with distinct topics), `current_position` (the next expected answer), `submit_answer` (enforces order and single recording, then returns the next step; idempotent on the browser's `client_id`, so a retried upload returns the saved answer instead of 409), `mark_session`, and `recording_started` (called on Start answer: records the start time; a second call for the same answer marks it interrupted and returns the wall-clock time left, at least `MIN_RESUME_SECONDS`). `transcribe` uses OpenAI when enabled (status `ok`/`failed`/`none`/`mock`; failures keep the recording, admin action "Retry transcription"); `decide_follow_up` calls `ai.decide_follow_up` (point-by-point must-have check, structured JSON; any failure or unusable transcript means no follow-up; audit in `SessionQuestion.follow_up_detail`); `mark_session` claims a per-session lock (`marking_started_at`, so a duplicate request waits instead of paying twice), then calls `marking.py` (two parallel runs per answer, a third on disagreement, evidence quotes checked against the transcript, follow-up can only add credit, review flags) and writes `Result` and `QuestionMark` in one transaction. `FlowError` turns rule violations into 4xx responses.
- `views.py` / `urls.py`: plain `@api_view` functions returning camelCase JSON. No auth. With demo guest sign-in on (`ASSESSMENT_DEMO_SIGNIN`, default on when DEBUG, off in tests, D31), `_demo_learner_and_assessment(request)` picks the demo learner from the `X-Demo-Learner` header (`POST demo/signin/` creates one; learner `None` = not signed in); otherwise the single pre-loaded learner is used (D15); `REST_FRAMEWORK` auth classes are empty so POSTs don't need CSRF. `dev/reset/` only works when DEBUG is on.
- `ai.py`: the only place the OpenAI client is used (`ai_enabled()` = `AI_MODE` is openai and a key is set). `transcribe_audio`, `get_or_create_speech` (cached `SpeechClip` keyed by a hash of model, voice, instructions and text), and an `AIUsage` row per call. `script.py` holds the assessor's fixed lines, served in `GET /api/current/` as `script` so spoken and cached text match; `POST /api/practice/transcribe/` transcribes the practice answer in memory (never saved or marked). `GET /api/speech/?text=` only voices script lines, questions and follow-up prompts. Commands: `generate_speech` (pre-generate voice), `ai_usage_report`, `evaluate_marking` (marks the calibration answers; about 4 min and 64 requests), `evaluate_follow_ups` (runs the calibration answers in `calibration.py`, generated from `docs/test-answers.md`, through the real model; costs a few cents). Tests patch `assessments.ai._client` (`FakeOpenAI` answers by schema name) and force `ASSESSMENT_AI_MODE='mock'` elsewhere, so they never call OpenAI; marking tests set `ASSESSMENT_MARKING_PARALLEL=False` because in-memory SQLite is per connection.
- `educator.py` / `educator_views.py`: the educator API under `/api/educator/` (assessment draw rules, questions CRUD, `try/`, `import/` with preview or commit, `import/template/`). **No login yet: `educator_only` returns 404 unless DEBUG** (D29). `services.draw_questions` follows the draw rules (`Assessment.easy_count/medium_count/hard_count/distinct_topics`); `bank_problems` blocks the draw, `bank_warnings` advises.
- `demo_content.py`: sample question bank plus mock transcripts and marks keyed by question code; `seed_demo` loads it.
- Recordings: `Answer.audio` is saved under `media/answers/session_<id>/q<n>_<main|followup>.<ext>`; a `post_delete` signal deletes the file. Uploads are limited by `ASSESSMENT_MAX_AUDIO_BYTES` (25 MB) to `audio/*` or `video/webm`. The admin answer inline has an audio player.

## Frontend architecture (`frontend/src/`)

React 19 + TypeScript (Vite), Tailwind CSS v4 (`@tailwindcss/vite`, no tailwind.config), Motion (`motion/react`). No router: `App.tsx` loads `GET /api/current/` into `AppDataContext` (`lib/appData.tsx`); with demo sign-in and no learner it shows `DemoSigninScreen` (the id is kept by `lib/demoLearner.ts` and sent by `request()`). It then switches `screen` across access → welcome → device → meet → room → marking → results. Sign-in offers resume or view-results based on the session status.

- `lib/api.ts`: typed client and response types for every endpoint.
- `screens/AssessmentRoom.tsx`: `AssessmentRoom` starts or resumes the session; `Room` runs the state machine `speaking → thinking → recording → transcribing (POST answer) → considering (apply the server's next step) → follow-up | next | closing`. Async steps run in effects keyed on `phase` with cancellation, so they are StrictMode-safe. `ControlBar` is remounted per phase (React `key`) to restart its countdown. Conversation history is rebuilt from the server on resume.
- Recording pipeline: `lib/recorder.ts` (`useRecorder`, MediaRecorder on the shared mic stream, picks webm/ogg/mp4) → on submit the recording is saved to IndexedDB (`lib/pendingStore.ts`) with a `clientId` → uploaded as multipart with retries (`uploadWithRetry`, waits for `online`) → removed from IndexedDB once the server confirms. On load, `AssessmentRoom` uploads any recording left in IndexedDB that matches the server's position and deletes stale ones. Without microphone access, answers are sent without audio (prototype mode banner).
- `MarkingScreen` calls `POST complete` while animating; the last stage waits for the real result.
- Design (D21): `PageShell tone="dark"` on every screen; `ToneContext` makes `Card`, `Checkbox` and `Eyebrow` adapt; buttons on dark pages use the `gold`, `light`, `onDark` and `ghostDark` variants. Theme colours live only in the `@theme` block in `index.css` (navy `#193E6B`, gold `#B3A125`; use `gold-700` for gold text on light backgrounds). The `@media print` block turns results into a light PDF.
- `lib/speech.ts`: `speak()` plays `/api/speech/` audio when `CurrentData.voice` is `openai` (captions follow playback position), falling back to browser `speechSynthesis`; `prefetchSpeech` warms the cache.
- `components/AssessorOrb.tsx` (canvas blob, reads props through a ref), `SpokenText.tsx` + `speak(text, onWord)` (word-by-word captions), `RecordButton.tsx` (morphing button with a timer ring).
- `lib/mic.tsx`: the microphone is requested once on the device check and shared; `useLevel` simulates levels without a microphone.
- `educator/` (opened at `/educator`, chosen in `main.tsx`): light-style Educator area (D28). `EducatorApp` shell, `QuestionBank` (list, filters, bank health), `QuestionEditor` (side panel and the "Try it" check), `ImportDialog`, `DrawRules`, `api.ts`.
- `components/PrototypePanel.tsx`: review-only tool, button labelled "Test tools" (jump to a screen, simulate errors, reset the attempt, mute the voice). Remove it before production.
