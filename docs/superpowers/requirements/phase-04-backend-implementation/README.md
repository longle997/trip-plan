# Phase 4 — Backend Implementation

## Business outcome

The planner's shared actions behave consistently for every collaborator, and every trip read or change is authorized by the current trip link.

## Business requirements

- Validate an unguessable trip-specific share token on every read and write.
- Support trip creation, retrieval, editing of all section content, and link rotation.
- Reject access when the token is missing, invalid, or has been rotated out.
- Return shared changes so other open views can reflect them within a few seconds using lightweight polling.
- When simultaneous edits affect the same cell, the latest saved value wins.
- Keep tokens out of logs and analytics.

## Phase completion criteria

- All front-end supported trip actions operate through the authorized backend and persistent storage.
- No client-only check is relied on to protect trip contents.
- A rotated token invalidates old-link reads and writes while preserving trip data.

## Tickets

- [P4-01 — Secure trip creation and trip-link access](P4-01-trip-access.md)
- [P4-02 — Support trip and section editing](P4-02-trip-content-operations.md)
- [P4-03 — Rotate links and invalidate prior access](P4-03-link-rotation.md)
- [P4-04 — Synchronize collaborators and protect secret data](P4-04-collaboration-sync.md)
