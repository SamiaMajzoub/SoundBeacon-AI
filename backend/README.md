# SoundBeacon Backend

FastAPI backend with `/health`, Supabase email/password authentication, and a user-scoped history read in `/api/v1/auth/me`. Run YAMNet inference from the command line or through `POST /predict`.

See [BACKEND_PLAN.md](BACKEND_PLAN.md) for the overall API design and [REQUIREMENTS_AND_DATABASE.md](REQUIREMENTS_AND_DATABASE.md) for requirements and data design.

## 1. Create and configure Supabase

1. Create a Supabase project for SoundBeacon.
2. In the project's **SQL Editor**, apply the pending migrations in order:
   - [`0001_initial_predictions.sql`](db/migrations/0001_initial_predictions.sql)
   - [`0002_prediction_write_permissions.sql`](db/migrations/0002_prediction_write_permissions.sql)
   - [`0003_prediction_feedback.sql`](db/migrations/0003_prediction_feedback.sql)
3. Confirm `public.profiles` and `public.predictions` exist, RLS is enabled, the auth-user profile trigger exists, and the private `soundbeacon-audio` bucket exists.
4. In Supabase Auth settings, decide whether email confirmation is required. If enabled, configure the frontend confirmation redirect URL.

Supabase Auth stores email/password credentials. `public.profiles` stores the display name linked to the Auth user ID. The backend does not store passwords. The migration is Supabase-specific and cannot run on plain local PostgreSQL.

Supabase documents [Python signup](https://supabase.com/docs/reference/python/auth-signup), [password login](https://supabase.com/docs/reference/python/auth-signinwithpassword), and [safe key use](https://supabase.com/docs/guides/database/secure-data).

## 2. Configure backend environment

Copy `.env.example` to `.env` and set:

```text
SUPABASE_URL=<project URL>
SUPABASE_PUBLISHABLE_KEY=<project publishable key>
SUPABASE_SECRET_KEY=<project server secret key>
```

The Auth routes use the publishable key for Supabase Auth over HTTPS. `POST /predict` also needs the project's server secret key (`sb_secret_...`, or a legacy `service_role` key) for prediction and audio writes. Find it under **Settings → API Keys** in the Supabase Dashboard. Keep the key in the backend `.env` and restart the API after changing it. The default `SUPABASE_AUDIO_BUCKET` is the private `soundbeacon-audio` bucket created by `0001`.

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

Each history item includes the prediction result, saved recording metadata, and the `is_correct` and `correct_label` feedback fields. Both feedback fields are `null` before feedback is submitted. A successful `POST /predict` creates a record for the signed-in user and includes its ID in the response. If the account has no saved predictions, `history` is an empty array.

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
      "audio_size_bytes": 134400,
      "is_correct": null,
      "correct_label": null
    }
  ],
  "limit": 20,
  "offset": 0,
  "has_more": false
}
```

### Prediction feedback

`POST /api/v1/predictions/{prediction_id}/feedback` uses the same Bearer access token as `POST /predict`. Send a JSON boolean for `is_correct` and one of the model's seven labels or `null` for `correct_label`.

```json
{
  "is_correct": false,
  "correct_label": "siren"
}
```

The API returns `200` with `prediction_id` and both saved feedback fields. Feedback replaces the previous feedback on that prediction. Missing predictions and predictions owned by another user both return `404`. Invalid labels return `422`.

## 5. Run a local prediction

From the backend directory, with the virtual environment active, install the model dependencies and prepare the official YAMNet v1 SavedModel. The SHA-256 below comes from the reviewed preprocessing notebook.

```powershell
python -m pip install -r requirements/model.txt

