# PG-033 adversarial and abuse case assessment

Eight historical PARTIAL, fourteen NOT VERIFIED, two BLOCKED — CONTRACT. Zero new verified controls, runtime defects or demonstrated environment blockers. The same 24 cases supply these hypotheses. Use only synthetic markers and restricted disposable resources. Browser tests cannot establish backend denial or persistence. For denials, collect response and independent persisted-state observations before assertions. The test plan governs fixture release, teardown and receipts.

## Six misuse questions

### Q1 — Legitimate misuse of admitted controls

- PG-033-F001-A001-T001 · PG-033-ABUSE-001 — Exact approval-route admission and navigation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A003-T003 · PG-033-ABUSE-003 — Approval queue scope, filter validation and paging. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A001-T004 · PG-033-ABUSE-004 — Queue rendering, pending page and filter mapping. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A001-T007 · PG-033-ABUSE-007 — Employee drill-down selection and focus. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A002-T008 · PG-033-ABUSE-008 — Run/revision/item parent scope and read validation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A001-T010 · PG-033-ABUSE-010 — Decision visibility by revision, status and eligibility. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A002-T011 · PG-033-ABUSE-011 — Backend maker checker under simulator settings. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A003-T012 · PG-033-ABUSE-012 — Decision operation grants and forged context fields. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A001-T013 · PG-033-ABUSE-013 — Workflow prerequisites and revision binding. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A002-T014 · PG-033-ABUSE-014 — Rejection reason validation and trimming. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A001-T016 · PG-033-ABUSE-016 — Decision confirmation cancellation and pending guard. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A003-T021 · PG-033-ABUSE-021 — Native contention between eligible decisions and rollback. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A001-T022 · PG-033-ABUSE-022 — Approved snapshot and event immutability. See the linked hypothesis for the exact oracle and evidence boundary.

### Q2 — Direct request outside UI restrictions

- PG-033-F001-A001-T001 · PG-033-ABUSE-001 — Exact approval-route admission and navigation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A002-T002 · PG-033-ABUSE-002 — Actual read role and session enforcement. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A003-T003 · PG-033-ABUSE-003 — Approval queue scope, filter validation and paging. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A002-T008 · PG-033-ABUSE-008 — Run/revision/item parent scope and read validation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A003-T009 · PG-033-ABUSE-009 — Sensitive output and history provenance. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A001-T010 · PG-033-ABUSE-010 — Decision visibility by revision, status and eligibility. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A002-T011 · PG-033-ABUSE-011 — Backend maker checker under simulator settings. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A003-T012 · PG-033-ABUSE-012 — Decision operation grants and forged context fields. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A001-T013 · PG-033-ABUSE-013 — Workflow prerequisites and revision binding. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A002-T014 · PG-033-ABUSE-014 — Rejection reason validation and trimming. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A002-T020 · PG-033-ABUSE-020 — Real rewrite for scoped payroll approval. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A001-T022 · PG-033-ABUSE-022 — Approved snapshot and event immutability. See the linked hypothesis for the exact oracle and evidence boundary.

### Q3 — Unauthorized information and sensitive output

- PG-033-F001-A001-T001 · PG-033-ABUSE-001 — Exact approval-route admission and navigation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A002-T002 · PG-033-ABUSE-002 — Actual read role and session enforcement. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A003-T003 · PG-033-ABUSE-003 — Approval queue scope, filter validation and paging. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A003-T006 · PG-033-ABUSE-006 — Pinned submitted revision summary and history. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A001-T007 · PG-033-ABUSE-007 — Employee drill-down selection and focus. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A002-T008 · PG-033-ABUSE-008 — Run/revision/item parent scope and read validation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A003-T009 · PG-033-ABUSE-009 — Sensitive output and history provenance. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A002-T011 · PG-033-ABUSE-011 — Backend maker checker under simulator settings. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A003-T012 · PG-033-ABUSE-012 — Decision operation grants and forged context fields. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A003-T015 · PG-033-ABUSE-015 — Decision, recalculation and resubmission persisted chain. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A003-T018 · PG-033-ABUSE-018 — Async queue and drill-down isolation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A001-T019 · PG-033-ABUSE-019 — Exact payroll amount and date formatting. See the linked hypothesis for the exact oracle and evidence boundary.

- PG-033-F007-A002-T020 · PG-033-ABUSE-020 — Real rewrite for scoped payroll approval. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A002-T023 · PG-033-ABUSE-023 — Malformed successful payload. See the linked hypothesis for the exact oracle and evidence boundary.

### Q4 — Repeated/concurrent/malformed integrity risk

- PG-033-F001-A002-T002 · PG-033-ABUSE-002 — Actual read role and session enforcement. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A003-T003 · PG-033-ABUSE-003 — Approval queue scope, filter validation and paging. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A001-T004 · PG-033-ABUSE-004 — Queue rendering, pending page and filter mapping. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A003-T006 · PG-033-ABUSE-006 — Pinned submitted revision summary and history. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A001-T007 · PG-033-ABUSE-007 — Employee drill-down selection and focus. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A002-T008 · PG-033-ABUSE-008 — Run/revision/item parent scope and read validation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A003-T009 · PG-033-ABUSE-009 — Sensitive output and history provenance. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A003-T012 · PG-033-ABUSE-012 — Decision operation grants and forged context fields. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A001-T013 · PG-033-ABUSE-013 — Workflow prerequisites and revision binding. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A002-T014 · PG-033-ABUSE-014 — Rejection reason validation and trimming. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A003-T015 · PG-033-ABUSE-015 — Decision, recalculation and resubmission persisted chain. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A001-T016 · PG-033-ABUSE-016 — Decision confirmation cancellation and pending guard. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A002-T017 · PG-033-ABUSE-017 — Read and pre-commit decision failure recovery. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A003-T018 · PG-033-ABUSE-018 — Async queue and drill-down isolation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A001-T019 · PG-033-ABUSE-019 — Exact payroll amount and date formatting. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A002-T020 · PG-033-ABUSE-020 — Real rewrite for scoped payroll approval. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A003-T021 · PG-033-ABUSE-021 — Native contention between eligible decisions and rollback. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A001-T022 · PG-033-ABUSE-022 — Approved snapshot and event immutability. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A002-T023 · PG-033-ABUSE-023 — Malformed successful payload. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A003-T024 · PG-033-ABUSE-024 — Lost acknowledgement after committed decision. See the linked hypothesis for the exact oracle and evidence boundary.

