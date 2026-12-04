# P4-04 — Synchronize collaborators and protect secret data

**Phase:** Backend Implementation  
**Business outcome:** Collaborators see saved changes soon after they happen, with the product's stated conflict behavior.

## Requirements

- Make shared trip changes discoverable by other open browsers within a few seconds using lightweight polling for the first version.
- When two editors change the same cell before seeing each other's change, the latest saved value wins.
- Require the current trip token for synchronization reads and writes.
- Do not expose tokens in logs or analytics.
- Do not provide offline editing or a version-history interface in the first version.

## Acceptance criteria

- A change saved in one browser is reflected in another open browser within a few seconds under normal service conditions.
- Same-cell concurrent changes resolve to the latest saved value, and the refreshed view reflects that value.
- A stale or invalid link cannot receive updates or submit changes.
- The user receives an understandable failure state if synchronization is unavailable.