$cache = ".model-cache"
$archive = "$cache/yamnet-v1.tar.gz"
$extractor = "$cache/yamnet-v1"
New-Item -ItemType Directory -Force -Path $cache | Out-Null
Invoke-WebRequest -Uri "https://tfhub.dev/google/yamnet/1?tf-hub-format=compressed" -OutFile $archive -ErrorAction Stop
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne "b80da2a1a56926fb0767205051a200dd7b3beaf3ea1ea126c42a53943996e5e0") {
    throw "YAMNet archive checksum mismatch."
}
New-Item -ItemType Directory -Force -Path $extractor | Out-Null
tar.exe -xzf $archive -C $extractor
```

Run a prediction from the same directory:

```powershell
python -m app.services.yamnet_predictor "..\selected\siren\40717-8-0-6.wav"
```

The command prints the winning label, its score, the model version, and scores for all seven classes. It reads the trained classifier and ordered labels from the repository's `models/yamnet` directory. Use `--extractor-dir <path>` if you already have the official YAMNet v1 SavedModel elsewhere. No server or Supabase connection is needed for this command.

For the example clip, the training notebook recorded `fire_alarm` with a score of approximately `0.467278`. The dataset label is `siren`. Use the original score and predicted label as references when checking that the local pipeline reproduces the notebook.

The local service uses the training setup for mono 16 kHz audio, three-second windows, and mean class scores across the clip. Short clips are padded at the end. The local default duration limit is 30 seconds. SoundFile handles formats such as WAV and FLAC. The `imageio-ffmpeg` package installs a fallback decoder for device formats such as M4A and WebM on supported platforms.

## 6. Predict through HTTP

Install the model dependencies and prepare the extractor as shown above. From the backend directory, start the API.

```powershell
python -m uvicorn app.main:app --reload
```

The app loads and warms up one YAMNet predictor per worker. `GET /health` reports that the API process is responding. `GET /ready` returns `200` after the model loads successfully and `503` if model initialization fails.

Configure Supabase using section 2. In [local Swagger](http://127.0.0.1:8000/docs), sign in with `POST /api/v1/auth/login`, then click **Authorize** and paste the returned `access_token`. Choose `POST /predict` and upload one file using the `audio` field.

The request uses `multipart/form-data` and `Authorization: Bearer <access_token>`. In PowerShell, set `$accessToken` in your session to the token returned by login and run the following command.

```powershell
curl.exe -H "Authorization: Bearer $accessToken" -F "audio=@../selected/siren/40717-8-0-6.wav" http://127.0.0.1:8000/predict
```

```json
{
  "prediction_id": "8d9de7ef-6a3a-49e4-a088-8f523f8a2a10",
  "label": "fire_alarm",
  "confidence": 0.46727776527404785,
  "model_version": "yamnet-cost-sensitive-v1"
}
```

`confidence` is the winning model score after averaging class scores across the clip's windows.

The API stores the original audio in the private bucket under `<user_id>/<prediction_id>.<extension>` and inserts the linked result into `public.predictions`. The user ID comes from the verified access token. The result appears in that user's `GET /api/v1/auth/me` history with the storage path, size, duration, and recording content type. The current `detected` field indicates that the winning class is a target class. No alert threshold is applied in this flow.

Upload the original recording in the same `audio` field. Common inputs include M4A (AAC or ALAC), raw AAC, MP3, WAV, FLAC, Ogg (Vorbis or Opus), and WebM (Opus). The decoder reads the content to identify the format. Verify the app's exact codec with a real recording from each target platform.

The defaults are 10 MiB for the full multipart body and 30 seconds for the decoded clip. To change them, set `MAX_UPLOAD_BYTES` and `MAX_CLIP_DURATION_SECONDS` in the backend environment and restart the API. Use `YAMNET_EXTRACTOR_DIR` to point to a different local copy of the YAMNet v1 SavedModel.

| HTTP status | Meaning |
|---|---|
| 400 | Malformed multipart request or extra parts |
| 401 | Missing, invalid, or expired access token |
| 413 | Request exceeds the upload limit |
| 415 | The audio format or encoding is unsupported |
| 422 | Missing field, empty/invalid audio, or audio outside the duration limit |
| 503 | Authentication, prediction, or storage unavailable, or a prediction is already running on the worker |

## 7. Next implementation steps

1. Verify the app's recording format and confirm the `audio` field with the app developer.
2. Add playback and manual deletion for saved recordings.
3. Add live-session queueing after the single-clip flow works with the app.

The `backend/requirements.txt` file contains the current FastAPI and Auth dependencies. Model/audio and live-queue dependencies are separated in `requirements/` and should be installed when those features are implemented.