### Q5 — Interruption and consistent recovery

- PG-033-F002-A001-T004 · PG-033-ABUSE-004 — Queue rendering, pending page and filter mapping. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A002-T005 · PG-033-ABUSE-005 — Approval queue responsive reachability. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F003-A001-T007 · PG-033-ABUSE-007 — Employee drill-down selection and focus. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A001-T010 · PG-033-ABUSE-010 — Decision visibility by revision, status and eligibility. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A002-T014 · PG-033-ABUSE-014 — Rejection reason validation and trimming. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A003-T015 · PG-033-ABUSE-015 — Decision, recalculation and resubmission persisted chain. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A001-T016 · PG-033-ABUSE-016 — Decision confirmation cancellation and pending guard. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A002-T017 · PG-033-ABUSE-017 — Read and pre-commit decision failure recovery. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A003-T018 · PG-033-ABUSE-018 — Async queue and drill-down isolation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A002-T020 · PG-033-ABUSE-020 — Real rewrite for scoped payroll approval. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A003-T021 · PG-033-ABUSE-021 — Native contention between eligible decisions and rollback. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A002-T023 · PG-033-ABUSE-023 — Malformed successful payload. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A003-T024 · PG-033-ABUSE-024 — Lost acknowledgement after committed decision. See the linked hypothesis for the exact oracle and evidence boundary.

### Q6 — Prerequisites, transitions and approval bypass

- PG-033-F001-A001-T001 · PG-033-ABUSE-001 — Exact approval-route admission and navigation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F001-A002-T002 · PG-033-ABUSE-002 — Actual read role and session enforcement. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F002-A003-T006 · PG-033-ABUSE-006 — Pinned submitted revision summary and history. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A001-T010 · PG-033-ABUSE-010 — Decision visibility by revision, status and eligibility. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A002-T011 · PG-033-ABUSE-011 — Backend maker checker under simulator settings. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F004-A003-T012 · PG-033-ABUSE-012 — Decision operation grants and forged context fields. See the linked hypothesis for the exact oracle and evidence boundary.

- PG-033-F005-A001-T013 · PG-033-ABUSE-013 — Workflow prerequisites and revision binding. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F005-A003-T015 · PG-033-ABUSE-015 — Decision, recalculation and resubmission persisted chain. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A001-T016 · PG-033-ABUSE-016 — Decision confirmation cancellation and pending guard. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F006-A003-T018 · PG-033-ABUSE-018 — Async queue and drill-down isolation. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A002-T020 · PG-033-ABUSE-020 — Real rewrite for scoped payroll approval. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F007-A003-T021 · PG-033-ABUSE-021 — Native contention between eligible decisions and rollback. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A001-T022 · PG-033-ABUSE-022 — Approved snapshot and event immutability. See the linked hypothesis for the exact oracle and evidence boundary.
- PG-033-F008-A003-T024 · PG-033-ABUSE-024 — Lost acknowledgement after committed decision. See the linked hypothesis for the exact oracle and evidence boundary.

## Hypotheses

### PG-033-ABUSE-001 — Exact approval-route admission and navigation

- NOT VERIFIED. PG-033-F001-A001-T001 · Q1 Q2 Q3 Q6 · Browser.
- Entry, actor and synthetic asset. Active ADMIN and SUPERADMIN with read; ADMIN missing read; inactive fixture; STAFF, USER, anonymous.
- Misuse and invariant. Use separate contexts. Allowed route and link show Payroll Approvals with /approvals GET. SUPERADMIN read only. Denied actors reach observed source destinations and issue no approval or detail read. No protected content.
- Defense and provenance. route-policy.ts:149–173 and Payroll policy; permissions.ts:76–99; portal-layout.tsx:20–63. payroll-runs.spec.ts:732–770 covers Runs, not this exact route.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-002 — Actual read role and session enforcement

- PARTIAL — bounded historical evidence. PG-033-F001-A002-T002 · Q2 Q3 Q4 Q6 · API/PGlite.
- Entry, actor and synthetic asset. ADMIN, SUPERADMIN, STAFF, USER, inactive/deleted, anonymous and expired/revoked synthetic sessions.
- Misuse and invariant. Extend retained queue status loops. Include exact detail/history/list/item operations for populated run, compare error-only bodies with no rows/count/financial markers, independent before/after scoped state. Expired/revoked sessions 401. No artificial backend per-user grants: roles supply them.
- Defense and provenance. payroll.controller.ts:53,158–188,307–345,359–414; auth.middleware.ts:23–71. phase3.test.ts:10–80 status only, extend one declaration.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-003 — Approval queue scope, filter validation and paging

- NOT VERIFIED. PG-033-F001-A003-T003 · Q1 Q2 Q3 Q4 · API/PGlite.
- Entry, actor and synthetic asset. ADMIN and read-only SUPERADMIN; independent draft, pending, rejected/recalculated, approved and sibling runs.
- Misuse and invariant. Only runs with any calculation approval event. Combine intact filters by ID/cutoff, status and frequency; order createdAt/id descending and exact counts across pages. Check absent/default parameters, 100/101 search, repeated/non-scalar query, invalid enums and page limits. Exact 400 error and unchanged scoped state.
- Defense and provenance. payroll.controller.ts:158–187; payroll-runs.service.ts:956–1011; shared/query/pagination.ts. phase3.test.ts:509–514 only queue total 1; browser filters mocked.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-004 — Queue rendering, pending page and filter mapping

- NOT VERIFIED. PG-033-F002-A001-T004 · Q1 Q4 Q5 · Browser.
- Entry, actor and synthetic asset. Mocked ADMIN 11 rows at 1440×900 then 390×844 and restored desktop.
- Misuse and invariant. Preserve exact seven headers, equal tracks and relative Net Pay width, row revision and money, named action, page-two skeleton and busy state, visible tail, disabled next, mobile hidden columns/equal tracks, combined page-one query and no one-page nav.
- Defense and provenance. payroll-runs-page.tsx:176–449; payroll-runs.spec.ts:1050–1225. Exact original mocked declaration; scoped historical 40/40 suite only.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-005 — Approval queue responsive reachability

