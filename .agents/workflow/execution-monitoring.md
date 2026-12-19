# Execution monitoring — shared progress contract

Read section 1 and the relevant stage row at invocation; load other applicable sections at the event, not every workflow's details. Read sections 3–6 when delegation, reporting, persistence or final handoff applies. This is an event-driven reporting protocol, not a process monitor, scheduler, extra agent, tool, or authorization. Native agent/host capabilities determine what is observable. Keep the user's existing approval gates, evidence rules, permissions, and workflow-specific stages. No chain-of-thought or hidden reasoning; report observable actions, results, decisions, and next steps.

## 1. Report at meaningful events

- Start: announce workflow/mode, task scope, first actual stage and executor. Do not claim a tool or worker is running before dispatch. Show the upcoming stage sequence once if useful; mark future work planned, not running.
- On entering a stage: report its ID, objective, executor, affected root/slice, and current action. On completion: report the exit result, evidence/limitations and next stage. Combine exit and entry in one short update when possible. Repeated activities in a stage use the same ID.
- At actual worker dispatch, return, failure, cancellation or handback: report role, scope and observed status. At significant test/check results, discovery findings, changed scope, or invalidation: report actual evidence and consequence. Do not narrate every file read or command. For a long operation, give a status before invoking it and another at the next available meaningful event; if host supports incremental updates, use them while available. No promise of periodic updates during a blocking tool call or while the session is closed.
- Before every approval: report AWAITING_APPROVAL, exact decision/revision and what is not yet authorized. Stop; do not show downstream work as active. On resume, show reconciliation and identify which evidence is stale or missing before continuing.
- If blocked: state observed blocker, impacted stage/worker, safe next action, and whether other already-approved independent work can proceed. If canceled, partial or interrupted, label the last known status honestly. Final: report actual outcome, executor summary, checks, unresolved items, and next action. Audit/explanation completion is not delivery readiness.

Use host-native visible progress/task UI if it accurately conveys these fields, otherwise ordinary chat progress messages. Do not require a special UI, terminal dashboard or live refresh. Keep routine updates roughly 1–4 short lines; combine small steps for Quick/focused questions, never omit approval, material blocker or actual delegation events. No duplicate update solely for elapsed time. Never invent percentages, ETAs, hidden reasoning, token counts or telemetry. Counts may be shown only with an actual defined denominator (e.g. 2 of 4 approved slices verified); not a time estimate or overall percent complete. Do not use timestamps unless observed.

## 2. Stage IDs (map to existing workflow headings, not additional gates)

| Workflow / mode | Stage sequence |
|---|---|
| Feature Quick | Q1 scope / brainstorming → Q2 simple plan.md / Stop 1 → Q3 implementation → Q4 independent review and report / Stop 2 |
| Feature Standard | S1 discovery / brainstorming → S2 internal requirements analysis → S3 plan.md / Stop 1 → S4 implementation → S5 integration/review → S6 report / Stop 2 |
| Feature Extended | E0 baseline → E1 write intent.md / approval → E2 write spec.md / approval → E3 write plan.md / Stop 1 → E4 implementation confirmation → E5 independent review → E6 report / Stop 2 |
| Fix bug | B1 establish defect → B2 diagnose/plan / Stop 1 → B3a regression and repair → B3b verification and independent review → B4 report / Stop 2 |
| Explain code (both modes) | X1 scope → X2 source investigation → X3 compose explanation/diagram → X4 evidence validation and answer |
| Documentation onboarding | DOC1 scope → DOC2 business/source discovery → DOC3 guide draft → DOC4 evidence check → DOC5 approved local save (preview ends after DOC4) |
| Documentation business | BG1 scope → BG2 business evidence → BG3 source trace → BG4 analysis → BG5 draft → BG6 evidence/audit/preview → BG7 approved Stop 0 knowledge save (preview/audit end by BG6) |
| Enhance UI | U0 environment → U1 browser baseline → U2 audit → U3 design brief / image generation and selection (redesign) / Stop 1 → U4 implementation → U5 visual verification/review → U6 acceptance/report / Stop 2 |
| Manual provider maintenance | M1 inventory → M2 compare → M3 report (check ends) → M4 update proposal / Stop 0 → M5 stage/validate/activate → M6 final report |
| Refactor code | R0 stack/scope → R1 select practices → R2 inspect/triage → R3 proposal (audit ends; apply Stop 1) → R4 implementation → R5 verification/review/report / Stop 2 |

Shared labels: RESUME for reconciliation, D1 for authorized commit/push/PR/MR, D2 for authorized issue update (Stop 3). Use D1/D2 only if the invoked workflow already permits those actions and actual permission exists; display pending approval before invoking them. A declined/skipped optional delivery is not failure of local work. Mode-specific requirements remain authoritative; feature planning uses the actual artifact stages in state.json, while Q/S/E labels provide finer visible progress. No new stage can authorize actions. UI audit-only ends at U3; refactor audit ends at R3; explain ends at X4. Never enter delivery for read-only work.

