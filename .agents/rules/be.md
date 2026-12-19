# Backend conventions (OBSERVED)

- FastAPI service in `backend/app/`, Vercel entry `backend/vercel_entry.py`.
- Verify Supabase Auth access tokens and trip membership (owner/editor/viewer) on edits and votes. View links use a hashed token, never a recoverable raw secret in storage.
- Mutations use `If-Match` revision via `trip_plan.claim_trip_revision` under a trip lock. Fund amounts stay exact; aggregates as decimal strings / BigInt, not unsafe JSON numbers.
- Server-only: `DATABASE_URL`, `SUPABASE_SECRET_KEY`, `UPLOAD_TICKET_SECRET`, storage bucket credentials. Never put these in `frontend/`.
- Local run from repo root after exporting `backend/.env`: `uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000`.
- Checks from repo root: `python -m unittest discover -s backend/tests`. Do not apply production migrations or hit production as a test.
- Nested `backend/my-project/` is an unused uv stub (Python 3.14 pin) and is not the FastAPI app.
