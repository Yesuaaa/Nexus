# Billing & Finance Phase 5.9 test execution matrix

Counts apply to individual runners. API responses asserted inside a test, native fixtures, browser cases and manual checks are reported separately.

| Area                                          | Status         | Evidence                                                                                                                                                                                                                                                      |
| --------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local database preflight and backup           | Passed         | PostgreSQL identity, ledger, index and record fingerprints checked. Full backup restore completed on isolated PostgreSQL.                                                                                                                                     |
| Local Prisma deploy and postflight            | Passed         | Sole pending claim migration applied. Existing claims, finance data, totals and numbering preserved.                                                                                                                                                          |
| Clean current-lineage Prisma deploy           | Passed         | All 138 migrations installed on disposable PostgreSQL.                                                                                                                                                                                                        |
| Populated current-lineage Prisma deploy       | Passed         | Migrated a disposable fixture containing linked invoice, payment, expense, receipt and expense claim. Compared source digests and verified the claim remained linked.                                                                                         |
| Historical branch 320 clone and replay        | Passed         | Four replay responses: original invoice returned on exact retry and both concurrent retries, 409 on changed payload. No new financial or audit rows.                                                                                                          |
| API and protected documents                   | Passed         | 26 passed, zero failed or skipped. Billing read/write, Payroll documents, PG-016 and the native file role matrix.                                                                                                                                             |
| Native integrity and financial reports        | Passed         | 8 passed, zero failed or skipped. Includes stale cancellation/deletion, offline receipt collisions, invoice replay, native financial races, Vendor Bill reversal, scheduling, and Project Financial Performance fixtures.                                     |
| Representative PostgreSQL race repeat         | Passed         | One fresh repeat of three race fixtures on newly created PostgreSQL databases. Billing races, current-lineage invoice replay, and offline receipt uniqueness.                                                                                                 |
| Historical closure and report tests           | Passed         | Five passed. Expense replay at ₱8.37, same-name revenue grouping, Cash Planning classification, and payroll settlement calculations. Earlier fixture attempts exposed a port and runner mismatch that was corrected in the test setup.                        |
| Extended mixed Cash Planning                  | Passed         | One additional run of the existing native fixture with both final settlements, exact retries and 7, 30, 60 and 90-day date ranges.                                                                                                                            |
| Revenue scale smoke                           | Passed         | One test: 100 and 1,000 invoice rows, paginated dashboard and full CSV. Dashboard 67/139 ms and CSV 95/177 ms on the isolated fixture.                                                                                                                        |
| API build and web build                       | Passed         | Prisma schema validation, Client generation, API TypeScript compilation and test typecheck succeeded. Next production build completed in an isolated container.                                                                                               |
| Scoped static checks                          | Passed         | ESLint passed on the edited forecast fixture and the two protected-file and accessibility test files. Prettier checked Phase 5.9 reports and the forecast fixture.                                                                                            |
| Chromium                                      | Failed         | 100 passed, 5 failed of 105. Expense receipt download filename and four Payroll preview lifecycle cases.                                                                                                                                                      |
| Edge                                          | Failed         | 103 passed, 2 failed of 105. Payroll wrong-MIME and wrong-signature preview lifecycle cases.                                                                                                                                                                  |
| Firefox                                       | Failed         | 103 passed, 2 failed of 105. Payroll wrong-MIME and wrong-signature preview lifecycle cases.                                                                                                                                                                  |
| WebKit                                        | Failed         | 84 passed, 21 failed of 105. Failures include PDF and receipt focus restoration, Payroll preview/recovery, download dismissal, and route prefetch errors observed with the synthetic upstream.                                                                |
| Proof dialog accessibility                    | Passed         | Proof dialogs exercised keyboard containment, focus restoration, protected actions, and light/dark contrast. Chromium title and download control measured 17.76:1 and 9.76:1 in light, and 12.96:1 and 5.91:1 in dark. Payslip preview recovery remains open. |
| Responsive navigation                         | Passed         | Reports navigation at 320, 375, 390, 768 and 1024 px in Chromium and Edge. Invoice PDF overlays at five widths. Payslip keyboard tests at 559, 560 and 561 px. Expenses included 1920px. Full component-by-viewport audit remains unexecuted.                 |
| Screen reader and whole-module contrast audit | Not executed   | Targeted keyboard and computed contrast assertions cover the proof dialog.                                                                                                                                                                                    |
| Live payment transfers                        | Not applicable | Verification uses synthetic records and provider-disabled paths.                                                                                                                                                                                              |
| Local authenticated page sweep                | Blocked        | Read-only probe found no running Finance frontend on the checked local ports. No authorized local browser session was available. Database reconciliation passed and browser checks used disposable fixtures.                                                  |
| Module-wide load benchmark                    | Not executed   | Revenue scale smoke and representative native race repetitions completed. No production-equivalent load distribution or query-plan benchmark ran.                                                                                                             |

## Browser failure triage

Malformed Payroll previews rendered the shared alert `Couldn't load the PDF preview.`. The assertions required `Couldn't load the payslip preview.`. Chromium also timed out on two reopen cases after Escape. The expense receipt name discrepancy occurred with a mocked response that does not supply a Content-Disposition header. A production-equivalent download filename check remains outstanding.

## Authorization evidence

The existing `protected-file-matrix.postgres.test.ts` covers financial document and export permissions with authenticated and anonymous actors, including Admin, Superadmin, Staff and client scope. PG-016 additionally exercised owner versus other-client access through the browser and independent bearer activity at the API. The native file fixture asserted 115 file response status, header or body expectations, plus Finance CSV reads. These tests use synthetic resources. The entire mutation-by-role, route-by-route matrix was not repeated manually.

