# PG-041 final Phase 2.2 verification

People & HR Logs, /module/people-hr/logs, PeopleHrLogsPage. Every implementable primary case ran in its assigned layer and the final relevant selection passed. Earlier failures and subsequent corrections are retained in Test Execution Results. Counts refer to final relevant attempts, not cumulative Playwright or Node invocations.

- 29 cases, 25 implementable and four contract-deferred. All 16 new case declarations, the additive group and the four retained slots were reached. One original API declaration maps to multiple cases. The PGlite fixture server lifecycle is a separate supporting registration.
- 25 passing primary selections. Final unique-case outcomes are 22 PASS, 0 FAIL, 3 PARTIAL, 0 INTERMITTENT and 4 BLOCKED. 181 atomic assertions reconcile to 172 verified in scope, four partial, one unavailable UI sequence and four contract deferred. PNPM wrappers were not invoked.
- The accepted 76 comprehensive rows and 13 edge rows retain their case and atomic references. Categories are functional, negative, edge-case, security, abuse-case, data-integrity, concurrency, recovery, accessibility and integration. Each row inherits the corresponding case and any narrower atom disposition in the register below. Supporting mappings T005 to T024, T007 to T016/T025, T001/T003 to T010/T024, T009 to T021/T022, and independent T018/T019 observations were exercised.

## Results by case

| Case        | Primary layer     | Final result | Evidence                                                                                                                                                                            |
| ----------- | ----------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-041-T001 | Unit              | PASS         | Both grant omissions, three lower roles with both grants, inactive SA, current workspace.                                                                                           |
| PG-041-T002 | Mock Chromium     | PASS         | Retained 390 and 1440 slots and scoped legacy oracles.                                                                                                                              |
| PG-041-T003 | API/PGlite        | PASS         | Anonymous 401, lower roles 403, POST 404.                                                                                                                                           |
| PG-041-T004 | API/PGlite        | PASS         | Original nine 400 checks plus exact errors.                                                                                                                                         |
| PG-041-T005 | API/PGlite        | PASS         | ADMIN employee create, shared UUID, six independent filter variants.                                                                                                                |
| PG-041-T006 | API/PGlite        | PASS         | Label-only profile fields, exclusions, safe relationship transition and summaries.                                                                                                  |
| PG-041-T007 | API/PGlite        | PASS         | 26 groups, 25 page size, clamp, tied IDs and origin eligibility.                                                                                                                    |
| PG-041-T008 | API/PGlite        | PASS         | Current name, recorded role, deleted identity fallback.                                                                                                                             |
| PG-041-T009 | Mock Chromium     | PASS         | Retained empty/recovery, grouped drawer, transitions and independent operation.                                                                                                     |
| PG-041-T010 | API/PGlite        | PASS         | Inactive, archived, revoked, expired, demoted with exact bodies.                                                                                                                    |
| PG-041-T011 | API/PGlite        | PASS         | Length, cardinality, page bounds and inclusive dates with millisecond neighbors.                                                                                                    |
| PG-041-T012 | API/PGlite        | PASS         | Cross-effect exclusion, expansion, effect ordering and matched rank.                                                                                                                |
| PG-041-T013 | API/PGlite        | PASS         | Exact keys, masking and safe notes, 300000/300001 ms and scoped unchanged rows.                                                                                                     |
| PG-041-T014 | API/PGlite        | PASS         | Trim, case, literal percent, default and clamped upper bound.                                                                                                                       |
| PG-041-T015 | Unit              | PASS         | Primary projection, profile override, appointment and removal.                                                                                                                      |
| PG-041-T016 | Mock Chromium     | PARTIAL      | Default and changed time bounds, page reset for action, area, range and search. Modal blocks toolbar while open.                                                                    |
| PG-041-T017 | Mock Chromium     | PASS         | Pending table, foreground failure, equivalent retry and settled footer.                                                                                                             |
| PG-041-T018 | Mock Chromium     | PASS         | Observable superseded AbortError and accepted result/footer.                                                                                                                        |
| PG-041-T019 | Mock Chromium     | PASS         | Old transport deliberately completes after newer result, which retains rows, footer and drawer.                                                                                     |
| PG-041-T020 | Mock Chromium     | PASS         | Focus coalescing, background failure retention, online and visibility.                                                                                                              |
| PG-041-T021 | Mock Chromium     | PARTIAL      | 390/767/768 row keyboard focus and Escape. Keyboard action selection verified at 768.                                                                                               |
| PG-041-T022 | Mock Chromium     | PASS         | Literal table and drawer markup, no node, inert marker unchanged.                                                                                                                   |
| PG-041-T023 | Mock Chromium     | PASS         | Client unmount abort, separate late body delivered on destination, 403 cleanup, retry and logout.                                                                                   |
| PG-041-T024 | Actual rewrite    | PASS         | Actual Next rewrite, real 3-effect producer, independent observer, ADMIN redirect and 403.                                                                                          |
| PG-041-T025 | Native PostgreSQL | PARTIAL      | Native order of production SQL, one Repeatable Read snapshot, deterministic commit/rollback, protected-state and empty-page comparisons. Native result membership compared as sets. |
| PG-041-T026 | API/PGlite        | BLOCKED      | C001 out-of-catalog recognized event HTTP behavior.                                                                                                                                 |
| PG-041-T027 | Mock Chromium     | BLOCKED      | C002 malformed successful payload policy.                                                                                                                                           |
| PG-041-T028 | API/PGlite        | BLOCKED      | C003 authorized identifier allowlist.                                                                                                                                               |
| PG-041-T029 | Mock Chromium     | BLOCKED      | C004 idle remote revocation policy.                                                                                                                                                 |

