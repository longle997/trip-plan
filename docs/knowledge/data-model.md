# Data model

PostgreSQL schema `trip_plan` is backend-facing. `trips` has UUID identity, owner reference and revision. Trip-owned rows include editors, viewer link, days/activities, sections/custom columns/rows, people, expenses, hotels/photos/votes, transit, vehicles, fund/additions, assets and cover. Later migrations add pending editors, global admins, settlement, polls, editor-person associations, favourites, check-in and expense details. See [base migration](../../supabase/migrations/20261205000000_tripplan_schema.sql) and [all migrations](../../supabase/migrations/).

```mermaid
erDiagram
  TRIPS ||--o{ DAYS : contains
  DAYS ||--o{ ACTIVITIES : groups
  TRIPS ||--o{ PEOPLE : lists
  TRIPS ||--o{ EXPENSES : contains
  TRIPS ||--o{ ASSETS : owns
  TRIPS ||--o{ TRIP_EDITORS : grants
  TRIPS ||--o{ POLLS : contains
  POLLS ||--o{ POLL_OPTIONS : has
  POLLS ||--o{ POLL_BALLOTS : receives
```

Composite foreign keys ensure rows and associated assets remain in the same trip in several tables. Position constraints support ordering; migrations contain exact nullability, checks and cascades. Revision is claimed in the same transaction as changes: [revision function](../../supabase/migrations/20261205000001_tripplan_revision.sql). SQL asset metadata deletion queues an object key for asynchronous cleanup; the queue persists independently of the trip. Storage is private and privileged credentials remain server-side. The schema has RLS enabled and is not intended for browser Data API access; authorization remains a backend duty. See [database README](../../supabase/README.md).

Apply migrations in order in a disposable environment first; never reset a database with data without authorization. This is a conceptual map, not a complete column dictionary; exact constraints and all later relationships remain to be exhaustively reviewed.
