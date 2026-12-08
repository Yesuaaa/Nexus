# Billing & Finance Phase 5.7 defect register

Confirmed findings include product and release-verification issues. No Critical finding was confirmed within executed coverage.

| ID       | Severity | Finding                                                               | Release blocker         |
| -------- | -------- | --------------------------------------------------------------------- | ----------------------- |
| BF57-H01 | High     | Applied migration checksums differ and clean SQL diverges from Prisma | Yes                     |
| BF57-H02 | High     | The standard API runner fails before running tests                    | Yes, QA gate            |
| BF57-H03 | High     | Stale cancellation cancels an invoice issued by another Admin         | Yes                     |
| BF57-H04 | High     | Stale deletion removes the updated expense and receipt                | Yes                     |
| BF57-M01 | Medium   | Revenue by Client merges distinct clients with identical names        | Correct before sign-off |
| BF57-M02 | Medium   | Client Billing Logs displays submitted proof as Payment due           | Correct before sign-off |
| BF57-M03 | Medium   | The mobile finance overview smoke test waits for a hidden drawer link | Verification repair     |

## BF57-H01 — Migration provenance and schema parity

**Environment:** PostgreSQL 16.16, clean disposable database and local read-only migration history. **Expected:** Repository SQL, applied history, and declared schema agree after fresh and upgrade deployment. **Observed:** Clean deployment reached 136 applied migrations, but schema diff exited 2. Local history lists 136 applied with seven checksum mismatches. Both clean and representative populated paths executed without requiring any local migration. The changes underlying the seven hashes have not been established, and local drift and clean schema differences are separate signals.

The clean diff lists 11 objects. Billing-relevant differences include a database default for BillingConfiguration updatedAt which the Prisma schema omits, and equivalent-looking PayrollRun reference defaults represented differently. Review the full diff and applied SQL provenance before deciding which need a forward migration. Do not replay or rewrite already-applied migration history to clear the report. Regression checks should compare checksums and verify clean deploy, representative populated deploy, and equivalent schema invariant behavior. [Clean migration output](../qa/billing-phase-5-7/migration-clean-and-first-retry.log) · [Local history](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-7/local-read-only.json)

## BF57-H02 — Normal API verification cannot compile

**Environment:** Windows development checkout at the audited commit. **Reproduction:** Run the repository API test runner. **Expected:** The fixture compiler completes and starts Node tests. **Observed:** TypeScript reports TS2300 for randomUUID in lines 1 and 3 of the existing billing-write test. The real-backed Client Billing Logs browser fixture also failed before startup with exit 2.

Remove the duplicate import after remediation approval, then run the unmodified API harness. The populated revalidation fixture also resolves a relative Prisma CLI/config from the generated directory. Reuse the runner’s repository-root resolution for that native path and verify it with a fresh populated fixture. The disposable compiled copy used in this audit allowed runtime evidence without changing these baseline files. [Billing test](../../apps/api/tests/features/billing/billing-write.test.ts) · [Native first attempt](../qa/billing-phase-5-7/native-financial.log)

## BF57-H03 — Stale cancellation

**Environment:** Two authorized Admins, disposable PGlite. Admin A reads a 100.00 draft. Admin B issues it, then A sends cancellation with the version A saw. The server should return 409 and leave the issued document intact. It returned 200, persisted CANCELLED, and logged the cancellation. The route and service ignore the caller’s version. The existing invoice issue check already provides a versioned pattern. Enforce the reviewed version under the invoice lock, preserve intentional current-version cancellation, and test the historical BF-H01 sequence and the payment race again. [Cancellation service](../../apps/api/src/features/billing/billing-writes.ts:340) · [Fixture evidence](../qa/billing-phase-5-7/stale-financial-mutations.log)

## BF57-H04 — Stale expense deletion

