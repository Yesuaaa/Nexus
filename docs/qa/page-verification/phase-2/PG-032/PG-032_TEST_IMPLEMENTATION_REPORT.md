# PG-032 Test Implementation Report

Entry f7f612fc168ab1442f0528a84ec15032fd1ca90b on 293-test-full-system-audit-for-verifying-recent-changes. Empty index, inherited ledger diff and eight untracked design reports. compose.override.yaml absent at this entry, although present at discovery closeout. No Git mutation.

## Approved pre-edit manifest

**Static design.** 19 cases: 8 NEW TEST REQUIRED, 6 ADDITIONAL ASSERTION REQUIRED, 4 EXISTING COVERAGE SUFFICIENT, 1 CONTRACT CLARIFICATION REQUIRED. 18 implementable: Browser 6, API/PGlite 10, Integration 1, PostgreSQL 1, Unit 0. One primary layer per case.

| Full case ID          | Disposition | Primary layer | Declaration and registration                                         |
| --------------------- | ----------- | ------------- | -------------------------------------------------------------------- |
| PG-032-F001-A001-T001 | NEW         | Browser       | New e2e/pg032.spec.ts, 7 actor variants                              |
| PG-032-F002-A001-T002 | ADDITIVE    | API/PGlite    | Extend workforce-compliance-logs.test.ts:79 denial loop              |
| PG-032-F003-A001-T003 | ADDITIVE    | API/PGlite    | Extend workforce-compliance-logs.test.ts:83 query loop               |
| PG-032-F004-A001-T004 | NEW         | API/PGlite    | New workforce-log-bounds.test.ts, 1 registration                     |
| PG-032-F005-A001-T005 | EXISTING    | API/PGlite    | Retain workforce-compliance-logs.test.ts:23                          |
| PG-032-F006-A001-T006 | ADDITIVE    | API/PGlite    | Extend workforce-log-area-search.test.ts:98 and post-query snapshots |
| PG-032-F007-A001-T007 | EXISTING    | API/PGlite    | Retain workforce-log-reconciliation.test.ts:22                       |
| PG-032-F008-A001-T008 | EXISTING    | API/PGlite    | Retain workforce-log-area-search.test.ts:22                          |
| PG-032-F009-A001-T009 | EXISTING    | API/PGlite    | Retain workforce-log-pagination.test.ts:7                            |
| PG-032-F010-A001-T010 | ADDITIVE    | API/PGlite    | Extend workforce-log-pagination.test.ts:219–273                      |
| PG-032-F011-A001-T011 | NEW         | API/PGlite    | New workforce-log-bounds.test.ts, 1 registration                     |
| PG-032-F012-A001-T012 | ADDITIVE    | Browser       | Extend superadmin-attendance.spec.ts:19                              |
| PG-032-F013-A001-T013 | NEW         | Browser       | New e2e/pg032.spec.ts, 3 response variants                           |
| PG-032-F014-A001-T014 | NEW         | Browser       | New e2e/pg032.spec.ts, 1 registration                                |
| PG-032-F015-A001-T015 | ADDITIVE    | Browser       | Extend superadmin-attendance.spec.ts:174, 2 existing widths          |
| PG-032-F016-A001-T016 | NEW         | Browser       | New e2e/pg032.spec.ts, 1 registration                                |
| PG-032-F017-A001-T017 | NEW         | Integration   | New e2e-integrated/pg032-logs.spec.ts, 1 registration                |
| PG-032-F018-A001-T018 | NEW         | PostgreSQL    | New attendance/workforce-log-snapshot.postgres.ts, 1 registration    |
| PG-032-F019-A001-T019 | CONTRACT    | Deferred      | No declaration until C001 is decided                                 |

16 new registrations: T001 seven actor variants, T013 three response variants, and one each for T004, T011, T014, T016, T017 and T018. These eight case templates include 12 Browser registrations and two API, one Integration and one PostgreSQL. T018 uses two independent fixture iterations within one registration. T011 has two measurable independent substeps. Six additive groups extend five original templates because T002 and T003 share a parent. Those five templates expand to six runner instances due to the original two drawer widths. Four existing-sufficient mappings overlap three augmented templates, plus one reconciliation template. The seven distinct retained runner instances span four API and three Browser. Zero restorations or adapters planned. Template, variant and outcome totals are separate.