- NOT VERIFIED. PG-033-F002-A002-T005 · Q5 · Browser.
- Entry, actor and synthetic asset. ADMIN mock, independent viewports 559, 560, 561, 899, 900, 901 CSS px at height 900.
- Misuse and invariant. Assert document viewport and no overflow, header/body grid alignment, three/five/seven exposed columns as supported by both exclusive max variants, visible details action and keyboard operation. Inspect generated media rules and matchMedia boundary. Preserve expectation from exact authored semantics and disclose discrepancy at equality.

- Defense and provenance. payroll-run-view.ts:16–32; payroll-runs-page.tsx:63–66,236–279; authored Tailwind max rules. Retained queue tests only 390/1440; PG-031 767 shell finding is separate.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-006 — Pinned submitted revision summary and history

- PARTIAL — bounded historical evidence. PG-033-F002-A003-T006 · Q3 Q4 Q6 · Browser.
- Entry, actor and synthetic asset. Original reviewer, rejecter, preparer, demo-preparer, SUPERADMIN fixtures.
- Misuse and invariant. Preserve all shared exact summary citations and conditional history assertions. Selected submitted revision determines figures and event while UI status uses run. Keep original five instances. Demo marker is fixture characterization only; do not credit it as production behavior.
- Defense and provenance. payroll-runs-page.tsx:315–399; use-payroll-run-details.ts:80–152; run-approval-tab.tsx:38–164. payroll-runs.spec.ts:772–1048 original summary/history and exact money.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-007 — Employee drill-down selection and focus

- NOT VERIFIED. PG-033-F003-A001-T007 · Q1 Q3 Q4 Q5 · Browser.
- Entry, actor and synthetic asset. Original reviewer variant, submitted revision and sample employee; separate newer fixture revision.
- Misuse and invariant. Keep all original five registrations and responsive reviewer steps. Extend reviewer condition only: exact items query calculationId, page/search, exact selected item path or projection provenance, distinct values between revisions, back restores focus and scroll. Check no refetch of unrelated revision after close.
- Defense and provenance. use-payroll-run-details.ts:51–114; run-employees-tab.tsx; payroll-runs-api.ts:279–306. payroll-runs.spec.ts:911–955 covers mobile scroll and focus; extend template once.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-008 — Run/revision/item parent scope and read validation

- NOT VERIFIED. PG-033-F003-A002-T008 · Q1 Q2 Q3 Q4 · API/PGlite.
- Entry, actor and synthetic asset. Authorized ADMIN and SUPERADMIN; two synthetic runs, two revisions in same run, sibling item.
- Misuse and invariant. Assert GET detail, items and item scoped to exact parent. Foreign calculation under run and foreign-run item each 404. Same-run historical item is permitted by current endpoint, not a foreign object. Exact paginated count/search, no sibling values, invalid record IDs and filter shape 400 and scoped state equality.
- Defense and provenance. payroll.controller.ts:211,305–344,405–413; payroll-runs.service.ts:1043–1125. Phase3 existing revision detail reads are supporting; no full parent swaps.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-009 — Sensitive output and history provenance

- NOT VERIFIED. PG-033-F003-A003-T009 · Q2 Q3 Q4 · API/PGlite.
- Entry, actor and synthetic asset. Synthetic ADMIN and SUPERADMIN, populated submitted and rejected revisions plus private marker fields.
- Misuse and invariant. Check exact queue/detail/history/item key sets and scoped authorized decimals, actor name/role boundaries, rejection reason only in supported history, current timestamps and no secret/contact/raw unauthorised fields. Check history order by revision then event createdAt/id and IDs. Compare Run/Calculation/Item/Component/Event/audit snapshots.
- Defense and provenance. payroll-runs.service.ts:54–148,206–265; payroll.controller.ts:359–372. Phase3:509–532 checks total/events plus selected fields, not exact projection.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-010 — Decision visibility by revision, status and eligibility

- NOT VERIFIED. PG-033-F004-A001-T010 · Q1 Q2 Q5 Q6 · Browser.
- Entry, actor and synthetic asset. Eligible independent ADMIN fixture; stale submitted revision; blocked/review results; zero calculated items; terminal run.
- Misuse and invariant. One variant each. Assert relevant decision visibility/enabled state from source with demo flag false. Separate backend authorization. When stale show diagnostic/no actions; ineligible current pending disables Approve but Reject available; terminal hides both. No create/recalculate/submit controls in approvals mode.
- Defense and provenance. payroll-run-details-panel.tsx:172–209; use-payroll-run-details.ts:127–158; run-approval-tab.tsx:116–129. Original role variants cover some footer conditions, not stale/ineligible/terminal matrix.

- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-011 — Backend maker checker under simulator settings

- PARTIAL — bounded historical evidence. PG-033-F004-A002-T011 · Q1 Q2 Q3 Q6 · API/PGlite.
- Entry, actor and synthetic asset. Distinct run preparer and calculation author ADMIN actors; simulator true/false under temporary development setting.
- Misuse and invariant. Retain four 403 outcomes and independently unchanged run/revision/items/components/event/audit state. Restore prior environment in finally. No evidence of simulator permission override from the UI fixture.
- Defense and provenance. payroll-runs.service.ts:772–779,243; phase3.test.ts:420–444. Payroll edge report historical maker-checker evidence; current phase3 loop exact.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-012 — Decision operation grants and forged context fields

- PARTIAL — bounded historical evidence. PG-033-F004-A003-T012 · Q1 Q2 Q3 Q4 Q6 · API/PGlite.
- Entry, actor and synthetic asset. Read-only SUPERADMIN, STAFF, USER, anonymous, active eligible ADMIN and inactive actor.
- Misuse and invariant. Extend wrong-role approve/reject loops with submit, absent/revoked credentials, exact error bodies/no payroll output and unchanged scoped rows. Use innocuous extra synthetic actor/status fields on one legitimate transition and verify account attribution from session and server state, not body.
- Defense and provenance. payroll.controller.ts:375–402; payroll-runs.service.ts:694–724; auth.permissions.ts:65–108. phase3.test.ts:445–457 observes statuses and scoped state for two actions.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-013 — Workflow prerequisites and revision binding

