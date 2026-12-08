-- FastAPI writes predictions with a backend-only secret key. Authenticated
-- users continue to read their own rows through the policy from 0001.
grant select, insert on table public.predictions to service_role;
