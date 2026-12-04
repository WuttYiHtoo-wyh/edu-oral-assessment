# Backend: Django API (Phase 2)

Django 5.2 + Django REST Framework. SQLite for local development; PostgreSQL when deployed.

## First-time setup (Windows, from `D:\MicDrop\backend`)

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo          # sample learner, assessment, rubric, 8 questions
.venv\Scripts\python manage.py createsuperuser    # your Django admin login
```

## Run

```
.venv\Scripts\python manage.py runserver 127.0.0.1:8000
```

- API: http://127.0.0.1:8000/api/current/
- Admin: http://127.0.0.1:8000/admin/ (question bank, rubric, grade bands, sessions, results)
- Run the frontend (`frontend/`, `npm run dev`) at the same time. Vite forwards `/api` to this server.

## Tests

```
.venv\Scripts\python manage.py test assessments
```

## Testing the flow again

Each learner gets one attempt. To start over, either use **Prototype → Reset attempt** in the app (development only), or in the admin open **Sessions**, select the session and choose **Reset attempt**.


## OpenAI (transcription and assessor voice)

1. Copy `.env.example` to `.env` in this folder and set `OPENAI_API_KEY`. `.env` is ignored by git.
2. Restart the server. `GET /api/current/` now reports `"voice": "openai"`.
3. Optional: pre-generate all assessor voice lines so they play instantly:
   `.venv\Scripts\python manage.py generate_speech`
4. See usage and estimated cost: `.venv\Scripts\python manage.py ai_usage_report`

Without a key (or with `AI_MODE=mock`) the app uses sample transcripts and the browser voice.
Failed transcriptions keep the recording; retry them in the admin (Answers → "Retry transcription with OpenAI").
