# Architecture

React renders pages and trip sections; `main.jsx` connects screen state to the service layer. `service.js` selects browser-local persistence or API-backed behavior according to configuration. The connected path calls FastAPI, which validates identity, checks trip access and persists through PostgreSQL; image operations use private Supabase Storage via the backend. Supabase Auth supplies identity. [Frontend](../../frontend/src/main.jsx), [service](../../frontend/src/service.js), [backend entry](../../backend/app/main.py), [store](../../backend/app/store.py), [storage](../../backend/app/storage.py).

```mermaid
flowchart LR
  UI[React UI] --> S[Service adapter]
  S -->|demo| IDB[IndexedDB]
  S -->|connected| API[FastAPI]
  API --> DB[Postgres]
  API --> Auth[Supabase Auth]
  API --> Storage[Private Storage]
  API --> Weather[Open-Meteo forecast]
  API --> Geo[Place search VIETMAP VN / Nominatim]
  API --> Osrm[FOSSGIS OSRM car bike foot]
```

```mermaid
sequenceDiagram
  participant UI as Browser
  participant API as FastAPI
  participant DB as Postgres
  UI->>API: PUT trip with bearer token and If-Match
  API->>DB: validate access and claim revision in transaction
  alt current revision and permitted
    DB-->>API: persist trip
    API-->>UI: updated trip
  else stale revision
    API-->>UI: 409 conflict
  end
```

The diagram is source-derived, not a recorded request. The backend checks auth with Supabase and uses a transaction/revision claim; see [revision migration](../../supabase/migrations/20261205000001_tripplan_revision.sql). `vercel.json` describes frontend/backend routing; deployment health and external services were not verified here. Browser demo data is independent of backend data: with no `VITE_API_BASE_URL`, trips live in IndexedDB; `/api` still proxies weather, place search (VIETMAP when enabled for Vietnam destinations, otherwise Nominatim) and OSRM km to `:8000`. `VIETMAP_API_KEY` is backend-only (never `VITE_`). Signing in as `demo@tripplan.example` seeds `sample-trip` when it is absent.

## Integration and deployment boundaries

Vercel configuration defines Vite frontend and FastAPI backend services, rewrites `/api/(.*)` to the backend and all other paths to the frontend, and schedules `/api/internal/cleanup` daily. The cleanup endpoint requires its configured authorization; a running cron is not evidence that credentials, a private bucket or cleanup are operational. [Deployment config](../../vercel.json), [serverless entry](../../backend/vercel_entry.py), [cleanup implementation](../../backend/app/cleanup.py). Supabase Auth verifies bearer identity; Postgres stores trip state; Supabase Storage holds private bytes. The frontend has an Excel parsing/writing path using local packages. No live provider was exercised during this documentation pass.

An editor change travels from `TripDialogs` to the API, which resolves verified email or creates a pending grant and changes membership under the trip lock. A share-link viewer sends the current key for read and image retrieval. A viewer cannot use the key to impersonate a poll member. Failed stale mutations produce 409 and the client must reload/reconcile. Image initialization produces a ticket, upload sends bytes, and completion commits metadata; deletion queues cleanup outside the database transaction. [Membership](../../backend/app/membership.py), [auth](../../backend/app/auth.py), [storage](../../backend/app/storage.py), [service](../../frontend/src/service.js).