- NOT VERIFIED. PG-033-F005-A001-T013 · Q1 Q2 Q4 Q6 · API/PGlite.
- Entry, actor and synthetic asset. Distinct eligible reader/reviewer ADMIN; current, older, foreign and incomplete revisions.
- Misuse and invariant. Independent variant slots for malformed/foreign/older IDs, CALCULATED decision, submission replay, zero/blocked/review counts and stale terminal decision. Exact 400/404/409 families per order of checks; reject of valid pending not subject to completeness check, no stale/foreign decision. Compare protected rows and downstream counts before/after rejected attempts.
- Defense and provenance. payroll.controller.ts:375–402; payroll-runs.service.ts:727–779. Phase3:375–508 tests selected stale/status cases; no full isolated matrix.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-014 — Rejection reason validation and trimming

- NOT VERIFIED. PG-033-F005-A002-T014 · Q1 Q2 Q4 Q5 · API/PGlite.
- Entry, actor and synthetic asset. Current pending run, eligible ADMIN; fresh fixture per accepted mutation.
- Misuse and invariant. Verify trimmed 4/5/500/501, whitespace-only and nonstring reasons. Invalid 400 exact reason, no write. Valid inputs stored trimmed in exact event/audit and returned history. Use ASCII lengths to exercise supported schema/controller without inferring a Unicode length policy.
- Defense and provenance. payroll.controller.ts:381–399; payroll_approvals migration:16–22. Phase3:459–471 only blank invalid and one normal valid reason.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-015 — Decision, recalculation and resubmission persisted chain

- PARTIAL — bounded historical evidence. PG-033-F005-A003-T015 · Q3 Q4 Q5 Q6 · API/PGlite.
- Entry, actor and synthetic asset. Retained preparer, distinct calculator and reviewer; linked successful and terminal replay fixtures.
- Misuse and invariant. Preserve original status/event sequence. Add exact submit/reject/resubmit/approve event-to-revision and actor/role/correlation mapping, rejected revision unchanged after recalc, exact status transitions, scoped sibling/financial/payslip/transfer invariants. Observe responses and snapshots independently.
- Defense and provenance. payroll-runs.service.ts:694–810,1130–1418; phase3.test.ts:459–605. Selected history reason and final event sequence already asserted, full relation checks missing.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-016 — Decision confirmation cancellation and pending guard

- NOT VERIFIED. PG-033-F006-A001-T016 · Q1 Q4 Q5 Q6 · Browser.
- Entry, actor and synthetic asset. Original reviewer and rejecter conditional paths plus preserved remaining three variants.
- Misuse and invariant. Retain original success/history/outcome assertions. Add Cancel/Escape before sending and no POST, actual focus restore, delayed single confirmation pending with repeat input, exact run/revision and trimmed reject body, one POST then refreshed settled view. Restore every held fixture in finally.
- Defense and provenance. run-dialogs.tsx:22–60; use-payroll-run-details.ts:160–195; payroll-runs.spec.ts:966–1048. Original successful mocked action and one preparer Cancel; no body or pending duplicate proof.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-017 — Read and pre-commit decision failure recovery

- NOT VERIFIED. PG-033-F006-A002-T017 · Q4 Q5 · Browser.
- Entry, actor and synthetic asset. ADMIN synthetic queue failure, detail failure, or deliberately rejected decision before commit.
- Misuse and invariant. Each independent registration. Assert queue/details errors and available retry, successful refetch current state. On 409 or 503 pre-commit decision preserve history and reason, clear pending, no success, close and reload genuine new fixture when needed, compare exact requests and separate UI failure/recovery.
- Defense and provenance. payroll-runs-page.tsx:286–313; use-payroll-run-details.ts:74–80,166–195; run-dialogs.tsx. Earlier readiness recovery is a different endpoint; no commit-loss oracle.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-018 — Async queue and drill-down isolation

- NOT VERIFIED. PG-033-F006-A003-T018 · Q3 Q4 Q5 Q6 · Browser.
- Entry, actor and synthetic asset. ADMIN two contrasting runs/revisions and filter sets, two independent held-response steps.
- Misuse and invariant. Hold old queue result and old item list in separate steps, switch filter or close/reopen another selected run. Assert newest visible rows, revision, count and action payload context. Track request start, release, abort and delivered response separately. If transport aborts, use a test-only controlled delayed-success boundary to investigate delivered rejection separately; classify unreached branch.
- Defense and provenance. use-paginated-list.ts:136–203; use-payroll-run-details.ts:74–114; payroll-runs-page.tsx:69–97,393–401. PG-032 abort proved, but its endpoint and delivered branch differ.
- Impact. Failure threatens reviewer context and action accuracy at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-019 — Exact payroll amount and date formatting

- NOT VERIFIED. PG-033-F007-A001-T019 · Q3 Q4 · Unit.
- Entry, actor and synthetic asset. Pure synthetic decimal strings and date-only inputs.
- Misuse and invariant. Preserve existing formatMoney and date-only expected outputs, including exact cents and no timezone shift. Unit scope presentation only. Do not infer payroll computation or backend precision from formatting.
- Defense and provenance. payroll-run-view.ts:49–79; payroll.test.mjs:6–24. Two existing unit declarations and historical suite evidence.
- Impact. Failure threatens accuracy of the displayed decision context at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-020 — Real rewrite for scoped payroll approval

- PARTIAL — bounded historical evidence. PG-033-F007-A002-T020 · Q2 Q3 Q4 Q5 Q6 · Integration.
- Entry, actor and synthetic asset. Synthetic preparer ADMIN plus independent eligible reviewer, read-only SUPERADMIN, disposable PGlite.
- Misuse and invariant. Actual same-origin queue, details/items and one approval POST through Next to Express. Confirm allowed decision DTO, drawer/state and receipt actors/method/revision/status; direct SUPERADMIN POST receipt 403 and error-only. Independent persisted terminal, one revision-linked event and workforce audit, protected financial/sibling state and no payslip/payout effects. No interception or real payment.
- Defense and provenance. next.config.ts rewrite; payroll.controller.ts:158–188,305–413; payroll-runs.service.ts:727–809. Historical lifecycle through actual Next/Express/PostgreSQL on separate wider fixture; no matching bounded state oracle.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-021 — Native contention between eligible decisions and rollback

