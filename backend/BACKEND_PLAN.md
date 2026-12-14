# SoundBeacon Backend Plan

## 1. Purpose and scope

The backend receives audio from the application, validates and prepares it, runs the trained sound recognition model, and returns predictions. It also supports authenticated prediction history.

The backend performs **inference only**. Model training is a separate workflow. This document is a planning baseline: items marked **Decision needed** are not final implementation decisions.

See [REQUIREMENTS_AND_DATABASE.md](REQUIREMENTS_AND_DATABASE.md) for the organized functional requirements, dependency groups, and conceptual database design.

### Main responsibilities

- Accept audio uploads from an authenticated user.
- Validate audio type, size, duration, and readability.
- Prepare audio in the format required by the deployed model. The current dataset guidance prepares mono, 16 kHz, float32 audio for YAMNet.
- Run the model and translate its outputs into a stable API response.
- Save prediction metadata in Supabase PostgreSQL and, when the product needs playback/history, save the audio file in Supabase Storage.
- Return a user's previous predictions and associated audio through authenticated endpoints.
- For live monitoring, accept small sequential chunks and process them in order using an asynchronous job/queue design.

## 2. Proposed Python stack

| Technology | Use | Status |
|---|---|---|
| Python | Backend language | Planned |
| FastAPI | HTTP API, routing, request handling, OpenAPI docs | Planned |
| Uvicorn | ASGI server for local development and deployment | Planned |
| Pydantic | Validate request metadata and define response schemas | Planned |
| `python-multipart` | Receive uploaded audio with `multipart/form-data` | Needed for upload endpoint |
| SoundFile + FFmpeg | Decode device recordings, including M4A and WebM, into samples for the same preprocessing pipeline | Used by `POST /predict` |
| Librosa | Resampling and audio transforms if needed | Candidate; avoid duplicate or inconsistent preprocessing |
| NumPy | Waveform arrays and model input handling | Likely |
| TensorFlow/Keras | Load and run the selected trained candidate; the exact artifact and loader are pending model handoff | Planned |
| Supabase Auth | Own email/password credentials, registration/login, and access/refresh tokens | Used by FastAPI Auth routes |
| Supabase PostgreSQL | Prediction records, job metadata, and user-linked history | Planned |
| SQLAlchemy + psycopg | Python database access and migrations integration | Candidate |
| Supabase Storage | Store audio objects that users can retrieve later | Planned if audio playback/history is required |
| Redis + a worker library (e.g. RQ or Celery) | Queue live-audio processing outside the HTTP request | Candidate for live mode; not needed for synchronous single-clip MVP |

Keep the model's preprocessing in one shared implementation or package. API inference preprocessing must match training/evaluation preprocessing.

## 3. Model integration handoff

The repository currently describes two training candidates: a frozen YAMNet feature extractor with a seven-class classifier head, and a scratch CNN using normalized log-Mel spectrograms. The backend must load whichever artifact the team selects after evaluation. The repository currently has no deployed model artifact, so model inference is not ready to implement from this plan alone.

See the repository's [training overview](../README.md) and [preprocessing changelog](../PREPROCESSING_CHANGELOG.md) for the candidate pipelines. These describe training data/features, but the selected inference artifact and its complete runtime contract still need to be handed off by the model owner.

### Inference flow

```text
Uploaded audio
  → decode and validate
  → convert to the selected model's required waveform/features
  → apply the model's windowing rule
  → run the selected saved model
  → map output scores to the documented class order
  → apply validation-selected threshold(s)
  → return label, confidence, detection decision, and model version
```

The YAMNet candidate expects mono 16 kHz float32 waveform input and produces 1,024-dimensional embeddings before the custom classifier head. The scratch CNN expects the normalized log-Mel input produced by the training pipeline. The backend must use the exact saved preprocessing parameters for the selected candidate; it must not guess or silently recreate them.

### Required handoff from model training

Before implementing `inference.py`, the model owner should provide:

1. The selected candidate and a named/versioned model artifact, including every component required for inference (for example, both YAMNet and its classifier head if they are separate).
2. The supported runtime and dependency versions, plus the exact load command/API.
3. The ordered class-label list matching the model output indices.
4. Input contract: sample rate, channels, dtype, expected value range, and accepted clip/window shape.
5. Preprocessing contract: resampling, normalization, feature parameters if used, window length/hop, padding/truncation, and aggregation across windows.
6. Output contract: logits or probabilities, class-axis order, whether output is single-label or multi-label, and how an unknown/low-confidence result is represented.
7. Thresholds selected from validation, along with the validation result supporting each threshold.
8. A model version identifier and a small set of approved input/output examples for checking the inference wrapper.