### PG-032-F001-A001-T001 · Admission and System Tool navigation

- Priority: High.
- Actor and prerequisites: Active SUPERADMIN; same role missing each grant; ADMIN, STAFF, USER, anonymous. Mock auth/me, portal layout, exact route policy and settled redirects.
- Exact verification: Seven independent actor registrations. Grant holder sees Workforce Logs under System Tool, opens exact route/history and issues one GET. Each denied direct entry follows the actual portal redirect (workforce /module, USER /dashboard, anonymous sign-in), with no log GET or protected content. Check missing grants separately.
- Declaration and layer: New e2e/pg032.spec.ts, 7 actor variants. Mocked UI request/control only.
- Source: route-policy.ts:235; portal-layout.tsx:20–63; superadmin-attendance.spec.ts:174.
- Coverage: Functional, Negative, Security, Abuse-case, Accessibility. PG-032-ABUSE-001 Q1 Q2 Q3 Q6. No exact prior runtime evidence identified.

### PG-032-F002-A001-T002 · Direct API admission and safe denials

- Priority: High.
- Actor and prerequisites: Anonymous, ADMIN, STAFF including department-head fixture, USER, current and inactive SUPERADMIN. Actual Express/auth/PGlite plus independent sentinels.
- Exact verification: Keep original 401/403 loop and allow status/no-store. Assert exact allowed GET response keys, no events/total/snapshot in denied body, and independent before/after audit/decision/operational sentinels. Inactive/session-invalid yields 401. No fabricated API grant knobs: both grants are role-derived in current backend.
- Declaration and layer: Extend workforce-compliance-logs.test.ts:79 denial loop. Actual Express controller and disposable PGlite.
- Source: controller.ts:24–39; auth.middleware.ts:23–71; workforce-compliance-logs.test.ts:63–96.
- Coverage: Negative, Security, Abuse-case, Data integrity. PG-032-ABUSE-002 Q1 Q2 Q3 Q6. Original status only for denied actors. WC-07-C01 bounded authorization.

### PG-032-F003-A001-T003 · Query shape, bounds and literal validation

- Priority: Medium.
- Actor and prerequisites: Authorized synthetic SUPERADMIN; minimal populated history. Actual query parser and isolated PGlite.
- Exact verification: Preserve all eleven existing query loop assertions. Add unknown key, repeated scalar producing array, 80/81 characters, page 1/100000/100001 and invalid record/UUID fields. Assert exact 400 message family, no history fields or scoped writes on rejection. Accepted upper page clamps to the populated last page. Check malformed range/source/action separately.
- Declaration and layer: Extend workforce-compliance-logs.test.ts:83 query loop. Actual Express controller and disposable PGlite.
- Source: controller.ts:13–85; shared/query/pagination.ts:13–24; workforce-compliance-logs.test.ts:83–96.
- Coverage: Negative, Edge-case, Security, Abuse-case, Data integrity. PG-032-ABUSE-003 Q1 Q2 Q3 Q4. Eleven invalid query checks, no exact bodies or 80/81 split.

### PG-032-F004-A001-T004 · Time range and exclusive snapshot cutoff

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN; controlled timestamps around explicit past asOf and non-future end. Database clock bracket, immutable timestamped fixtures.
- Exact verification: Independently assert inclusive from and ordinary to, exclusive asOf (−1 ms, exact, +1 ms), valid 366 days, reject 366 days +1 ms and inverted interval. Confirm server default 30 days and 24h/7d are elapsed UTC intervals; compare equivalent offsets. Keep server-clock expectations inside bracketed DB samples; do not claim timezone calendar-day semantics.
- Declaration and layer: New workforce-log-bounds.test.ts, 1 registration. Actual Express controller and disposable PGlite.
- Source: repository.ts:60–87,199–222; controller.ts:64–94.
- Coverage: Functional, Negative, Edge-case, Data integrity. PG-032-ABUSE-004 Q1 Q4. No exact prior runtime evidence identified.

### PG-032-F005-A001-T005 · Complete grouped operation and immutable source attribution