## 3. Executor identity and delegation

Main agent owns coordination, integration, approvals and reporting. Identify each actual executing actor as `MAIN`, `SUBAGENT`, `HUMAN`, or `UNKNOWN` (e.g. insufficient host visibility). Include role/name, host worker/session reference and actual model only if safely exposed and observed. A role file, requested model, tool name, CLI process, or separate terminal is not proof of a distinct agent. Report requested model separately as requested, not actual; redact opaque sensitive IDs. Commands are tools invoked by an executor, not workers. A main-agent action using a role's instructions remains MAIN (inline role: ...). For explain-code and documentation, do not dispatch builders/test runners or add any new delegation permission; use main agent's static investigation.

Use actual native dispatch results as evidence of a distinct worker. Before dispatch, report planned role/scope; after acceptance report DISPATCHED (not necessarily actively running), and RUNNING only when host reports that or a live execution event establishes it. A blocking call may only expose dispatch and return; do not guess intermediate activity. A worker's own report is a claim until parent reconciles it against real diff/check evidence. Use RETURNED_UNVERIFIED for returned but unreconciled work; after reconciliation record COMPLETED, BLOCKED or FAILED as applicable. Distinguish idle, canceled, and unknown rather than implying ongoing background work. If host does not expose current worker status, state last observed event and UNKNOWN; do not poll private state or infer from silence.

For parallel work show separate active rows keyed by slice/worker, including root, status and dependencies. Claim parallel execution only if host actually supports and observes overlap; otherwise report sequential/planned. Parent must preserve approved exclusive write scopes. Do not create sub-agents simply to make monitoring more interesting. Independent reviewer must be distinct from builder with actual dispatch or human evidence; if absent report UNVERIFIED and block readiness under shared rules. No fallback main-agent self-review can pass independence.

## 4. Compact update format

```text
[implement-feature · standard | S4 · Implementation | IN_PROGRESS]
Executor: SUBAGENT / backend-builder (actual model: unknown)
Activity: SL-02 / be — implement approved expense calculation.
Latest evidence: regression test RED, expected assertion failed; next: implement and rerun.
```

Before dispatch say `Executor: MAIN (coordinating); backend-builder planned`. After actual dispatch but before any status is visible say `backend-builder — DISPATCHED; live activity not exposed`. For a simple explanation combine X1/X2 when small and report the actual evidence, then answer at X4. For blocked approval:

```text
[refactor-code · apply | R3 · Proposal | AWAITING_APPROVAL]
Executor: MAIN. Findings RF-01 and RF-03 proposed; no source edits.
Decision: approve exact scope and verification plan; next: R4 only after approval.
```

Allowed visible stage statuses: PLANNED, IN_PROGRESS, AWAITING_APPROVAL, COMPLETED, BLOCKED, FAILED, CANCELLED, UNKNOWN, NOT_APPLICABLE. Stage COMPLETED means actual exit criteria met, not merely that a worker returned. Check outcomes use existing PASS/FAIL/NOT RUN/UNVERIFIED/NOT APPLICABLE vocabulary. Distinguish stage status, worker status, check outcome, and authorization. Never turn a pending check into PASS.

## 5. Persistence and resume

Feature: use the existing [task record](../skills/implement-feature/references/task-record.md) and its state.json and plan.md journal only. After task-folder grant and at existing meaningful checkpoints, persist the monitoring projection described there: visible step, last observed executor/activity, active dispatches and evidence/next action. Update at meaningful stage/worker/check events when persistence is available, coalescing related events; don't create separate logs or rewrite the plan contract. The main agent is sole writer. Before folder grant, use chat only. Durable state is the last recorded observation, never a live worker process list; on resume mark prior live activity UNKNOWN until verified, reconcile actual source/checks and approvals, and do not replay side effects. If required state writes fail, honor the existing feature blocker. Old records can be read without the optional monitoring field; add it only during an authorized normal update, no bulk migration.

Fix-bug, refactor-code and enhance-ui: use chat by default, and only update an existing approved task note if the workflow already allows it. No new notes or state files solely for monitoring. Explain-code and refactor audit: chat only unless separate explicit artifact permission; explain-code never writes as part of this workflow. No background agent/service, auto-install, network call or telemetry upload. Do not log private payloads, credentials, raw sensitive command output, or hidden reasoning. Store minimal evidence references, not full outputs. A read-only progress report never authorizes a write.

## 6. Final handoff

Summarize actual stage reached, result/limitations, executed roles (main vs genuinely dispatched workers), actual tests/review, pending approvals, and next safe action. For feature link the confirmed task record path and revision; for explanation give the source-grounded answer with a short investigation summary if useful. For short requests fold monitoring into the answer rather than adding boilerplate. If no sub-agent was used, state `Main agent only` where useful; no implication of missing review for read-only tasks. If host lacks visibility or cannot stream progress, disclose that and report observed events at return. Never claim the protocol is a deterministic execution engine or live cross-host monitor.