Suggested manifest alongside the artifact:

```json
{
  "model_version": "to-be-set-after-training",
  "architecture": "yamnet_classifier_or_scratch_cnn",
  "artifact_path": "to-be-set",
  "classes_in_output_order": [],
  "input_sample_rate_hz": null,
  "input_channels": null,
  "preprocessing_config": "to-be-supplied-by-training",
  "window_length_seconds": null,
  "window_hop_seconds": null,
  "output_type": "logits_or_probabilities",
  "thresholds": {}
}
```

The manifest is a handoff checklist, not a valid runtime configuration until its fields are filled from the selected trained model. Keep large weights out of Git unless the team explicitly chooses a storage method; `MODEL_PATH` should point to the deployed artifact location.

### Runtime behavior

- Load the selected model once when the backend starts, not once per request.
- Fail readiness if the configured artifact is missing or cannot load; keep `/health` as a process liveness check.
- Record the artifact version and effective threshold with each stored prediction.
- Do not set a default threshold until the selected model has been evaluated. Any override must be explicit and traceable.

## 4. Authentication and data access

- Supabase Auth owns email/password credentials, password hashing, access/refresh tokens, and optional email confirmation. The backend must never create or store a plaintext password or its own password hash.
- FastAPI exposes `POST /api/v1/auth/register` (`name`, `email`, `password`) and `POST /api/v1/auth/login` (`email`, `password`) as the application's Auth API; each route delegates to Supabase Auth.
- Registration sends `name` as Supabase user metadata. A database trigger creates the linked `public.profiles` row. `auth.users` remains the source of truth for email and credentials; the public profile contains the app-facing name.
- When email confirmation is enabled, registration returns `202 Accepted` without tokens. After confirmation, the user signs in to obtain tokens. When it is disabled, registration can return a session immediately.
- Protected FastAPI routes accept `Authorization: Bearer <access_token>` and validate it with Supabase Auth. Derive the trusted user ID from the verified Supabase user; never trust a client-supplied user ID.
- Use the project's publishable key for Auth API calls from the backend. A Supabase secret key is only for backend-only privileged operations such as Storage administration, and must never be included in frontend code.
- Row Level Security policies on `profiles` and `predictions` scope direct Supabase Data API access to `auth.uid()`. FastAPI must still enforce ownership for its own operations.

## 5. Two audio submission modes

| | Single-clip prediction | Live microphone chunks |
|---|---|---|
| User experience | User records/selects a clip and waits for its result | App records repeatedly and uploads short chunks while monitoring |
| Request | One `multipart/form-data` upload | Repeated chunk uploads with session ID and sequence number |
| Processing | Synchronous inference in the request | Asynchronous job queue; HTTP request returns quickly with `202 Accepted` |
| Response retrieval | Final prediction is returned in the same response | App polls a job endpoint initially; push/WebSocket can be considered later |
| Ordering | Not usually relevant between separate clips | Must be preserved within each monitoring session |
| Repeated-result logic | Usually unnecessary across independent user-submitted clips | Useful for stabilizing detections and avoiding repeated alerts |
| Complexity | Lower; recommended first milestone | Higher; requires session state, queue, worker, retries, and ordering policy |

### File-size planning

Do not choose upload limits until the frontend's recording format, duration, and encoding are known. Limits should be configurable (for example, `MAX_UPLOAD_BYTES`, `MAX_CLIP_DURATION_SECONDS`, and `MAX_CHUNK_BYTES`) and enforced at both the web server and API layers.

For a sizing reference, uncompressed mono PCM16 at 16 kHz is about **32 KB per second**: a 3-second chunk is about 96 KB, and a 30-second clip is about 960 KB, before container overhead. Stereo doubles this. Compressed formats such as Opus have variable size and must be measured using the actual frontend settings. Enforce both byte and duration limits; a small compressed file can still decode to a long audio stream.

**Decision needed:** verify the codecs produced by the app, finalize clip limits, and choose live chunk duration and size.

## 6. Proposed API endpoints

All endpoints are versioned under `/api/v1`. Protected endpoints require a valid Supabase access token.

### Health

`GET /health`

Checks that the API process is available. A separate readiness check may later verify model and database availability without exposing secrets.

Example response (`200 OK`):

```json
{
  "status": "ok"
}
```

### Authentication