- Priority: High.
- Actor and prerequisites: Authorized SUPERADMIN reading synthetic policy/punch/leave writes made by fixture actors. Existing writers and protected ordered source rows.
- Exact verification: Retain existing policy group and eight effects, server correlation replacing the supplied value, recorded ADMIN identity, legacy assignment without operation/correlation and with UNKNOWN actor, one overtime match with both session and overtime effects, and the two leave records with exact approved status delta and server correlation. Keep the original pagination and private-marker checks in that parent.
- Declaration and layer: Retain workforce-compliance-logs.test.ts:23. Actual Express controller and disposable PGlite.
- Source: workforce-compliance-logs.test.ts:97–266; repository.ts:45–89,140–195.
- Coverage: Functional, Data integrity, Abuse-case, Security. PG-032-ABUSE-005 Q1 Q3 Q4 Q6. WC-07-C03 and 97-run historical selection. Exact grouping, actors and private markers only as asserted.

### PG-032-F006-A001-T006 · Safe projection and search exclusion

- Priority: High.
- Actor and prerequisites: Authorized SUPERADMIN; positive and negative synthetic field markers and names with @. Literal marker inventory independent of DTO projector.
- Exact verification: Preserve area-search body/private search assertions. Independently compare full projected envelope/selected group/effect key sets, allowed values and field-name-only policy label. Check nested values and search totals omit raw snapshots, free text, contact values, leave private fields, writer transaction IDs and request keys. Add a visible allowed marker so empty data cannot pass; check five relevant domain sets before/after.
- Declaration and layer: Extend workforce-log-area-search.test.ts:98 and post-query snapshots. Actual Express controller and disposable PGlite.
- Source: projection.ts:75–174,256–327; repository.ts:89–126; workforce-log-area-search.test.ts:95–103,307–356.
- Coverage: Security, Abuse-case, Data integrity, Negative. PG-032-ABUSE-006 Q1 Q2 Q3 Q4. WC-07-F03/F04 checked selected private markers and search totals. Full nested DTO key audit missing.

### PG-032-F007-A001-T007 · Suspension and reconciliation semantics

- Priority: Medium.
- Actor and prerequisites: HR/worker fixture actions; authorized SUPERADMIN log reader. Retain injection, writer fixtures and protected snapshots.
- Exact verification: Retain exact suspension delta, recorded end timestamp, correlation/operation links, actor role, ordinary punch distinction, legacy fallback, hidden reconciliation note, and independent persisted rows/empty history for the existing invalid and injected-failure calls. Preserve the injected failure precondition. This supplies producer evidence for the log read.
- Declaration and layer: Retain workforce-log-reconciliation.test.ts:22. Actual Express controller and disposable PGlite.
- Source: workforce-log-reconciliation.test.ts:22,149–320,367–410; projection.ts:193–251.
- Coverage: Functional, Data integrity, Recovery, Security. PG-032-ABUSE-007 Q3 Q4 Q5 Q6. WC-07-F03 and PG-015 P3/P4 historical scope. Existing invalid/failure and persisted checks run in that case.

### PG-032-F008-A001-T008 · Scoped search and area aliases

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN; persisted punch groups plus synthetic search and unrelated rows. Persisted seed with stored IDs independent of query results.
- Exact verification: Retain spaced/literal and case variants, exact ordered IDs/29 total with pages 25+4, combined structured filters selecting one stored operation and independent negative private-field terms. Preserve full original test and existing query snapshots.
- Declaration and layer: Retain workforce-log-area-search.test.ts:22. Actual Express controller and disposable PGlite.
- Source: workforce-log-area-search.test.ts:130–356; repository.ts:105–126.
- Coverage: Functional, Edge-case, Negative, Data integrity. PG-032-ABUSE-008 Q1 Q3 Q4. WC-07-F04 historical API and Chromium. Explicit approved aliases and exact IDs.

### PG-032-F009-A001-T009 · Pinned search membership through renames and later inserts

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN; 27 search matches, actor and employee renames, tied later fixtures. Existing 27→30 ordered fixture, separate current display names.
- Exact verification: Preserve exact 25+2 old IDs and total, changed current labels, page-999 clamp, fresh ordered 30-group result and tie-break, empty page clamp, scoped no-write snapshot. Both actor-name and employee-name variants remain. Sequential evidence cannot prove independent overlap.
- Declaration and layer: Retain workforce-log-pagination.test.ts:7. Actual Express controller and disposable PGlite.
- Source: workforce-log-pagination.test.ts:111–217; repository.ts:151–195,225–249.
- Coverage: Functional, Edge-case, Concurrency, Data integrity. PG-032-ABUSE-009 Q3 Q4 Q5. WC-07-F02 historical API and browser. Sequential later writes and current names, no independent transaction overlap.

