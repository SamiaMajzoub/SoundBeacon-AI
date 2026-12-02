# SoundBeacon Backend

This folder contains the initial FastAPI scaffold. It currently provides a liveness endpoint only; model inference, authentication, database access, audio upload, and background jobs have not been implemented yet.

See [REQUIREMENTS_AND_DATABASE.md](REQUIREMENTS_AND_DATABASE.md) for functional requirements, dependency groups, and the proposed database entities and data flow. See [BACKEND_PLAN.md](BACKEND_PLAN.md) for endpoint contracts and the broader backend plan.

The initial Supabase SQL draft is in `db/migrations/0001_initial_predictions.sql`. It is not applied automatically; review it and apply it only to the intended Supabase project. The migration uses Supabase-specific `auth` and `storage` schemas, so it is not directly runnable on a plain local PostgreSQL instance.

## Supabase handoff: create the project and connect the app

Follow these steps when setting up the database for the first time and connecting the frontend after it is available. The Supabase project is independent of the frontend deployment. Use one Supabase project for Auth, PostgreSQL, and Storage so the frontend and backend refer to the same user IDs.

### 1. Create a Supabase project

1. Sign in to Supabase and create a project in the team's organization.
2. Name it for the SoundBeacon application and select a region appropriate for the backend deployment and users.
3. Set a strong database password and store it in the team's approved password manager. It is not the user's Supabase login password.
4. Wait for project provisioning to finish before applying SQL.

### 2. Apply the initial database schema

1. Open the new project and go to **SQL Editor**.
2. Create a query and run the contents of [`db/migrations/0001_initial_predictions.sql`](db/migrations/0001_initial_predictions.sql).
3. Run this initial script once. If it reports that a policy already exists, stop and inspect the existing schema instead of rerunning or dropping policies blindly.
4. Confirm in the dashboard that `public.predictions` exists, Row Level Security is enabled, and the private `soundbeacon-audio` bucket exists.

The migration is Supabase-specific because it uses the `auth` and `storage` schemas. It is not directly runnable on plain local PostgreSQL. It creates the initial single-clip prediction schema only; live sessions, chunk queues, and event tables are deferred.

### 3. Configure frontend environment

Use the project URL and publishable key from the Supabase dashboard in the frontend's local/deployment environment. Variable names depend on the frontend framework (for example, Vite and Next.js use different public-variable prefixes).

- The publishable key is intended for browser use with Row Level Security enabled and restrictive policies.
- Never place a Supabase secret/service-role key or the PostgreSQL connection string in frontend variables.
- Set the frontend's backend API base URL to the deployed FastAPI URL once the backend is deployed. Keep `localhost` only for local development.

See Supabase's [API key security guidance](https://supabase.com/docs/guides/database/secure-data).

### 4. Configure backend environment

1. Copy `.env.example` to `.env` in this `backend` directory.
2. In the Supabase dashboard, use **Connect** to copy the PostgreSQL connection string suitable for where FastAPI will run. Do not compose the host or username manually; the direct and pooler connection details can differ.
3. Put the connection string in `DATABASE_URL`. Use the database password from project creation, percent-encoding reserved characters if required, and require SSL (`sslmode=require`). Follow Supabase's connection guidance for direct versus pooler connections.
4. Set `SUPABASE_URL`. Set `SUPABASE_SECRET_KEY` only if the backend will use Supabase's Storage/Auth API with a server-side secret. The current backend scaffold does not use this key yet.
5. Keep `.env` local or in the deployment platform's secret manager. The repository ignores `.env`; commit only `.env.example` with blank placeholders.

Supabase's [Postgres connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) explains where to copy the connection string and how to select a connection method. Its [key guidance](https://supabase.com/docs/guides/getting-started/api-keys) explains current publishable and secret keys, including legacy projects.

### 5. Implement the backend database connection

The current FastAPI scaffold only serves `/health`; it does not read `.env`, connect to PostgreSQL, or save predictions. The next backend changes are:

1. Install the database dependencies from `requirements/database.txt`.
2. Add typed settings loading for `DATABASE_URL` and create one SQLAlchemy engine/session lifecycle.
3. Add a readiness check that verifies the database connection without exposing credentials.
4. Verify the Supabase access token on protected API requests and derive `user_id` from verified claims.
5. Save completed prediction metadata to `public.predictions`; save audio to the private bucket when retention is enabled.
6. Scope every history/read/delete operation to the verified user. A backend database connection using privileged credentials must enforce ownership in API code because privileged roles can bypass RLS.

The actual `.env` values are intentionally blank in `.env.example`. The current app can still start without `.env` because the database integration has not been implemented.

### 6. Connect and verify the frontend

After the frontend is uploaded/deployed:

1. Configure it to use the same Supabase project URL and publishable key as the backend project.
2. Configure its API base URL to the FastAPI deployment.
3. After login, send the Supabase access token to protected FastAPI endpoints as `Authorization: Bearer <access_token>`.
4. Have FastAPI verify the token before accepting audio or returning a user's history.
5. Verify the full flow: login → submit audio → receive prediction → store metadata/audio → request history as that user.

The prediction, upload, and history endpoints are planned but not implemented yet. Until then, verify only `/health` and the Supabase schema setup.

## Requirements

- Python 3.11 or newer. The current environment has Python 3.14.2 available through the Windows launcher.

## Run locally

For the API scaffold, open a terminal in this `backend` directory, create and activate a virtual environment, then install the base dependencies:

```powershell
py -3.14 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

The root `requirements.txt` installs only the current API scaffold. Feature-specific dependencies are in `requirements/` and should be installed when that feature is implemented; for example, use `python -m pip install -r requirements/database.txt` when adding PostgreSQL support.

Copy `.env.example` to `.env` when backend configuration is implemented, then fill in the values locally. The current scaffold does **not** load `.env` or use `DATABASE_URL` yet, so the file is a safe configuration template rather than a requirement for starting `/health`. The repository `.gitignore` excludes `.env` and allows `.env.example` to be committed.

Open `http://127.0.0.1:8000/health` to see the liveness response. FastAPI's interactive API documentation is available at `http://127.0.0.1:8000/docs`.

The health endpoint confirms that the API process responds. It does not yet check the model, database, or Supabase services. To connect the API to PostgreSQL, the next coding step is to add database settings/session handling and a readiness check; installing database dependencies alone does not create that connection.

See [BACKEND_PLAN.md](BACKEND_PLAN.md) for the planned API, audio workflows, storage, and live-microphone design.
