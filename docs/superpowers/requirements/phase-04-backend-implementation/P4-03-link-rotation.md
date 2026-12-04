# P4-03 — Rotate links and invalidate prior access

**Phase:** Backend Implementation  
**Business outcome:** Any current collaborator can replace a shared edit link when access should change.

## Requirements

- Allow a holder of the current valid link to request a replacement token.
- Replace the stored token hash and return the new link material to the requesting editor.
- Invalidate the previous token immediately for all subsequent reads and writes.
- Preserve all trip, section, and itinerary data during rotation.
- Keep tokens out of logs and analytics.

## Acceptance criteria

- The replacement link grants access to the same trip.
- The previous link can no longer read or change trip contents after successful rotation.
- Rotation by an invalid or obsolete link is rejected.
- Rotation does not reset or remove any trip information.
