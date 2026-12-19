# TripPlan project instructions

Workflow home for the v2.19 SDLC kit. Compact execution contract: `.agents/workflow/execution.md`. Knowledge index: `.agents/knowledge/README.md`. Provider registry: `.agents/providers.json` (bindings empty until Stop 0 acquisition).

## Repository map

| Alias | Path relative to home | Git root | Access | Allowed application paths |
|---|---|---|---|---|
| home | . | trip-plan | writable | config/docs listed below; not product UI unless a task grants it |
| ui | frontend | trip-plan | writable | `frontend/` except secrets, `node_modules`, `dist` |
| be | backend | trip-plan | writable | `backend/` except `.env`, `.venv`; `backend/my-project/` is an unused stub |
| sql | supabase | trip-plan | writable | `supabase/migrations/`, `supabase/tests/` |
| terraform | — | — | excluded | not in this repo |

Single Git repository: `https://github.com/longle997/trip-plan`. Do not treat parent folders or the project store as application roots.

## Stack (confirmed)

Vite SPA (React 19.2.3, Vite 7.3.1, JavaScript) + FastAPI + Supabase + Vercel. Do not invent another stack. Production Vercel project is **go-mates** (`prj_JPhEuLt31lf3rtPrx1mz60esATKn`, `go-mates.vercel.app`), not tripplan-blond.

- Demo trips and uploads use browser IndexedDB. HTTP/Supabase via FastAPI is implemented in-repo; verify live contracts before depending on a description.
- Keep credentials and privileged keys out of frontend code. Preserve access controls, share-link behavior and trip data.
- Design source of truth: [TripPlan · Clickable UI Reference](https://www.figma.com/design/tuoI2lJLWpT4p3o6GWWhmM/TripPlan-%C2%B7-Clickable-UI-Reference?node-id=0-1) (fileKey `tuoI2lJLWpT4p3o6GWWhmM`).

Treat `.ai-sdlc/context/` as stale navigation; check live source. Preserve existing uncommitted and untracked work.

## Checks

| Area | Command | Working directory |
|---|---|---|
| Frontend | `npm test` then `npm run build` | `frontend/` |
| Backend | `python -m unittest discover -s backend/tests` | repository root |
| Harness fixtures | `python3 -m unittest discover -s tests/sdlc -v` | repository root |
| Schema SQL | `supabase/tests/schema_integrity.sql` | isolated disposable DB only |

Node 22.12+ locally (this host: 22.24.0). Python 3.10+ (this host: 3.12.3). Do not install dependencies, apply production migrations, or deploy as an implicit step.

## Daily Cursor skills (v2.19)

Canonical skills live under `.agents/skills/`. This host discovers that directory; do not add duplicate `.cursor/skills` wrappers. Explicit invocation only.

| Task | Invoke |
|---|---|
| Feature | `/implement-feature quick\|standard\|extended <goal>` |
| Bug | `/fix-bug <symptom>` |
| Explain (read-only) | `/explain-code simple\|technical <question>` |
| Refactor | `/refactor-code <scope>` |
| UI | `/enhance-ui preserve\|redesign [audit] <goal>` |
| Docs (manual) | `/documentation project\|module …` |
| Provider refresh (manual) | `/update-skills check all` |

Fallback: read the matching `.agents/skills/<name>/SKILL.md` and forward the original arguments. Feature task-record parent: `.sdlc/changes/` (reuse existing convention; do not migrate old records). New Quick/Standard records are `plan.md` + `state.json` in a new unique folder; Extended adds `intent.md` and `spec.md`. Old Codex records keep their original files and approvals.

Roles: `.agents/roles/` with thin Cursor agents in `.cursor/agents/`. Area rules: `.agents/rules/{ui,be,sql}.md`. Independent review remains mandatory for Feature/Bug code changes; if a distinct reviewer session cannot be verified, report `INDEPENDENCE: NOT VERIFIED` and `REVIEW: PENDING`.

## Preserved Codex harness

Do not delete or rewrite `.agents/skills/sdlc-*`, `.codex/`, or existing `.sdlc/changes/` records. On Codex, continue `$sdlc-work` as documented in `README.md` and `docs/codex-sdlc/README.md`. Use `$sdlc-work` on Cursor only when the user explicitly requests that coordinator.

## Tools (non-secret)

| Capability | Decision | Adapter / evidence | Status |
|---|---|---|---|
| source-control | reuse | Git 2.43.0, GitHub `longle997/trip-plan` | READY (read/smoke) |
| source-discovery | reuse | host search + ripgrep | READY |
| issue-read | reuse / manual | GitHub Issues or supplied ticket text | READY for supplied text |
| remote-review | reuse | GitHub + `ManagePullRequest` on this host | READY (this host) |
| runtime/build | reuse | Node 22.24.0, Python 3.12.3, Vite 7.3.1, FastAPI pin | READY locally; Vercel Node 26.x OBSERVED |
| tests/validation | reuse | commands above | configured; full suite NOT RUN this setup |
| local-app | reuse | `frontend`: `npm run dev`; `backend`: uvicorn on `:8000` | PENDING smoke (processes not started) |
| browser-observe | reuse | Playwright MCP + computer-use; `playwright` is a frontend devDependency | PENDING visual smoke |
| design-image | reuse Figma MCP | authenticated handle Long; file pages listed | PENDING synthetic generation smoke (paid/write) |
| ui-concept provider | deferred | no binding | PENDING |
| specialist providers | deferred | `.agents/providers.json` bindings `[]`; built-in fallback | PENDING acquisition |
| Deep Wiki / domain-modeling | deferred | local documentation fallback | skipped until Stop 0 |
| frozen-file guardrail | disabled | optional kit script not copied | skipped |
| Codex CLI host | preserve existing | `.codex/` already present | PENDING on Long's Codex session |

Never store tokens in this file. Production writes, Vercel deploy, and Supabase SQL are not setup actions.

## Artifact authorities

| Artifact | Authority / location | Owner |
|---|---|---|
| Requirements | `docs/superpowers/requirements/` and live source | Long |
| Design | Figma fileKey `tuoI2lJLWpT4p3o6GWWhmM`; Grok Build `preferences.md` when mounted | Long |
| Plan / task records | `.sdlc/changes/<id>/` | Long (Stop 1) |
| Production Vercel | go-mates `prj_JPhEuLt31lf3rtPrx1mz60esATKn` | Long |
| Kit / providers | this AGENTS.md + `.agents/providers.json` | Long (Stop 0) |

No deployment or rollback from setup. Optional CI: none present (`.github/workflows` absent).

## Onboarding

Existing: `README.md`, `frontend/README.md`, `backend/README.md`, `supabase/README.md`, `docs/codex-sdlc/README.md`. No new onboarding guide was generated.
