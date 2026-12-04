# P3-01 — Define the persistent trip information model

**Phase:** Database Design and Implementation  
**Business outcome:** The product can retain and retrieve every piece of information a group enters in a trip.

## Requirements

- Represent a trip's title, schedule style, optional start date, and share-access state.
- Represent ordered trip days with ordinal labels and optional calendar dates.
- Represent sections, their order and names, presets, column definitions and types, selection options, rows, and cell values.
- Represent location place names and Maps URLs.
- Represent People roster entries and Expenses entries, including free-form payer name, date, amount, notes, and currency.
- Support future retrieval and update of a complete trip without confusing one trip's records with another's.

## Acceptance criteria

- The reviewed data model covers all first-version fields described in the design spec.
- It can express both day-part and editor-added hourly schedules without requiring 24 preset rows.
- Expenses preserve currency identity so totals can be separated by currency.
- The model does not require user accounts, editor identities, settlement calculations, or AI-generated content.
