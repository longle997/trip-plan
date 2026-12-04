# P4-02 — Support trip and section editing

**Phase:** Backend Implementation  
**Business outcome:** Any current link holder can update the trip's itinerary and sections, and the saved values remain available to collaborators.

## Requirements

- Support reading and editing trip title and schedule configuration where offered by the product.
- Support day/date data, schedule rows, itinerary rows, custom columns and options, and all supported cell values.
- Support section creation, preset creation, renaming, reordering, and removal.
- Support People roster data and Expenses data, including currency and free-form paid-by name.
- Scope every operation to the authorized trip and validate the current share token on each request.
- Keep Maps destinations as stored URLs; no external Maps API is required.

## Acceptance criteria

- Changes made by a valid link holder are persisted and appear on a subsequent read.
- One trip's credentials cannot be used to read or modify another trip.
- All values supported by the front-end can be represented and retrieved without loss.
- Expense totals can be calculated or retrieved by currency without exchange conversion or settlement behavior.
