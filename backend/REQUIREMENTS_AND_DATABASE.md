# Backend Requirements and Database Design

This document organizes the backend's product requirements, Python dependency groups, and initial database design. Supabase Auth manages account credentials; FastAPI exposes the app's register/login routes. The SQL migration creates the app-facing profile table and prediction table. The migration has not been applied to a Supabase project yet.

## 1. Scope and current assumptions

- FastAPI is the Python API framework.
- Supabase Auth owns email/password credentials, password hashing, and user tokens. FastAPI proxies register/login requests through the Supabase Python client.
- `public.profiles` stores the display name linked to `auth.users`; it does not duplicate email or store passwords.
- Supabase PostgreSQL stores structured records and prediction history.
- Private Supabase Storage stores audio files that should be available later in user history.
- The training repository currently describes two candidates: a frozen YAMNet feature extractor with a classifier head, and a scratch CNN using normalized log-Mel spectrograms. Select the deployed candidate after evaluation; no model artifact is currently in the repository.
- The first implementation milestone should analyze one uploaded clip synchronously. Live microphone monitoring, queues, and event aggregation are a later extension.
- Tested/used audio and its result should remain available for manual review and deletion; automatic expiration is not planned for now. The team still needs to confirm whether every user submission is retained or only selected test cases.

## 2. Functional requirements

| ID | Requirement | Initial phase |
|---|---|---|
| FR-01 | Register with name, email, and password through FastAPI and Supabase Auth. | Auth |
| FR-02 | Log in with email and password and return Supabase access/refresh tokens. | Auth |
| FR-03 | Verify access tokens on protected routes and derive the user ID from Supabase Auth. | Auth |
| FR-04 | Receive a valid audio upload from an authenticated user. | Single clip |
| FR-05 | Validate file format, byte size, duration, and readability; return a clear client error for invalid audio. | Single clip |
| FR-06 | Prepare audio in the exact format expected by the deployed model. The current YAMNet path expects mono 16 kHz audio. | Single clip |
| FR-07 | Run inference and return the predicted label, confidence, detection decision, and model version. | Single clip |
| FR-08 | Treat a valid clip with no confident target sound as a successful prediction, not as an API error. | Single clip |
| FR-09 | Store prediction metadata in PostgreSQL and the corresponding audio object in private storage when retention is enabled. | Single clip |
| FR-10 | Let an authenticated user list and retrieve only their own prediction history and associated audio. | Single clip |
| FR-11 | Let an authorized user manually delete a prediction and its stored audio; do not automatically expire records initially. | Single clip |
| FR-12 | For live mode, accept session-bound chunks with sequence numbers and return a job ID without waiting for inference. | Later/live |
| FR-13 | Process live chunks in session order, track job status, and safely handle retries and duplicate chunk uploads. | Later/live |
| FR-14 | For live mode, combine chunk-level scores into stable detection events and suppress repeated alerts according to validated rules. | Later/live |

## 3. Non-functional requirements

- **Authentication and ownership:** validate Supabase access tokens and derive `user_id` from verified claims. Do not trust a user ID supplied only in a request body.
- **Private audio:** store audio in a private bucket. Return an authorized response or short-lived signed URL; do not make user recordings public.
- **Secrets:** database passwords, service-role keys, and signing secrets belong in deployment environment configuration, never frontend code or committed files.
- **Consistent preprocessing:** API audio preparation must match the preprocessing used for model training and evaluation.
- **Configurable limits:** configure maximum upload bytes, audio duration, and live chunk size. Set numeric values after confirming frontend encoding and measuring the actual model path.
- **Traceability:** store model version and effective decision threshold with each prediction.
- **Predictable errors:** use a stable error structure and status codes; do not return stack traces or internal paths to clients.
- **Data retention:** no automatic deletion initially. Manual deletion must remove both the database record and associated private audio object.
- **Performance:** measure upload, preprocessing, inference, and database/storage time separately before setting a response-time target.
- **Live reliability:** if live mode is implemented, preserve per-session order, make retries idempotent, and define queue overflow and missing-chunk behavior.

