# Documentation validation

Source baseline: latest inspected main `c13d1fc`; PR branch merges it. Statuses describe documentation research, not production behavior or rendered visual verification. The original checkout has unrelated uncommitted changes; they were not used as committed behavior.

| Previously reported gap | Status | Evidence / remaining boundary |
|---|---|---|
| Latest activity spending, participant selection, preservation and today selection | RESOLVED | [Rules](business-rules.md#activity-linked-expenses-and-participants), `activityExpense.js`, `itineraryDay.js`, `activity-expense.test.js`, store and migration. |
| Poll authorization and retired hotel voting | RESOLVED | [Rules](business-rules.md#polls), `backend/app/polls.py`, `backend/tests/test_polls.py`; obsolete comment distinguished from enforcement. |
| Import mode and settlement preservation | RESOLVED | [Rules](business-rules.md#excel-import-and-preservation), importer and tests. |
| API role matrix and representative request/response shapes | RESOLVED | [API contracts](api-contracts.md#roles-and-representative-contracts); exact optional fields remain defined by code and Pydantic, not duplicated exhaustively. |
| Core database entity relationships | RESOLVED | [Data model](data-model.md#table-groups-and-constraints), source migrations and API store. This is not an exhaustive column dictionary. |
| UI controls, responsive behavior and accessibility conventions | RESOLVED | [UI](ui-ux.md#screens-dialogs-and-shared-components), component and CSS inspection; runtime rendering is separate. |
| Approved Figma access and visual comparison | BLOCKED — missing access or capability | Links supplied; access and actual approved comparison were not established. |
| Runtime tests, browser behavior and real external services | BLOCKED — missing access or capability | A focused backend poll run passed 5 tests with 3 database-dependent skips. Focused frontend tests passed 36 of 37; the remaining import test failed because the untracked workbook fixture was absent in the isolated worktree. Vite emitted a dependency-scan shutdown warning. A disposable database and authorized visual session remain needed. |
| Product intent, original rationale and formal approval status | OWNER DECISION REQUIRED | Source establishes behavior but does not establish every business intention or design approval. |
| Full exhaustive treatment of every validation field and historical requirement | OWNER DECISION REQUIRED | This guide prioritizes significant behavior; owner should choose whether a complete specification/field dictionary is required. It is not claimed here. |

Checks: local Markdown links and whitespace checked; three task-loading scenarios checked against the matrix; application behavior not deliberately modified. Reviewers should compare docs with current source again if the baseline advances. This review does not claim all test paths were run or all historical records were exhaustively adjudicated.

Focused validation used existing local frontend dependencies without installing packages. The first frontend attempt could not resolve dependencies in the isolated worktree; a second attempt reused existing dependencies and produced the results above. No source changes were made relative to current main.
