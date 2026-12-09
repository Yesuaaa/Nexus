# Payroll Phase 7 release register

**Feature development frozen, December 9, 2026 (Manila). Production decision: NO-GO.** The independent December release is implemented for supported, fully exempt 2026 13th-month payments. Keep feature work frozen while the release owner closes the verification, deployment, and operating gates below.

The release candidate in the manual QA handover is `cj-recording` at `0d4ff70e0c93a63f761d76d25516999857da156b`, with PostgreSQL 16.16 and 156 migrations. Manual QA results below are attributed to that handover. The earlier verification sections retain the results of earlier runs.

## Completed functionality

| Finding | Disposition |
| --- | --- |
| December 24 release | Payroll Runs can create a separately identified benefit release without opening a regular salary run. One release per earning year is enforced in PostgreSQL. The workflow reuses benefit inputs, approval, tax snapshots, schedules, and the verified settlement ledger. The regular December calculation reconciles finalized earnings against prior approved claims. Automated taxable bonus-only withholding remains on authorized review. |
| Actual payment date | Verified settlements preserve actual transfer evidence. A same-tax-period transfer before the verified December earnings date opens the existing payment discrepancy workflow. Gross benefit attribution is held pending independent review. Late payments are visible against the approved release deadline. |
| Atlas disbursements | The endpoint exposes the approved `runReference` as part of its row projection. The smoke test now verifies the structured row, its run reference and revision, period, employee count, and result count. |
| Deployment privileges | The deployed API runtime role and role memberships require an authorized target. A disposable fixture role provides local verification only. |
| Legacy Docker cleanup | Closed based on the manually verified Docker inventory and the user's acceptance of that evidence. |

## Form 2316 operating controls

Payroll Operations prepares the official certificate manually from the approved termination reconciliation and records its protected document reference. A different authorized Payroll administrator compares the official certificate with the frozen tax snapshot before recording review. Assign a Payroll Operations delivery owner for each case and record issuance against the reviewed reference. Confirm that any earlier compensation obligations outside the final-pay item have cleared before certifying the final compensation date.

