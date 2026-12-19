# Project knowledge index

Use live source and approved task requirements as authority; older documents and task records can be stale. Confirm product and design decisions with the owner when evidence is missing.

## Product and journeys

TripPlan is a shared trip-planning workbook with itinerary, participants, expenses, accommodation and transport. Inspect the actual UI and [product requirements](../superpowers/requirements/README.md) for the task being undertaken. Vietnamese UI copy is the standing convention. Roles, sharing, roster identity and data retention must be checked in source and approved task records; product owner, current non-goals and commercial assumptions require confirmation.

## Architecture and data

The application has a React/Vite frontend in `frontend/`, a FastAPI backend in `backend/`, and Supabase PostgreSQL migrations in `supabase/migrations/`. The frontend uses IndexedDB demo storage without `VITE_API_BASE_URL`; see [frontend documentation](../../frontend/README.md) and `frontend/src/service.js`. For configured backend behavior see [backend documentation](../../backend/README.md), `backend/app/main.py` and the service modules. [Database documentation](../../supabase/README.md) explains schema, revision locks and backend-only access. Recheck actual code and migration order; do not rely on stale legacy context.

Backend requests use authenticated identity or a viewer link as appropriate; mutations use revision checks. Private storage and privileged keys remain server-side. Verify exact contracts and authorization in the current source before changes. Preserve access controls, share behavior and trip data.

## UI and verification

Inspect `frontend/src/` components and styles for current typography, colors, spacing, responsive behavior, dialogs and interaction states. No approved Figma index or owner-approved design reference was supplied for this setup; request access when a task requires comparison. Design preferences and visual acceptance criteria must come from approved task artifacts, not inference.

Run appropriate frontend checks `npm test` and `npm run build` in `frontend/`; backend tests use `python -m unittest discover -s backend/tests` from the root. SQL integrity checks run only against a disposable database. See individual READMEs and `vercel.json` for development and deployment; deploy only with explicit approval. Test success does not prove visual quality.
