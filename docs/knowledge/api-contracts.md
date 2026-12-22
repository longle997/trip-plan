# API contracts

Source of truth: [FastAPI routes](../../backend/app/main.py), [store](../../backend/app/store.py), [client](../../frontend/src/service.js). Paths below are backend paths; deployed/proxied requests may use `/api`.

| Endpoint | Purpose / authorization |
|---|---|
| `GET /health` | Process status, not database readiness. |
| `GET /weather` | Open-Meteo geocoding + hourly forecast for a `date` and activity `location`. Optional `city` (trip title) is geocoded when the venue misses. No auth, no API key. Fail closed: `{ "hours": [] }`. |
| `GET /places` | Nominatim search for up to five picker matches. Query `q` plus optional `city` bias: `trip.city` or the **first** city from the trip title (`Tokyo` from `Tokyo & Kyoto`). Variants are `q, city`, bare `q`, and `q city`. `addressdetails=1`; no `countrycodes`, no `viewbox`. Each match includes `name` (display_name), lat/lng, and a Maps `search/?api=1&query=` URL using that name. No auth, no API key. Fail closed: `[]`. Not used for km. |
| `GET /journey` | OSRM km for repeated `pin=lat,lng` waypoints (confirmed pins only). Optional `profile=driving\|bike\|foot` (default `driving`) maps to FOSSGIS `routed-car\|routed-bike\|routed-foot` (not `router.project-osrm.org`, which is driving-only). `stop` names are ignored and never geocoded. No auth, no API key, no Google Routes. Fail closed: `{ "km": null }`. Cache ≥24h per profile on the server; the client also caches ≥24h by trip+day+pin hash+mode (memory + `localStorage`) and skips this request when that key is warm. |
| `POST /trips`, `GET /trips` | Create/list for authenticated user. |
| `GET /trips/{id}` | Trip access through user identity or `X-Trip-View-Key`; activates matching pending editor. |
| `PUT /trips/{id}`, `DELETE /trips/{id}` | Authenticated mutation/deletion with `If-Match`; permissions enforced in store. |
| `POST /trips/{id}/members` | Owner membership changes; body has `email`, optional `remove`, optional `person_id`; revision required. |
| `GET /trips/{id}/share/validate`, `POST /trips/{id}/share/rotate` | Validate viewer key; owner rotates with revision. |
| `POST /trips/{id}/uploads`, `PUT /trips/{id}/uploads/{asset_id}/data`, `POST .../complete`, `GET /trips/{id}/assets/{asset_id}` | Initialize, ticketed bytes, complete and authorized read of private images. |
| `POST /trips/{id}/polls`, `PATCH/DELETE .../polls/{poll_id}` | Poll mutations require authenticated user and revision. |
| `POST .../polls/{poll_id}/ballots`, `DELETE .../ballots/{member_id}` | Vote requires authenticated user and body `{ "optionId": "…" }`; reset requires revision and the actual trip owner, not merely an owner-equivalent admin role. |

Create accepts title, mode and optional date. Trip read/save uses the trip representation and role; consult client and Pydantic models for exact current fields. Example revision header: `If-Match: "3"`. Missing revision returns 428; malformed revision 400; stale revision 409; unauthenticated 401; forbidden 403; inaccessible 404; validation failures 422 and unavailable services 503. Status mappings are in `perform` and `revision`; clients must handle conflict rather than overwrite blindly. Ballots require an authenticated trip owner or granted editor who is a poll member. A viewer key never enables anonymous voting; `backend/tests/test_polls.py` checks this. The nearby source comment suggesting otherwise is stale.

## Roles and representative contracts

| Operation | Actual owner | Granted editor | Viewer key only | Other authenticated user |
|---|---|---|---|---|
| Read trip and permitted images | Yes | Yes | Yes, with current key | No, absent a valid key or special global-admin access |
| Update trip contents | Yes, with revision | Yes, with revision | No | No, unless configured global admin |
| Manage members, rotate key, delete | Owner-equivalent role, with revision | No | No | Configured global admins may be treated as owner; inspect each operation |
| Create/edit/delete poll | Yes, with revision | Yes, with revision | No | Only with applicable owner/editor role |
| Submit ballot | Yes, if poll member | Yes, if poll member and currently granted | No, including anonymous caller | No, even with key, unless eligible owner/editor |
| Reset ballot | **Actual trip owner**, with revision | No | No | No, even if role is owner-equivalent via global admin |

`POST /trips` uses `{ "title": "Example", "mode": "parts", "date": null }` as an illustrative shape; constraints come from `TripCreate`. Membership uses `{ "email": "person@example.test", "remove": false, "person_id": null }`. Poll creation accepts `{ "title": "Where?", "category": "hotel", "options": [{ "id": "<uuid>", "name": "A" }, { "id": "<uuid>", "name": "B" }] }`. A valid poll vote is `{ "optionId": "<uuid>" }`, not a caller-selected member identity. Responses for snapshots have `{ "trip": { ... }, "role": "owner|editor|viewer" }`; create and share operations may additionally return an issued key. Treat examples as shapes, not complete schema. [Route implementation](../../backend/app/main.py), [poll validation](../../backend/app/polls.py), [store](../../backend/app/store.py), [API tests](../../backend/tests/test_polls.py).