## Feature brainstorming activity
Use existing Q1/S1/E1 IDs (E0 is baseline preflight). During the first substantive discovery activity report `Brainstorming`, actual selected provider/load mode (native invocation, reference use, or built-in fallback), main agent as interview owner, and only observed bounded research workers. On each meaningful decision round, report settled/open decision IDs, relevant evidence and next action; use awaiting approval/decision status when waiting for developer. Record into existing feature state/journal only with record-write authority. For new Quick/Standard, discovery and requirements are internal to plan; no separate understanding gate. At document approvals show path/revision, precise question and material blockers only; no document echo or summary. No extra stage enum, no invented question count, no redundant updates. See [feature brainstorming](../skills/implement-feature/SKILL.md).

## UI mode and cross-page activity
For enhance-ui report actual `preserve`/`redesign` and audit-only flag. U1/U2 report route inventory coverage (inspected, sampled, blocked, pending) and group IDs, actual research executor; U2/U3 redesign reports brief, provider capability/actual invocation or fallback, concept revision and awaiting selection/Stop 1 separately. U4 report approved group/consumer currently being changed; U5 actual route/state evidence and concept mismatch status when relevant. Do not claim provider is a subagent or invent coverage counts; no new monitoring files.

## Manual provider maintenance activity
For `update-skills` report mode, selected binding(s), actual main-agent stage M1–M6, observed source/closure evidence, comparison coverage and pending Stop 0. Check ends at M3 without writes; upgrade enters M5 only after exact approval. Report failed/blocked validation and actual effective pin; do not call an update available until relevant change is verified. No subagents, no feature-state or monitoring file; chat only. Authorized network reads and provider configuration changes are governed by the maintenance skill, not by monitoring; never run periodic checks or background jobs.

## Onboarding documentation activity
Report project/module scope, preview/save/refresh, inspected roots and business/source coverage, actual `business-analysis`, selected research (`code-research` or `explain`), and selected composition (`documentation-onboarding` or `documentation-page`) provider/mode/revision or fallback, and unresolved business/source gaps at DOC1–DOC4. Main agent only; no duplicate X-stage invocation when reusing explain-code method. In save/refresh report exact proposed Markdown destinations and draft revision awaiting Stop 1, then actual saved/read-back evidence or partial failure at DOC5. Preview ends after DOC4. Chat monitoring only; no new state/log or delivery stages. Never imply source/test execution or diagram rendering from static review.

For U3 redesign, report the actual selected specialist binding/mode separately from the actual design-image tool, generation authorization pending/approved, returned image IDs/revisions/viewability, user selection pending/confirmed and separate Stop 1. Count only observed generated images, not requested variants or inaccessible jobs. Tool generation is not a subagent. On unavailable image, report blocked or explicit reduced-assurance alternative; never claim an image was viewed or accepted without evidence.

## Adaptive feature UI activity
Retain Q/S/E stage IDs and existing state/journal; report impact U0–U3 (not standalone stage), dimension evidence/unknowns, route, confirmation, reassessment and next action. For U1–U3 report actual baseline/consumer coverage, proposal and provider/tool/fallback, pending generation grant and exact image selection when applicable, Stop 1, actual visual check/viewport, independent review, mismatch and final acceptance status. Distinguish NOT APPLICABLE absent baseline from unavailable existing baseline. No invented screenshots, executor/model claims or extra monitoring file.

## Business knowledge activity
For explicit documentation business report BG1 scope, BG2 authority research, BG3 source trace, BG4 analysis/clarification, BG5 draft, BG6 evidence/audit/preview (ends here), BG7 exact Stop 0 publication (only approved). Main only, actual provider/mode/revision/fallback and selected domain coverage, unresolved conflicts and confirmed vs observed status, exact proposed/saved paths and read-back; no new state or delivery. Ordinary tasks report B0–B3 or UNKNOWN, selected domain/rule references and material conflicts/refresh recommendation only at meaningful transitions; no duplicate logs or automatic BG activity.

## Visual assurance activity (v2.19)
For standalone enhance-ui and feature U1–U3, at existing meaningful events report actual similar-control candidate/consumer coverage (discovered, inspected, sampled, excluded, affected, verified, blocked with reason), design contract decisions and representative-slice result when applicable. During visual correction report actual mismatch ID, scope, screenshot evidence and shared round count, not every CSS edit. Final report separate F/V/C outcomes, contextual L1–L4 evidence paths, unresolved findings, snapshot and independent review/acceptance. No invented counts or screenshots, no full audit dump if accessible approved records exist; no mandatory monitoring file. See [visual assurance](../skills/enhance-ui/references/visual-assurance.md).
