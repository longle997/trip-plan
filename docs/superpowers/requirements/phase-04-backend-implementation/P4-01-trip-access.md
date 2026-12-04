# P4-01 — Secure trip creation and trip-link access

**Phase:** Backend Implementation  
**Business outcome:** A traveler can create a trip and share access without creating accounts, while private trip contents remain unlisted and link-scoped.

## Requirements

- Create a trip with its title, selected schedule style, optional start date, initial Itinerary section, and unique edit link.
- Allow anonymous visitors to access a trip only when they provide its current valid, unguessable token.
- Validate the token on the server for each trip read and write; a client-side check is never sufficient.
- Return no trip contents for a missing, malformed, or invalid token.
- Do not expose a public directory or search of trips.

## Acceptance criteria

- A visitor can create and open a trip without an account.
- The initial trip is available by its generated link and is not discoverable by public listing/search.
- Requests without a valid token cannot read or change trip contents.
- The token is not written to logs or analytics.
