# Product overview

TripPlan organizes a group's itinerary and trip-related information in a shared workbook. The source provides a trip roster, days and activities, expenses, fund and settlement, accommodation, transportation, favourite places, polls and configurable sections. Actual customers, pricing and product owner are **UNKNOWN**; treating the intended users as groups planning a trip is **INFERRED** from the features. See [feature catalog](feature-catalog.md).

A person can create a trip, enter activities and people, invite editors or share a viewer link, then collaborate on trip details. Viewer-link behavior is narrower than editor access. Demo data is stored locally in the browser when the API base is unset; it is not automatically migrated to the server. See [frontend README](../../frontend/README.md), [service](../../frontend/src/service.js), and [backend README](../../backend/README.md).

```mermaid
flowchart LR
  A[Create trip] --> B[Add itinerary and people]
  B --> C[Invite editors or share link]
  C --> D[Update shared plans]
  D --> E[Review costs and settlement]
```

This illustrates a supported sequence, not an observed user session. Offline-to-server migration is not automatic; real-device, real-auth and production behavior need separate verification. Confirm business boundaries and feature priorities with the owner; older specifications may not describe the current implementation.