The T016 first run positively observed Radix's modal overlay intercepting action filter interaction. Later runs closed the drawer with its provided action and verified each independent control from page two. There is no verified user gesture changing a filter behind an open modal. The search edit triggered a page reset, while selection clearing during a search edit remains source-only. T021 verified row-action focus, activation and Escape at 390, 767 and 768. Keyboard filter selection ran at 768 only. T025 verified the real count and expansion queries, transaction identity and matching metadata, baseline held and fresh committed/rolled-back effects, plus scoped stored-state equality after read and rollback. Fresh committed operation membership was compared as a set; native ordering as a response sequence remains limited. T007 and T012 independently cover ordering and tied effects in PGlite. No production defect was asserted from test harness issues or the modal interaction mismatch.

## Gate and custody ledger

- Root format and root typecheck NOT RUN, complete recoverable custody of their write footprints was unavailable.
- Root lint and format check script bodies passed: `node node_modules/eslint/bin/eslint.js . --max-warnings 0` and `node node_modules/prettier/bin/prettier.cjs --check .`, both exit 0. Scoped Prettier write/check and scoped ESLint also passed. No root package wrapper was used.
- Supplemental focused typechecks passed: `node apps/api/node_modules/typescript/lib/tsc.js --noEmit -p apps/api/tests/tsconfig.json` and `node apps/web/node_modules/typescript/lib/tsc.js --noEmit --incremental false -p apps/web/tsconfig.json`, both exit 0.
- Tracked and cached Git whitespace checks passed. The index stayed empty at fde7ef78f625157e50c372c1128818f98348bd2c on 293-test-full-system-audit-for-verifying-recent-changes. No production behavior, package, migration, previous page or contracts were edited.
- Runtime resources are documented in Regression Preservation. PG-028 remains OPEN. PG-039 historical validator and PG-040 gate limitations are retained.

## Atomic execution register

