# TripPlan knowledge index

Generated during SDLC kit setup v2.19. Not a substitute for live source. Status values: VERIFIED (content read and version matched), LOCAL_ONLY (project files only), UNVERIFIED (link not retrieved this run), STALE (known outdated).

Product knowledge (source-grounded, landed on main): [docs/knowledge/README.md](../../docs/knowledge/README.md). Use that index for features, bugs, UI, API, data and onboarding. This file is the kit/setup overlay only.

Canonical runtime resolver: `.agents/workflow/project-knowledge.md`.
Refresh: explicit setup / knowledge maintenance only (Stop 0). No runtime download.

| ID | Title | Scope | Status |
|---|---|---|---|
| TP-STACK | Confirmed stack | whole repo | LOCAL_ONLY |
| TP-UI | Frontend conventions | `frontend/` | LOCAL_ONLY |
| TP-BE | FastAPI conventions | `backend/` | LOCAL_ONLY |
| TP-SQL | Supabase schema boundary | `supabase/` | LOCAL_ONLY |
| TP-DEPLOY | Vercel production identity | deploy | LOCAL_ONLY |
| TP-DESIGN | Design source of truth | UI | LOCAL_ONLY |
| TP-REQ | Product requirements | `docs/knowledge/` | LOCAL_ONLY |
| TP-CTX | Old context bundle | `.ai-sdlc/context/` | STALE |

## TP-STACK — Confirmed stack

- Scope: repository root; Vite SPA + FastAPI + Supabase + Vercel. Confirmed by owner; not invented.
- Authority: owner confirmation + live manifests.
- Source: `frontend/package.json` (React 19.2.3, Vite 7.3.1, `@supabase/supabase-js` 2.91.0); `backend/requirements.txt` (FastAPI `>=0.115,<1`); `vercel.json`; this setup run 2026-12-19.
- Recommendation: do not retarget to Sites/D1 or a different Vercel project. Production Vercel is **go-mates** (`prj_JPhEuLt31lf3rtPrx1mz60esATKn`), not tripplan-blond.
- Verification: re-read those files before stack-sensitive work.
- Status: LOCAL_ONLY

## TP-UI — Frontend conventions

- Scope: `frontend/`
- Authority: local convention from `frontend/README.md` and `AGENTS.md`
- Source: `/agent/repos/trip-plan/frontend/README.md`, `.agents/rules/ui.md`
- Official docs (not retrieved this run): [Vite 7](https://vite.dev/guide/), [React 19](https://react.dev/)
- Status: LOCAL_ONLY (official docs UNVERIFIED)

## TP-BE — FastAPI conventions

- Scope: `backend/`
- Authority: `backend/README.md`
- Source: `/agent/repos/trip-plan/backend/README.md`, `.agents/rules/be.md`
- Official docs (not retrieved this run): [FastAPI](https://fastapi.tiangolo.com/)
- Status: LOCAL_ONLY (official docs UNVERIFIED)

## TP-SQL — Supabase schema boundary

- Scope: `supabase/`
- Authority: `supabase/README.md`
- Source: `/agent/repos/trip-plan/supabase/README.md`, `.agents/rules/sql.md`
- Observed MCP identity (read-only list, 2026-12-19): project **Trip Plan** ref `masnngrrwzauasthfflt`, region ap-south-1, ACTIVE_HEALTHY. Confirm with owner before any write. A second org project `longle997's Project` (`tuepvztsjftxdynjkpvm`) is INACTIVE.
- Status: LOCAL_ONLY

## TP-DEPLOY — Vercel production identity

- Scope: production hosting
- Authority: owner confirmation + Vercel MCP read
- Source: Vercel `get_project` on `prj_JPhEuLt31lf3rtPrx1mz60esATKn` this run: name `go-mates`, production domain `go-mates.vercel.app`, latest production deployment READY, SSO protection enabled, Node 26.x. Local docs/README specify Node 22.12+.
- Recommendation: never deploy or retarget to tripplan-blond. No setup-time deploy.
- Status: LOCAL_ONLY

## TP-DESIGN — Design source of truth

- See [design/README.md](design/README.md)

## TP-REQ — Product requirements

- Scope: behavior and access model
- Source: [docs/knowledge/README.md](../../docs/knowledge/README.md) (authoritative loading matrix after main's knowledge PR). Historical tickets remain in `docs/superpowers/requirements/`. Current source and owner decisions take precedence over stale Sites/D1 text.
- Status: LOCAL_ONLY

## TP-CTX — Old context bundle

- `.ai-sdlc/context/` generated 2026-12-04 against HEAD `bb72c8fa` and claims no React/FastAPI directories. Live tree has `frontend/`, `backend/`, `supabase/`, `vercel.json`. Do not use as current architecture.
- Status: STALE

## Business routing

Use `docs/knowledge/` (especially `business-rules.md` and `domain-model.md`) plus live source. B0–B3 routing still applies via `.agents/workflow/project-knowledge.md`.

## Design routing

See [design/README.md](design/README.md). Small-project compact guide; Figma remains authoritative.
