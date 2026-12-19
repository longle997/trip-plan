# Durable decisions and historical conflicts

This page describes evidence-backed implementation decisions; it does not infer approval or rationale that the historical record does not establish. Validation status belongs in [validation](validation.md).

| Decision / classification | Context and consequences | Evidence |
|---|---|---|
| Connected service owns authorization; private data is not exposed as a browser-accessible `trip_plan` API. **VERIFIED** | Browser requests pass through FastAPI; credentials and private storage remain server-side. Original rationale **UNKNOWN**. | [database README](../../supabase/README.md), [auth](../../backend/app/auth.py), [storage](../../backend/app/storage.py) |
| Revision locks protect writes. **VERIFIED** | A stale write conflicts instead of silently overwriting another editor. | [revision migration](../../supabase/migrations/20261205000001_tripplan_revision.sql), [store](../../backend/app/store.py) |
| General polls supersede hotel-specific voting. **VERIFIED** | Hotel category remains available in general polls. Old vote tables, compatibility fields, model helpers and historical requirements do not prove a current hotel-vote UI. | [polls](../../backend/app/polls.py), [Vote UI](../../frontend/src/Vote.jsx), [tests](../../backend/tests/test_polls.py) |
| Ballots require an eligible authenticated identity; reset is actual-owner-only. **VERIFIED** | The comment in `main.py` referring to share-key ballot submission is superseded by `require_user` and the poll authorization checks. Intent behind the stale comment **UNKNOWN**. | [routes](../../backend/app/main.py), [polls](../../backend/app/polls.py), [tests](../../backend/tests/test_polls.py) |
| Browser demo storage and connected service data are separate. **VERIFIED** | There is no automatic IndexedDB-to-server migration. | [frontend README](../../frontend/README.md), [service](../../frontend/src/service.js) |
| Historical original design is not current authority for access/concurrency. **HISTORICAL** | Earlier design assumptions of no accounts and last-write-wins conflict with current Supabase authentication and optimistic revision checks. Do not apply those assumptions to new changes. Original product intent and approvals remain **UNKNOWN**. | [historical spec](../superpowers/specs/2026-12-03-trip-planner-design.md), [auth](../../backend/app/auth.py), [revision](../../supabase/migrations/20261205000001_tripplan_revision.sql) |
| `.ai-sdlc/context` is a historical navigation map. **HISTORICAL** | It cannot supersede current source; treat missing/older application maps as snapshots. | [index](../../.ai-sdlc/context/index.md) |

Product owner, commercial assumptions, formal design approval and exact original rationale are not established by the inspected repository. Ask the owner when those distinctions affect a decision.
