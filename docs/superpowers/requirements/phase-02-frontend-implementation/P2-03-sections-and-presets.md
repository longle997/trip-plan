# P2-03 — Implement trip sections and presets

**Phase:** Front-end Implementation  
**Business outcome:** A group can keep related trip information alongside the itinerary in one trip.

## Requirements

- Provide one section navigator and a main content view for the selected section.
- Let editors create a blank section or a preset; rename, reorder, and remove sections.
- Provide the default Itinerary section and the People and Expenses presets.
- People includes name and notes and represents the trip roster, not authenticated editors.
- Expenses includes description, amount, paid-by free-form name, date, notes, and currency; show totals grouped by currency without exchange conversion or settlement calculations.
- Keep custom sections on the same editable table model and supported column types.

## Acceptance criteria

- An editor can navigate between sections without losing access to the trip's other sections.
- People and Expenses expose the required fields and can be edited in the trip.
- Expense totals distinguish currencies and do not imply converted values or individual balances.
- Section operations have clear confirmation or recovery behavior when content may be removed.
