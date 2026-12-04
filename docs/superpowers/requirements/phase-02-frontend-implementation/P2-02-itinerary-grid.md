# P2-02 — Implement the itinerary grid

**Phase:** Front-end Implementation  
**Business outcome:** Travelers can organize trip activities in a flexible day-by-day table.

## Requirements

- Show day ordinal and calendar date when known; allow dates to be added later and reflect dates supplied by the shared trip.
- Support day-part blocks (Morning, Afternoon, Night) or hourly schedule rows added by an editor, with an editable time per hourly row.
- Include Activity (text), Location (location), Start time (time), and Notes (text) as suggested fields.
- Support adding/removing rows and adding, renaming, reordering, and removing custom columns.
- Support text, time, selection, and location column types; allow selection options to be edited.
- Open a location's stored Google Maps URL in a new tab.
- Keep leading day/schedule fields visible during horizontal scrolling and retain the table on small screens.

## Acceptance criteria

- Travelers can enter and edit itinerary values without leaving the trip view.
- An hourly schedule does not prepopulate 24 rows; a new row is created only when an editor adds one.
- Custom fields remain usable when the grid is wider than the viewport.
- User feedback makes invalid values, loading, and failed saves apparent without silently losing the visible edit.
