# TripPlan knowledge

Snapshot: application tree at `529b2bf` (the PR's original parent), statically inspected. This is not a runtime or visual verification. The original checkout contains uncommitted backend environment changes and task records; they are not represented as baseline behavior. New developers: read [product](product-overview.md), [architecture](architecture.md), [development](development-guide.md), then [testing](testing.md).

**Evidence labels:** VERIFIED means supported by inspected source/test, not runtime-tested; APPROVED requires explicit product authority; INFERRED is a plausible interpretation; HISTORICAL is superseded or potentially stale; UNKNOWN needs confirmation. Current source and migrations govern implemented behavior; explicit approved requirements govern intent. Resolve conflicts with the owner, rather than treating older documents as current.

## Task-based loading

Read this index, identify the task and affected domains, load only the indicated documents and relevant sections, inspect actual source, and expand for dependencies, ambiguity or risk. Reuse unchanged documents within a session.

| Task | Required | Optional / when to expand | Source entry points |
|---|---|---|---|
| Feature | [catalog](feature-catalog.md), [rules](business-rules.md) | [domain](domain-model.md), [architecture](architecture.md) for affected boundaries | `frontend/src/main.jsx`, `backend/app/main.py` |
| Bug | [catalog](feature-catalog.md), [testing](testing.md) | [rules](business-rules.md) or [API](api-contracts.md) for implicated behavior | relevant component and corresponding tests |
| UI/UX | [UI](ui-ux.md), [catalog](feature-catalog.md) | [rules](business-rules.md) for changed interactions | `frontend/src/styles.css`, affected component |
| Refactor | [architecture](architecture.md), [testing](testing.md) | [rules](business-rules.md) if behavior crosses domains | affected modules and callers |
| Database | [data](data-model.md), [rules](business-rules.md) | [API](api-contracts.md), [domain](domain-model.md) when contracts change | `supabase/migrations/`, `backend/app/store.py` |
| API | [API](api-contracts.md), [architecture](architecture.md) | [data](data-model.md), [rules](business-rules.md) for affected models | `backend/app/main.py`, `frontend/src/service.js` |
| Auth/access | [rules](business-rules.md), [API](api-contracts.md) | [data](data-model.md), [testing](testing.md) for persistence and proof | `backend/app/auth.py`, `membership.py`, `store.py` |
| Testing/debugging | [testing](testing.md), affected [catalog](feature-catalog.md) section | [architecture](architecture.md) when crossing layers | `frontend/src/*.test.js`, `backend/tests/` |
| Architecture | [architecture](architecture.md), [decisions](decisions.md) | [data](data-model.md), [API](api-contracts.md) when affected | `vercel.json`, application entry points |
| Onboarding | [product](product-overview.md), [architecture](architecture.md), [development](development-guide.md) | other sections by interest | root READMEs |

Scenarios checked by inspection: a color adjustment loads UI and the stylesheet; a stale-save defect loads rules, API, testing and store; a migration loads data, rules and migrations, then API when it changes a contract.

Update only affected knowledge with behavior, contract, data, architecture or UI changes in the same task. Cite source and tests; mark unknowns, avoid copying secrets, and revisit stale claims when code changes. Do not regenerate the entire collection for a small change. [Coverage and gaps](decisions.md#coverage-and-gaps).
