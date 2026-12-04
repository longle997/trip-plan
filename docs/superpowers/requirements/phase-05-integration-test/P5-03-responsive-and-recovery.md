# P5-03 — Verify mobile usability and failure recovery

**Phase:** Integration Test  
**Business outcome:** Travelers can perform core tasks on a phone and recover from ordinary service or input problems.

## Requirements

- Verify key home, creation, itinerary, section, and share flows at phone and desktop widths.
- Verify horizontal table scrolling keeps day and schedule fields identifiable and usable.
- Verify keyboard access and visible focus for core interactive controls.
- Verify empty, validation, save-failure, unavailable-service, and expired/invalid-link feedback.
- Verify a failed save is not presented as successful and does not silently discard an edit.

## Acceptance criteria

- Core journeys remain completable on a phone without converting the table into unrelated cards.
- Controls remain reachable by keyboard and touch.
- Failures are understandable and provide a reasonable retry or recovery path where possible.
- No core action depends on hover-only interaction.
