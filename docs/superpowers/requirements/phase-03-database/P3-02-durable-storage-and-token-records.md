# P3-02 — Implement durable storage and access-token records

**Phase:** Database Design and Implementation  
**Business outcome:** A trip remains available across sessions, and its edit link can be replaced without losing trip contents.

## Requirements

- Persist canonical trip and section content in the shared database.
- Keep recent-link convenience data and display preferences in the browser rather than using them as canonical storage.
- Persist only a secure hash of the trip's cryptographically random share token.
- Support replacing the stored token hash during rotation while leaving the trip and its content intact.
- Apply schema changes consistently across development and deployment environments.

## Acceptance criteria

- A stored trip can be retrieved in a later session from a valid share link.
- No plain share token is required to be stored in the database.
- Replacing a token record does not delete or alter itinerary and section content.
- Database migration outcomes are repeatable and compatible with the supported deployment environment.
