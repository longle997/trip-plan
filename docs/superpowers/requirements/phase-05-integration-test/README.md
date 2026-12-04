# Phase 5 — Integration Test

## Business outcome

The complete trip-planning experience works across the user interface, backend, and persistent storage, including multi-browser collaboration and access invalidation.

## Business requirements

- Verify real traveler journeys across the public entry, creation, itinerary, sections, sharing, and return visits.
- Verify that a second browser can edit the same trip and see persisted changes.
- Verify that the bearer-link rules protect reads and writes and that rotation invalidates the old link.
- Verify responsive and error behavior for important paths, without adding unsupported first-version features.

## Phase completion criteria

- End-to-end evidence covers all success criteria in the source design and the access/security outcomes in Phases 3 and 4.
- Any blocking discrepancy is resolved or explicitly recorded as a release blocker before deployment.

## Tickets

- [P5-01 — Verify creation and trip-planning journeys](P5-01-trip-journeys.md)
- [P5-02 — Verify shared edits and link access](P5-02-collaboration-and-access.md)
- [P5-03 — Verify mobile usability and failure recovery](P5-03-responsive-and-recovery.md)