- `POST /api/v1/auth/register` — JSON body contains `name`, `email`, and `password`; FastAPI delegates account creation to Supabase Auth. Returns `201 Created` with tokens when a session is issued, or `202 Accepted` when email confirmation is required.
- `POST /api/v1/auth/login` — JSON body contains `email` and `password`; returns the Supabase user and access/refresh tokens.
- `GET /api/v1/auth/me?limit=20&offset=0` — requires `Authorization: Bearer <access_token>`, validates the token with Supabase Auth, and returns the user plus their newest prediction history. History is queried with the verified user ID and scoped again by RLS. Each item includes prediction fields and saved-audio metadata/path (not raw audio bytes). `limit` is 1–100, default 20; `offset` defaults to 0.

Supabase Auth stores the credentials in its managed `auth.users` schema. The migration creates `public.profiles` for the display name and links it to the Auth user ID. Never add a plaintext password or a second password hash to the public table.

### First single-clip prediction endpoint

`POST /predict` requires a Supabase bearer access token and accepts one multipart file named `audio`. After inference, FastAPI stores the original recording in the private bucket and inserts its prediction for the authenticated user. On success it returns `prediction_id`, `label`, `confidence`, and `model_version`. It uses three-second model windows for clips up to the configured duration limit. The current backend defaults are 10 MiB per multipart request and 30 seconds per clip. See [README.md](README.md) for setup and error responses.

### Authenticated single-clip prediction and storage (planned)

`POST /api/v1/predictions`

