# Business rules

Rules are **VERIFIED by static source inspection**, not execution. Purpose is unknown unless stated; examples use synthetic data.

| Rule and example | Enforcement / evidence |
|---|---|
| A roster person does not by itself become an editor; a pending email grant requires verified matching identity. | [membership](../../backend/app/membership.py), [pending migration](../../supabase/migrations/20261206000000_pending_editors.sql). |
| A share key grants trip read access, while editor and owner mutations are checked server-side. Rotating a key invalidates the previous key. Poll ballot authorization is separate; see [API](api-contracts.md). | [store](../../backend/app/store.py), [backend README](../../backend/README.md), [polls](../../backend/app/polls.py). |
| A save with stale revision is rejected: revision 3 cannot overwrite revision 4. | [API](../../backend/app/main.py), [revision function](../../supabase/migrations/20261205000001_tripplan_revision.sql). |
| Settlement divides each expense evenly among selected or all people, assigning indivisible remainder units in sorted ID order. For 10 VND among three people the allocations are 4, 3, 3. | [calculation](../../frontend/src/settlement.js), [tests](../../frontend/src/settlement.test.js). |
| Settlement contributions must reference known people; additional contributions match fund entries; initial contributions cannot exceed initial fund. Some replacements and deletions are rejected when settlement history exists. | [backend validation](../../backend/app/settlement.py), [frontend validation](../../frontend/src/settlement.js). |
| Excel import operates on recognized present sheets and supports replace/append options. Unrecognized/malformed input and destructive effects require careful preview; precise per-sheet behavior is in the parser and tests. | [import](../../frontend/src/excelImport.js), [tests](../../frontend/src/excelImport.test.js). |
| Assets are private and served through authorized backend access; an upload uses a ticket and size limit. Deletion queues storage cleanup rather than atomically deleting an object with the SQL transaction. | [routes](../../backend/app/main.py), [storage](../../backend/app/storage.py), [schema](../../supabase/migrations/20261205000000_tripplan_schema.sql). |

See [catalog](feature-catalog.md) for other areas. Detailed itinerary validation, hotel votes and import-image edge cases need further source/test review; do not infer guarantees from UI labels.
