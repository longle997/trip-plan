<!-- PLAN-CONTRACT-START -->
# Plan: <feature>

Revision: 1  
Based on: <request and authority; Extended: approved intent/spec revisions and identities>

## Goal and scope
<One short paragraph: intended behavior, affected areas and exclusions. Standard includes concise requirements, applicable B/U routing and decisions. Extended references approved intent/spec rather than repeating them.>

## Files to change
| Root / path | Change |
|---|---|
| <actual path> | <specific change or new file> |

## Implementation sequence
1. <SL-01: smallest coherent step, dependencies and relevant ACs>
2. <Next step if needed>

## Risks and decisions
<Only material alternatives, constraints, business/technical rules, security, compatibility, UI/shared consumers and migration implications. Identify blockers and owners. Include selected design reference if applicable.>

## Proof
<Standard: one canonical AC list with observable expected results and matching checks; Extended: reference existing ACs. Record actual approved commands, cwd, expected assertions, regression/integration/browser proof, test-first/frozen-proof strategy, independent reviewer and applicable exceptions.>

## Approval scope
<Exact allowed/excluded paths, branch/worktree and local check authority, relevant policy/provider/knowledge identities. Include exact UI design/proof and other execution-critical references where applicable. No external actions implied.>

<For UI only: compact design contract (must match/flexible/must preserve), affected/similar consumer coverage and F/V/C proof per visual assurance; representative-first for large redesigns. Reference canonical ACs, omit if not applicable.>

<!-- PLAN-CONTRACT-END -->

## Part B — Execution journal (not part of approved design contract)

Append actual evidence, do not rewrite history. Reference this section from state.json. Do not fill unexecuted checks with invented results. Keep the latest checkpoint summary in state.json, not inside Part A.

<details>
<summary>Execution progress, evidence, review and delivery history</summary>

### Slice checkpoints

| Entry ID | Slice / AC | Root snapshot | Actual changes / command and result | Status / limitation |
|---|---|---|---|---|

### Acceptance and regression evidence

| Evidence ID | AC / check | Expected | Actual command/cwd/result | Snapshot | Status |
|---|---|---|---|---|---|

### Visual verification (if applicable)
Record actual route/consumer, viewport/state, comparable before/after screenshot/check references, snapshot, UX AC, expected/actual L1–L4 contextual findings, separate F/V/C outcomes, mismatch disposition, coverage and final visual acceptance receipt reference where required. No mockup substituted for runtime evidence.

### Independent review and disposition

Record reviewer dispatch evidence, snapshot identity, findings, disposition, subsequent verification and fresh review as applicable.

### Decisions, blockers and invalidations

Record material changes, old/new revisions, invalidated approvals and next action. Do not put secrets or raw sensitive logs here.

### Delivery and issue updates

Record approved action identity, actual result, commit/PR/MR links and status per root; never record planned actions as successful. Later local receipts are not automatically included in the commit they describe.

### Monitoring observations (use existing journal entries)
For material slice/worker transitions, include actual executor kind, role, observed dispatch/return status, safe observation reference and reconciliation outcome in the existing checkpoint/review entries. Model only when observed. No duplicated status ledger, secret logs, or change to the contract region.

### Lifecycle evidence (existing journal)
Record proof capture/verification identities and actual commands, scope drift classification and disposition, policy changes and affected revisions, review pass/severity and CI/remote review status when observed. Distinguish local readiness, PR creation, merge and deployment; no inferred production state. Incident feedback/eval candidate only when supplied/requested. Do not modify the contract region for journal-only entries.

</details>
