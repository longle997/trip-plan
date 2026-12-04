# P2-04 — Implement sharing, feedback, and responsive behavior

**Phase:** Front-end Implementation  
**Business outcome:** Travelers understand and can manage shared access, while the planner remains usable across common screen sizes.

## Requirements

- Provide copy and rotate actions for the current trip edit link.
- State plainly that the link grants read and edit access to anyone holding it; forwarding the link forwards access.
- After rotation, display a replacement link and explain that the former one no longer works.
- Keep recent links and display preferences browser-local and convenience-only.
- Implement designed empty, loading, validation, save/error, and unavailable/invalid-link states.
- Support keyboard operation and visible focus for core controls; preserve an accessible, horizontally scrollable table on phones.

## Acceptance criteria

- A copied or newly rotated URL can be opened from another browser to reach the trip flow.
- The interface handles an old link after rotation with an understandable message and route to get the current link.
- Core itinerary and section actions work at phone widths without converting the table into unrelated cards.
- Failure feedback does not claim that an unsaved change was saved.
