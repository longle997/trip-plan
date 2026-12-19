# Dot development setup — Stop 0 proposal

Status: revised draft, awaiting approval. No configuration changes are authorized by this document. Discovery and exact content review remain necessary before any dependent action.

## Architecture and authority

Dot is the main orchestration and execution agent. It manages GitHub issues and pull requests, prioritization, Figma retrieval, Gmail notifications, development tools, task execution, checkpoints and supervision. Dot selects the appropriate engineering workflow and reads its relevant instructions and references before acting. Missing required capabilities block the affected work; they are never silently skipped.

The independent Agent SDLC kit is the reusable source for engineering stages, approvals, implementation and verification standards, task records and evidence. Generic kit instructions remain tool- and project-agnostic. TripPlan-specific integrations and policies belong in TripPlan. This setup does not modify the upstream kit or copy its complete distribution into TripPlan.

Canonical reference proposed: `https://github.com/longle997/ai-sdlc-workflow` at immutable commit `a6b9a08759f0c078ab80db1104859438e8c3d24b`, identified by the retrieved distribution as v2.19. Dot must obtain read access to that exact revision and verify its identity before relying on it. A link alone does not establish Dot access. When unavailable, dependent work is blocked until access or an explicitly approved equivalent reference is available.

## Existing configuration reconciliation

- Preserve the existing Codex `.agents/` v2.19 installation, project customizations, provider bindings, `.codex/` configuration, and historical `.sdlc/` and `docs/development/` records. Validate the installed runtime against the pinned kit and test discovery where supported; do not reinstall merely because a copy exists. Report discrepancies for separate approval.
- The current `.agents/README.md` records a v2.9 installation refreshed to v2.19. Seven requested workflow skill files exist, but file presence does not establish successful discovery, provider readiness, or compliance. Old ai-sdlc plugins are disabled in local Codex config; verify activation paths without enabling or removing anything.
- Legacy v1.2 kit files and `.ai-sdlc/context` are tracked deletions in the existing dirty working tree. Preserve those deletions and other user work; inspect historical contents from Git without restoration. Reuse relevant knowledge with provenance, and do not silently revive a competing workflow.
- `.agents/`, `.codex/`, `.ai-sdlc/` and `.sdlc/` are currently ignored, although some historical files remain tracked. Local Codex configuration cannot be assumed available to Dot or a fresh clone. The tracked TripPlan policy points to the independent pinned kit; it does not claim to install the kit in Dot.
- Existing task records describe unfinished or locally completed work, including excel-import awaiting evidence, animation blocked in review, and section-search with unverified visual evidence. Reconcile each with current code and actual approvals before resuming; do not migrate or overwrite records.
- The worktree contains unrelated application changes. Preserve them. The requested `chore/dot-development-setup` branch should be created only using an agreed safe baseline that does not accidentally include unrelated work; isolated checkout implications for ignored files must be addressed first.

## Proposed TripPlan files

These are proposed paths and purposes, not permission to write. Exact content and any additional changes will be reviewed at the applicable gate.

| Action | Path | Purpose |
|---|---|---|
| Create | `docs/dot/README.md` | Compact entry point, source-of-authority hierarchy, pinned kit reference and progressive-loading index. |
| Create | `docs/dot/operating-framework.md` | Dot-specific GitHub backlog, readiness, prioritization, dependencies, governance, evidence, blockers, session handoff and reporting; Gmail notification policy without sending or automation. Refer to kit workflows instead of restating them. |
| Create | `docs/dot/knowledge.md` | Concise source-linked product, technical and UI knowledge index; distinguish verified facts from owner decisions and missing Figma references. Reuse existing sources, splitting only if warranted. |
| Create | `docs/dot/permanent-instructions.md` | Short, copy-paste-ready Dot role, pinned reference, boundaries, verification and escalation instructions. |
| Create | `docs/dot/capabilities.md` | Separate installation, authentication, access and validation status for each relevant environment; blockers, manual steps and fallbacks. |
| Create | `docs/dot/setup-report.md` | Final evidence, limitations, reviewed changes and unresolved decisions after validation. |
| Modify, if needed | `AGENTS.md` | Minimal reference to the tracked Dot policy and pinned independent kit; retain existing Codex and project-specific instructions. Review exact patch first. |
| Preserve | `.agents/`, `.codex/`, `.sdlc/`, existing development records and user changes | No cleanup, migration, reinstall or overwrite is proposed. |