| Atom           | Owning case | Final evidence disposition                           |
| -------------- | ----------- | ---------------------------------------------------- |
| PG-041-B001.01 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.02 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.03 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.04 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.05 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.06 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.07 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B001.08 | PG-041-T001 | Verified in executed scope                           |
| PG-041-B002.01 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.02 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.03 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.04 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.05 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.06 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.07 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.08 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.09 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B002.10 | PG-041-T002 | Verified in executed scope                           |
| PG-041-B003.01 | PG-041-T003 | Verified in executed scope                           |
| PG-041-B003.02 | PG-041-T003 | Verified in executed scope                           |
| PG-041-B003.03 | PG-041-T003 | Verified in executed scope                           |
| PG-041-B003.04 | PG-041-T003 | Verified in executed scope                           |
| PG-041-B003.05 | PG-041-T003 | Verified in executed scope                           |
| PG-041-B004.01 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.02 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.03 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.04 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.05 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.06 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.07 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.08 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.09 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B004.10 | PG-041-T004 | Verified in executed scope                           |
| PG-041-B005.01 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.02 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.03 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.04 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.05 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.06 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.07 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.08 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B005.09 | PG-041-T005 | Verified in executed scope                           |
| PG-041-B006.01 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.02 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.03 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.04 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.05 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.06 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.07 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.08 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B006.09 | PG-041-T006 | Verified in executed scope                           |
| PG-041-B007.01 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B007.02 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B007.03 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B007.04 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B007.05 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B007.06 | PG-041-T007 | Verified in executed scope                           |
| PG-041-B008.01 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B008.02 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B008.03 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B008.04 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B008.05 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B008.06 | PG-041-T008 | Verified in executed scope                           |
| PG-041-B009.01 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.02 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.03 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.04 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.05 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.06 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.07 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.08 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.09 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.10 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.11 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.12 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B009.13 | PG-041-T009 | Verified in executed scope                           |
| PG-041-B010.01 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B010.02 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B010.03 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B010.04 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B010.05 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B010.06 | PG-041-T010 | Verified in executed scope                           |
| PG-041-B011.01 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.02 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.03 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.04 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.05 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.06 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.07 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.08 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B011.09 | PG-041-T011 | Verified in executed scope                           |
| PG-041-B012.01 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B012.02 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B012.03 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B012.04 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B012.05 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B012.06 | PG-041-T012 | Verified in executed scope                           |
| PG-041-B013.01 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.02 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.03 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.04 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.05 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.06 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.07 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B013.08 | PG-041-T013 | Verified in executed scope                           |
| PG-041-B014.01 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B014.02 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B014.03 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B014.04 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B014.05 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B014.06 | PG-041-T014 | Verified in executed scope                           |
| PG-041-B015.01 | PG-041-T015 | Verified in executed scope                           |
| PG-041-B015.02 | PG-041-T015 | Verified in executed scope                           |
| PG-041-B015.03 | PG-041-T015 | Verified in executed scope                           |
| PG-041-B015.04 | PG-041-T015 | Verified in executed scope                           |
| PG-041-B015.05 | PG-041-T015 | Verified in executed scope                           |
| PG-041-B016.01 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.02 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.03 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.04 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.05 | PG-041-T016 | Unavailable UI sequence                              |
| PG-041-B016.06 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.07 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.08 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.09 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B016.10 | PG-041-T016 | Partial: page reset observed                         |
| PG-041-B016.11 | PG-041-T016 | Verified in executed scope                           |
| PG-041-B017.01 | PG-041-T017 | Verified in executed scope                           |
| PG-041-B017.02 | PG-041-T017 | Verified in executed scope                           |
| PG-041-B017.03 | PG-041-T017 | Verified in executed scope                           |
| PG-041-B017.04 | PG-041-T017 | Verified in executed scope                           |
| PG-041-B017.05 | PG-041-T017 | Verified in executed scope                           |
| PG-041-B018.01 | PG-041-T018 | Verified in executed scope                           |
| PG-041-B018.02 | PG-041-T018 | Verified in executed scope                           |
| PG-041-B018.03 | PG-041-T018 | Verified in executed scope                           |
| PG-041-B018.04 | PG-041-T018 | Verified in executed scope                           |
| PG-041-B019.01 | PG-041-T019 | Verified in executed scope                           |
| PG-041-B019.02 | PG-041-T019 | Verified in executed scope                           |
| PG-041-B019.03 | PG-041-T019 | Verified in executed scope                           |
| PG-041-B019.04 | PG-041-T019 | Verified in executed scope                           |
| PG-041-B020.01 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B020.02 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B020.03 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B020.04 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B020.05 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B020.06 | PG-041-T020 | Verified in executed scope                           |
| PG-041-B021.01 | PG-041-T021 | Verified in executed scope                           |
| PG-041-B021.02 | PG-041-T021 | Verified in executed scope                           |
| PG-041-B021.03 | PG-041-T021 | Verified in executed scope                           |
| PG-041-B021.04 | PG-041-T021 | Verified in executed scope                           |
| PG-041-B021.05 | PG-041-T021 | Partial: keyboard filter verified at 768, not 390    |
| PG-041-B021.06 | PG-041-T021 | Partial: row focus at all widths, filter at 768 only |
| PG-041-B022.01 | PG-041-T022 | Verified in executed scope                           |
| PG-041-B022.02 | PG-041-T022 | Verified in executed scope                           |
| PG-041-B022.03 | PG-041-T022 | Verified in executed scope                           |
| PG-041-B023.01 | PG-041-T023 | Verified in executed scope                           |
| PG-041-B023.02 | PG-041-T023 | Verified in executed scope                           |
| PG-041-B023.03 | PG-041-T023 | Verified in executed scope                           |
| PG-041-B023.04 | PG-041-T023 | Verified in executed scope                           |
| PG-041-B024.01 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.02 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.03 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.04 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.05 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.06 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.07 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B024.08 | PG-041-T024 | Verified in executed scope                           |
| PG-041-B025.01 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.02 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.03 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.04 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.05 | PG-041-T025 | Partial: mandatory native response order unverified  |
| PG-041-B025.06 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.07 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.08 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.09 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B025.10 | PG-041-T025 | Verified in executed scope                           |
| PG-041-B026.01 | PG-041-T026 | Contract deferred                                    |
| PG-041-B027.01 | PG-041-T027 | Contract deferred                                    |
| PG-041-B028.01 | PG-041-T028 | Contract deferred                                    |
| PG-041-B029.01 | PG-041-T029 | Contract deferred                                    |