### PG-032-F010-A001-T010 · Window ownership, replay and invalidation

- Priority: High.
- Actor and prerequisites: Two SUPERADMINs, second session of same user, HR, anonymous, revoked actor. Fresh process, synthetic separate sessions, isolated Date.now restore.
- Exact verification: Retain existing mismatch/status matrix and logout/expiry checks. Add denial body/no events or metadata, independent snapshots after rejection, positive same-session same-query paging, and exact 9m59s versus 10m expiry with isolated clock. Test per-filter binding independently, including valid altered cutoff and actual identity/action tokens; allow same-session reuse of same tuple.
- Declaration and layer: Extend workforce-log-pagination.test.ts:219–273. Actual Express controller and disposable PGlite.
- Source: pagination-window.ts:11–46; repository.ts:128–149; workforce-log-pagination.test.ts:219–273.
- Coverage: Security, Negative, Abuse-case, Recovery, Edge-case, Data integrity. PG-032-ABUSE-010 Q1 Q2 Q3 Q4 Q5 Q6. Existing pagination parent asserts statuses and 11-minute simulated expiry. Exact-boundary, complete denial bodies and denial-state equality missing.

### PG-032-F011-A001-T011 · Search size limit and process-local window eviction

- Priority: Medium.
- Actor and prerequisites: Authorized SUPERADMIN; owned per-process synthetic cache and bulk fixture. Owned test process and bulk fixtures, no uncontrolled load.
- Exact verification: Two independently collected substeps: 10,000 unique matching groups accepted and 10,001 rejected with exact 422 narrow-search message, no result metadata; short phrase still succeeds. In fresh fixture compare oldest token accepted at 64 live windows then 409 after 65th, newest remains usable; zero protected row mutations. No load or latency acceptance threshold.
- Declaration and layer: New workforce-log-bounds.test.ts, 1 registration. Actual Express controller and disposable PGlite.
- Source: pagination-window.ts:11–46; repository.ts:153–178.
- Coverage: Abuse-case, Negative, Edge-case, Recovery, Data integrity. PG-032-ABUSE-011 Q1 Q3 Q4 Q5. No exact prior runtime evidence identified.

### PG-032-F012-A001-T012 · Browser filters, paging and explicit refresh

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN mocked session, two synthetic 25+ page windows and distinct event markers. Intercept only read API, dispose context and held requests.
- Exact verification: Preserve existing 24h cutoff/page/refresh assertions. Add explicit opaque token round trip, search trimming and maxLength behavior, action/area/24h/7d/30d query mapping; changed dimensions and Refresh start page 1 without prior token/asOf, same effective trimmed query keeps it. Compare accessible selected values, settled IDs/footer and no hidden focus refresh. Baseline includes no unsupported filter keys or GET mutation.
- Declaration and layer: Extend superadmin-attendance.spec.ts:19. Mocked UI request/control only.
- Source: audit-logs-page.tsx:346–498; audit-logs-api.ts:71–102; superadmin-attendance.spec.ts:19–85.
- Coverage: Functional, Edge-case, Accessibility, Recovery. PG-032-ABUSE-012 Q1 Q4 Q5. Superadmin cutoff mock asserts asOf, 24h, page and refresh. Fixture lacks opaque snapshot.

### PG-032-F013-A001-T013 · Empty, transient failure and invalid-window recovery

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN mocked; empty success, 503, 409 on page two as three independent registrations. Independent context per response variant.
- Exact verification: Empty has exact no-match message and no old pane/rows. 503 shows error and enables Retry, then fresh page-one exact rows. 409 on a pinned page hides selected content and Retry issues one fresh page-one GET without window tokens; independent valid new response shows only new rows/count and cleared error. No stale selected state or write request.
- Declaration and layer: New e2e/pg032.spec.ts, 3 response variants. Mocked UI request/control only.
- Source: audit-logs-page.tsx:406–501; audit-logs-table.tsx:145–186; workforce-logs.ts:169–214.
- Coverage: Negative, Recovery, Accessibility. PG-032-ABUSE-013 Q4 Q5. WC-07-F02 includes injected 409 retry. Independent error/empty variants and exact token-free transitions missing.