- PARTIAL — bounded historical evidence. PG-033-F007-A003-T021 · Q1 Q4 Q5 Q6 · PostgreSQL.
- Entry, actor and synthetic asset. Independent eligible ADMIN sessions, same pending run; observer; separate duplicate approve, approve/reject and injected failure fixtures.

- Misuse and invariant. For both contention pairs gate the actual run advisory lock, verify two independently identified HTTP-backed waiters, release and require one 200 and one supported 409 with exact state and attribution. Independently compare final event/audit/revision/financial rows. Separate injected approval-event failure rolls back all effects and original retry succeeds. No winner assumption. Preserve unexpected serialization separately.
- Defense and provenance. payroll-runs.service.ts:727–809; postgres-concurrency.integration.ts:1719+; approval migration. PAY-CONC-003 genuine native service-level lock evidence and failure rollback; PGlite HTTP race lacks independent backend proof.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-022 — Approved snapshot and event immutability

- PARTIAL — bounded historical evidence. PG-033-F008-A001-T022 · Q1 Q2 Q4 Q6 · PostgreSQL.
- Entry, actor and synthetic asset. Retained PAY-CONC-002 isolated fresh and upgrade modes; approved synthetic run, independent writers.
- Misuse and invariant. Preserve exact native lock/upgrade paths, snapshot/item/component constraints, rejected data and rollback, and untouched later scenarios in the parent. Add checked append-only UPDATE and DELETE rejection on existing approval event, exact pinned event state and independent unchanged sibling, revision and derived rows. No direct writes outside test fixture.
- Defense and provenance. postgres-concurrency.integration.ts:742–1044; migrations 20261117100000 and 20261118160000. Historical PAY-CONC-002 snapshot immutability. Approval event append-only assertions not matched in selected parent.
- Impact. Failure threatens approval authorization, scoped disclosure or payroll integrity at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-023 — Malformed successful payload

- BLOCKED — CONTRACT. PG-033-F008-A002-T023 · Q3 Q4 Q5 · Deferred.
- Entry, actor and synthetic asset. Synthetic authorized browser; successful response omits rows or submitted revision identity.
- Misuse and invariant. PG-033-C001. Decide whether structurally malformed 200 should show explicit load error, discard selected context or require reload. Current typed client casts the response. Do not prescribe default, authenticate a fallback, or merge with legitimate empty results.
- Defense and provenance. payroll-runs-api.ts:238–268; use-payroll-run-details.ts:74–90. No accepted malformed-success UI oracle.
- Impact. Failure threatens consistent operator recovery at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

### PG-033-ABUSE-024 — Lost acknowledgement after committed decision

- BLOCKED — CONTRACT. PG-033-F008-A003-T024 · Q4 Q5 Q6 · Deferred.
- Entry, actor and synthetic asset. Synthetic reviewer with committed terminal state and lost response.
- Misuse and invariant. PG-033-C002. Decide whether UI should reconcile by re-reading, show unknown outcome with manual reload, or support an explicit recovery receipt. Current replay is rejected by state guard and ordinary transport failure displays an error. Preserve supported API replay and pre-commit 409/503 separately. No automatic retry contract invented.
- Defense and provenance. payroll-runs.service.ts:752–755; use-payroll-run-details.ts:166–195. Historical response-loss evidence was payslip generation, not approval acknowledgement.
- Impact. Failure threatens consistent operator recovery at this boundary. Parallel native checks, exact forged-context attribution, cross-run scope and independent state checks are high priority.
- Fixture and cleanup. Apply the case declaration, dependency and scoped teardown in the [specification](PG-033_TEST_CASE_SPECIFICATION.md) and [test plan](PG-033_UNIT_API_E2E_PLAN.md). Record actual assertion and evidence provenance in the Phase 2.2 addendum.

## Phase 2.2 assertion-level execution reconciliation

19 VERIFIED CONTROL, 2 PARTIAL, 1 CONFIRMED DEFECT, 2 BLOCKED — CONTRACT. Earlier discovery statuses above remain historical. Full command exits, actor fixtures and environment are in [Execution results](PG-033_TEST_EXECUTION_RESULTS.md). Matrix rows map to these execution outcomes in [Final verification](PG-033_FINAL_VERIFICATION.md).

### Q1–Q6 executed mapping

**Q1**. PG-033-ABUSE-001 (VERIFIED CONTROL), PG-033-ABUSE-003 (PARTIAL), PG-033-ABUSE-004 (VERIFIED CONTROL), PG-033-ABUSE-007 (VERIFIED CONTROL), PG-033-ABUSE-008 (VERIFIED CONTROL), PG-033-ABUSE-010 (CONFIRMED DEFECT), PG-033-ABUSE-011 (VERIFIED CONTROL), PG-033-ABUSE-012 (VERIFIED CONTROL), PG-033-ABUSE-013 (VERIFIED CONTROL), PG-033-ABUSE-014 (VERIFIED CONTROL), PG-033-ABUSE-016 (VERIFIED CONTROL), PG-033-ABUSE-021 (PARTIAL), PG-033-ABUSE-022 (VERIFIED CONTROL). The relevant approved invariants and reached evidence are tracked in the rows below.

**Q2**. PG-033-ABUSE-001 (VERIFIED CONTROL), PG-033-ABUSE-002 (VERIFIED CONTROL), PG-033-ABUSE-003 (PARTIAL), PG-033-ABUSE-008 (VERIFIED CONTROL), PG-033-ABUSE-009 (VERIFIED CONTROL), PG-033-ABUSE-010 (CONFIRMED DEFECT), PG-033-ABUSE-011 (VERIFIED CONTROL), PG-033-ABUSE-012 (VERIFIED CONTROL), PG-033-ABUSE-013 (VERIFIED CONTROL), PG-033-ABUSE-014 (VERIFIED CONTROL), PG-033-ABUSE-020 (VERIFIED CONTROL), PG-033-ABUSE-022 (VERIFIED CONTROL). The relevant approved invariants and reached evidence are tracked in the rows below.