Content type: `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---:|---|
| `audio` | File | Yes | Audio clip to analyze |
| `client_recorded_at` | ISO 8601 datetime | No | Client-side recording time, if available |

The authenticated user ID comes from the verified token, not from a client-supplied user ID.

Example successful response (`200 OK`):

```json
{
  "prediction_id": "8d9de7ef-6a3a-49e4-a088-8f523f8a2a10",
  "status": "completed",
  "detected": true,
  "label": "siren",
  "confidence": 0.87,
  "should_alert": true,
  "model_version": "soundbeacon-2026-01",
  "created_at": "2026-11-30T12:00:00Z",
  "audio_url": null
}
```

`audio_url` may be an authenticated/short-lived URL when audio is stored. Do not expose a permanent public URL for private user audio.

Example valid clip with no confident target (`200 OK`):

```json
{
  "prediction_id": "8d9de7ef-6a3a-49e4-a088-8f523f8a2a10",
  "status": "completed",
  "detected": false,
  "label": null,
  "confidence": 0.31,
  "should_alert": false,
  "model_version": "soundbeacon-2026-01",
  "created_at": "2026-11-30T12:00:00Z",
  "audio_url": null
}
```

No confident target sound is a successful inference, not an HTTP error. The confidence threshold is model-dependent and must be selected through validation. It can be configurable, but the effective threshold and model version used should be recorded with the prediction for traceability.

### Prediction history

- `POST /api/v1/predictions/{prediction_id}/feedback` — save `is_correct` and a valid `correct_label` or `null` for the authenticated owner's prediction. The feedback also appears in `GET /api/v1/auth/me`.

- `GET /api/v1/predictions` — list the authenticated user's prediction records, with pagination and optional filters such as date range and label.
- `GET /api/v1/predictions/{prediction_id}` — fetch one record only if it belongs to the authenticated user.
- `GET /api/v1/predictions/{prediction_id}/audio` — retrieve the user's stored audio through an authorized response or short-lived signed URL, if audio storage is enabled.
- `DELETE /api/v1/predictions/{prediction_id}` — optional user-initiated deletion of a record and its audio object. The current preference is manual deletion; no automatic expiry is planned for now.

### Live-monitoring session and queued chunks (proposed design)

- `POST /api/v1/monitoring-sessions` — create a session; return `session_id`.
- `POST /api/v1/monitoring-sessions/{session_id}/chunks` — upload one short chunk with `sequence_number`, optional `captured_at`, and audio file. Return `202 Accepted` plus a `job_id` without waiting for inference.
- `GET /api/v1/jobs/{job_id}` — retrieve job state and, when ready, its inference result.
- `POST /api/v1/monitoring-sessions/{session_id}/close` — signal that no more chunks will be sent and allow pending work to finish.

Example queued-chunk response (`202 Accepted`):

```json
{
  "job_id": "04cf9cab-e083-4bf3-a24f-a4615877def0",
  "session_id": "783213ac-e374-4782-bdbb-dc40c7da329c",
  "sequence_number": 12,
  "status": "queued",
  "status_url": "/api/v1/jobs/04cf9cab-e083-4bf3-a24f-a4615877def0"
}
```

Possible job states: `queued`, `processing`, `completed`, `failed`, and (if supported) `cancelled`.

**Ordering requirement:** process chunks in ascending sequence number within one session. A worker design must prevent two workers from concurrently processing the same session out of order. Define what happens when a chunk is missing, duplicated, late, or retried. A stable chunk ID or idempotency key should prevent duplicate storage and inference after network retries.

For a first live prototype, polling `GET /jobs/{job_id}` is simpler. If polling frequency or latency becomes a problem, evaluate WebSocket or server-sent events for result delivery; the upload can still be queued.

## 7. Handling consecutive live results

Consecutive-result handling is mainly relevant to live microphone mode. A single uploaded clip can be evaluated as one prediction; its internal model windows may still need aggregation, but that is separate from cross-request live event handling.

Keep these concepts distinct:

1. **Chunk prediction:** model output for one uploaded audio window.
2. **Detection event:** a temporally stabilized sound occurrence assembled from one or more chunk predictions.
3. **User alert:** a notification decision based on the detection event and alert policy.

Possible event lifecycle:

```text
No candidate → Candidate detected → Active event → Quiet/cooldown → Event ended
```

Cases to discuss and handle:

- **One high-confidence chunk:** alert immediately or wait for confirmation? Immediate alerts are faster but may be noisier.
- **Several consecutive positive chunks:** combine them into one event and avoid repeating the same alert for every chunk.
- **Positive, negative, positive (fluctuating confidence):** use smoothing or an N-of-M rule so one weak window does not constantly start/stop an event.
- **Different sound labels overlap:** decide whether to track separate events or only the top label.
- **A sound continues for a long time:** update one event's end time/duration rather than creating many identical events.
- **A sound stops and returns shortly after:** a cooldown or quiet-period rule can decide whether this is the same event or a new one.
- **Chunks arrive late, out of order, or are missing:** use session sequence numbers and a documented gap policy.
- **Worker failure or retry:** retry safely without creating duplicate prediction records or duplicate alerts.
- **Session closes while jobs remain:** define whether to finish queued chunks or discard them.

Possible stabilization approaches include a moving average of confidence, requiring a minimum number of positive windows out of the latest N windows, and a cooldown period after an alert. The values must be tuned using validation and realistic recordings; no thresholds or durations are final here.

Store chunk predictions separately from consolidated event records if the team wants to inspect both model behavior and user-facing history. Alternatively, keep chunk-level rows only during development and return event-level alerts to the app. This is a product/data-model decision.

## 8. Confidence threshold and model versioning

- The threshold is specific to the trained model and class; it should be chosen using validation results and the costs of false alerts versus missed detections.
- Put the deployed model path/version and optional threshold overrides in backend configuration (environment variables or a versioned model configuration file).
- Avoid silently changing model files in place. Deploy a named/versioned artifact and update configuration deliberately.
- Save `model_version` and the effective threshold with each prediction so historical results remain interpretable after a model update.
- If the model produces per-class scores, document whether the API returns the top class, all scores, or only selected target classes.

Possible configuration keys (names are illustrative):

```text
MODEL_PATH
MODEL_VERSION
CONFIDENCE_THRESHOLD
MAX_UPLOAD_BYTES
MAX_CLIP_DURATION_SECONDS
MAX_CHUNK_BYTES
DATABASE_URL
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
```

`DATABASE_URL` is optional if a future feature uses direct PostgreSQL access. The current Auth routes use Supabase's HTTPS Auth API and need `SUPABASE_URL` plus `SUPABASE_PUBLISHABLE_KEY`.

Secrets must be supplied through the deployment environment and excluded from source control.

## 9. Data to store and retention

The current decision is to keep tested/used cases and make past uses and results available to the user, with manual deletion and no automatic expiry for now.

PostgreSQL stores metadata, not large binary audio files. If the original audio must remain available, store it as a private object in Supabase Storage and keep its storage path in PostgreSQL.

Suggested `predictions` fields:

- `id` (UUID)
- `user_id` (verified Supabase user UUID)
- `created_at` and optional `client_recorded_at`
- `label`, `confidence`, `detected`, and `should_alert`
- `model_version` and effective confidence threshold
- `audio_storage_path` (nullable if audio is not retained)
- `audio_duration_seconds`, MIME type, and byte size
- optional `session_id`, `sequence_number`, and `job_id` for live mode
- processing status and a safe error code if inference failed

Suggested deletion behavior: a user's delete request removes or marks the database record and deletes its associated private storage object. Decide whether administrators need a separate cleanup tool. Access to history and stored audio must be scoped to the owning user.

## 10. HTTP status codes and error response format

Use a consistent error shape:

```json
{
  "error": {
    "code": "UNSUPPORTED_AUDIO_FORMAT",
    "message": "The uploaded audio format is not supported.",
    "request_id": "req_123"
  }
}
```

Do not return stack traces, credentials, internal filesystem paths, or raw exception text to the client. Log a request ID and diagnostic details on the server without logging secrets.

| Status | Meaning | Example cases |
|---:|---|---|
| `200 OK` | Request completed | Prediction returned; history item/list returned |
| `202 Accepted` | Work was queued and is not complete | Live chunk accepted for processing |
| `400 Bad Request` | Request structure or parameters are invalid | Missing required metadata or invalid sequence number |
| `401 Unauthorized` | Missing, expired, or invalid access token | User must authenticate |
| `403 Forbidden` | Authenticated user cannot access the resource | Record/session belongs to another user |
| `404 Not Found` | Resource does not exist or is not visible to the user | Unknown prediction/job/session |
| `408 Request Timeout` | Request upload/processing timed out at the HTTP layer | Slow/incomplete upload |
| `409 Conflict` | Request conflicts with current state | Closed session or conflicting duplicate chunk |
| `413 Payload Too Large` | File exceeds configured byte limit | Upload/chunk cap exceeded |
| `415 Unsupported Media Type` | Unsupported declared media type/format | Unsupported audio codec/container |
| `422 Unprocessable Entity` | File is readable but invalid for analysis | Empty audio, duration out of bounds, corrupt content |
| `429 Too Many Requests` | Rate or concurrency limit exceeded | Too many chunks/requests from a user |
| `500 Internal Server Error` | Unexpected backend failure | Unhandled inference/storage error |
| `502 Bad Gateway` | Required upstream service failed | Supabase or model service unavailable, if represented at this layer |
| `503 Service Unavailable` | Backend temporarily cannot accept work | Model not ready or queue unavailable |
| `504 Gateway Timeout` | Upstream inference/storage operation timed out | Long-running dependency timeout |

No target sound detected is **not** an error; return `200` with `detected: false`. Queued work that later fails should be represented as job status `failed`, with a safe error code retrievable from the job endpoint.

## 11. Suggested project structure

```text
backend/
  BACKEND_PLAN.md
  app/
    main.py
    api/
      health.py
      predictions.py
      monitoring.py
      jobs.py
    schemas/
      prediction.py
      monitoring.py
      errors.py
    services/
      audio_preprocessing.py
      inference.py
      prediction_history.py
      event_aggregation.py
      storage.py
    auth/
      supabase_jwt.py
    db/
      models.py
      session.py
      migrations/
    workers/
      tasks.py
    config.py
  model_artifacts/
  .env.example
  requirements.txt
