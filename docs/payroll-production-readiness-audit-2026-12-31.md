# Converyn Payroll — Production Readiness Audit

**Date:** 2026-12-31 (Asia/Manila)  
**Revision:** `2fc8278b`, branch `cj-recording` (24 commits ahead of origin at inspection)  
**Original audit verdict:** NO-GO for live payroll; bank-based functionality was promising in isolated tests, but native PostgreSQL and realistic multi-employee verification were blocked. See the follow-up below for the updated evidence. This is an interim evidence-backed audit, not a production certification.

## Stabilization follow-up — native PostgreSQL evidence

The original audit below records the pre-fix state. A subsequent local campaign used fresh, isolated PostgreSQL 16.16 clusters, each applying all 197 checked-in migrations. No development or production database was altered, no real payment provider was contacted, and all test account data was synthetic. The native clusters were stopped and removed when the tests completed.

| Verification                               | Result                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native bank response import and settlement | Passed. Independent confirmation, replay/idempotency, unmatched and invalid rows, partial settlement, linked reversal, audit-trigger rollback, Billing reporting and cash planning; zero provider attempts.                                                                                                                                                                                               |
| Complex two-cutoff calculation             | Passed. Mid-cutoff raise, allocated allowance and authorized recurring deduction; first cutoff gross PHP 15,002.50, deduction PHP 300.00, net PHP 14,702.50; second gross PHP 16,000.02, deduction PHP 300.01, net PHP 15,700.01. Concurrent approvals returned one 200 and one 409 for each cutoff.                                                                                                      |
| Native 20-employee concurrency             | Passed. Twenty clock-ins in 1,326 ms, approval in 606 ms, twenty clock-outs by 1,716 ms; source, run advisory, run row and global financial contention deferred approval without retaining the attendance barrier.                                                                                                                                                                                        |
| Native 50-employee concurrency             | Initially failed with 503 transaction acquisition timeouts, despite approval completing in 766 ms. After bounding attendance transaction acquisition to five seconds, rerun passed with 50 clock-ins in 2,867 ms, approval in 747 ms, and all 50 clock-outs by 2,685 ms. All 50 synthetic bank instructions reconciled to PHP 1,251,225.00; TEST-ONLY export, no verified settlement or provider attempt. |
| Production readiness                       | Still conditional: the full package-manager gate requires a successfully verified pinned pnpm release; live bank file acceptance and larger/hosted load remain unverified. An admitted approval still holds the global source barrier until commit.                                                                                                                                                       |

The targeted changes preserve approval freshness, separation of duties, immutable obligations and the bank ledger. A broader architectural redesign (scoped/versioned source validation replacing the global barrier) should be treated as a separate design and migration project, not a shortcut around the present integrity guarantees.

## Local acceptance follow-up - browser and release evidence

