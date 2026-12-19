# Domain model

A **trip** is the ownership and revision boundary. It contains ordered days and activities, people, expenses, accommodation, transport and other sections. A roster **person** is a trip participant, not automatically a login or an editor. An authenticated **editor** is granted access by the owner; a **viewer** holds a current share key. A **fund** holds an initial amount and additions; **settlement** tracks allocation and contribution identity. Poll members and options represent the active general-poll mechanism. Legacy hotel-vote schema and helper remnants do not establish an active hotel-specific voting feature. Evidence: [schema](../../supabase/migrations/20261205000000_tripplan_schema.sql), [model](../../frontend/src/model.js), [membership](../../backend/app/membership.py), [poll migration](../../supabase/migrations/20261211000000_general_polls.sql).

```mermaid
erDiagram
  TRIP ||--o{ DAY : contains
  DAY ||--o{ ACTIVITY : contains
  TRIP ||--o{ PERSON : lists
  TRIP ||--o{ EDITOR : grants
  TRIP ||--o{ EXPENSE : records
  TRIP ||--o{ HOTEL : lists
  TRIP ||--o{ POLL : contains
```

The diagram is conceptual: editor accounts and people are different entities. For example, adding Lan to the roster supports expense allocation; it does not by itself invite Lan's account. A pending editor invitation may activate when verified identity matches. Removal and settlement-history constraints are in [business rules](business-rules.md).