**Environment:** Two authorized Admins, disposable PGlite. Admin A reads an expense with a receipt. Admin B edits it to 30.01, then A deletes with the version A saw. The server should return 409 and retain the expense and receipt. It returned 200, removed both and logged deletion. The delete route and locked deletion service ignore the caller’s version. Reuse the existing expense-edit version comparison in the locked delete transaction. Verify the expense, receipt, audit record and report total stay intact on stale deletion and verify current-version authorized deletion separately. [Delete service](../../apps/api/src/features/billing/billing-expenses.ts:329) · [Fixture evidence](../qa/billing-phase-5-7/stale-financial-mutations.log)

## BF57-M01 — Same-name Revenue chart grouping

**Environment:** Embedded PGlite, disposable fixture, Admin. **Reproduction:** Create two distinct clients sharing the same display name, issue 100.10 and 200.20 respectively, then open Revenue Overview for the invoice period. **Expected:** Two separate client categories with individually attributable amounts. **Observed:** One category shows 300.30. Main Overview correctly groups by ID. Revenue Records filtered by client ID, its filtered CSV, project attribution totals and project CSV passed.

The Revenue dashboard passes a display name to the shared aggregation map instead of an identity. Reuse the ID-keyed Main Overview pattern, retaining names for display and disambiguating collisions in chart labels. Keep the new same-name fixture and check exact dataset totals, duplicate labels, table and CSV filtering. [Revenue aggregation](../../apps/api/src/features/billing/billing-dashboard.ts:267) · [Failure evidence](../qa/billing-phase-5-7/same-name-revenue.log)

## BF57-M02 — Submitted proof appears due

**Environment:** Client Billing Logs, Chromium, synthetic payment with status SUBMITTED and proof metadata. **Reproduction:** Load Billing Logs with one pending payment and one payment with proof awaiting verification. **Expected:** The submitted row communicates the verification state and offers a direct proof action. **Observed:** Both rows appear under Due next with Payment due and Review. No pending-verification history entry or direct View proof action appears. Proof may still be reachable through Review, so the observed defect is classification and discoverability. No duplicate charge was demonstrated.

The page puts all non-VERIFIED rows in Due next, renders a static status there, and limits history to VERIFIED. Use the existing status mapping and proof viewer for submitted states. Rerun pending, submitted, verified, focus, retry, download recovery and ownership cases. [Client Billing Logs](<../../apps/web/src/app/(portal)/billing-logs/page.tsx:162>) · [Chromium run](../qa/billing-phase-5-7/chromium.log)

## BF57-M03 — Mobile test drawer prerequisite

**Environment:** Chromium, viewport 390px. **Expected:** The test opens the application’s navigation drawer before clicking Revenue Records. **Observed:** It waits for the desktop sidebar link with the drawer closed. Other responsive and report navigation cases passed. Reuse the existing drawer-opening interaction or separate the mobile no-overflow and desktop link assertions. This is a test failure, with no independently established app defect. [Test location](../../apps/web/e2e/billing-navigation.spec.ts:787)

## Unresolved observations

- The PG-016 expired-bearer scenario observed a renewed token earlier than the fixture expected. The real-backed case was blocked. Verify sequencing against a corrected fixture before classifying this as a separate authentication defect.
- The broad Payments browser run stalled at account loading. The case passed in isolation and the API reconciliation passed.
- Reports build matching data before slicing for pagination. The 100/1,000-invoice timing difference warrants native scale profiling before deciding severity. This is an observation with no established SLA breach.

## Phase 5.8.1 status update

The Phase 5.7 findings above are retained as the original discovery record. BF57-H03 (historical BF-H01) and BF57-H04 (historical BF-H04) are **remediated and verified** in the uncommitted cj-recording changes. Repeated native PostgreSQL requests returned 409, preserved financial records and receipt evidence, and created zero rejection audit rows. Chromium and Edge verified conflict and refresh behavior separately. [Remediation report](billing-finance-phase-5-8-1-stale-write-remediation.md)