- Built the current Next.js source against an isolated loopback mock API. Compilation and TypeScript passed; standalone packaging was blocked by Windows `EPERM` while creating a dependency symlink. The resulting compiled application was served with `next start` exclusively for offline browser verification, not as a certified release artifact.
- Selected 86 Chromium browser cases covering approval admission and stale revisions, payout destinations and disbursements, bank-response review, payslips, and Finance reporting. The first run passed 77 and failed nine. The failures reflected older test assumptions about the internal login route, submitted revision warning, separated provider/masked-account fields, full-row mobile view switcher, header close control and expandable error toast. Updated the affected test expectations to verify the current behavior, retaining access restrictions, financial action assertions, keyboard focus, viewport containment and exact error text. The nine targeted reruns passed, followed by a single clean rerun of **86/86 passed** in 1.2 minutes. No production payroll behavior changed in this follow-up.
- The pinned pnpm release remains unverifiable because registry fetch failed. Direct changed-spec formatting and lint passed. The repository-wide read-only Prettier check reported an unrelated existing formatting issue in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`; it was not modified for Payroll acceptance.
- Scope: local application acceptance with synthetic datasets and separately verified native API/database behavior. Bank-specific acceptance requires the selected institution's official outbound and response templates and an authorized non-paying validation environment. Hosted production migration/permission checks, release packaging and client/operator approval remain outstanding. No live bank upload or disbursement was performed.

The full embedded payroll regression campaign recorded 212 passed, 2 failed, and 6 skipped (220 test results). The untrusted-certificate case failed only because `openssl` was missing from PATH; the dedicated permission/TLS file passed all five tests after selecting the existing native Windows OpenSSL binary. The 20-aged-payout worker scenario timed out in the embedded socket harness after five mock requests; the same scenario passed on fresh native PostgreSQL in 31.6 seconds with the original timing bounds and all payout/recovery assertions. Only the embedded test's waiting budget was expanded; the rerun passed in 141.7 seconds. Provider behavior and retry semantics remain unchanged. Both initial failures were therefore resolved on targeted reruns, not by a second full-suite run. The attendance backend/foundation campaign passed all 27 tests. Both the native worker and embedded worker use a local IPC provider mock, not a real provider connection.

## 1. Environment and safety

| Check                           | Evidence / result                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Working tree                    | Clean before audit; correct branch, commit above.                                                                                                                                                                                                                                                                              |
| Docker inspection and readiness | `docker inspect converyn-payroll-qa` and `docker exec converyn-payroll-qa pg_isready` both returned permission denied on `dockerDesktopLinuxEngine`.                                                                                                                                                                           |
| Direct PostgreSQL connection    | `pg.Client` to `127.0.0.1:55435`, database `pg035_disposable`, role `pg035_owner`, five-second connection limit: `ETIMEDOUT connect ETIMEDOUT 127.0.0.1:55435`. Password file existed and its contents were never printed.                                                                                                     |
| Native database identity        | Unverified; no migrations or seeds applied. All 197 migration directories inventoried, not applied to the target.                                                                                                                                                                                                              |
| Payment restrictions            | `apps/api/.env.local` confirms `PAYROLL_XENDIT_TEST_ENABLED=false` and `PAYROLL_XENDIT_PAUSE_NEW_DISPATCH=true`. Source permanently disables live payroll disbursement, and sandbox config requires test/development mode and explicit opt-in. Isolated tests directly mock provider behavior where relevant; no provider I/O. |
| Scope                           | No production Supabase, nexus_dev, employee data, real bank, or other containers accessed. No application logic or configuration modified. One temporary copy of an existing test added response logging and was removed.                                                                                                      |

Existing AGENTS.md, nexus-platform/ci-readiness skills, current controllers, key services and historical audit records were consulted. Historical results are context only. Dependency audit excluded. The formatting command was deliberately changed to read-only `format:check` to avoid unrelated edits.

## 2. Executive summary and risk register

P0 = financial/security catastrophe; P1 = release-blocking or high operational risk; P2 = significant regression/coverage or policy issue; P3 = low-priority maintenance. No confirmed P0 defect identified in executed scope; absence is not proof of safety.

| ID  | Priority | Classification                                                                    | Evidence and consequence                                                                                                                                                                                                                                                                                                                                                                                               | Required closure                                                                                                                                                                                                           |
| --- | -------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R01 | P1       | Confirmed verification blocker                                                    | Docker permission denied and direct pg timeout. Cannot establish native identity, migration integrity, lock behavior or capacity.                                                                                                                                                                                                                                                                                      | Restore access from authorized host; verify container port, PostgreSQL 16, database, role, empty schema/isolation before migration.                                                                                        |
| R02 | P1       | Confirmed source-level contention risk; runtime impact unverified in this session | `shared/db/locks.ts:35` takes `AttendancePolicy` SHARE for approval, ROW EXCLUSIVE for source writers; `payroll-runs.service.ts:1083` acquires approval lock before reading and revalidating; `attendance.service.ts:307,353` takes source lock. These PostgreSQL lock modes conflict, so approval can block clock-in/out and additional workforce mutations across employees. Earlier reported 503 not re-reproduced. | Concurrent attendance writers and approval for 20+ employees on separate native sessions; measure p95/max latency, errors and rollback. Consider finer-grained locking only after design approval.                         |
| R03 | P1       | Verification gap                                                                  | Bank allocation and independent Finance confirmation pass isolated tests, but native double-confirm/reversal, transaction interruption and lost response after commit were not exercised.                                                                                                                                                                                                                              | Native separate-connection races with ledger and audit assertions; retry same request ID and verify exactly one financial effect.                                                                                          |
| R04 | P1       | Verification gap                                                                  | No single native 20-employee workflow or full balance reconciliation. Configured statutory rules and business inputs have not been verified for deployed company.                                                                                                                                                                                                                                                      | Synthetic departments and diverse compensation/attendance cases; independent centavo oracle; approval, bank import, settlement, exception, release and reversal checks. Operational owner sign-off for rate/policy inputs. |
| R05 | P1       | Verification gap                                                                  | Deployed migration ledger, restricted runtime role, RLS/grants, TLS and secrets are unverified. Local TLS rejection test passed after correcting executable PATH.                                                                                                                                                                                                                                                      | Authorized release operator verifies actual target independently. Do not use production as QA.                                                                                                                             |
| R06 | P2       | Confirmed regression test / possible legacy revision incompatibility              | PG039-T012 submit and approve returned HTTP 409 instead of 200, both with `Premium evidence is incomplete. Recalculate and review payroll.` Directly seeded revision bypasses current premium snapshots; fresh calculation path passed elsewhere. Phase5 likewise returned 409 at expected 200; exact message not captured for Phase5.                                                                                 | Reproduce both from fresh calculated and migrated legacy records; repair fixtures if guard is correct, otherwise design upgrade/recalculation workflow. Never bypass premium guard merely to pass tests.                   |
| R07 | P2       | Confirmed projection-contract mismatch, not confirmed privacy breach              | PG033-T009 and PG039-T015 exact-key assertions reject `attendanceReviewHours` and `premiumEvidence` in internal item detail. Dedicated restricted-premium-evidence test passed.                                                                                                                                                                                                                                        | Reconcile allowlists against current DTO and page/role/ownership controls; test exposure explicitly.                                                                                                                       |
| R08 | P2       | Confirmed incompatible test setup                                                 | `premium-evidence.test.ts` seeds an invalid approved adjustment without full verification; PostgreSQL-style constraint rejects it (`23514`, `attendance_verification_state`). This is not proof of a failed supported attendance workflow.                                                                                                                                                                             | Use valid fixture via attendance API; verify incomplete state rejection separately.                                                                                                                                        |
| R09 | P2       | Initial report execution failure resolved on isolated rerun; native capacity gap  | PG038-T018 initially `fetch failed` under concurrent suite load, then passed alongside the whole PG038 and PG037 unit suites. Cause not established.                                                                                                                                                                                                                                                                   | Native measurement of cardinality boundaries, response deadlines and resource use under representative load.                                                                                                               |
| R10 | P2       | Policy question                                                                   | Approval guard rejects run creator and calculation author; submitter may be a different authorized actor. Confirm whether the submitter must also be excluded from approval under intended separation-of-duties policy.                                                                                                                                                                                                | Three distinct operators plus explicit assertions; do not assume policy from role name alone.                                                                                                                              |
| R11 | P2       | Verification blocker                                                              | No current browser execution: installed Playwright Chromium executable absent. `pnpm` refuses pinned version signature verification because registry fetch fails; installed ESLint directly reports four unrelated modernize runtime-hook unused variables.                                                                                                                                                            | Restore verified package-manager execution and browser; run read-only full gate and browser scenarios without touching real data.                                                                                          |
| R12 | P3       | Maintenance observation                                                           | Repeated pg overlapping `client.query()` deprecation warning in isolated tests. Not a dependency audit or demonstrated payment defect.                                                                                                                                                                                                                                                                                 | Trace concurrency in adapter usage separately.                                                                                                                                                                             |

## 3. Feature and workflow coverage

Source inventory: 56 Payroll API feature files, 131 controller route-registration sites (some expand to multiple endpoints via loops), 23 web filesystem page entries (includes aliases and dynamic routes, not 23 distinct screens), 52 Payroll `*.test.ts` files and 13 native `*.integration.ts` files. The page-path and registration appendices below provide reproducible inventory; counts exclude separately mounted Billing/attendance paths. No current mobile Payroll implementation was found by tracked Kotlin source search; only a legal-document reference. Mobile UX was not tested.

| Area                                | Implemented source / UI coverage                                                                                                                                                                                         | Current verification                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Overview                            | Current run, report range, approved obligations, exceptions                                                                                                                                                              | Isolated overview tests; browser not executed                                                                 |
| Configuration, periods, preferences | Effective versions, schedule, monthly/semi-monthly, readiness, audit history; settings sections Overtime and pay differentials (rates/eligibility/holidays), Schedule, Payslips, Disbursements, Readiness, Audit History | Periods, configuration, reference, readiness and audit tests; native unverified                               |
| Compensation                        | Overview, employee detail and revisions, effective-dated changes, employment periods, preview, statutory bases, additional earnings                                                                                      | Calculator, phase one/two, compensation and inactive employee tests; precision and proration unit assertions  |
| Attendance and premium pay          | Source sessions, classification, work/rest/holiday, overtime approvals, night differential, leave/base coverage and premium snapshots                                                                                    | Premium calculator/policy/claim/evidence tests; one invalid evidence fixture failure; native contention gap   |
| Allowances, deductions, loans       | Recurring rules, entitlement claims, carry-forward, collection and reversal, loan schedules/change/stop                                                                                                                  | Isolated rule, allocation, claim and loan tests                                                               |
| Statutory/benefit workflows         | Withholding, SSS/PhilHealth/Pag-IBIG basis, agency balances and remittances, 13th month/benefit installments, bonuses, December release, final pay, Form 2316                                                            | Isolated statutory, benefits, tax and final-pay tests; real employer rules not signed off                     |
| Runs and approvals                  | Runs, item summary/employee/approval views, immutable revisions, submit, approve, reject, recalculation, payment scheduling, transition adjustment and approval history                                                  | Current calculated-run success and denial tests; PG039 legacy fixture 409 and item contract mismatch          |
| Payslips and concerns               | Payslips / Approved Runs / Requests tabs, generation/publication/regeneration, download/preview, employee Overview/History/Concerns, messages                                                                            | PDF and own-concern tests; Phase5 scenario blocked at 409                                                     |
| Destinations                        | Employee propose/submit/withdraw and independent decision/history; encryption                                                                                                                                            | Isolated ownership/authorization and encryption tests                                                         |
| Disbursements                       | Overview, batches, destinations, bank formats, batch item detail; source/payouts/activity/bank files tabs; validate/cancel/submit, allocation and release                                                                | 10/10 bank cases; Xendit live disabled; provider dispatch execution deliberately excluded                     |
| Banks                               | Formats and versions, export previews, downloads, response CSV preview/import, replay, corrections, classification, review and file evidence                                                                             | 10/10 bank suite, including TEST-ONLY separation; actual institution format acceptance remains unverified     |
| Reconciliation                      | Overview, employees, exceptions; employee overview/history/exceptions, exception overview/history/investigation; verified settlements, observations, decisions, return and remittance                                    | Isolated reconciliation/filter/report and allocation tests; native race/settlement unverified                 |
| Finance integration                 | Billing payroll summary, payroll report/export and cash planning derive verified settlement balances from approved obligations                                                                                           | Finance report/settlement tests and bank allocation reconciliations; end-to-end native reconciliation blocked |
| Reports                             | Payroll reporting overview, CSV/XLSX, scoped filters and cardinality caps                                                                                                                                                | PG038 retry all passed; no native capacity sign-off                                                           |

## 4. Current test execution

| Run                                   | Result                                   | Notes                                                                                                           |
| ------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Main API campaign                     | 176 passed / 5 failed / 181 test results | Selected 43 Payroll test files and 3 adjacent auth, Finance and showcase tests.                                 |
| Supplemental API campaign             | 16 passed / 2 failed / 18                | PG033, PG034, PG037, PG038.                                                                                     |
| Diagnostic rerun                      | 5 passed / 2 failed / 7                  | TLS suite all passed using installed Git OpenSSL; PG039 confirmed both original failures with response logging. |
| Isolated report retry and PG037 units | 6 passed / 0 failed                      | PG038 all 4 passed; 2 newly run PG037 unit cases passed.                                                        |
| Web Payroll unit suites               | 12 passed / 0 failed                     | 4 selected files.                                                                                               |
| Bank files/response/allocation subset | 10 passed / 0 failed                     | Included in main total, not added again.                                                                        |
| Native PostgreSQL integration         | Not run                                  | Identity and connection blocked.                                                                                |
| Playwright                            | Not run                                  | Default Chromium executable absent.                                                                             |

Initial main + supplemental totals: 192/199 passed; 7 initial failures. After TLS and report reruns resolved 2 and adding 2 distinct unit cases, latest result per case: 196 passed, 5 unresolved out of 201 recorded API/unit results; repeat executions not counted again. This includes Node test-runner parent/subtest reporting, not 201 independent business scenarios. Four excluded Payroll files: `dispatch-restart.test.ts`, `pg035.test.ts`, `xendit-reconciliation.test.ts` (disabled provider pathway), and `premium-claims-postgres.test.ts` (provisions its own Docker instance). All 13 native integration files unexecuted. Tests were run with the repository's embedded datasource guard and provider disabled at runner startup; bank test fixtures simulate selected provider conflicts without external I/O.

Quality gate: `pnpm format:check`, `pnpm lint`, `pnpm typecheck` could not start because pinned pnpm 12.10.0 signature verification requires an unreachable registry. Installed Prettier flagged the existing `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`; it also encountered a transient missing diagnostic test copy after cleanup, so this run is not a clean formatting gate. Installed ESLint reported four unused variables in that runtime hook (lines 1, 214, 225, 426). Direct TypeScript logs contained no diagnostics but exit receipts unavailable; no complete typecheck/build gate is claimed. Do not modify unrelated source to clear this audit.

## 5. Isolated financial reconciliation evidence

The bank allocation test uses an approved PHP 10,000.00 obligation, prepares PHP 4,000.00 and 6,000.00 instructions, rejects over-allocation, then releases the second reservation. It verifies Finance report and cash-planning projections and persisted settlement counts. These are observed passing fixture assertions, **not a 20-employee native simulation**.

| Stage                                       | Approved PHP | Net verified paid PHP | Outstanding PHP | Bank reserved PHP | Available PHP |
| ------------------------------------------- | -----------: | --------------------: | --------------: | ----------------: | ------------: |
| Opening                                     |    10,000.00 |                  0.00 |       10,000.00 |              0.00 |     10,000.00 |
| After both allocations                      |    10,000.00 |                  0.00 |       10,000.00 |         10,000.00 |          0.00 |
| Release second allocation                   |    10,000.00 |                  0.00 |       10,000.00 |          4,000.00 |      6,000.00 |
| Finance confirms partial                    |    10,000.00 |              1,500.00 |        8,500.00 |          2,500.00 |      6,000.00 |
| Confirm second portion                      |    10,000.00 |              4,000.00 |        6,000.00 |              0.00 |      6,000.00 |
| Reverse first amount, then verified release |    10,000.00 |              2,500.00 |        7,500.00 |              0.00 |      7,500.00 |

After reversal there are exactly three verified settlement records (two payments and one reversal); the return restores the outstanding balance. Audit assertions cover bank preparation and reservation activity. A separate bank-response test uses two approved obligations totaling PHP 15,000.00, imports pending and success evidence without immediately reducing debt, and verifies independent settlement and linked reversal. CSV parsing rejects invalid structures; raw exports are private/no-store, exact money input uses Decimal and validated two-decimal strings, and formula-like bank CSV values are rejected instead of changed. Source `payroll-payment-allocation.ts` reads approved snapshot and verified settlement ledger, not the bank upload as recognized payment. Bank instruction reservations prevent exceeding available approved funds; imported evidence does not itself settle the obligation.

## 6. Reproduce current anomalies

All paths below relative to `apps/api`; run via `node scripts/run-tests.mjs` using explicitly isolated embedded datasource guard, not the normal .env:

- `tests/features/payroll/pg039.test.ts` — T012 sends POST submit/approve on seeded revision; 409 instead of 200, exact reason documented above. T015 expects item-detail exact keys; additional two fields observed.
- `tests/features/payroll/pg033.test.ts` — T009 exact-key mismatch; separate premium evidence restriction test passes.
- `tests/features/payroll/phase5.test.ts` — expected 200, got 409 before subsequent payslip/payment checks; do not count downstream assertions as passed.
- `tests/features/payroll/premium-evidence.test.ts` — direct `AttendanceAdjustment.create()` for incomplete approved overtime state violates `attendance_verification_state`; fixture not valid under database constraints.
- `tests/features/payroll/database-permissions-audit.test.ts` — initial TLS test failed `spawnSync openssl ENOENT`; using `C:\Program Files\Git\mingw64\bin` in process PATH reran suite successfully.
- `tests/features/payroll/pg038.test.ts` — large export cap test initially `fetch failed`; reran independently successfully, root cause unconfirmed.

No confirmed application-level production exploit or financial miscalculation is established from these failures. Five current failing regression cases must be resolved before release; do not simply weaken assertions or guards.

## 7. Native simulation and resilience plan (not executed)

1. Verify `docker inspect converyn-payroll-qa` identity, image and loopback mapping; connect using supplied password file without logging secret; query `current_database()`, `current_user`, `inet_server_addr()`, `version()`, public-table count and migration ledger. Abort on any unexpected identity or nonempty unrecognized database.
2. Bind both `DATABASE_URL` and `DIRECT_URL` exclusively to verified disposable target, disable all provider dispatch, and run checked-in migration deploy. Compare applied migration count and checksums, inspect runtime grants and schema constraints.
3. Reuse authorization, QA fixtures, bank format and report tests. Existing `verify-payroll-integrated-e2e.ps1` creates a separate uniquely named Docker/network and `payroll-integrated-fixture.ts` seeds only two employees, so it is not the requested 20-person simulation. Native integration tests have target-specific safety guards (`pg035-postgres.integration.ts` expects supplied password and verified internal address); do not disable these guards. Build a dedicated test-only extension targeting verified database with 20+ synthetic employees across at least four departments, two Admin reviewers and independent Finance reviewer.
4. Use monthly/semi-monthly, daily/hourly, mid-period rate changes, new hires/separation, paid/unpaid leave, overtime/overnight/holiday premiums, loan deductions and benefit release. Independently calculate expected amounts in decimal centavos and compare approved items and component sums to persisted immutable snapshots, tax/agency obligations, audit actor and event records.
5. Create/publish slips; independent destination approval; reserve payable amounts, export valid bank CSV; assert bank rows, checksums, leading zero preservation and totals. Import mock successful/failed/pending/partial/return rows; prove no ledger mutation until independent confirmation. Reconcile `approved = net verified paid + outstanding` and `outstanding = active reservations + available` with recognized ledger, report and cash planning. Compare per employee and aggregate; verify audit records after every stage.
6. Concurrent separate PostgreSQL backend sessions: approve vs clock-in/out and corrections, duplicate bank preparation, simultaneous Finance confirmation, return vs confirmation, stale expected balance and revision, aborted transaction, lock timeout, deadlock, interrupted/lost response after commit and retry. Measure p50/p95/max, lock waiting, SQLSTATE, HTTP outcomes, identical balance and audit invariants, post-failure recovery. PGlite concurrency results cannot satisfy native capacity criteria.
7. Run browser production build/role navigation, validation/error handling, tab/filter flows and bank review using isolated test data. Verify configured real-bank format with operator using mock files; no live provider calls. Complete actual deployment checklist under authorized operator.

## 8. Remediation roadmap and release acceptance

- **Before any live payroll:** unblock native Docker/port authorization, run all migrations and 20+ employee simulation, prove no duplicate or excess settlement, prove exact accounting reconciliation and independent approval, test lock contention with attendance, address or formally resolve all five remaining regression cases, and close deployed role/permission/configuration verification.
- **Before operational pilot:** verify current browser workflows, exports/imports with institution-approved format using fake files, safe interrupted operation recovery, operator instructions and production performance thresholds. Keep Xendit disabled.
- **Maintenance:** document explicit three-actor approval policy, update stale test fixtures/projection assertions once reviewed; address adapter warning and unrelated quality gate issues separately. No application change without approval.

## 9. Evidence files

Raw test logs and inventory preserved in `C:\Nexus\tmp`: `payroll-audit-offline.log`, `payroll-audit-offline-extra.log`, `payroll-audit-diagnostic.log`, `payroll-audit-report-retry.log`, `payroll-audit-web-unit.log`, `payroll-audit-format.log`, `payroll-audit-lint.log`, `payroll-audit-typecheck.log`, direct-tool logs and `payroll-audit-route-register.txt`. Temporary credentials not copied into this report.

## Appendix A — web filesystem page entry inventory

Paths are source-relative; aliases may point to the same page implementation. Dynamic settings route expands to the six sections listed above.

- `apps/web/src/app/(portal)/attendance/my-payroll/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/approvals/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/compensation/overview/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/compensation/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/bank-formats/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/batches/[batchId]/items/[itemId]/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/batches/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/destinations/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/overview/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/disbursements/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/payslips/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/reconciliation/employees/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/reconciliation/exceptions/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/reconciliation/overview/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/reconciliation/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/reports/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/runs/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/settings/[section]/page.tsx`
- `apps/web/src/app/(portal)/module/payroll/settings/page.tsx`
- `apps/web/src/app/(portal)/my-payroll/concerns/page.tsx`
- `apps/web/src/app/(portal)/my-payroll/page.tsx`
- `apps/web/src/app/(portal)/my-payroll/payslips/page.tsx`
- `apps/web/src/app/(portal)/staff/my-payroll/page.tsx`

## Appendix B — Payroll controller registration sites

Mounted under `/api/payroll` except `staffPayrollRouter` / `staffDestinationsRouter` under `/api/staff/my-payroll`. Expressions below reflect source registrations; `action` loops expand submit/approve/reject, review/activate, validate/cancel, destination/simulate, and generate/publish payslips. `router` PDF routes register under both administrative and staff prefixes; bank response preview loop yields two paths. Constants for bank files: `formats=/disbursements/bank-formats`, `batches=/disbursements/:batchId/bank-batches`, `exports=batches/:bankBatchId/exports`; response controller constants: `formats=/disbursements/bank-formats/:profileId/response-formats`, `responses=/disbursements/:batchId/bank-batches/:bankBatchId/exports/:exportId/responses`, `reconciliation=/runs/:runId/reconciliation/bank-responses`. Separately mounted Billing/Finance and attendance routers participate in workflows but are not counted in this list. Registration inventory is static extraction, not individual runtime verification of each endpoint.

```text
payroll-bank-files.controller.ts:28 | bankFilesRouter | GET | formats
payroll-bank-files.controller.ts:31 | bankFilesRouter | POST | formats
payroll-bank-files.controller.ts:34 | bankFilesRouter | POST | formats + "/:profileId/versions"
payroll-bank-files.controller.ts:45 | bankFilesRouter | POST | formats + "/:profileId/versions/:versionId/activate"
payroll-bank-files.controller.ts:60 | bankFilesRouter | POST | formats + "/:profileId/retire"
payroll-bank-files.controller.ts:67 | bankFilesRouter | GET | batches
payroll-bank-files.controller.ts:70 | bankFilesRouter | POST | exports + "/preview"
payroll-bank-files.controller.ts:79 | bankFilesRouter | POST | exports
payroll-bank-files.controller.ts:99 | bankFilesRouter | GET | exports + "/:exportId/download"
payroll-bank-responses.controller.ts:35 | bankResponsesRouter | GET | formats
payroll-bank-responses.controller.ts:40 | bankResponsesRouter | POST | formats
payroll-bank-responses.controller.ts:52 | bankResponsesRouter | GET | responses
payroll-bank-responses.controller.ts:67 | bankResponsesRouter | POST | responses + (preview ? "/preview" : "")
payroll-bank-responses.controller.ts:109 | bankResponsesRouter | GET | responses + "/:importId/download"
payroll-bank-responses.controller.ts:131 | bankResponsesRouter | GET | reconciliation
payroll-bank-responses.controller.ts:152 | bankResponsesRouter | POST | reconciliation + "/:rowId/review"
payroll-bank-responses.controller.ts:169 | bankResponsesRouter | GET | reconciliation + "/:rowId/download"
payroll-destinations.controller.ts:64 | staffDestinationsRouter | GET | "/destinations"
payroll-destinations.controller.ts:77 | staffDestinationsRouter | POST | "/destinations"
payroll-destinations.controller.ts:157 | staffDestinationsRouter | POST | "/destinations/:id/submit"
payroll-destinations.controller.ts:190 | staffDestinationsRouter | POST | "/destinations/:id/withdraw"
payroll-destinations.controller.ts:221 | adminDestinationsRouter | GET | "/disbursements/destinations"
payroll-destinations.controller.ts:348 | adminDestinationsRouter | GET | "/disbursements/destinations/:id/history"
payroll-destinations.controller.ts:372 | adminDestinationsRouter | POST | "/disbursements/destinations/:id/decision"
payroll-disbursements.controller.ts:369 | disbursementsRouter | GET | "/disbursements"
payroll-disbursements.controller.ts:411 | disbursementsRouter | GET | "/disbursements/webhook-investigations"
payroll-disbursements.controller.ts:484 | disbursementsRouter | POST | "/disbursements/webhook-investigations/:eventId/reprocess"
payroll-disbursements.controller.ts:547 | disbursementsRouter | GET | "/disbursements/:id/items/:itemId"
payroll-disbursements.controller.ts:570 | disbursementsRouter | GET | "/disbursements/:id"
payroll-disbursements.controller.ts:765 | disbursementsRouter | POST | "/disbursements"
payroll-disbursements.controller.ts:858 | disbursementsRouter | GET | "/disbursements/:id/bank-batch-candidates"
payroll-disbursements.controller.ts:867 | disbursementsRouter | POST | "/disbursements/:id/bank-batches"
payroll-disbursements.controller.ts:880 | disbursementsRouter | GET | "/disbursements/:id/items/:itemId/bank-allocations"
payroll-disbursements.controller.ts:890 | disbursementsRouter | POST | "/disbursements/:id/bank-instructions/:instructionId/release"
payroll-disbursements.controller.ts:909 | disbursementsRouter | POST | "/disbursements/:id/" + action
payroll-disbursements.controller.ts:984 | disbursementsRouter | POST | "/disbursements/:id/submit"
payroll-disbursements.controller.ts:1100 | disbursementsRouter | POST | "/disbursements/:id/items/:itemId/xendit-test"
payroll-disbursements.controller.ts:1357 | disbursementsRouter | POST | "/disbursements/:id/items/:itemId/" + action
payroll-documents.controller.ts:288 | payrollDocumentsRouter | GET | "/payslips"
payroll-documents.controller.ts:326 | payrollDocumentsRouter | GET | "/payslips/:id"
payroll-documents.controller.ts:334 | router | GET | "/payslips/:id/download"
payroll-documents.controller.ts:347 | router | GET | "/payslips/:id/preview"
payroll-documents.controller.ts:397 | payrollDocumentsRouter | POST | "/runs/:id/" + action + "-payslips"
payroll-documents.controller.ts:460 | payrollDocumentsRouter | POST | "/payslips/:id/regenerate"
payroll-documents.controller.ts:717 | payrollDocumentsRouter | GET | "/requests"
payroll-documents.controller.ts:726 | payrollDocumentsRouter | GET | "/requests/:id"
payroll-documents.controller.ts:952 | payrollDocumentsRouter | PATCH | "/requests/:id"
payroll-documents.controller.ts:970 | staffPayrollRouter | GET | "/"
payroll-documents.controller.ts:997 | staffPayrollRouter | GET | "/payslips"
payroll-documents.controller.ts:1006 | staffPayrollRouter | GET | "/payslips/:id"
payroll-documents.controller.ts:1011 | staffPayrollRouter | GET | "/requests"
payroll-documents.controller.ts:1024 | staffPayrollRouter | GET | "/requests/:id"
payroll-documents.controller.ts:1029 | staffPayrollRouter | POST | "/requests"
payroll-documents.controller.ts:1060 | staffPayrollRouter | PATCH | "/requests/:id"
payroll-documents.controller.ts:1083 | staffPayrollRouter | DELETE | "/requests/:id"
payroll-documents.controller.ts:1090 | staffPayrollRouter | POST | "/requests/:id/messages"
payroll.controller.ts:121 | payrollRouter | GET | "/reports"
payroll.controller.ts:134 | payrollRouter | GET | "/reports/export"
payroll.controller.ts:171 | payrollRouter | GET | "/overview"
payroll.controller.ts:183 | payrollRouter | GET | "/periods/current"
payroll.controller.ts:190 | payrollRouter | GET | "/periods"
payroll.controller.ts:214 | payrollRouter | POST | "/periods"
payroll.controller.ts:232 | payrollRouter | GET | ["/runs"
payroll.controller.ts:271 | payrollRouter | POST | "/runs"
payroll.controller.ts:289 | payrollRouter | POST | "/runs/december-benefit-release"
payroll.controller.ts:306 | payrollRouter | GET | "/runs/:runId/reconciliation/transition-adjustment"
payroll.controller.ts:318 | payrollRouter | POST | "/runs/:runId/reconciliation/transition-adjustment"
payroll.controller.ts:331 | payrollRouter | GET | "/runs/:runId/reconciliation"
payroll.controller.ts:394 | payrollRouter | GET | "/runs/:runId/reconciliation/employees/:payrollItemId/history"
payroll.controller.ts:408 | payrollRouter | POST | "/runs/:runId/reconciliation/observations"
payroll.controller.ts:421 | payrollRouter | GET | "/runs/:runId/reconciliation/exceptions/:category/:subjectId/decisions"
payroll.controller.ts:436 | payrollRouter | POST | "/runs/:runId/reconciliation/decisions"
payroll.controller.ts:453 | payrollRouter | GET | "/runs/:runId/items/:itemId"
payroll.controller.ts:465 | payrollRouter | GET | "/runs/:runId/items"
payroll.controller.ts:493 | payrollRouter | POST | "/runs/:runId/calculate"
payroll.controller.ts:505 | payrollRouter | GET | "/runs/:runId/approval-history"
payroll.controller.ts:522 | payrollRouter | POST | "/runs/:runId/" + action
payroll.controller.ts:551 | payrollRouter | PATCH | "/runs/:runId/payment-schedule"
payroll.controller.ts:567 | payrollRouter | GET | "/runs/:runId"
payroll.controller.ts:576 | payrollRouter | GET | "/compensation"
payroll.controller.ts:621 | payrollRouter | GET | "/compensation/:employeeId/employment-periods"
payroll.controller.ts:630 | payrollRouter | POST | "/compensation/:employeeId/employment-periods"
payroll.controller.ts:645 | payrollRouter | GET | "/runs/:runId/reconciliation/deductions"
payroll.controller.ts:656 | payrollRouter | POST | "/runs/:runId/reconciliation/deductions/carry-forward"
payroll.controller.ts:672 | payrollRouter | GET | "/runs/:runId/reconciliation/deductions/carry-forward"
payroll.controller.ts:688 | payrollRouter | POST | "/runs/:runId/reconciliation/deductions/carry-forward/:allocationId/release"
payroll.controller.ts:705 | payrollRouter | POST | "/runs/:runId/reconciliation/deductions"
payroll.controller.ts:721 | payrollRouter | GET | "/runs/:runId/reconciliation/remittances"
payroll.controller.ts:731 | payrollRouter | POST | "/runs/:runId/reconciliation/remittances"
payroll.controller.ts:747 | payrollRouter | GET | "/runs/:runId/reconciliation/verified-settlements"
payroll.controller.ts:756 | payrollRouter | GET | "/runs/:runId/reconciliation/verified-settlements/:settlementId/evidence"
payroll.controller.ts:772 | payrollRouter | POST | "/runs/:runId/reconciliation/verified-settlements"
payroll.controller.ts:787 | payrollRouter | GET | "/compensation/:employeeId/loans"
payroll.controller.ts:798 | payrollRouter | POST | "/compensation/:employeeId/loans"
payroll.controller.ts:815 | payrollRouter | POST | "/compensation/:employeeId/loans/:loanId/stop"
payroll.controller.ts:834 | payrollRouter | POST | "/compensation/:employeeId/loans/:loanId/changes"
payroll.controller.ts:853 | payrollRouter | GET | "/compensation/:employeeId/benefit-installments"
payroll.controller.ts:866 | payrollRouter | GET | "/runs/:runId/form-2316/:employeeId"
payroll.controller.ts:879 | payrollRouter | POST | "/runs/:runId/form-2316/:employeeId"
payroll.controller.ts:897 | payrollRouter | GET | "/runs/:runId/final-pay/:employeeId"
payroll.controller.ts:910 | payrollRouter | POST | "/runs/:runId/final-pay/:employeeId"
payroll.controller.ts:928 | payrollRouter | GET | "/runs/:runId/benefits/:employeeId"
payroll.controller.ts:942 | payrollRouter | GET | "/runs/:runId/benefits/:employeeId/evidence/:fileId"
payroll.controller.ts:960 | payrollRouter | POST | "/runs/:runId/benefits/:employeeId"
payroll.controller.ts:978 | payrollRouter | GET | "/runs/:runId/withholding-inputs/:employeeId"
payroll.controller.ts:992 | payrollRouter | POST | "/runs/:runId/withholding-inputs/:employeeId"
payroll.controller.ts:1010 | payrollRouter | GET | "/compensation/:employeeId/statutory-bases"
payroll.controller.ts:1021 | payrollRouter | POST | "/compensation/:employeeId/statutory-bases"
payroll.controller.ts:1038 | payrollRouter | POST | "/compensation/:employeeId/statutory-bases/:basisId/premium-review"
payroll.controller.ts:1056 | payrollRouter | GET | "/compensation/:employeeId/history"
payroll.controller.ts:1066 | payrollRouter | GET | "/compensation/:employeeId/additional-earnings"
payroll.controller.ts:1083 | payrollRouter | GET | "/compensation/:employeeId"
payroll.controller.ts:1093 | payrollRouter | POST | "/compensation/:employeeId/preview"
payroll.controller.ts:1118 | payrollRouter | POST | "/compensation/:employeeId/versions"
payroll.controller.ts:1137 | payrollRouter | GET | "/settings/readiness"
payroll.controller.ts:1146 | payrollRouter | GET | "/settings/premium-policies"
payroll.controller.ts:1154 | payrollRouter | GET | "/settings/eligibility"
payroll.controller.ts:1162 | payrollRouter | POST | "/settings/eligibility/profiles"
payroll.controller.ts:1171 | payrollRouter | POST | "/settings/eligibility/employees/:employeeId"
payroll.controller.ts:1186 | payrollRouter | GET | "/settings/holidays"
payroll.controller.ts:1194 | payrollRouter | POST | "/settings/holidays"
payroll.controller.ts:1201 | payrollRouter | POST | "/settings/holidays/coverage"
payroll.controller.ts:1210 | payrollRouter | GET | "/settings/work-classification"
payroll.controller.ts:1224 | payrollRouter | POST | "/settings/premium-policies"
payroll.controller.ts:1234 | payrollRouter | POST | `/settings/premium-policies/:policyId/${action}`
payroll.controller.ts:1249 | payrollRouter | GET | "/settings/audit"
payroll.controller.ts:1259 | payrollRouter | GET | "/settings/history"
payroll.controller.ts:1265 | payrollRouter | GET | "/settings"
payroll.controller.ts:1278 | payrollRouter | POST | "/settings/versions"
payroll.controller.ts:1296 | payrollRouter | GET | "/settings/preferences"
payroll.controller.ts:1304 | payrollRouter | PUT | "/settings/preferences"
```