**Q3**. PG-033-ABUSE-001 (VERIFIED CONTROL), PG-033-ABUSE-002 (VERIFIED CONTROL), PG-033-ABUSE-003 (PARTIAL), PG-033-ABUSE-006 (VERIFIED CONTROL), PG-033-ABUSE-007 (VERIFIED CONTROL), PG-033-ABUSE-008 (VERIFIED CONTROL), PG-033-ABUSE-009 (VERIFIED CONTROL), PG-033-ABUSE-011 (VERIFIED CONTROL), PG-033-ABUSE-012 (VERIFIED CONTROL), PG-033-ABUSE-015 (VERIFIED CONTROL), PG-033-ABUSE-018 (VERIFIED CONTROL), PG-033-ABUSE-019 (VERIFIED CONTROL), PG-033-ABUSE-020 (VERIFIED CONTROL), PG-033-ABUSE-023 (BLOCKED — CONTRACT). The relevant approved invariants and reached evidence are tracked in the rows below.

**Q4**. PG-033-ABUSE-002 (VERIFIED CONTROL), PG-033-ABUSE-003 (PARTIAL), PG-033-ABUSE-004 (VERIFIED CONTROL), PG-033-ABUSE-006 (VERIFIED CONTROL), PG-033-ABUSE-007 (VERIFIED CONTROL), PG-033-ABUSE-008 (VERIFIED CONTROL), PG-033-ABUSE-009 (VERIFIED CONTROL), PG-033-ABUSE-012 (VERIFIED CONTROL), PG-033-ABUSE-013 (VERIFIED CONTROL), PG-033-ABUSE-014 (VERIFIED CONTROL), PG-033-ABUSE-015 (VERIFIED CONTROL), PG-033-ABUSE-016 (VERIFIED CONTROL), PG-033-ABUSE-017 (VERIFIED CONTROL), PG-033-ABUSE-018 (VERIFIED CONTROL), PG-033-ABUSE-019 (VERIFIED CONTROL), PG-033-ABUSE-020 (VERIFIED CONTROL), PG-033-ABUSE-021 (PARTIAL), PG-033-ABUSE-022 (VERIFIED CONTROL), PG-033-ABUSE-023 (BLOCKED — CONTRACT), PG-033-ABUSE-024 (BLOCKED — CONTRACT). The relevant approved invariants and reached evidence are tracked in the rows below.

**Q5**. PG-033-ABUSE-004 (VERIFIED CONTROL), PG-033-ABUSE-005 (VERIFIED CONTROL), PG-033-ABUSE-007 (VERIFIED CONTROL), PG-033-ABUSE-010 (CONFIRMED DEFECT), PG-033-ABUSE-014 (VERIFIED CONTROL), PG-033-ABUSE-015 (VERIFIED CONTROL), PG-033-ABUSE-016 (VERIFIED CONTROL), PG-033-ABUSE-017 (VERIFIED CONTROL), PG-033-ABUSE-018 (VERIFIED CONTROL), PG-033-ABUSE-020 (VERIFIED CONTROL), PG-033-ABUSE-021 (PARTIAL), PG-033-ABUSE-023 (BLOCKED — CONTRACT), PG-033-ABUSE-024 (BLOCKED — CONTRACT). The relevant approved invariants and reached evidence are tracked in the rows below.

**Q6**. PG-033-ABUSE-001 (VERIFIED CONTROL), PG-033-ABUSE-002 (VERIFIED CONTROL), PG-033-ABUSE-006 (VERIFIED CONTROL), PG-033-ABUSE-010 (CONFIRMED DEFECT), PG-033-ABUSE-011 (VERIFIED CONTROL), PG-033-ABUSE-012 (VERIFIED CONTROL), PG-033-ABUSE-013 (VERIFIED CONTROL), PG-033-ABUSE-015 (VERIFIED CONTROL), PG-033-ABUSE-016 (VERIFIED CONTROL), PG-033-ABUSE-018 (VERIFIED CONTROL), PG-033-ABUSE-020 (VERIFIED CONTROL), PG-033-ABUSE-021 (PARTIAL), PG-033-ABUSE-022 (VERIFIED CONTROL), PG-033-ABUSE-024 (BLOCKED — CONTRACT). The relevant approved invariants and reached evidence are tracked in the rows below.

### Hypothesis outcomes

| Hypothesis       | Case and misuse                     | Actor and asset                                                                                                                                                   | Actual evidence                                                                                                                                                                                                                                                                                                      | Result and limit                                                                                                                                |
| ---------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-033-ABUSE-001 | PG-033-F001-A001-T001 · Q1 Q2 Q3 Q6 | Active ADMIN and SUPERADMIN with read; ADMIN missing read; inactive fixture; STAFF, USER, anonymous · Exact approval-route admission and navigation               | Mocked Playwright · Mocked UI · Seven contexts settled. ADMIN/SUPERADMIN saw the exact navigation and queue. Missing-read ADMIN, inactive ADMIN, and STAFF landed on /module, USER on /dashboard and anonymous on /login, with no approvals requests or protected UI. SUPERADMIN decision controls were absent.      | VERIFIED CONTROL · Browser queue and role UI only. Direct authenticated behavior is T002/T012.                                                  |
| PG-033-ABUSE-002 | PG-033-F001-A002-T002 · Q2 Q3 Q4 Q6 | ADMIN, SUPERADMIN, STAFF, USER, inactive/deleted, anonymous and expired/revoked synthetic sessions · Actual read role and session enforcement                     | Scoped API Node runner · Express + PGlite · Two allowed active roles read queue, run, approval history, revision items and item. STAFF/USER returned error-only 403. Inactive/deleted/expired/revoked returned error-only 401; absent bearer returned authentication-required 401. Full scoped rows matched.         | VERIFIED CONTROL · Auth activity timestamps may update independently of payroll state.                                                          |
| PG-033-ABUSE-003 | PG-033-F001-A003-T003 · Q1 Q2 Q3 Q4 | ADMIN and read-only SUPERADMIN; independent draft, pending, rejected/recalculated, approved and sibling runs · Approval queue scope, filter validation and paging | Scoped API Node runner · Express + PGlite · Case-insensitive combined filter, page sequence 1/2/100000, exact counts/order, default page and 100-character search passed. All ten invalid inputs ran. Bracketed search returned 200 against 400. Independently scoped snapshots matched before the status assertion. | PARTIAL · Invalid-body assertion loop after the failed status comparison was unreached. Native cross-request and batch boundaries are separate. |
| PG-033-ABUSE-004 | PG-033-F002-A001-T004 · Q1 Q4 Q5    | Mocked ADMIN 11 rows at 1440×900 then 390×844 and restored desktop · Queue rendering, pending page and filter mapping                                             | Mocked Playwright · Retained mock UI · Original queue title passed at 1440 × 900, 390 × 844, restored desktop. Seven headers, track widths, exact values, busy page-two skeleton, terminal next state and combined page-one filter ran.                                                                              | VERIFIED CONTROL · Mocked count and data only.                                                                                                  |