```

The worker/queue modules can be postponed until live mode is selected. Do not commit `.env` or model credentials.

## 12. Decisions still open

1. Is the first product flow a single-clip upload, live microphone monitoring, or both in stages?
2. What recording formats and exact upload/chunk limits will the frontend use?
3. Does “retain tested cases” mean every submitted clip/chunk used in testing or prediction, or only cases explicitly selected for retention? The current stated preference is to keep the audio and result available with manual deletion and no automatic expiry.
4. For live mode, is polling sufficient initially, or is push delivery required?
5. What queue/worker technology and per-session ordering guarantee will be used?
6. Should history show every chunk prediction, consolidated sound events, or both?
7. What event stabilization, alert cooldown, and confidence settings are supported by model validation?
8. Which class scores should the API return, and how should unknown/ambiguous sounds be represented?
9. What maximum stored-audio usage per user and manual deletion flow are needed?

## 13. Recommended implementation sequence

1. Confirm the selected model candidate, artifact, input/output contract, and frontend audio recording format.
2. Build authenticated `POST /api/v1/predictions` for one clip and `GET /health`.
3. Add private audio storage and per-user prediction history if playback/history is part of the MVP.
4. Measure real upload size, inference latency, and model quality; then set byte/duration limits and confidence configuration.
5. Only then implement live sessions, asynchronous queueing, ordering, job status, event aggregation, and alert suppression.

This sequence keeps the initial backend reviewable while preserving the live microphone design as a planned extension.