### PG-032-F014-A001-T014 · Obsolete browser result ordering

- Priority: Medium.
- Actor and prerequisites: SUPERADMIN mocked two distinct queries and windows, one held response. Bounded held request, explicit release and cleanup.
- Exact verification: Hold first response, complete second request with distinct rows/count/token, then release old fixture. Destination rows/footer/detail remain current and next page carries only second token. Track request start, failure/abort, response and fixture release separately. Use bounded barriers, release in finally, report actual delivery status and untested branch if none.
- Declaration and layer: New e2e/pg032.spec.ts, 1 registration. Mocked UI request/control only.
- Source: use-paginated-list.ts:136–203; audit-logs-page.tsx:352–404.
- Coverage: Concurrency, Recovery, Data integrity. PG-032-ABUSE-014 Q4 Q5. No exact prior runtime evidence identified.

### PG-032-F015-A001-T015 · Keyboard drawer and responsive reachability

- Priority: Medium.
- Actor and prerequisites: Existing SUPERADMIN mocked viewer at 1440×950 and 390×950. Original two isolated width instances, shell/panel unchanged.
- Exact verification: Preserve existing System Tool, area option list, row, action, dialog, transition, correlation and overflow assertions. After the original reveal, dismiss it and reach the same detail trigger with Tab/Enter, focus enters named dialog, Escape closes and restores trigger focus; check exposed row/details/scroll controls in both widths. Do not assume 767 viewport maps to the table’s 850px container rule.
- Declaration and layer: Extend superadmin-attendance.spec.ts:174, 2 existing widths. Mocked UI request/control only.
- Source: superadmin-attendance.spec.ts:173–291; audit-logs-table.tsx:193–236; side-panel.tsx:54–125.
- Coverage: Accessibility, Functional, Recovery, Edge-case. PG-032-ABUSE-015 Q3 Q5. WC-03 cites selected mocked viewer coverage. Existing checks omit keyboard entry/Escape/focus restoration.

### PG-032-F016-A001-T016 · Literal rendering of allowed log strings

- Priority: High.
- Actor and prerequisites: Authorized mock with benign marker text shaped like markup in current name, message and effect value. Owned browser DOM and inert local marker.
- Exact verification: Assert exact literal visible text in table and drawer separately, marker-specific elements absent from DOM, and no marker executable-event observation. Use inert synthetic marker and a local event sentinel only, no real payloads or external URLs. Close drawer and release context. API projection independently T006.
- Declaration and layer: New e2e/pg032.spec.ts, 1 registration. Mocked UI request/control only.
- Source: audit-logs-table.tsx:40–60,193–230; audit-logs-page.tsx:61–125,159–172.
- Coverage: Security, Abuse-case, Accessibility. PG-032-ABUSE-016 Q1 Q3. No exact prior runtime evidence identified.

### PG-032-F017-A001-T017 · Actual browser rewrite for log GET

- Priority: High.
- Actor and prerequisites: Synthetic SUPERADMIN browser plus ADMIN same-origin direct request; owned Express/PGlite seeded log sentinel. Owned scratch Next/Express plus disposable PGlite, explicit rewrite.
- Exact verification: Chromium → scratch Next rewrite → Express auth/controller → embedded PGlite. Assert exact allowed row/effect DTO and visible matching detail, ADMIN 403 error without window/history, backend path/method/actor/status receipts, exact first-page query, independent comparison of audit, decision, employee, user and operational sentinels. Session lastActiveAt separately observed. No log endpoint interception.
- Declaration and layer: New e2e-integrated/pg032-logs.spec.ts, 1 registration. Actual Chromium → Next → Express → PGlite.
- Source: apps/web/next.config.ts:52–58; apps/api/src/app.ts:93; controller.ts:24–95; WC-07-C09 historical offline fixture.
- Coverage: Integration, Functional, Security, Data integrity. PG-032-ABUSE-017 Q2 Q3 Q4 Q6. WC-07-C09 records real offline browser/API payloads through the attendance harness. It does not establish an actual Next rewrite.

