# Decisions, conflicts and coverage

## Known decisions and questions

- **VERIFIED:** connected mode uses backend authorization and private storage; browser demo uses separate IndexedDB persistence. See [architecture](architecture.md). Historical rationale is **UNKNOWN**.
- **VERIFIED:** optimistic revision locking rejects stale changes. Consequence: clients must refresh/reconcile conflicts rather than silently overwrite. See [API](api-contracts.md).
- **HISTORICAL:** the tracked [.ai-sdlc context](../../.ai-sdlc/context/index.md) is an older navigation map; it must not supersede current code. Older design materials under [requirements](../superpowers/requirements/README.md) and `docs/superpowers/specs/` may reflect prior plans; compare their approval and revision with implementation before relying on them. Specific approval status and product rationale are **UNKNOWN**.
- **UNKNOWN:** approved design reference status and visual fidelity; links are recorded in [UI](ui-ux.md). **UNKNOWN:** actual end users, commercial assumptions, complete product non-goals, and ballot comment/API discrepancy.
- Original checkout backend environment changes and untracked task records were not part of baseline `529b2bf`; do not represent them as committed behavior. Reconcile before documenting newer revisions.

## Coverage and gaps

| Area | Inspected sources | Generated documentation | Status / remaining gaps |
|---|---|---|---|
| Product and feature inventory | frontend components, model, API, README | [product](product-overview.md), [catalog](feature-catalog.md) | PARTIAL: feature-specific permissions and every edge path need further tracing. |
| Domain and rules | schema, membership, settlement, import | [domain](domain-model.md), [rules](business-rules.md) | PARTIAL: complete itinerary, vote, import and deletion rules not exhaustively checked against tests. |
| Architecture and data | service, main, base and later migrations, READMEs | [architecture](architecture.md), [data](data-model.md) | PARTIAL: full column dictionary and all migration relationships pending. |
| API | route declarations and error mapping | [API](api-contracts.md) | PARTIAL: per-endpoint response schemas and authorization need complete review. |
| UI/UX | styles, component names and tests | [UI](ui-ux.md) | PARTIAL: full states, spacing and design comparisons not verified. |
| Development and testing | READMEs, package scripts, test inventory | [guide](development-guide.md), [testing](testing.md) | Static only; no tests, builds or rendered visual checks run. |
| Historical reconciliation | legacy context and existing requirements identified | This document | PARTIAL: individual requirements and approvals not exhaustively compared. |

This is an initial source-grounded knowledge base, not a complete coverage certification. Complete the gaps before relying on it as comprehensive documentation.