All other Phase 5.7 statuses remain open or limited as documented above. The historical branch comparison also identified the absent normalized offline receipt uniqueness and invoice draft submission claims. These are follow-up source findings, with their runtime implications awaiting separate verification.

## Phase 5.8.2 status update

The original Phase 5.7 failures above remain part of the discovery record.

| Finding                                            | Phase 5.8.2 status                                                                                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| BF57-H02 API typecheck                             | Remediated. Removed the duplicate UUID import. Prisma generation and TypeScript passed from the installed binaries.                                                                                                |
| BF57-M01 same-name Revenue chart                   | Remediated. Chart and filter keep stable client identity with contextual labels. Financial and browser checks passed.                                                                                              |
| BF57-M02 submitted proof shown as due              | Remediated. Legacy submitted proof shows Awaiting verification and the proof dialog restores focus. Existing retired manual verification behavior is preserved.                                                    |
| BF57-M03 mobile smoke drawer                       | Remediated. Fixture opens the supported mobile drawer before navigation.                                                                                                                                           |
| BF-H02 historical cross-key offline receipts       | Reproduced and remediated. PostgreSQL approves exactly one concurrent payment, conflicting receipt reuse returns 409, and exact replay returns the original result. Migration tested on disposable databases only. |
| BF57-H03 and BF57-H04 stale destructive operations | Remain remediated at the Phase 5.8.1 checkpoint and passed again in native PostgreSQL.                                                                                                                             |
| BF57-H01 migration provenance and Prisma drift     | Open for Phase 5.8.3. The approved receipt migration is separate from these historical readiness issues.                                                                                                           |

The historical invoice draft creation claim remains absent by source comparison and awaits independent runtime verification. The protected-file end-to-end run and Firefox/WebKit remain deferred. [Phase 5.8.2 report](billing-finance-phase-5-8-2-functional-financial-remediation.md)

## Phase 5.8.3 status update

BF57-H01 remains open. Clean deployment and the populated current-lineage upgrade passed. Seven local applied checksums still lack verified source bytes. The branch-320 upgrade reproduced Prisma P3018 because the offline receipt index already exists. The physical catalog comparison also confirmed 11 Prisma schema discrepancies. The local migration ledger, catalogs and financial rows matched before and after the audit.

[Readiness report](billing-finance-phase-5-8-3-migration-schema-readiness.md) · [Discrepancy register](billing-finance-migration-discrepancy-register.md)

## Phase 5.8.3.1 status update

BF57-H01 remains open for release. The guarded receipt-index prototype completed on clean, populated current-lineage, and populated branch `320` databases. The original P3018 evidence remains in the Phase 5.8.3 record. Seven applied source hashes remain unrecovered. The new local read-only comparison matched the previous snapshot. The remaining decisions are historical provenance, target-specific deployment history, and branch `320` invoice replay compatibility.

[Phase 5.8.3.1 report](billing-finance-phase-5-8-3-1-historical-migration-reconciliation.md)

## Phase 5.8.3.2 deployment history gate

The restored migration has no local ledger entry, and its path is absent from the checked remote main and cj-recording histories. The production release run history and authoritative ledger evidence for other persistent targets remain unavailable. The original migration remains unchanged. Release-branch migration verification awaits release-owner confirmation. Branch 320 invoice replay compatibility remains open.

[Deployment history evidence](billing-finance-phase-5-8-3-2-release-migration-implementation.md)

## Phase 5.8.3.2 replay compatibility result

New release blocker for legacy cutover. Historical invoice creation replay returned the original invoice and rejected a changed payload before upgrade. After upgrade the current API returned HTTP 201 for exact, conflicting, and concurrent historical retries. The isolated fixture gained four drafts and four creation events. Preserve existing claims and require verified replay compatibility before authorizing branch `320` application cutover.

[Release verification and replay evidence](billing-finance-phase-5-8-3-2-release-migration-implementation.md)

## Phase 5.8.3.4 historical invoice replay

