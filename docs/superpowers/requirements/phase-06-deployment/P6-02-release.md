# P6-02 — Release the verified trip planner

**Phase:** Deployment  
**Business outcome:** Travelers can use the reviewed first version at its production URL.

## Requirements

- Release the application state that passed Phase 5 integration journeys and access checks.
- Make the production URL available from the public entry experience.
- Confirm trip creation, persistence, sharing, collaboration, and link rotation on the deployed service.
- Keep the release within first-version scope: no accounts, AI planning, reservations, offline editing, or expense settlement.

## Acceptance criteria

- The production home and create-trip flow are reachable to anonymous visitors.
- A trip created in production can be opened from another browser, edited, and reopened after a later session.
- Link rotation on production rejects the old link and preserves the trip.
- Release records the deployed version, date, and public URL.
