# Billing & Finance Phase 5.9 independent regression

**Verdict: Outstanding mandatory verification required.** This is a release-review gate. The authorized local migration and the historical replay passed. All four browser suites ran and reported failures. The local authenticated page sweep, full mixed-lifecycle reconciliation and migration provenance disposition remain open.

## Checkpoints and database preservation

All three checkpoints are on `cj-recording`: `57c7becb` (guarded receipt index), `237ba62a` (invoice claim compatibility) and `476d3f4b` (protected-document and accessibility regression coverage). Earlier checkpoints and unrelated working-tree changes were retained. Phase 5.9 documentation is uncommitted.

Prisma applied only `20261208000000_invoice_creation_claim_compatibility` to local `nexus_dev`. Before deployment, a full backup restore succeeded on a network-isolated database. Preflight verified that the receipt index was valid and unique, no duplicate receipt groups existed, and the invoice-claim migration was the sole pending migration. Postflight verified the exact migration checksum, the earlier ledger, the receipt index, the invoice numbering sequence, 15 financial table counts and digests, and report totals. The existing expense claim retained its identity and has operation `EXPENSE` with a null invoice link. The ledger contains 139 rows, including an earlier rolled-back attempt. See the reconciliation for amounts.

A separate disposable historical database ran the old implementation, applied the current release migrations, and replayed the original invoice requests. Exact and concurrent retries returned the original ID and number. Changed input returned 409. The invoice, audit, sequence and four report fingerprints were unchanged after replay. No shared environment was deployed.

## Route inventory

Paths below are relative to `/billing-finance`.

| Group               | Routes                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Overview            | `overview`                                                                                                                   |
| Operational records | `management/invoices`, `management/payments`, `management/vendor-bills`, `management/recurring-billing`                      |
| Expense reporting   | `reports/expenses/overview`, `reports/expenses/records`; legacy `expenses` view                                              |
| Revenue             | `reports/revenue`, `reports/revenue/records`, `reports/revenue/project-financial-performance`                                |
| Collections         | `reports/collections`, `reports/collections/records`                                                                         |
| Receivables         | `reports/receivables`, `reports/receivables/records`                                                                         |
| Payroll             | `reports/payroll`, `reports/payroll/records`                                                                                 |
| Forecasting         | `reports/cash-planning`                                                                                                      |
| Settings            | `settings`, with redirects for `settings/billing-configuration`, `settings/payment-methods` and `settings/invoice-numbering` |
| Redirects           | `management`, `reports`, `reports/expense-summary` (preserves selected filters)                                              |

The route inventory comes from the portal catch-all configuration. The portal also exposes client-facing `/billing-logs`, with booking-level billing history and evidence, and a Billing & Finance module entry at `/module/billing-finance`. Access depends on existing permission checks. Payroll Runs and payslips belong to the Payroll workspace.

## Functional and security coverage

The existing API, native PostgreSQL, and browser tests cover invoice issuance and payments, stale-write handling, expense and invoice idempotency, Vendor Bill reversal, payroll scheduling, attribution, recurring billing navigation, report filters and export behavior. The existing Cash Planning test was extended to exercise final settlement retries and 7-, 30-, 60-, and 90-day windows. The extension reuses the existing database guard, account setup, fixtures and report assertions. The original expense replay test was updated for the compiled runner and current migration dependency. Its business assertions were retained.

Fresh Prisma deployments passed on clean current-lineage PostgreSQL and on a populated current-lineage clone containing a pre-existing expense claim. The claim retained its original fingerprint and expense link. Source data fingerprints and report totals matched. The historical clone separately verified historical invoice claims. The migration takes an exclusive lock on the claims table with a five-second lock timeout. Persistent deployment planning should account for concurrent writes, the historical checksum dispositions and the approved lineage-specific prerequisites.

The mixed test verified projected inflows and outflows after partial settlement, retries, rescheduling, clearing, reversal and final settlement. This verification did not recreate a single full lifecycle with all reports, exports and generated documents reconciled after each state transition. A comprehensive permission-by-operation matrix and real payroll settlement evidence in that same scenario remain outstanding.

## Historical defect rechecks