## Final outcome-accounting audit

**Unique-case outcomes (29): 22 PASS, 0 FAIL, 3 PARTIAL, 0 INTERMITTENT, 4 BLOCKED.** All 25 implementable cases mapped to passing final primary selections; this is a runner result. T016, T021 and T025 remain PARTIAL under the approved case oracles. T026–T029 are BLOCKED by C001–C004 respectively. Earlier harness failures remain in the attempt log and do not establish an intermittent product outcome.

The approved coverage and edge matrices have no separate row IDs. The references below identify each row by its case and category or boundary, with source lines for disambiguation. Each of the five atoms is mandatory in its owning approved case. Source inspection, adjacent viewport results and PGlite ordering provide supporting evidence only.

| Incomplete atom | Case and required assertion                                                                           | Comprehensive coverage rows (case specification)                                             | Edge-case row (edge matrix)                                     | Hypothesis         | Evidence and disposition                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-041-B016.05  | PG-041-T016, filter change clears the already-open drawer                                             | Functional 80, Edge-case 94, Integration 139                                                 | T016, page two then each filter and rolling offsets, 13         | PG-041-H016, Q1/Q4 | Unavailable UI sequence. The modal intercepts the toolbar gesture. Manual dismissal followed by filtering verifies page reset, with no causal drawer-clear observation.                                       |
| PG-041-B016.10  | PG-041-T016, search edit resets page and selection                                                    | Functional 80, Edge-case 94, Integration 139                                                 | T016, page two then each filter and rolling offsets, 13         | PG-041-H016, Q1/Q4 | Partial. The page reset was observed. Search-driven selection clearing is source-only because editing outside an open modal is unavailable through the normal UI.                                             |
| PG-041-B021.05  | PG-041-T021, keyboard filter selection works at 390px                                                 | Edge-case 95, Accessibility 136                                                              | T021, keyboard and responsive viewport row, 14                  | PG-041-H021, Q1/Q5 | Partial. Keyboard selection passed at 768px. Row focus and Escape at 390px do not verify filter selection there.                                                                                              |
| PG-041-B021.06  | PG-041-T021, repeat the keyboard assertions at 767px and 768px                                        | Edge-case 95, Accessibility 136                                                              | T021, keyboard and responsive viewport row, 14                  | PG-041-H021, Q1/Q5 | Partial. Row action, dialog and focus were checked at both widths. Filter selection was checked at 768px only, leaving the 767px variant unverified.                                                          |
| PG-041-B025.05  | PG-041-T025, fresh committed response matches the approved oracle, including operation sequence [B,A] | Data-integrity 119, Concurrency 124, Recovery 131, Integration 141, Edge-case supplement 154 | T025 / B025.01–B025.10, writer interleaves and empty window, 28 | PG-041-H025, Q4/Q5 | Partial. Native actor, effects and operation membership were verified. Sorting both ID lists discards response order. T007 and T012 cover ordering in PGlite; that evidence does not close the native oracle. |

This audit used the retained evidence. The existing runner selections cannot independently exercise the missing viewport/sequence assertions with their current code. Re-executing those selections unchanged would reproduce the same evidence; changing their assertion placement or adding a native sequence check would reopen implementation and change the preserved scopes. The modal-dependent sequence has no ordinary user path. No tests were changed or rerun for this audit. The copied browser evidence remains subject to the documented per-result hash-verification limitation.
