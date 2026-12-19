# UI conventions (OBSERVED)

- Stack: React 19.2.3, Vite 7.3.1, JavaScript. Application lives in `frontend/`.
- Vietnamese UI and VND amounts. Reuse existing controls and tokens; do not invent a second visual language.
- Keep credentials and privileged keys out of frontend code. Browser env is only `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Default local run is IndexedDB demo mode. Integrated mode needs `VITE_API_BASE_URL` (typically `/api`) plus the Vite proxy to FastAPI.
- Preserve access controls, share-link behavior, and trip data.
- Design source of truth: Figma fileKey `tuoI2lJLWpT4p3o6GWWhmM` (Desktop 0:1, Mobile 3:5856). Owner-confirmed design preferences in the Grok Build project store `preferences.md` apply when that store is mounted.
- Checks from `frontend/`: `npm test`, `npm run build`. Node 22.12+ locally (this environment: Node 22.24.0). Production Vercel project `go-mates` currently reports Node 26.x; do not silently retarget it.