| Finding                                       | Fresh reproduction and result                                                                                                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BF-H01 / BF57-H03, stale invoice cancellation | Admin cancellation with an obsolete version returned 409. The newer invoice and prior audit state were preserved.                                                                                    |
| BF-H02, duplicate offline receipts            | Concurrent native PostgreSQL calls returned 201 and 409. Exact replay returned its original result. The dirty migration rejected duplicate prerequisites and preserved previously recorded payments. |
| BF-H03, Receivables default undercount        | The Billing read suite passed its outstanding and receivables assertions. A separate rerun of the original default-range fixture remains outstanding.                                                |
| BF-H04 / BF57-H04, stale expense deletion     | The stale operation returned 409 and retained the updated expense and receipt.                                                                                                                       |
| BF-M01, payment eligibility                   | Billing write and forecast fixtures excluded sandbox and unverified commencement payments from eligible financial operations.                                                                        |
| Phase 5.5.4 duplicate expense                 | Native concurrent replay returned one expense ID, one claim, one receipt, and one creation event. Conflicting amount returned 409.                                                                   |
| BF57-M01, same-name client grouping           | The isolated read fixture returned the two client IDs and distinct chart labels with ₱300.30 in combined invoices.                                                                                   |
| BF57-M02 / PG-016, client proof and fixture   | The isolated API and client-browser paths exercised client record scope and protected proof behavior.                                                                                                |
| MI-09, historical invoice replay              | Historical and current-lineage retries preserved the original invoice, numbering and financial totals.                                                                                               |
| Historical receipt index collision            | Guarded deployment passed on the clean, populated, and historical fixtures. Seven checksum dispositions in BF57-H01 remain open.                                                                     |
| BF584-E02, browser coverage                   | Firefox and WebKit were installed locally and exercised after Chromium and Edge. See the matrix for actual counts.                                                                                   |

The existing defect register retains the initial reproductions and links to their evidence.

[Phase 5.7 defect register](billing-finance-phase-5-7-defect-register.md)

## Evidence and next decision

The test matrix differentiates API tests, native PostgreSQL fixtures, browser tests, and manual checks. The local archive is under the ignored `apps/api/.test-build/qa-evidence-archive/qa` directory. The 27 prior artifacts were accessible, including 24 JSON and three SQL files. Phase 5.9 summaries and regression sources are in the working tree. Raw logs and database snapshots stay in the ignored archive or test-build directory. The test matrix documents the isolated fixture and commands other developers can use to regenerate the evidence. Historical checksums in the migration discrepancy register still require release-owner disposition.

Representative invoice details and PDF overlays from Chromium are archived in light and dark mode at 375 and 1440 CSS pixels.

- [Light-mode invoice on mobile](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-9/screenshots/light-invoice-375.png)
- [Dark-mode PDF overlay on desktop](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-9/screenshots/dark-pdf-1440.png)

Review the open blockers before considering Phase 5.10. Obtain separate approval before starting that phase.

- [Financial reconciliation](billing-finance-phase-5-9-final-financial-reconciliation.md)
- [Test execution matrix](billing-finance-phase-5-9-final-test-matrix.md)
- [Release blocker register](billing-finance-phase-5-9-release-blocker-register.md)

## Phase 5.9.1 follow-up

The focused payslip preview recovery cases passed in Chromium, Edge, Firefox and WebKit after the nested Escape change. The invoice focus test passed twice in each theme in WebKit after its corresponding panel change. Full regression and integrated reconciliation remain in progress. The release gate remains open. [Phase 5.9.1 remediation](billing-finance-phase-5-9-1-final-remediation.md)

## Phase 5.9.1 verification update

The final production WebKit run recorded 98 passes and seven failures. Each failure subsequently passed in focused follow-up, with the delayed-response fixture passing five consecutive WebKit repetitions after its request timing and token-rotation setup were corrected. The final combined follow-up passed all seven. The local desktop route-loading sweep used authentication-only writes and a guarded API; its scope and remaining interaction checks are documented in the [remediation report](billing-finance-phase-5-9-1-final-remediation.md). Financial reconciliation and the historical migration provenance dispositions remain release gates.
