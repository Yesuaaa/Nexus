# Payroll Phase 3 Stage 2

## Status

Workstream 1 is complete. Recurring deductions support effective-dated rule editing, approval-time installment reservation, verified withholding and remittance, and explicit allocation of eligible unpaid balances to later payroll. Employee Loans work is recorded in [the Workstream 2 report](payroll-employee-loans-workstream.md).

The SSS, PhilHealth, and Pag-IBIG implementation and the consolidated native PostgreSQL QA prerequisite are recorded in [the Workstream 3 report](payroll-statutory-contributions-workstream.md).

The BIR tables, withholding implementation, approved benefit utilization, and reduced release scope are recorded in [the Workstream 4 report](payroll-withholding-tax-workstream.md).

Agency payables, existing net-pay and loan settlement reuse, and the final Phase 3 QA register are recorded in [the Workstream 5 report](payroll-financial-integration-workstream.md).

## Recurring deduction configuration and calculation

The existing Compensation version endpoint validates the amount basis, cutoff allocation, proration, legal basis, authorization reference and date range, recipient, status, and partial and carry-forward policies. The deduction name identifies its purpose. The server assigns a lineage ID and validates it against the previous version for that employee. The editor can classify a deduction explicitly and preserves saved rules and version history.

The calculator uses the saved schedule, nominal cutoff, verified employment, and effective-dated versions. It reconciles odd centavos across unchanged full cutoffs, snapshots the scheduled and proposed amounts, and blocks competing deductions when available pay cannot cover them. A single deduction with authorized partial collection can reduce net to zero. If partial collection is prohibited, the allocation is zero and the original amount remains outstanding.

Legacy components keep their existing calculation path. The new migration adds nullable rule and lineage columns, a type constraint, and a per-version lineage uniqueness constraint. It performs no backfill.

## Approval, evidence and reuse

- Reuse the run transaction and approval guard. Approval checks employment and deduction configuration freshness, overlapping run coverage, and existing claims. Submission and rejection create no reservation. The installment references the exact calculation component, and database slot uniqueness reserves the nominal cutoff. A Monthly installment reserves both slots.
- Reuse verified salary settlements and the same run lock. Payroll approval authorizes an amount but leaves the collected balance at zero. For positive-net payroll, a collection reviewer must link an unreversed settlement from the same payroll item and establish full verified net settlement. For zero net, collection requires separately attested withholding evidence. Remittance is a separate event limited by verified collections.
- Reverse original evidence by appending a full matching reversal with its own reference. Reverse recipient remittance before reversing collection where applicable. Active withholding evidence must be reversed before reversing the related employee salary settlement. Neither reversal edits the original approved revision.
- The Reconciliation page uses the existing page grant, side-panel sections, filters, forms and toasts. Auditable history is scoped to the selected run. Run Details displays the original allocation and the latest separate ledger balances.

### API and database

- Existing Compensation version API accepts and returns the recurring deduction rule and lineage.
- `GET /api/payroll/runs/:runId/reconciliation/deductions` lists approved installments, balances and evidence. `POST` records verified collection, remittance or reversal under the existing reconciliation edit grant and Payroll management permission.
- The additive collection migration creates installment, slot and evidence records with foreign keys, exact decimal amounts, unique references and append-only guards. Both deduction migrations can be rehearsed on disposable PostgreSQL. Deployment requires both migrations before the corresponding application build.

### Carry-forward allocation

- Select the source installment in Reconciliation, open **Allocate carry-forward**, choose a later calculated run, and confirm the amount and authorization. The selection reserves only the portion of the original scheduled amount that has never been approved for withholding. Any originally approved but unpaid amount stays reserved against its original revision.
- Recalculate the target to add a separate carry-forward deduction line. Submission and approval reject revisions that predate the reservation or still contain a released reservation. Approval verifies the applicable rule, continuing authorization, employment, and remaining unallocated amount under the shared payroll lock.
- Rejected runs release unapplied allocations. Reviewers can also release an allocation while its run is open and calculated. Applied allocations remain linked to the exact target component. Record the actual collection and any reversal through the target run's existing evidence controls. The source ledger includes the resulting balance and linked evidence without altering the original revision.
- The reviewer list considers the first 50 later calculated runs, in period order. It requires one verified employment period and an applicable compensation version covering the target run, and it holds changes in authorization identity or recipient for review. An approved allocation remains reserved even after its collection is reversed. These conditions prevent the same approved amount from being deducted again in another run.
- The carry-forward migration adds the allocation table, foreign keys, a unique active reservation per source and target run, and a unique link to the applied installment. History is immutable, with a narrow exception to record the release of an unapplied allocation.