| PG-033-ABUSE-005 | PG-033-F002-A002-T005 · Q5 | ADMIN mock, independent viewports 559, 560, 561, 899, 900, 901 CSS px at height 900 · Approval queue responsive reachability | Mocked Playwright · Mocked UI · Widths 559, 560, 561, 899, 900 and 901 CSS px: exact media conditions, 3/5/5/5/7/7 exposed columns, grid alignment, no page overflow and keyboard-opened details. | VERIFIED CONTROL · Isolated Chromium and authored fixtures. |
| PG-033-ABUSE-006 | PG-033-F002-A003-T006 · Q3 Q4 Q6 | Original reviewer, rejecter, preparer, demo-preparer, SUPERADMIN fixtures · Pinned submitted revision summary and history | Mocked Playwright · Retained mock UI · Five original role instances passed across the retained initial runs and targeted reruns. Pinned revision, financial values, submitter and conditional history/footer actions ran. | VERIFIED CONTROL · Demo self-approval is only a mock branch. T011 supplies real maker-checker evidence. |
| PG-033-ABUSE-007 | PG-033-F003-A001-T007 · Q1 Q3 Q4 Q5 | Original reviewer variant, submitted revision and sample employee; separate newer fixture revision · Employee drill-down selection and focus | Mocked Playwright · Mocked UI · Reviewer pinned exact revision/page/search and proved matched breakdown values, mobile scroll and genuine focus restoration. The later populated newer revision did not replace the submitted item. Literal name appeared, no marker DOM node appeared, and the custom element’s harmless test-only event did not fire. | VERIFIED CONTROL · The marker checks only the selected text boundary. Backend projections are separate. |
| PG-033-ABUSE-008 | PG-033-F003-A002-T008 · Q1 Q2 Q3 Q4 | Authorized ADMIN and SUPERADMIN; two synthetic runs, two revisions in same run, sibling item · Run/revision/item parent scope and read validation | Scoped API Node runner · Express + PGlite · Both entitled roles read exact historical item and sorted set, filtered by number, with a stable two-item count on page 1 and empty page 2. Cross-run calculation/item returned 404; malformed IDs/filter returned 400; state matched. | VERIFIED CONTROL · Real direct API. Historical same-parent item read remains allowed. |
| PG-033-ABUSE-009 | PG-033-F003-A003-T009 · Q2 Q3 Q4 | Synthetic ADMIN and SUPERADMIN, populated submitted and rejected revisions plus private marker fields · Sensitive output and history provenance | Scoped API Node runner · Express + PGlite · Queue/detail envelope keys, calculation and event keys, creator identity, history ordering/rejection reasons, item keys, money and literal marker passed for both roles, with no private output markers and scoped state equal. | VERIFIED CONTROL · Wire-level projection. Browser literal rendering is T007. |
| PG-033-ABUSE-010 | PG-033-F004-A001-T010 · Q1 Q2 Q5 Q6 | Eligible independent ADMIN fixture; stale submitted revision; blocked/review results; zero calculated items; terminal run · Decision visibility by revision, status and eligibility | Mocked Playwright · Mocked UI · Four ineligible/terminal variants passed. Stale submitted revision showed financial history and hid both decision controls, but the approved current-revision diagnostic was absent. | CONFIRMED DEFECT · The final adjacent-action assertion in the stale instance was unreached. This is a UI behavior discrepancy. |
| PG-033-ABUSE-011 | PG-033-F004-A002-T011 · Q1 Q2 Q3 Q6 | Distinct run preparer and calculation author ADMIN actors; simulator true/false under temporary development setting · Backend maker checker under simulator settings | Scoped API Node runner · Retained Express + PGlite · Actual distinct preparer and calculation author received four 403 responses across simulator true/false. For each attempt run, revisions/items/components, events and audit matched. | VERIFIED CONTROL · Source demo flag remains false in the exercised production DTO path. |
| PG-033-ABUSE-012 | PG-033-F004-A003-T012 · Q1 Q2 Q3 Q4 Q6 | Read-only SUPERADMIN, STAFF, USER, anonymous, active eligible ADMIN and inactive actor · Decision operation grants and forged context fields | Scoped API Node runner · Express + PGlite · Role, inactive, revoked and absent-session POST checks covered submit/approve/reject with error-only outcomes and scoped state. Legitimate submit with inert extra actor/status fields preserved authenticated attribution and expected status; stale context returned 409. | VERIFIED CONTROL · Native contention and UI affordances have independent evidence. |
| PG-033-ABUSE-013 | PG-033-F005-A001-T013 · Q1 Q2 Q4 Q6 | Distinct eligible reader/reviewer ADMIN; current, older, foreign and incomplete revisions · Workflow prerequisites and revision binding | Scoped API Node runner · Express + PGlite · Malformed, missing, stale, foreign, terminal, wrong stage/no submission, zero, blocked and review variants reached exact 400/404/409 response checks and pre/post row equality. Eligible rejection of the review stage returned 200 and left financial rows unchanged. | VERIFIED CONTROL · Synthetic provider; no wider policy inferred. |
| PG-033-ABUSE-014 | PG-033-F005-A002-T014 · Q1 Q2 Q4 Q5 | Current pending run, eligible ADMIN; fresh fixture per accepted mutation · Rejection reason validation and trimming | Scoped API Node runner · Express + PGlite · Six reasons exercised trimmed 4/5/500/501, whitespace-only and nonstring. Valid 5/500 persisted trimmed in event, audit and real history; invalid variants returned exact 400 and unchanged snapshots. | VERIFIED CONTROL · ASCII fixture and existing API reason contract. |
| PG-033-ABUSE-015 | PG-033-F005-A003-T015 · Q3 Q4 Q5 Q6 | Retained preparer, distinct calculator and reviewer; linked successful and terminal replay fixtures · Decision, recalculation and resubmission persisted chain | Scoped API Node runner · Express + PGlite · Original workflow passed along with submit/reject/resubmit/approve revision and actor/role/source audit mapping, operation IDs, old revision and draft sibling equality, no downstream payslip/batch/transfer writes, and preserved replay checks. | VERIFIED CONTROL · Existing same-provider opposing decisions are distinct from native lock observations. |
| PG-033-ABUSE-016 | PG-033-F006-A001-T016 · Q1 Q4 Q5 Q6 | Original reviewer and rejecter conditional paths plus preserved remaining three variants · Decision confirmation cancellation and pending guard | Mocked Playwright · Mocked UI · Original reviewer and rejecter succeeded on rerun. Reviewer Cancel/Escape restored focus and sent no POST; both held confirmation at disabled Saving, repeated Enter and observed one exact POST, then refreshed history. Trimmed rejection payload and original history layout passed. | VERIFIED CONTROL · Mocked transport and UI state only. |

