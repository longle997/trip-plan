# P2-01 — Implement home and trip creation

**Phase:** Front-end Implementation  
**Business outcome:** A traveler can start a trip or open an existing trip from its link.

## Requirements

- Provide a public home view with trip creation and an existing-link entry path.
- Collect a trip title, schedule style (day parts or hourly), and optional start date.
- On successful creation, open the trip itinerary and present its unique edit link.
- Allow the current browser to remember recently opened links for convenience; do not treat that list as the trip data store.
- Do not require a user account.

## Acceptance criteria

- A traveler can complete creation with and without a start date.
- The selected schedule style is visible in the resulting trip.
- A traveler can paste an existing trip link to resume a trip.
- Empty, invalid, submitting, and failed creation states give clear feedback.
