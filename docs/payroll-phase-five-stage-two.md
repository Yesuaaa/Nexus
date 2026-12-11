# Phase 5 Stage 2 · Separation and final pay

## Implementation

Final pay is recorded on an existing regular Payroll Run against a verified employment period. An independent administrator approves the calculation revision. The approved net amount is the existing payroll financial obligation read by Billing & Finance. Phase 7 owns off-cycle scheduling, disbursement, settlement, and reconciliation.

- **Final salary.** Monthly salary sums the effective monthly rate for each eligible calendar day, divides by the actual days in the month, and rounds once. A PHP 30,000 salary through day 15 of a 30-day month yields PHP 15,000. Daily and hourly pay retain the existing attendance and rate logic, restricted to the verified employment span. Earlier approved unpaid net amounts are identified separately and remain payable on the original revisions.
- **Final benefits.** The existing Phase 4 workflow can supply a 13th month line and reserve prior installments. Final pay requires either that line or reviewed evidence of prior settlement or ineligibility. The final-pay input records service credit and the certified ground, the latest certified monthly pay base, identified leave balances, and supported contractual benefits. Redundancy at PHP 27,400 over 3 years 8 months yields PHP 109,600, and qualifying retrenchment yields PHP 54,800. Both formulas enforce the one-month minimum. The leave example is 2.5 verified days at PHP 1,000, or PHP 2,500. The benefit-only path requires an earlier approved salary revision covering the last day and reviewed salary and contribution evidence.
- **Deductions and loans.** The existing ledgers compute scheduled amounts and pending reserves. Final-pay offsets require authority evidence and the individual source identifiers. An installment that cannot be fully collected is held for review. The approval transaction keeps duplicate entitlement and leave claims out of subsequent revisions.
- **Tax and contributions.** Termination is a mode of the existing annualized withholding calculation. It carries forward Form 2316 inputs and the shared annual benefits exemption. The regular statutory calculator uses reviewed monthly bases for each agency. A signed termination tax delta gives either a deduction or a positive refund line. A refund does not create a BIR remittance liability. The existing payslip workflow renders the approved item including an item with final benefits and no new salary.

## Boundaries

Monthly rates under a semi-monthly or clipped schedule require review where the final entitlement must reconcile an earlier cutoff. Leave conversion and contractual benefits use the supported verified taxable classification. Other treatments, including leave de minimis, need authorized review. The separation exemption is explicitly reviewer-certified. The supported loan path is limited to verified scheduled installments. Negotiated accelerations, disputes, and excess offsets remain review cases. Same-period rehire, unsupported contribution regimes, and cross-year or already-annualized tax history remain on review. The UI records existing Form 2316 inputs and evidence. It does not issue or file Form 2316. Deployment and off-cycle release readiness are separate from local implementation acceptance.

## Modified files

- Storage: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261209140000_payroll_final_pay/migration.sql`.
- Services: `apps/api/src/features/payroll/payroll-final-pay.ts`, `payroll-calculator.ts`, `payroll-runs.service.ts`, `payroll.controller.ts`, `payroll-statutory-contributions.ts`, `payroll-withholding-tax.ts`, `payroll-agency-obligations.ts`, `payroll-documents.controller.ts`, and `apps/api/src/lib/payroll-db-permissions-audit.ts`.
- UI: `apps/web/src/features/payroll/components/payroll-runs/payroll-final-pay-form.tsx` and `run-employees-tab.tsx`.
- Verification: `apps/api/tests/features/payroll/payroll-final-pay.test.ts`, `calculator.test.ts`, `database-permissions-audit.test.ts`, `payroll-benefits.test.ts`, `apps/api/tests/support/payroll-disposable-app.ts`, `pg033-browser-server.ts`, and `apps/web/e2e-integrated/payroll/payroll-approvals.pg033.spec.ts`.

## Verification

- The focused API, calculator, and Billing suite passed **40/40** against disposable embedded PostgreSQL. The final targeted suite passed **3/3**, including a scheduled loan blocked before authorization, accepted after its exact source was authorized, and a benefit-only statement preserving the historical salary revision.
- Native PostgreSQL 16.16 applied **154** migrations in a disposable cluster. Both selected tests passed, including a single winner for concurrent final-pay approval. The benefit-only case ran separately on the embedded fixture. The isolated native server stopped and its data directory was removed.
- Production Chromium passed **4/4** against the guarded API. The Phase 5 browser case recorded a verified separation through the existing Run Details screen. Separate API tests verified calculation, approval and payslip publication. Browser servers were stopped.
- Prisma validation, the production web build, and Git whitespace checks passed. No persistent migrations, real payments, commits, or pushes. Phase 7 was not started.

**Verdict:** The supported Phase 5 calculation and approval paths passed local QA. Off-cycle release remains a Phase 7 production gate.