## Integrated scenario boundaries

| Scenario                                                               | Status       | Scope remaining                                                                                                                                                   |
| ---------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client invoice lifecycle                                               | Passed       | Create, issue, schedule, reschedule, partial collection, exact payment retry, and final settlement exercised across native scenarios.                             |
| Vendor Bill lifecycle                                                  | Passed       | Confirmation, partial verification, replay, full settlement, audited reversal and resettlement covered across the native Vendor Bill and mixed forecast fixtures. |
| Payroll scheduling and forecast                                        | Passed       | Approved revision, set/move/clear, schedule races, unscheduled classification and unit settlement matching.                                                       |
| Genuine payroll settlement in the mixed runtime scenario               | Not executed | Provider integrations were disabled. The mixed fixture starts from an approved payroll balance and exercises dated and undated projections.                       |
| Mixed forecast and attribution                                         | Passed       | Forecast KPIs, charts and table rows as a single scenario. Financial attribution API and CSV exercised in a separate PostgreSQL fixture.                          |
| Mixed operation-by-operation reconciliation on every reporting surface | Not executed | No single fixture compares every overview, record view, CSV and generated document at every transition.                                                           |
| Failure and recovery                                                   | Passed       | Exact retries, conflicting requests, stale versions, and native rollback on forced audit failure. Browser preview recovery discrepancies are recorded separately. |

## Reproduction

The verification used Docker PostgreSQL 16.16 on a network-isolated container for native suites, host-loopback disposable PostgreSQL for Prisma deploy and replay, and the repository's installed dependencies. Local preflight and postflight snapshots were read-only. Only the approved local Prisma deploy wrote to `nexus_dev`.

From `apps/api`, the static commands were:

```sh
node node_modules/prisma/build/index.js validate
node node_modules/prisma/build/index.js generate --schema prisma/schema.prisma
node node_modules/typescript/lib/tsc.js --noEmit -p tests/tsconfig.json
node node_modules/typescript/bin/tsc -p tsconfig.json
```

The isolated production web build used `node node_modules/next/dist/bin/next build --webpack` from `apps/web`. The browser suites used `node node_modules/@playwright/test/cli.js test` with the isolated configuration, one worker and zero retries. The configuration pointed at the standing PG-016 synthetic upstream and standalone build. Browser results therefore exercise that isolated frontend, with the fresh production candidate build verified separately.

From the root, ESLint used `node node_modules/eslint/bin/eslint.js <test-files> --max-warnings 0`. Prettier used `node node_modules/prettier/bin/prettier.cjs --check <reports-and-test-files>`.

Use the API test runner in `apps/api/scripts/run-tests.mjs` with the existing `tests/pg016-billing.test.ts`, `tests/features/payroll/pg036*.test.ts` and named Billing fixtures. The native tests check the database name, loopback address and expected starting state. Give each fixture its own guarded PostgreSQL database, disable payment providers and run browsers sequentially with one worker. Browser scope included `e2e/billing/`, the Billing navigation, itemization, expenses and settings suites, and `e2e/payroll-payslips.pg036.spec.ts`. The real PG-016 case uses `apps/api/tests/support/pg016-browser-server.ts` and `pg016-billing-fixture.ts`. The public mock can be started from `apps/web/e2e/support/public-service-upstream.mjs` on a loopback port. The workstation config is under `apps/web/.next/playwright.phase584.final.config.ts`. A clean checkout can recreate its worker count, engine selection and loopback servers using the repository Playwright configuration and checked-in fixtures. Mocked browser routes cover UI state and complement server-side assertions.

The workstation archive under `apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-9` is ignored by Git. It contains raw test output for this run. Keep the sanitized reports and regression sources in the checkout, and rerun the linked fixtures to regenerate evidence in another checkout.

## Phase 5.9.1 follow-up

The focused payslip preview recovery cases passed in Chromium, Edge, Firefox and WebKit after the nested Escape change. The invoice focus test passed twice in each theme in WebKit after its corresponding panel change. Full regression and integrated reconciliation remain in progress. The release gate remains open. [Phase 5.9.1 remediation](billing-finance-phase-5-9-1-final-remediation.md)

## Phase 5.9.1 verification update

The final production WebKit run recorded 98 passes and seven failures. Each failure subsequently passed in focused follow-up, with the delayed-response fixture passing five consecutive WebKit repetitions after its request timing and token-rotation setup were corrected. The final combined follow-up passed all seven. The local desktop route-loading sweep used authentication-only writes and a guarded API; its scope and remaining interaction checks are documented in the [remediation report](billing-finance-phase-5-9-1-final-remediation.md). Financial reconciliation and the historical migration provenance dispositions remain release gates.

## Phase 5.9.2 verification update

On fresh disposable PostgreSQL 16, the full 138-migration clean deployment succeeded, the mixed invoice/vendor/payroll fixture passed with the full SQL chain, and the existing PostgreSQL invoice-claim and expense-replay tests passed. The forced audit failure in the invoice test was intentional and the transaction rolled back. Three existing isolated Vendor Bills, Cash Planning and payroll schedule tests passed. A separate current native PostgreSQL test also passed offline receipt replay, collision, concurrency and rollback checks. The local read-only check found 138 successful migrations, no unresolved failures and a valid unique offline receipt index. An apparent ₱10,000 difference between raw expense rows and recorded expenses is the retained expense of one reversed vendor payment, which the existing recorded-expense filter excludes.

These checks do not close the outstanding cross-surface UI/PDF matrix, genuine payroll settlement capability decision, or the seven target-specific historical checksum dispositions. No release-owner acceptance is assumed. [Phase 5.9.2 release readiness](billing-finance-phase-5-9-2-release-readiness.md)
