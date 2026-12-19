# Development guide

`frontend/` is React 19 / Vite 7 and `backend/` is FastAPI/Python; `supabase/migrations/` owns database changes. See [frontend README](../../frontend/README.md), [backend README](../../backend/README.md) and [database README](../../supabase/README.md) for authoritative setup and current prerequisites.

For a local frontend, install the lockfile dependencies with `npm ci` in `frontend/`, then `npm run dev`; `npm test` and `npm run build` run checks. A missing API base selects local IndexedDB demo behavior. For the connected path, create a Python virtual environment, install `backend/requirements.txt`, configure a private local environment and run `uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000` after exporting environment variables. The development proxy sends `/api` to the backend.

Browser `VITE_API_BASE_URL`, `VITE_SUPABASE_URL` and publishable key configure connectivity. Backend database URL, Supabase credentials, bucket, public API URL and upload ticket secret must be supplied privately; never copy server secrets into browser variables. The backend README describes environment setup and cleanup worker. Use a disposable database and review migration instructions before applying SQL; never reset a database containing valuable data. `GET /health` checks the process, not that all services are configured. Missing database or storage configuration can return 503. Do not assume local `.env` loading behavior without checking the active source.

Keep Vietnamese UI copy and established patterns unless requirements say otherwise; maintain authorization, revision locking and data preservation. No installation or runtime command was executed for this documentation.
