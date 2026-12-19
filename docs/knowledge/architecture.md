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

The diagram is source-derived, not a recorded request. The backend checks auth with Supabase and uses a transaction/revision claim; see [revision migration](../../supabase/migrations/20261205000001_tripplan_revision.sql). `vercel.json` describes frontend/backend routing; deployment health and external services were not verified here. Browser demo data is independent of backend data.
