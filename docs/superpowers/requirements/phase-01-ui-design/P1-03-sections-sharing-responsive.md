# P1-03 — Design sections, sharing, and responsive states

**Phase:** UI Design  
**Business outcome:** Travelers can move between trip sections, understand shared access, and use the planner on a small screen.

## Requirements

- Design one section navigator and one main content area for Itinerary and additional trip sections.
- Include adding a blank section or preset, renaming, reordering, and removing sections.
- Show People as a roster with name and notes; distinguish roster entries from authenticated editors.
- Show Expenses with description, amount, paid-by name, date, notes, and totals grouped by currency.
- Design copy-link and rotate-link states. Explain that anyone holding the current link can read and edit the trip and that forwarding it forwards access.
- Include loading, empty, save/error, invalid/rotated link, and confirmation feedback as appropriate to the core flows.
- Ensure navigation, table actions, and share controls remain usable on phone widths.

## Acceptance criteria

- Handoff covers section navigation and all required People and Expenses fields.
- Copying and rotating a share link clearly explain equal edit access for link holders.
- The invalidated-link state gives a clear recovery path for someone who still has the trip owner's previous URL (for example, obtain the replacement link from a collaborator).
- Core actions do not rely on hover alone and have legible focus and touch states.
