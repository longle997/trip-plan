# TripPlan frontend

React and JavaScript implementation of the Vietnamese TripPlan interface.

## Run locally

Use Node.js 22.12 or newer and run these commands from `frontend/`.

```sh
npm ci
npm run dev
npm test
npm run build
```

The default build runs in **local demo mode**. Open the sample trip as a guest to try read-only sharing. Sign in with `demo@tripplan.example` to edit the sample as its owner, or `member@tripplan.example` to try the member view. Demo identity is stored per tab. Trips and attachments persist in IndexedDB on the current browser and origin, so demo links work between tabs that share that browser storage.

## Connect to the trip service

Set the following public frontend variables for an integrated build.

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | FastAPI base path, such as `/api` behind the planned Vercel rewrite |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase browser publishable key |

Configure Supabase Auth to allow the app URL as an email sign-in redirect. Database credentials and privileged Storage keys belong in the backend.

The [frontend adapter](src/service.js) is the integration point for the FastAPI implementation. Its proposed requests are `POST /trips`, `GET /trips/:id`, `PUT /trips/:id`, and trip-scoped membership, share rotation, and signed upload endpoints. Trip responses use `{ trip, role }` with `owner`, `editor`, or `viewer`. The client supplies the Supabase access token for authenticated requests, an optional `X-Trip-View-Key` for viewer links, and an `If-Match` revision on edits. The backend must derive access and voter identity from validated credentials and membership and reject stale edits. The API routes and payloads still need to be agreed with Phase 04.

Trip removal in an integrated build additionally requires `DELETE /trips/:id`, with an `If-Match` revision. The service must authenticate and authorize the owner, reject stale revisions, permanently remove the trip and associated data and uploads, and return a successful JSON response or HTTP 204. This endpoint is not implemented in this frontend repository.