| PG-033-ABUSE-017 | PG-033-F006-A002-T017 · Q4 Q5 | ADMIN synthetic queue failure, detail failure, or deliberately rejected decision before commit · Read and pre-commit decision failure recovery | Mocked Playwright · Mocked UI · Queue and detail showed synthetic 503 with explicit retry, reloaded current fixture, and settled. The pre-commit 503 kept the reason, cleared saving, showed no success, and returned to a fresh current panel with one failed POST. | VERIFIED CONTROL · Pre-commit mock failure. C002 acknowledgement loss remains deferred. |
| PG-033-ABUSE-018 | PG-033-F006-A003-T018 · Q3 Q4 Q5 Q6 | ADMIN two contrasting runs/revisions and filter sets, two independent held-response steps · Async queue and drill-down isolation | Mocked Playwright · Mocked UI + controlled transport · Queue filter and item switch: held/released and actual abort observed independently of deliberate delivery after original context changed. Fresh row/item/approval context stayed visible, and outbound request bound the newest run and exact revision. | VERIFIED CONTROL · Second branch bypasses abort only for the old synthetic fetch to exercise stale-result exclusion. |
| PG-033-ABUSE-019 | PG-033-F007-A001-T019 · Q3 Q4 | Pure synthetic decimal strings and date-only inputs · Exact payroll amount and date formatting | Node Unit · Retained Unit · Both original declarations passed with exact PHP decimal strings and two date-only values. Existing invalid precision/scientific input oracles were preserved. | VERIFIED CONTROL · Pure formatter evidence. |
| PG-033-ABUSE-020 | PG-033-F007-A002-T020 · Q2 Q3 Q4 Q5 Q6 | Synthetic preparer ADMIN plus independent eligible reviewer, read-only SUPERADMIN, disposable PGlite · Real rewrite for scoped payroll approval | Real rewrite Playwright · Browser → Next → Express → PGlite · Actual queue, details, items and reviewer approve returned 200; SUPERADMIN approve returned error-only 403 with independent no-write state. Express receipts bound actor/method/run/revision. Final state had one approval/event audit, unchanged sibling and financial/payslip/batch/transfer rows. | VERIFIED CONTROL · One synthetic reviewer and reader. No route forwarding or API mock. |
| PG-033-ABUSE-021 | PG-033-F007-A003-T021 · Q1 Q4 Q5 Q6 | Independent eligible ADMIN sessions, same pending run; observer; separate duplicate approve, approve/reject and injected failure fixtures · Native contention between eligible decisions and rollback | Native T021 · Native PostgreSQL 16.16 · Duplicate approve and approve/reject each had two independent advisory-lock waiters and HTTP 200/409. Winner attribution, event/audit and independent financial/sibling state passed; injected event failure 500 rolled back and retry 200 persisted once. Repeatable Read observed 0/1/0/1 across real intervening commit. | PARTIAL · The queue handler’s actual batched row/count interleave was uninstrumented. The pinned/fresh evidence is native provider evidence, not execution of that route batch. |
| PG-033-ABUSE-022 | PG-033-F008-A001-T022 · Q1 Q2 Q4 Q6 | Retained PAY-CONC-002 isolated fresh and upgrade modes; approved synthetic run, independent writers · Approved snapshot and event immutability | Retained Native · Native PostgreSQL 16.16 · Both fresh and upgrade PAY-CONC-002 selections passed. Independent PostgreSQL writer reached exact append-only UPDATE and DELETE exceptions, then event/financial/sibling snapshots matched. Original upgrade verified preservation after applying snapshot guard. | VERIFIED CONTROL · Two owned modes; historical outer suite totals separate. |
| PG-033-ABUSE-023 | PG-033-F008-A002-T023 · Q3 Q4 Q5 | Synthetic authorized browser; successful response omits rows or submitted revision identity · Malformed successful payload | None · Contract · C001 malformed successful payload: no accepted load error, discard-selection or deliberate reload oracle. | BLOCKED — CONTRACT · No execution attempted. |
| PG-033-ABUSE-024 | PG-033-F008-A003-T024 · Q4 Q5 Q6 | Synthetic reviewer with committed terminal state and lost response · Lost acknowledgement after committed decision | None · Contract · C002 lost acknowledgement after committed decision: automatic re-read, uncertain outcome/manual reload or explicit receipt await product choice. | BLOCKED — CONTRACT · Independent pre-commit failure and terminal replay were exercised without resolving the contract. |
