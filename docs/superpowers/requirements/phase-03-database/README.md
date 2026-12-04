# Phase 3 — Database Design and Implementation

## Business outcome

Trip contents persist centrally so collaborators see the same plan across browsers, devices, and sessions, while access credentials are stored safely.

## Business requirements

- Define and implement persistent storage for trips, itinerary sections, section definitions, columns, rows/cells, schedule details, and expenses.
- Preserve the relationship between each trip and all its sections and editable content.
- Store a hash of each share token rather than the plain token, and support replacing that hash when access is rotated.
- Preserve amounts with their currencies so totals can be grouped by currency.
- Keep browser convenience data outside the canonical trip record.

## Phase completion criteria

- Stored trip data can represent the required first-version journeys without losing custom sections, fields, schedule mode, or expense currency.
- Data supports looking up a trip through a validated token hash without exposing the token itself in storage.
- Schema changes can be applied consistently to the deployment environment.

## Tickets

- [P3-01 — Define the persistent trip information model](P3-01-trip-data-model.md)
- [P3-02 — Implement durable storage and access-token records](P3-02-durable-storage-and-token-records.md)
