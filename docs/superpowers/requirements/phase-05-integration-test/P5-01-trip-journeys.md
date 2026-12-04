# P5-01 — Verify creation and trip-planning journeys

**Phase:** Integration Test  
**Business outcome:** A traveler can create a usable itinerary and maintain trip details from the shipped interface.

## Requirements

- Verify creation with day-parts and hourly schedule styles, with and without a start date.
- Verify day ordinals and dates, adding dates later, and adding hourly rows only when requested.
- Verify creating/editing itinerary rows, custom columns and selection options, and opening a location in Google Maps.
- Verify adding, navigating, editing, renaming, reordering, and removing sections.
- Verify People and Expenses fields, including currency-separated totals and free-form payer names.

## Acceptance criteria

- End-to-end journeys show the entered data persists after reload or reopening the link.
- Day/date, schedule, location, and section behavior matches the source design.
- Expense values retain currency and no conversion or settlement is implied.
- Any discrepancy that blocks a core journey is fixed before sign-off.