#### Carry-forward endpoints

- `GET /api/payroll/runs/:runId/reconciliation/deductions/carry-forward?installmentId=...` lists target candidates.
- `POST /api/payroll/runs/:runId/reconciliation/deductions/carry-forward` reserves a reviewed allocation.
- `POST /api/payroll/runs/:runId/reconciliation/deductions/carry-forward/:allocationId/release` releases a reservation on a calculated run before approval.

#### Carry-forward files

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261208050000_payroll_deduction_carry_forward/migration.sql`
- `apps/api/src/features/payroll/payroll-deduction-ledger.ts`
- `apps/api/src/features/payroll/payroll-runs.service.ts`
- `apps/api/src/features/payroll/payroll.controller.ts`
- `apps/api/tests/features/payroll/recurring-deduction-rules.test.ts`
- `apps/web/src/features/payroll/components/payroll-runs/payroll-deduction-review.tsx`
- `apps/web/src/features/payroll/components/payroll-runs/payroll-item-breakdown.tsx`
- `apps/web/e2e/payroll-reconciliation.spec.ts`
- `docs/payroll-phase-three-stage-two.md`

#### Carry-forward verification

- Full allocation collected ₱500 against the original ₱500 prior balance. Verified collection brought the balance to zero, and reversing ₱500 restored it to ₱500.
- Partial allocation collected ₱300 and left ₱200 outstanding. A subsequent verified ₱200 collection brought the balance to zero. Reversing the earlier ₱300 collection restored ₱300.
- Two simultaneous requests using the same unallocated balance returned one success and one HTTP 409. Tests also verified stale revision rejection, release after run rejection, duplicate prevention, reservation through approval without collection, insufficient pay, revoked authorization, disabled carry-forward, and Staff write denial.
- Disposable PostgreSQL payroll and Billing regressions passed 69 tests. The expanded dedicated API suite passed eight tests, overlapping the regression suite. Production-mode Chromium passed 34 Compensation and eight Reconciliation executions across light and dark mode with mocked data. All final suites had zero failures and zero skips. API and web production compilation, scoped lint, and `git diff --check` passed.
- No persistent database migration, historical payroll mutation, payment execution, commit, push, or later workstream was performed.

### Remaining work

| Responsibility        | Current approach                                                                                                                           | Remaining work                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration         | Reuse compensation versions, page grants, request validation and version audit.                                                            | Verify the referenced authorization evidence through the organization's existing reviewer process.                                          |
| Calculation           | Extend the existing integer-centavo calculator and reuse nominal periods and verified employment history.                                  | Apply eligible prior balances through an explicit later-run allocation.                                                                     |
| Loans                 | Company, agency and third-party repayments require agreement-linked installment terms distinct from compensation components.               | Implement loan terms, schedules, collections, payoff, remittance and reversal.                                                              |
| Statutory and BIR     | Keep the statutory and tax rule versions independent of compensation. Existing Phase 1 and 2 pay calculations continue to supply earnings. | Implement verified table versions, eligibility and month ownership, payroll allocations, withholding, annual exemptions and reconciliation. |
| Finance and documents | Preserve approved net-pay and published snapshot projections.                                                                              | Implement separate employee withholding, employer contribution expenses, payables, remittances, Cash Planning and payslip projections.      |

BIR Annex E was checked again during this stage. Its Daily row includes a malformed printed amount and some brackets have adjoining boundaries that need authoritative centavo clarification. The confirmed contribution baselines and source checks from Stage 1 do not authorize filling gaps in eligibility, rounding, or off-cycle treatment. No statutory tables were activated. [BIR Annex E](https://bir-cdn.bir.gov.ph/local/pdf/Annex%20E%20RR%2011-2018.pdf)

## Earlier preview verification

The verified preview cases include ₱600.01 split into ₱300.00 and ₱300.01, a three-day shortened cutoff at ₱90.00, and a ₱1,500 obligation with ₱1,000 proposed and ₱500 outstanding. The disposable PostgreSQL fixture verified lineage across revisions, the type constraint, stored preview metadata, and rejection at submission.

The isolated payroll and Billing suite passed 67 tests with zero failures or skips. The production-mode Compensation browser suite passed 32 tests against mocked responses. API and web compilation, scoped lint, and `git diff --check` passed. The new breakdown was compiled but was not exercised in a dedicated browser test. Loan, tax, statutory and remittance acceptance tests remain unexecuted.

No historical backfill, production rollout or persistent migration is part of this delivery.

## Workstream 1 verification and inventory

The final API run passed **68 of 68 tests**, with zero failures or skips, on disposable PostgreSQL fixtures. Production-mode Chromium passed **47 executions**, with zero failures or skips in the final checks. This includes 34 Compensation cases, five approval and Run Details cases, and four Reconciliation cases in each of light and dark mode. Browser endpoints were mocked. API and web builds, scoped ESLint, and Git whitespace checks passed.

The integration test verified concurrent approval with one reservation, no collection on approval, a verified ₱175 partial collection against ₱300 approved, a separate ₱100 remittance, and restoration to ₱300 outstanding after reversing both. Direct API tests denied evidence writes for Superadmin, Staff, and clients. The numeric tests verified ₱600.01 split as ₱300.00 and ₱300.01, ₱90 for the shortened cutoff, and ₱1,000 allocated against ₱1,500 with ₱500 outstanding and zero net. The prohibited-partial case preserved ₱1,000 net and ₱1,500 outstanding.

Before the carry-forward addition, this check did not include recovery across different approved payrolls. The carry-forward verification above covers that workflow on disposable PostgreSQL. Native PostgreSQL beyond the embedded harness and browser tests wired to a fixture API were not run.

Branch `cj-recording` remains at `1f3a789d` and the index is empty. Local tracking reports one commit ahead of `origin/cj-recording`. That local comparison does not establish remote push state. No commits or pushes were performed during this workstream.

### Modified files

- `apps/api/prisma/schema.prisma`
- `apps/api/src/features/payroll/payroll-calculator.ts`
- `apps/api/src/features/payroll/payroll-deduction-rules.ts`
- `apps/api/src/features/payroll/payroll-phase-one-evidence.ts`
- `apps/api/src/features/payroll/payroll-runs.service.ts`
- `apps/api/src/features/payroll/payroll.controller.ts`
- `apps/api/src/features/payroll/payroll.schema.ts`
- `apps/api/src/features/payroll/payroll.service.ts`
- `apps/web/e2e/payroll-compensation.pg034.spec.ts`
- `apps/web/e2e/payroll-phase2.spec.ts`
- `apps/web/e2e/payroll-reconciliation.spec.ts`
- `apps/web/e2e/payroll-runs.spec.ts`
- `apps/web/src/app/(portal)/module/payroll/reconciliation/page.tsx`
- `apps/web/src/features/payroll/api/payroll-api.ts`
- `apps/web/src/features/payroll/api/payroll-runs-api.ts`
- `apps/web/src/features/payroll/components/payroll-runs/payroll-item-breakdown.tsx`
- `apps/web/src/features/payroll/pages/payroll-compensation-page.tsx`

### Untracked files

- `apps/api/prisma/migrations/20261208030000_payroll_recurring_deduction_rules/migration.sql`
- `apps/api/prisma/migrations/20261208040000_payroll_deduction_collections/migration.sql`
- `apps/api/src/features/payroll/payroll-deduction-ledger.ts`
- `apps/api/tests/features/payroll/recurring-deduction-rules.test.ts`
- `apps/web/src/features/payroll/components/payroll-runs/payroll-deduction-review.tsx`
- `docs/payroll-phase-three-stage-two.md`