High-severity issue remediated in disposable verification. The original four-request replay produced zero extra invoice drafts and zero creation audit events after the forward migration and application correction. Independent cutover verification and persistent deployment approval remain open.

[Remediation evidence](billing-finance-phase-5-8-3-4-historical-invoice-replay-remediation.md)

## Phase 5.8.4 protected-file review

BF584-E01 and BF584-E02 record incomplete isolated fixture and browser execution. Source review and four completed API cases support part of the access matrix. Application security policy was unchanged. The release remains gated on protected-file runtime coverage.

[Phase 5.8.4 report](billing-finance-phase-5-8-4-security-and-outstanding-coverage.md)

## Phase 5.8.4 closeout

- BF584-E01 resolved. Docker and isolated PostgreSQL recovered. All 33 baseline API tests, the standalone PG-016 fixture, and application builds passed. An additional native protected-file fixture verified 115 file and Payroll-export expectations plus Finance CSV access.
- BF584-E02 partially resolved. Chromium and Edge each passed 11 representative browser cases and the real PG-016 browser case. Firefox and WebKit remain blocked by missing Playwright executables.
- BF584-C01 remains a documented distinction between Finance read-only privileges and explicitly assigned legacy workflow access. Both authorized assignment and denial without it were verified. No permission change was made.
- BF584-C02 remains a limitation for full document decoding and interrupted-upload coverage. No new Critical or High security issue was confirmed in the completed matrix.

[Final Phase 5.8.4 report](billing-finance-phase-5-8-4-security-and-outstanding-coverage.md)

## Phase 5.9 independent regression

The historical replay defect was independently verified on the upgraded historical clone. Local controlled deployment preserved financial history. Native tests passed stale-write, expense and invoice concurrency, offline receipt uniqueness and protected-file checks. Payroll preview lifecycle, WebKit focus restoration, and the Chromium receipt download filename remain open. All four browser engines ran. See the release blocker and test registers for the observed failures and unexecuted cases.

[Phase 5.9 release blocker register](billing-finance-phase-5-9-release-blocker-register.md)

## Phase 5.9.1 follow-up

The focused payslip preview recovery cases passed in Chromium, Edge, Firefox and WebKit after the nested Escape change. The invoice focus test passed twice in each theme in WebKit after its corresponding panel change. Full regression and integrated reconciliation remain in progress. The release gate remains open. [Phase 5.9.1 remediation](billing-finance-phase-5-9-1-final-remediation.md)

## Phase 5.9.1 verification update

The final production WebKit run recorded 98 passes and seven failures. Each failure subsequently passed in focused follow-up, with the delayed-response fixture passing five consecutive WebKit repetitions after its request timing and token-rotation setup were corrected. The final combined follow-up passed all seven. The local desktop route-loading sweep used authentication-only writes and a guarded API; its scope and remaining interaction checks are documented in the [remediation report](billing-finance-phase-5-9-1-final-remediation.md). Financial reconciliation and the historical migration provenance dispositions remain release gates.

## Phase 5.9.2 verification update

On fresh disposable PostgreSQL 16, the full 138-migration clean deployment succeeded, the mixed invoice/vendor/payroll fixture passed with the full SQL chain, and the existing PostgreSQL invoice-claim and expense-replay tests passed. The forced audit failure in the invoice test was intentional and the transaction rolled back. Three existing isolated Vendor Bills, Cash Planning and payroll schedule tests passed. A separate current native PostgreSQL test also passed offline receipt replay, collision, concurrency and rollback checks. The local read-only check found 138 successful migrations, no unresolved failures and a valid unique offline receipt index. An apparent ₱10,000 difference between raw expense rows and recorded expenses is the retained expense of one reversed vendor payment, which the existing recorded-expense filter excludes.

These checks do not close the outstanding cross-surface UI/PDF matrix, genuine payroll settlement capability decision, or the seven target-specific historical checksum dispositions. No release-owner acceptance is assumed. [Phase 5.9.2 release readiness](billing-finance-phase-5-9-2-release-readiness.md)
