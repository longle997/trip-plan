# API contracts

Source of truth: [FastAPI routes](../../backend/app/main.py), [store](../../backend/app/store.py), [client](../../frontend/src/service.js). Paths below are backend paths; deployed/proxied requests may use `/api`.

| Endpoint | Purpose / authorization |
|---|---|
| `GET /health` | Process status, not database readiness. |
| `GET /weather` | Open-Meteo geocoding + hourly forecast for a `date` and activity `location`. Optional `city` (trip title) is geocoded when the venue misses. Each hour `summary` is `{n}°C · Mưa {p}%` (temperature and rain chance; `{n}°C` when probability is missing). The itinerary shows that text with the sun/cloud icon and does not show Nắng/Mây/Dông labels. No auth, no API key. Fail closed: `{ "hours": [] }`. |
| `GET /places` | Place search for the **Địa điểm** picker. Query `q` (min 4 chars) plus optional `city` (`trip.city` or the **first** city from the trip title, e.g. `Tokyo` from `Tokyo & Kyoto`). Returns `{ suggestions, provider, unavailable }` (up to five). **VIETMAP Autocomplete v4** only when the destination is Vietnam **and** `VIETMAP_ENABLED=true` with a server `VIETMAP_API_KEY`; otherwise **Nominatim**. `provider=nominatim` forces OSM. The itinerary also calls this with `provider=nominatim` once to geocode a label-only hotel for route origin when no hotel pin exists (client cache ≥24h; not persisted). Focus is the trip destination lat,lng from Open-Meteo, never GPS/IP. One destination-appended retry if the first page has no local hit. Cache by query+city (~5 min); errors are not cached. Nominatim variants remain `q, city`, bare `q`, and `q city`. Each suggestion has `name`, optional `address`/`ref`, lat/lng for OSRM, and consumer Maps `search/?api=1&query=` using a unique name+address (not a generic amenity list). No auth. No Google Maps Platform. Fail closed: empty suggestions. Not used for km. |
| `GET /places/details` | VIETMAP Place v4 for an explicit pick (`refid`). Empty when VIETMAP is off. Never called for the whole suggestion list. No auth. Fail closed: `{}`. |
| `GET /journey` | OSRM km for repeated `pin=lat,lng` waypoints (canonical day sequence after journey derivation: hotel round trips or first-activity fallback). Optional `profile=driving\|bike\|foot` (default `driving`) maps to FOSSGIS `routed-car\|routed-bike\|routed-foot` (not `router.project-osrm.org`, which is driving-only). `stop` names are ignored and never geocoded. More than 40 pins fail closed (`{ "km": null }`) instead of truncating; the itinerary client partitions longer days. Successful bodies keep `{ "km" }` and may include `metres` and `legs`. No auth, no API key, no Google Routes. Fail closed: `{ "km": null }`. Cache ≥24h per profile on the server; the itinerary UI always requests `driving` and caches ≥24h by trip+day+pin hash+route model (memory + `localStorage`), skipping this request when that key is warm. The UI does not show a vehicle switch. The client omits the request when that day has no valid journey. |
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
