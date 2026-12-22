# Data model

PostgreSQL schema `trip_plan` is backend-facing. `trips` has UUID identity, owner reference and revision. Trip-owned rows include editors, viewer link, days/activities, sections/custom columns/rows, people, expenses, hotels/photos/votes, transit, vehicles, fund/additions, assets and cover. Later migrations add pending editors, global admins, settlement, polls, editor-person associations, favourites, check-in and expense details, and itinerary/hotel pin coordinates (`lat`/`lng`, hotel `map_url`). See [base migration](../../supabase/migrations/20261205000000_tripplan_schema.sql) and [all migrations](../../supabase/migrations/).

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

## Table groups and constraints

| Group | Tables and responsibility | Key details |
|---|---|---|
| Identity/access | `trips`, `trip_editors`, `pending_editors`, `view_links`, `global_admins`, `editor_people` | Owner references `auth.users`; trip editors reference users; view link is one per trip and stores a token digest. Pending grants bind verified email. Editor/person mapping does not turn all roster people into editors. |
| Itinerary/content | `days`, `activities`, `sections`, `custom_columns`, `custom_rows`, `people` | Trip ownership, UUIDs and ordered positions; activity belongs to a day within its trip, and custom rows/columns belong to a section. Activities may store optional `lat`/`lng` with `map_url` for a confirmed pin. |
| Money | `expenses`, `funds`, `fund_additions`, `trip_settlement` | Expense amounts and ordered rows; fund and settlement data preserve contribution identity. `expenses.activity_id` is optional UUID; current store validates membership in the trip, not a database FK. |
| Lodging/transport | `hotels`, `hotel_photos`, `transit`, `rental_vehicles` | Trip-owned records and asset references; hotels may store `map_url` plus optional `lat`/`lng` for a confirmed pin. Old `hotel_votes` is legacy storage, not the active voting UI. |
| Polls | `polls`, `poll_options`, `poll_members`, `poll_ballots` | Each ballot has composite membership and option foreign keys and one row per poll/user; snapshots deliberately retain user identifiers without an auth-user cascade. |
| Images/favourites | `assets`, `trip_covers`, `storage_cleanup_queue`, `check_ins`, `check_in_photos`, `food_places`, `food_place_photos` | Asset metadata and object references are trip scoped; queued keys allow deletion after the SQL transaction. |

[Base schema](../../supabase/migrations/20261205000000_tripplan_schema.sql), [polls](../../supabase/migrations/20261211000000_general_polls.sql), [activity link](../../supabase/migrations/20261219000000_expense_activity.sql), [favourites](../../supabase/migrations/20261213000000_favourite_places.sql). For full column checks and migration sequencing use the SQL itself; this map highlights relationships relevant to development rather than reproducing every field.