## 4. Python dependency groups

`requirements.txt` installs FastAPI, settings support, and Supabase Auth dependencies. Optional dependency files add audio/model/live packages only when those features are implemented.

| File | Dependency group | Install when |
|---|---|---|
| `requirements.txt` | Core API and Auth dependencies | Running health, register, and login routes |
| `requirements/base.txt` | FastAPI, Uvicorn, and environment settings | Core runtime |
| `requirements/auth.txt` | Supabase Python client and email validation | Supabase-backed register/login |
| `requirements/audio.txt` | Multipart upload and audio reading/preprocessing (`python-multipart`, SoundFile, Librosa, NumPy) | Implementing audio uploads and preparation |
| `requirements/model.txt` | TensorFlow/Keras and audio dependencies, plus TensorFlow Hub for a Hub-loaded YAMNet | Integrating the selected trained artifact; final versions depend on artifact format |
| `requirements/database.txt` | SQLAlchemy, psycopg, Alembic | Only if a future feature needs a direct Postgres connection; Auth uses Supabase APIs |
| `requirements/supabase.txt` | Supabase Python client | Supabase Auth, Data API, or Storage integration |
| `requirements/live.txt` | Redis and RQ | Implementing asynchronous live-audio jobs |

Examples, run from the `backend` directory:

```powershell
# Current API scaffold
python -m pip install -r requirements.txt

# Add database support
python -m pip install -r requirements/database.txt

# Add model and audio dependencies
python -m pip install -r requirements/model.txt

# Add live queue support later
python -m pip install -r requirements/live.txt
```

These files name dependency groups but do not pin versions yet. Pin compatible versions when the team confirms its Python/runtime target and model artifact, then record the resolved environment for reproducibility.

## 5. Database architecture

### Responsibilities by service

| Component | Stores/handles | Does not store/handle |
|---|---|---|
| Supabase Auth | User accounts and identity; issues access tokens | Audio predictions |
| FastAPI | Authenticates requests, runs inference, applies access rules, coordinates persistence | Long-term binary audio storage |
| Supabase PostgreSQL | Users' prediction metadata, history, live session/event/job metadata | Large audio file bytes |
| Supabase Storage | Private audio files and chunks | Relational prediction queries |
| Redis/RQ (later) | Temporary queue execution and worker coordination | Long-term user history of record |

### Conceptual entities

#### Supabase Auth `auth.users` and public `profiles`

Supabase Auth stores the email and password credential data and issues tokens. The migration creates `public.profiles` with the same user UUID and display `name`; an `auth.users` trigger creates a profile after registration. Do not add a password column to `profiles`, and do not duplicate the Auth email unless a separate product requirement needs it.

#### `predictions` — required for the single-clip milestone

One row represents one successfully analyzed uploaded clip, including a valid clip where no target sound was detected.

Suggested fields:

- `id`: UUID primary key.
- `user_id`: owner UUID from verified Supabase identity.
- `created_at`: server-side creation timestamp.
- `client_recorded_at`: optional timestamp supplied by the app.
- `label`: predicted class; nullable when no target class is selected.
- `confidence`: model score in the range 0–1.
- `detected`: whether a target passed the configured decision rule.
- `should_alert`: whether the backend recommends an alert.
- `model_version`: deployed model artifact identifier.
- `confidence_threshold`: effective decision threshold used.
- `audio_storage_path`: private Supabase Storage path, if the audio is retained.
- `audio_duration_seconds`, `audio_mime_type`, `audio_size_bytes`: audio metadata.
- `processing_status`: for example, `completed` or `failed` if failed cases are intentionally persisted.

#### `monitoring_sessions` — optional for live mode

One row represents a continuous monitoring session. Suggested fields: `id`, `user_id`, `started_at`, `ended_at`, `status`, and client/device metadata only if needed.

#### `audio_chunks` or chunk-level `predictions` — optional for live mode

One row represents a submitted chunk. It should include `session_id`, `sequence_number`, `captured_at`, private storage path, byte size/duration, job status, and inference output. Enforce uniqueness for `(session_id, sequence_number)` or a stable client chunk ID to make retries safe.

