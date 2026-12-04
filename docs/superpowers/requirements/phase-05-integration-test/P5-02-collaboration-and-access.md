# P5-02 — Verify shared edits and link access

**Phase:** Integration Test  
**Business outcome:** Collaborators can edit one shared trip safely from separate browsers using the current trip link.

## Requirements

- Open a created trip in a second browser without account creation.
- Verify each browser can read and edit all sections with the current link and changes persist centrally.
- Verify an open collaborator view reflects saved changes within a few seconds.
- Verify latest-saved-value behavior for same-cell edits made before refresh.
- Verify missing, invalid, and rotated tokens cannot read or change trip data.
- Verify link rotation preserves trip data while rejecting the previous link.

## Acceptance criteria

- The second browser observes persisted edits and can contribute its own edits.
- The old link loses access after rotation and the replacement link reaches the same trip.
- Unauthorized requests reveal no trip data and cause no trip changes.
- No tested flow requires an account or sends the token to logs/analytics.
