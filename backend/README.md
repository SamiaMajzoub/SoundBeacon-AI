# SoundBeacon Backend

FastAPI backend scaffold with `/health`, Supabase-backed email/password authentication, and a user-scoped history read in `/api/v1/auth/me`. Audio upload, prediction creation/inference, and live processing are planned but not implemented yet.

See [BACKEND_PLAN.md](BACKEND_PLAN.md) for the overall API design and [REQUIREMENTS_AND_DATABASE.md](REQUIREMENTS_AND_DATABASE.md) for requirements and data design.

## 1. Create and configure Supabase

1. Create a Supabase project for SoundBeacon.
2. In the project's **SQL Editor**, run [`db/migrations/0001_initial_predictions.sql`](db/migrations/0001_initial_predictions.sql) once.
3. Confirm `public.profiles` and `public.predictions` exist, RLS is enabled, the auth-user profile trigger exists, and the private `soundbeacon-audio` bucket exists.
4. In Supabase Auth settings, decide whether email confirmation is required. If enabled, configure the frontend confirmation redirect URL.

Supabase Auth stores email/password credentials. `public.profiles` stores the display name linked to the Auth user ID. The backend does not store passwords. The migration is Supabase-specific and cannot run on plain local PostgreSQL.

Supabase documents [Python signup](https://supabase.com/docs/reference/python/auth-signup), [password login](https://supabase.com/docs/reference/python/auth-signinwithpassword), and [safe key use](https://supabase.com/docs/guides/database/secure-data).

## 2. Configure backend environment

Copy `.env.example` to `.env` and set:

```text
SUPABASE_URL=<project URL>
SUPABASE_PUBLISHABLE_KEY=<project publishable key>
```

The Auth routes use the publishable key to call Supabase Auth over HTTPS. They do not need a raw PostgreSQL connection string. `SUPABASE_SECRET_KEY` is optional and reserved for later privileged server-side operations such as Storage administration; never put it in frontend code. Keep `.env` out of Git; only commit the blank `.env.example` template.

## 3. Run the backend locally

Use Python 3.11 or newer. From this `backend` directory in PowerShell:

```powershell
py -3.14 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` to try the endpoints, or `http://127.0.0.1:8000/health` to check the process. Auth calls return `503` until valid Supabase settings are present; `/health` works without them.

## 4. Authentication API

### Register

`POST /api/v1/auth/register`

```json
{
  "name": "Samia",
  "email": "samia@example.com",
  "password": "choose-a-strong-password"
}
```

Supabase creates the Auth user and the database trigger creates the linked profile. If email confirmation is enabled, the endpoint returns `202 Accepted` with `email_confirmation_required: true` and no token. If confirmation is disabled, it can return `201 Created` with access and refresh tokens.

### Login

`POST /api/v1/auth/login`

```json
{
  "email": "samia@example.com",
  "password": "choose-a-strong-password"
}
```

On success, the response contains the user ID, name, email, access token, refresh token, and expiry. It never contains the password.

### Current user

`GET /api/v1/auth/me?limit=20&offset=0`

Send the access token in `Authorization: Bearer <access_token>`. FastAPI validates it with Supabase Auth, then returns that user and their newest prediction records. The query uses the verified user ID and the database RLS policy; callers cannot request another user's history. `limit` defaults to 20 and is capped at 100; use `offset` for the next page.

Each history item includes the prediction result and audio metadata/storage path when a recording was saved. The response does not include raw audio bytes. If the account has no saved predictions yet, `history` is an empty array. Prediction and recording creation are not implemented yet, so new records will appear after that write flow is added.

Example response:

```json
{
  "user": {
    "id": "00000000-0000-0000-0000-000000000000",
    "name": "Samia",
    "email": "samia@example.com"
  },
  "history": [
    {
      "id": "00000000-0000-0000-0000-000000000001",
      "created_at": "2026-12-06T10:30:00Z",
      "client_recorded_at": null,
      "label": "dog_bark",
      "confidence": 0.94,
      "detected": true,
      "should_alert": true,
      "model_version": "soundbeacon-v1",
      "confidence_threshold": 0.8,
      "audio_storage_path": "00000000-0000-0000-0000-000000000000/recording.wav",
      "audio_duration_seconds": 4.2,
      "audio_mime_type": "audio/wav",
      "audio_size_bytes": 134400
    }
  ],
  "limit": 20,
  "offset": 0,
  "has_more": false
}
```

## 5. Next implementation steps

1. Add protected audio-upload and prediction routes.
2. Integrate the model artifact after the ML team hands off its input/output contract.
3. Save predictions and stored-audio paths, then add user-scoped history and deletion.
4. Add live-session queueing only after the single-clip flow works.

The `backend/requirements.txt` file contains the current FastAPI and Auth dependencies. Model/audio and live-queue dependencies are separated in `requirements/` and should be installed when those features are implemented.