### PG-032-F018-A001-T018 · Independent writers and pinned PostgreSQL source visibility

- Priority: High.
- Actor and prerequisites: SUPERADMIN reader; two independent fixture writers for commit and rollback; deterministic seeded 27 groups across sources. Migrated owned PostgreSQL and three separately verified sessions.
- Exact verification: Before the actual first read assign real writer transaction IDs and insert backdated audit and leave-decision rows without committing. Gate the real reader immediately after its RepeatableRead snapshot query, commit one writer and roll back the other before the reader counts and loads effects, then resume. Require first and pinned second page exact old IDs/totals with no duplicate or later effects. Fresh first/tail returns exact new ordered groups including only committed effects. Use text and unsearched variants through independent in-test fixtures. Assert distinct backend PIDs/XIDs, same transaction and isolation at count/effect queries, independent persisted IDs and rollback absence. No timing sleeps.
- Declaration and layer: New attendance/workforce-log-snapshot.postgres.ts, 1 registration. Actual Express read and independent PostgreSQL transactions.
- Source: repository.ts:45–89,139–222; migration 20261121170000_reporting; WC-07 independent-session gap.
- Coverage: Concurrency, Data integrity, Integration, Recovery. PG-032-ABUSE-018 Q4 Q5. WC-07 lists independent sessions as planned. PG-029's intervening commit is another endpoint.

### PG-032-F019-A001-T019 · Malformed successful log payload

- Priority: Contract decision.
- Actor and prerequisites: Authorized browser and malformed mock success candidate. Product decision required.
- Exact verification: PG-032-C001. Decide whether missing events, invalid page metadata or inconsistent token/asOf in HTTP 200 should fail with retry, discard the window, or surface a distinct unavailable state. Shared client casts successful JSON and viewer assumes valid fields. No accepted fallback or test proposed until decision.
- Declaration and layer: No declaration until C001 is decided. No runtime oracle.
- Source: audit-logs-api.ts:90–102; audit-logs-page.tsx:394–404; use-paginated-list.ts:138–172.
- Coverage: Edge-case, Negative, Recovery. PG-032-ABUSE-019 Q4 Q5. No exact prior runtime evidence identified.

## Actual registrations and assertion sites

| New case | Source template                                                                   |                   Runner instances |
| -------- | --------------------------------------------------------------------------------- | ---------------------------------: |
| T001     | apps/web/e2e/pg032.spec.ts actor table                                            |                                  7 |
| T004     | apps/api/tests/features/attendance/workforce-log-bounds.test.ts range declaration |                                  1 |
| T011     | Same bounds file, search/window capacity declaration                              |        1 plus two nested subchecks |
| T013     | apps/web/e2e/pg032.spec.ts response table                                         |                                  3 |
| T014     | Same spec, obsolete request                                                       |                                  1 |
| T016     | Same spec, literal synthetic markers                                              |                                  1 |
| T017     | apps/web/e2e-integrated/pg032-logs.spec.ts                                        |                                  1 |
| T018     | apps/api/tests/features/attendance/workforce-log-snapshot.postgres.ts             | 1 plus search/unsearched subchecks |

16 planned and 16 actual top-level runner registrations in eight new templates. No registration variance, restoration or extra case. Runtime fixture parent is harness bookkeeping. T011 and T018 each have two nested subchecks. Those subchecks are counted in Node output, not as added top-level sites or unique cases.

T002 and T003 follow the original eleven-query assertions in workforce-compliance-logs.test.ts and share one template. T006 follows the final original read-state comparison in the area-search parent. T010 adds controlled fresh scoped-window tests after the original seeded-result comparisons and restores the clock before the original denial sequence. T012 extends the cutoff parent after the original first-page refresh assertions. T015 follows the original dialog and overflow checks in both width expansions. This is six groups across five templates and six expanded retained instances. T005, T008 and T009 share the first, second and third API parents with the additive groups. T007 remains the fourth API template, for seven distinct retained runner instances across API and Browser.

Browser and rewrite support is in the scoped pg032 Playwright config, helper and owned fixture. API payload, history and synthetic row support is in pg032-logs.ts. The native diagnostic seam wraps the real pg client result at the first snapshot query and preserves actual SQL and isolation. See the execution report for exact commands and cleanup. No production, shared fixture hook, schema, dependency or CI edits.
