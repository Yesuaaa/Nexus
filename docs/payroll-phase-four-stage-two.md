# Phase 4 Stage 2 · 13th month pay and fixed bonuses

Baseline: Phase 3 commit `24105436`. This work uses existing Payroll Runs, contribution bases, tax snapshots, approval events, payslip generation, settlement and Cash Planning. Benefit lines flow through the existing gross, withholding and net pay calculations. There is no separate payment workflow.

## Rules delivered

- Annual entitlement uses approved base earnings, verified additional eligible earnings, and any base-earning lines from approved linked salary adjustments. It divides the total by 12 and applies half-up rounding once. The payable is the rounded annual entitlement less approved installments and verified prior external installments. Verified employment spans and an explicit rank-and-file and minimum-service attestation are required.
- Fixed bonuses require a stable reference, fixed amount, earning year, classification, and supporting evidence. Same-reference edits before approval append input revisions. An approved upward correction requires a new reference linked to its approved predecessor.
- The existing annual benefits accumulator determines the exempt and taxable amounts. Unsupported contribution treatment, withholding, or year-end cases surface through existing run review holds. Evidence for SSS, PhilHealth and Pag-IBIG is required separately. The implementation continues to calculate contributions using verified monthly bases and records a benefit only when the reviewer has confirmed those bases remain correct.
- Existing approval transactions revalidate the benefit computation and input version, prohibit the evidence recorder from approving, and claim the payout reference once. The migration adds append-only inputs and claims plus constraints preventing duplicate award references and multiple corrections of the same source.

## Examples

| Example                                          | Result                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------- |
| PHP 344,400 eligible annual earnings             | PHP 28,700.00 entitlement                                                   |
| PHP 80,000 exemption already used                | PHP 10,000.00 exempt and PHP 18,700.00 taxable on the PHP 28,700.00 payment |
| PHP 109,600 eligible earnings through separation | PHP 9,133.33 entitlement                                                    |

## Changed files

- Storage and privileges: `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261209120000_payroll_benefit_entitlements/migration.sql`, `apps/api/src/lib/payroll-db-permissions-audit.ts`.
- Payroll API: `apps/api/src/features/payroll/payroll-benefits.ts`, `payroll-runs.service.ts`, `payroll-withholding-tax.ts`, `payroll.controller.ts`.
- Existing Run Details: `apps/web/src/features/payroll/components/payroll-runs/payroll-benefit-form.tsx`, `payroll-item-breakdown.tsx`, `run-employees-tab.tsx`.
- Coverage: `apps/api/tests/features/payroll/payroll-benefits.test.ts`, `database-permissions-audit.test.ts`, `apps/api/tests/support/pg033-browser-server.ts`, `apps/web/e2e-integrated/payroll/payroll-approvals.pg033.spec.ts`.

## Release limits

Use the supported regular-run path for automatic settlement. Benefit-only final pay, cumulative-average withholding, unverified statutory changes, and downward award recoveries require authorized review. The earnings cutoff uses verified completed payroll and current calculated earnings. It does not project unearned December salary, so the December 24 release and final reconciliation process must be planned before production use.

Phase 7 release register carry-forward: verify the expanded database privilege audit under the deployed runtime role and confirm removal of the two earlier Docker audit containers. See [Phase 3 closure](payroll-phase-three-stage-three-closure.md#native-postgresql-and-release-decision).

## Verification

- Focused API and Billing regressions passed 26/26 on disposable embedded PostgreSQL. The dedicated updated Phase 4 acceptance suite passed 2/2 on embedded PostgreSQL and 2/2 on native PostgreSQL 16.16. The dedicated results overlap with the regression suite.
- Acceptance covered a salary-rate change across verified separation and rehire, an approved linked adjustment counted once, a second installment reduced by the prior claim, concurrent approval, the append-only trigger, a rejected revision followed by recalculation, and a fixed bonus held until statutory evidence was confirmed. The separation payout example was verified at the formula level.
- Production-mode Chromium passed 3/3 against the guarded API, covering fixed-bonus evidence entry, payroll approval, and agency remittance plus reversal. The run also exposed a legacy attendance snapshot shape that the existing breakdown now handles. Prisma validation, the production web build, and Git whitespace checks passed.
- The native fixture applied 153 migrations only within its owned loopback database. The server stopped and the cluster data directory was removed. No persistent migrations or real payments were performed.

**Verdict:** The supported regular-run paths passed local QA. Production remains NO-GO pending the release limits and prerequisites above.

## Phase 7 carry-forward

The December 24 release workflow and the separation final-pay workflow belong to Phase 7 off-cycle payroll. The open work includes the payment deadline, treatment of December earnings after the early release, verified disbursement and reconciliation, and separation-based due dates and final-pay withholding. Phase 4 regular-run installment status changes are uncommitted. QA for that narrowed patch was paused, so the Stage 2 counts above do not verify it.