#### `detection_events` — optional for live mode

One row represents a sound occurrence formed from one or more chunk predictions. Suggested fields: `id`, `session_id`, `user_id`, `label`, `started_at`, `ended_at`, `max_confidence`, `event_status`, and whether/when an alert was issued.

#### `processing_jobs` — optional for asynchronous processing

Stores the API-visible job ID, associated session/chunk, status (`queued`, `processing`, `completed`, `failed`), timestamps, and a safe error code. Redis/RQ performs the queue work; PostgreSQL keeps durable job state visible to the app.

### Relationships

```text
Supabase Auth user
  └── predictions (one user to many predictions)
  └── monitoring_sessions (one user to many sessions; live mode)
        └── audio_chunks / chunk predictions (one session to many chunks)
        └── detection_events (one session to many detected events)
              └── processing_jobs (jobs associated with submitted chunks)
```

For the first milestone, implement only `predictions`. The initial SQL draft creates this table, its user-history index and read policy, plus a private audio bucket with an owner-scoped read policy. Add session, chunk, event, and job tables only when live mode is approved.

### Audio file storage

- Store binary audio in a private Supabase Storage bucket, not in a PostgreSQL `BYTEA` column.
- Use a non-public object path scoped by user and record, such as `<user_id>/<prediction_id>/original.<ext>`.
- Store the object path and file metadata in PostgreSQL.
- Generate authorized or short-lived signed access for playback.
- Manual deletion must remove the storage object and database row together. Define retry/cleanup behavior in case one deletion succeeds and the other fails.

### Access control and indexes

- Every prediction/history query must include the verified `user_id` scope.
- If clients access the database or storage directly, configure and verify Supabase Row Level Security policies. If all access goes through FastAPI, keep privileged credentials server-side and enforce ownership checks in each API service.
- Consider indexes on `(user_id, created_at DESC)` for history and `(session_id, sequence_number)` for ordered live chunks.
- Decide one schema migration owner before creating tables: Supabase SQL migrations or Alembic. Do not maintain two competing schema sources.

## 6. Single-clip data lifecycle

1. The app calls FastAPI's `/api/v1/auth/register` or `/api/v1/auth/login`; FastAPI delegates to Supabase Auth and returns the Auth session tokens.
2. The app uploads a clip to FastAPI with the access token.
3. FastAPI verifies the token with Supabase Auth and validates the audio.
4. FastAPI prepares the audio and runs model inference.
5. If retention is enabled, FastAPI writes the audio to private Storage and the result/metadata to PostgreSQL.
6. FastAPI returns the prediction response and record ID.
7. Later, the app requests history; FastAPI returns only records owned by that user and provides authorized audio access.
8. On manual deletion, the record and audio object are both removed or safely marked for cleanup.

## 7. Decisions to confirm before database implementation

1. Does “retain tested cases” mean every submitted clip, or only clips explicitly selected for retention?
2. Should failed/invalid requests be stored, or only valid completed predictions?
3. Will every retained prediction store its audio, or can the user keep a result without the original file?
4. Will only FastAPI access PostgreSQL/Storage, or will the frontend also access Supabase directly?
5. Should this SQL file be adopted as the migration source of truth, or should the project use Supabase CLI migrations/Alembic instead?
6. Is prediction history single-clip-only initially, with live session/event tables deferred?
7. What per-user storage quota or warning behavior is needed if audio is retained indefinitely?

## 8. Suggested implementation order

1. Select the model candidate and obtain its artifact, class order, preprocessing, output contract, and frontend audio format; also confirm retention.
2. Review and approve the initial `predictions` table, Storage bucket, and access policies in `db/migrations/0001_initial_predictions.sql`.
3. Choose and document the schema migration method.
4. Add database connection configuration and a safe startup/readiness check.
5. Implement persistence for a successful single-clip inference.
6. Add user-scoped history, audio retrieval, and manual deletion.
7. Only after single-clip behavior is stable, design session/chunk/event/job persistence for live mode.