The delivery owner records the actual last compensation payment date, actual employee receipt date, and a reference to employee receipt evidence. The application requires the reported payment date to match the latest unreversed verified payment on the fully settled final-pay item. It retains any difference between that date and the employee receipt date as evidence requiring review. The BIR rule requires the certificate at the last compensation payment in applicable termination cases. [BIR Revenue Regulations No. 11-2018](https://bir-cdn.bir.gov.ph/local/pdf/RR%20No.%2011-2018.pdf#page=43)

For a disputed delivery or incorrect certificate, Payroll Operations opens a controlled case and links the original issuance reference, the dispute evidence, the corrected certificate and any new receipt. An independent reviewer signs off the case before Payroll Operations closes it. The existing issuance rows and tax snapshots remain immutable. An in-app correction or reissuance workflow is outside the current implementation. The release owner must verify who performs these manual steps and where evidence is retained before enabling this workflow.

## Supported release scope and accepted limitations

- The verified December case is a monthly employer with November already approved, December regular payroll ending December 31, and a separately approved 2026 release within the verified annual exemption. Dated evidence covers earnings already performed. Previously approved installments stay reserved and reduce later entitlement even while unpaid. Existing settlement and tax-date discrepancy controls apply.
- Taxable bonus-only releases, unsupported tax and statutory classifications, exceptional leave, disputed or accelerated loan offsets, shortened monthly-rate separation cutoffs, same-period rehire, and cross-year or already annualized termination tax history remain on authorized review. Enable only scenarios with a named owner, documented evidence, and a tested hold-and-release procedure. Tax activation and manual deductions require a roster check.
- Form 2316 preparation and delivery remain manual. Historical approved balances are reconciled without backfilling approved snapshots. Agency and lender remittances stay unscheduled in Cash Planning until a date is verified.

## Retained verification before the independent-release migration

- Native PostgreSQL 16.16 applied all 155 migrations to fresh loopback-only clusters. The concurrency suite passed 9/9, including rollback, immutable snapshots and payslips, employee isolation, and restricted-versus-risky role checks. The benefits suite passed 2/2 and the final-pay suite passed 3 with one embedded-only case skipped. The fresh native clusters were stopped and removed. [Concurrency](../apps/api/.test-build/phase7-native-owned.tap) · [Benefits](../apps/api/.test-build/phase7-native-benefits.tap) · [Final pay](../apps/api/.test-build/phase7-native-final-pay.tap)
- A separate native upgrade applied all 155 migrations with an approved historical run seeded before the run-reference migration. It preserved the approved status, backfilled `PR-2026-00001`, and verified the Form 2316 immutability trigger. The disposable upgrade cluster was stopped and removed.
- Production Chromium passed 4/4 through the real Express fixture. It exercised approval, verified salary settlement, partial agency remittance and reversal, bonus evidence, and separation evidence. The later 5/5 run below adds independent-release creation. [Chromium log](../apps/api/.test-build/phase7-targeted-browser.log)
- Payroll, Billing, and Atlas regression reported 156 passed, 1 failed, and 0 skipped. Atlas and its dependent assertions passed. The compensation history test failed while reading an already-consumed HTTP response body and passed 1/1 when rerun alone on the same candidate. The full run remains recorded with one failure. [Regression log](../apps/api/.test-build/phase7-targeted-final.tap)

## Independent December release verification

- The release creates a specifically classified benefit-only record and reuses the run revision and its downstream schedule, approval and settlement records. The path keeps the prior November revision unchanged and does not create regular December salary. The first release is restricted to the verified annual exemption available to the employee. Taxable bonus-only cases remain blocked for authorized review.
- Native PostgreSQL 16.16 applied all 156 migrations on a fresh disposable database. The independent-release case passed 1/1. It verified ₱344,400 in eligible prior earnings plus ₱1,200 of performed December earnings, the ₱28,800 approved release, partial payment, reversal, duplicate reference rejection, full payment, and a ₱2,183.33 linked adjustment after finalized December salary. Concurrent adjustment approval produced one valid approval. The fixture was stopped and removed. [Native release log](../apps/api/.test-build/phase7-december-native.tap)
- The compensation history test now consumes the HTTP response once and parses that saved body. The status and payroll amount assertions remain the same.
- Production Chromium passed 5/5 against the real Express fixture, including creation of the separately classified benefit release and opening its recipient evidence screen. Calculation, settlement and final adjustment were verified through the native API fixture. [Chromium log](../apps/api/.test-build/phase7-december-chromium-rerun.log)
- The final focused Payroll, statutory, Compensation and Billing regression passed 11/11 after excluding benefit releases from regular contribution coverage. [Focused API log](../apps/api/.test-build/phase7-december-focused-rerun.tap)
- The broad Phase 1–5, Billing and Atlas run reported 156 passed, 2 failed and 0 skipped. One failure was the contribution-coverage issue fixed during the run and verified on the final native and focused candidates. The other was an export test HTTP connection failure, which passed 1/1 in isolation. Compensation history passed in the broad run. [Broad results](../apps/api/.test-build/phase7-december-final-regression.tap) · [Export rerun](../apps/api/.test-build/phase7-december-export-rerun.tap)

## Remaining release gates and closeout steps

| Gate | State | Steps and evidence required to close |
| --- | --- | --- |
| Final-candidate regression | **PASSED, 158 passed, 0 failed, 0 skipped**, per the manual handover. Compensation history and bounded export passed. | Retain the manual result with the frozen candidate. Rerun only if the release candidate changes or the release owner requests new evidence. |
| Native PostgreSQL | **PASSED.** Manual QA applied 156 migrations to a fresh disposable PostgreSQL 16.16 container and passed native concurrency and permissions **9/9** in **12.22 seconds**, exit `0`. The handover reports local `nexus_dev` was also migrated separately. The disposable container was removed. A separate populated 155-to-156 rehearsal passed as detailed below. [Migration log](../apps/api/.test-build/gate2-migrations.log) · [Native results](../apps/api/.test-build/gate2-concurrency.tap) | Retain the clean-installation and populated-upgrade evidence. The earlier connection-refused log is excluded. |
| Production browser coverage | **PASSED for the real-browser/API lifecycle.** The retained production UI fixture passed **5/5**. The new focused Chromium lifecycle passed **1/1** and the guarded Express fixture passed **1/1**, exit `0`. It reused the frozen build and verified the missing lifecycle using Chromium-origin requests through Next rewrites. [Manual browser log](../apps/api/.test-build/phase7-final-browser.log) · [Focused browser log](../apps/api/.test-build/gate3-remaining-browser-rerun.log) | Retain the browser result and API receipts. The new automated assertions cover API behavior from Chromium. They do not establish click-through coverage of every new form and dashboard control. Gates 4–6 remain separate. |
| Deployed runtime privileges | **Blocking, delegated to authorized QA or the deployment owner.** Local restricted-versus-risky role tests passed. | Inject the authorized deployed API identity's URL from the secret store into `PAYROLL_DB_AUDIT_URL`. From the repository root run `pnpm --filter @nexus/api exec tsx scripts/audit-payroll-db-permissions.ts`. Require exit `0` and PASS for identity, memberships, ownership, grants, and guards. Retain redacted evidence. Exit `2` confirms failure and exit `3` leaves verification open. [Audit runbook](payroll-deployed-db-permissions-audit-9.4.md) |
| Legacy Docker cleanup | **CLOSED by user acceptance.** Manual inspection of `desktop-linux` found only `nexus-api-1`, `nexus-db-1`, `nexus-web-1`, and `nexus-local-postgres`. The user confirmed the clean inventory closes Gate 5. | The original audit container IDs were not recovered. Retain the inventory and acceptance as closure evidence. [Phase 3 closure](payroll-phase-three-stage-three-closure.md) |
| Payroll Operations sign-off | **Blocked, no authorized representative appointed.** | Appoint the authorized operating owner. Name the Form 2316 preparer, independent reviewer, and delivery owner. Rehearse timely receipt and disputed receipt on synthetic data, verify the final compensation date against all obligations, and obtain formal sign-off on evidence retention and reviewer controls. |

Run the final-candidate regression from `apps/api` after generating the local Prisma client. The runner uses disposable databases. On Windows, ensure `openssl` is available for the TLS test and use the existing Node heap setting if needed.

```powershell
$env:NODE_OPTIONS = '--max-old-space-size=4096'
$payrollTests = Get-ChildItem tests/features/payroll -File -Filter '*.test.ts' |
  ForEach-Object { 'tests/features/payroll/' + $_.Name }
node scripts/run-tests.mjs @payrollTests tests/features/assistant/assistant-smoke-payroll.test.ts tests/features/billing/payroll-report.test.ts tests/features/billing/cash-planning.test.ts
```

## Gate 2 populated upgrade evidence

On the frozen candidate, a fresh loopback-only PostgreSQL 16.16 cluster applied the first 155 migrations. The fixture then seeded an approved November run with two revisions, an approval event, a verified settlement, a published payslip containing synthetic document bytes, and a separate regular December period. After applying only `20261209180000_payroll_independent_benefit_release`, all 10 snapshot lines matched, including the exact stored payslip bytes. Both existing periods defaulted to `isBenefitRelease = false`. The SQL checks accepted a valid December 1–20 release and rejected a duplicate annual release and a release ending December 25. The runner exited `0`, stopped PostgreSQL, and removed the owned cluster.

Both snapshot files have SHA-256 `8418199026b9d8d7a9c612a8bc6f9dabe9c768f0f0a67c021888b4eeaaac07b9`. This test compares storage bytes and does not render the synthetic document through the browser. [Runner](../apps/api/.test-build/phase3-native-windows/run-phase7-final-history.ps1) · [Before](../apps/api/.test-build/phase3-native-windows/phase7-history-before.txt) · [After](../apps/api/.test-build/phase3-native-windows/phase7-history-after.txt) · [Constraint checks](../apps/api/.test-build/phase3-native-windows/phase7-final-history-constraints.sql)

## Gate 3 focused production Chromium evidence

The existing production build and PG-033 config were reused. The new test ran only the missing flow against real Express and an owned disposable PGlite fixture. No production database or payment provider was used.

- The independent December release accepted dated earnings evidence, calculated **₱28,800**, required a different reviewer, and scheduled payment for December 24. Payroll Runs, Payroll Reports, and Cash Planning agreed at **₱28,800** scheduled, **₱28,300** after a **₱500** partial settlement, **₱28,800** after reversal, and **₱0** after final settlement.
- Regular December payroll produced a **₱2,183.33** linked adjustment and credited the full **₱28,800** earlier installment.
- Separate authorized accounts recorded Form 2316 preparation, independent review, issuance, and receipt. The API rejected self-review and recorded same-day receipt against verified final settlement evidence. This synthetic result does not close the operational sign-off gate.
- The first execution reached the Form 2316 preparation scenario but its calculation was blocked with the unrelated January fixture runs present. Removing those unrelated fixture runs produced a passing rerun without application changes. The final Chromium run passed **1/1** in **8.7 seconds**, with Express **1/1**, exit `0`. Both owned listeners refused connections after shutdown. [API receipts](../apps/api/.test-build/gate3-verified-api-receipts.json) · [Playwright result](../apps/api/.test-build/gate3-remaining-receipts.json) · [Cleanup](../apps/api/.test-build/gate3-cleanup.log)

The release owner records the final decision after every applicable gate has passing evidence for the same candidate. The Gate 2 and Gate 3 checks left application code, schemas, persistent databases, and the existing generated web QA files untouched.