This proposal file is the only setup document written so far. No application changes, upstream kit changes, dependency installations or scheduled automations are proposed.

## Dot operating policy to develop

GitHub Issues is the authoritative backlog; existing SDLC task records are the engineering checkpoint and evidence mechanism, not a competing backlog. At session start Dot reads current instructions, reconciles the latest checkpoint, issues, pull requests and approvals, and resumes authorized unfinished work before selecting another ready task. At meaningful stages and before stopping, it records verified progress, evidence, decisions, blockers and a concrete next action in the existing task record mechanism. Exact write grants and kit gates still apply.

Dot can investigate, plan, implement authorized work, test, create development branches, and prepare delivery within the approved scope. It requests approval for changed requirements, expanded scope, significant design or architecture decisions, merging, production deployment, destructive database operations, paid services and unapproved dependencies. Silence is not approval. Delivery remains subject to applicable kit gates and explicit user authorization. A blocker is recorded and reported; independent authorized work may continue where possible.

Completion requires evidence for all acceptance criteria and independent review where supported. UI work separately verifies functionality, visual fidelity and cross-page consistency, including desktop/mobile and before/after evidence where applicable; approved Figma references are compared when available. Missing required visual or review capabilities are reported as blocked or unverified. Representative major redesigns require approval before broad application. Plans and detailed reports are file-first; chat carries concise status, decisions and blockers. Gmail notification policy is prepared only; sending and automation are outside setup scope.

## Capability and evidence gaps

- The official kit repository resolved to the pinned commit during read-only discovery; Dot's ability to retrieve that commit and its actual tools, permissions and persistence are unknown.
- `gh` is not installed in the current environment. GitHub issue/PR access and authentication, Figma references and access, Gmail access, and Dot browser and independent-review capabilities are unverified. Installation, authentication and functional verification must be reported separately.
- No approved Figma link was established in initial searches. Product and design decisions lacking evidence need owner confirmation. Actual source, historical context and provider closures still require bounded inspection before final knowledge and validation claims.
- Static skill-file presence is not host invocation evidence. Validate Codex and Dot separately; report unsupported requirements rather than treating one host as proof for the other.

## Approval and execution boundaries

The official v2.19 setup process requires an exact Stop 0 manifest with action IDs, sources, destinations, effects, validation and explicit approval. This proposal establishes the architecture and intended file inventory; exact file contents, validation operations, any checkpoint, and any changes to local configuration require a concrete manifest or separate approval where applicable. No upstream modifications, destructive cleanup, installations, production actions, issue changes, notification sends or automations are included.

After approval, prepare and validate the approved files, report limitations and review the complete diff. The earlier instructions both request delivery and say to stop for review before committing; therefore request explicit delivery approval before commit, push or PR creation. Never merge without separate approval.

## Requested repository cleanup — proposed scope

The developer also wants obsolete Agent SDLC setup removed from the eventual remote development branch. This supersedes the earlier blanket proposal to preserve tracked legacy setup in the delivered tree, while retaining the local v2.19 Codex installation and historical task records. Cleanup remains subject to the setup approval and an exact reviewed deletion list; no remote branch or files have been changed by this proposal.

Candidates for removal from the delivered Git tree, after verifying dependencies and preserving useful project knowledge:

- Tracked legacy `.agents/skills/sdlc-*` files, old `.codex/agents/` profiles and `.codex/rules/sdlc.rules`, and the tracked `ai-sdlc-workflow-main/` v1.2 distribution. These are already deleted in the current working tree; reconcile rather than overwrite those existing deletions.
- Legacy `scripts/sdlc/`, `tests/sdlc/`, and `docs/codex-sdlc/` if inspection confirms they serve only the retired setup. Their tracked Python bytecode is included in the candidate inventory. Check references and impact before proposing exact deletions.
- Historical `.ai-sdlc/context/` contains project knowledge rather than just setup code: inspect it from Git and incorporate relevant verified knowledge before proposing removal from the tracked tree. Preserve historical task records separately.
- Evaluate tracked `.codex/config.toml` and `.gitignore` individually; do not remove active host settings or expose ignored local configuration. Removing tracked configuration from Git while retaining local copies may require index-only operations in an isolated worktree and an explicit, safe delivery plan.

The exact list, dependency analysis, retained knowledge, local preservation method and resulting diff must be presented for approval before cleanup. Do not remove application source or modify upstream. Push and PR remain gated by the previously requested final review and delivery approval; no direct changes to `main` are proposed.
