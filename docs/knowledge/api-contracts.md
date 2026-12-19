# API contracts

Source of truth: [FastAPI routes](../../backend/app/main.py), [store](../../backend/app/store.py), [client](../../frontend/src/service.js). Paths below are backend paths; deployed/proxied requests may use `/api`.

| Endpoint | Purpose / authorization |
|---|---|
| `GET /health` | Process status, not database readiness. |
| `POST /trips`, `GET /trips` | Create/list for authenticated user. |
| `GET /trips/{id}` | Trip access through user identity or `X-Trip-View-Key`; activates matching pending editor. |
| `PUT /trips/{id}`, `DELETE /trips/{id}` | Authenticated mutation/deletion with `If-Match`; permissions enforced in store. |
| `POST /trips/{id}/members` | Owner membership changes; body has `email`, optional `remove`, optional `person_id`; revision required. |
| `GET /trips/{id}/share/validate`, `POST /trips/{id}/share/rotate` | Validate viewer key; owner rotates with revision. |
| `POST /trips/{id}/uploads`, `PUT /trips/{id}/uploads/{asset_id}/data`, `POST .../complete`, `GET /trips/{id}/assets/{asset_id}` | Initialize, ticketed bytes, complete and authorized read of private images. |
| `POST /trips/{id}/polls`, `PATCH/DELETE .../polls/{poll_id}` | Poll mutations require authenticated user and revision. |
| `POST .../polls/{poll_id}/ballots`, `DELETE .../ballots/{member_id}` | Vote requires authenticated user and body `{ "optionId": "…" }`; reset also requires revision. Check poll authorization in `polls.py`. |

Create accepts title, mode and optional date. Trip read/save uses the trip representation and role; consult client and Pydantic models for exact current fields. Example revision header: `If-Match: "3"`. Missing revision returns 428; malformed revision 400; stale revision 409; unauthenticated 401; forbidden 403; inaccessible 404; validation failures 422 and unavailable services 503. Status mappings are in `perform` and `revision`; clients must handle conflict rather than overwrite blindly. The ballot route calls `require_user` even though a nearby comment refers to a share key; treat that comment as ambiguous, not a guarantee of anonymous voting.
