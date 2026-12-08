# Phase 5.3.1 payroll payment scheduling

**Verdict — implemented and verified in disposable QA and local development.**

An authorized Payroll Admin can set, reschedule, or clear the expected payment date in **Payroll Run Details → Summary**. The Finance Payroll Report and Cash Planning both read the schedule for the current approved revision and use the existing outstanding payroll calculation.

## Preflight and checkpoint

The Phase 5.5 checkpoint is `8b7936c0` on `cj-recording`. The expense creation receipt migration was present and already applied on local `nexus_dev`. The isolated Phase 5.5 replay fixture again persisted one expense and ended at ₱8.37. The existing uncommitted **Projects** navigation label changes were preserved.

## Schema and migration compatibility

Migration `20261207010000_payroll_payment_schedule` creates `PayrollPaymentSchedule`. Its primary key is `calculationId`, a restrictive foreign key to `PayrollRunCalculation`. The table stores a nullable PostgreSQL DATE, a positive version, the latest update time, and the updating user. It contains no pay amounts or actual settlement dates. Clearing a date keeps the row and advances its version. Existing obligations start unscheduled, with no backfill. The migration also adds the `PAYROLL_PAYMENT_SCHEDULE_CHANGED` workforce audit action.

| Disposable verification | Evidence                                                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean PostgreSQL 16     | Prisma deployed all 134 migrations and reported an up-to-date schema.                                                                                                                                                                                               |
| Populated PostgreSQL 16 | Applied the exact scheduling migration SQL over the prior schema. Before-and-after snapshots matched for payroll runs, revisions, items, components, approval history, published payslip contents, disbursement records, and a pre-existing workforce audit record. |

The native test used a fresh temporary PostgreSQL container, a random loopback port and named QA database. It verified the database name and PostgreSQL major version before writes. At implementation sign-off, the migration had run only on disposable QA. It was later applied to local `nexus_dev` with explicit approval. Prisma reported all 134 migrations up to date.

## Payroll workflow, permissions, and concurrency

The Summary tab shows the expected date, its status, and recent schedule changes for the selected revision. The date picker uses Manila calendar dates. The API rejects past dates and invalid dates. Existing dates become overdue without a write. Rescheduling and removal require a reason. The existing workforce audit writer records the old and new dates, revision, run, actor, time, and reason in the same transaction as the schedule.

The mutation requires an Admin with Payroll Runs edit access and Payroll management permission. Superadmins and other authorized Payroll readers can inspect schedule information. Finance report access grants read-only reporting. Staff retain existing personal payroll access, and clients cannot use scheduling. The API rejects superseded and unapproved revisions and validates a positive outstanding balance before changing a schedule.

The mutation acquires the existing run advisory lock and compares the submitted schedule version. Concurrent equal-version requests returned one HTTP 200 and one HTTP 409. Historical revisions remain inspectable. A cancelled sandbox batch does not extinguish the underlying approved obligation. The current payroll lifecycle has no cancelled-run state.

## Reporting and financial reconciliation

- **Finance Payroll Report** keeps cutoff-based filtering and adds the expected date and a separate scheduling status to the table and CSV. The approval, payout, and reconciliation status stays separate.
- **Cash Planning** projects positive outstanding balances by expected date within the inclusive planning window, even when the cutoff is outside that window. Overdue and unscheduled payroll remain visible outside dated outflows. Settled balances are excluded. The chart includes scheduled payroll outflows, and projected net cash movement equals expected collections less scheduled payroll outflows.
- **Outstanding payroll** remains approved payable amounts less verified, linked genuine payments through the as-of date, with a zero floor per obligation. The current application has no verified live payroll settlement feed. Tests supplied synthetic verified evidence to the existing settlement helper to check a ₱25.10 partial settlement against ₱100.10, leaving ₱75.00, and full settlement reducing it to zero. Sandbox and simulator successes never reduce the report balance.
- The integrated fixture scheduled ₱100.10 exactly once, moved it on reschedule, removed it from the forecast when cleared, and showed an overdue date separately. Finance Overview totals and expense count stayed constant. Net Collections remains Total Collected minus Total Expenses. No live payment or project allocation was introduced.

## Test evidence

| Check                                                                                                  | Result                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Native scheduling, history, authorization, concurrency, populated migration                            | Passed                                                                                                          |
| Clean Prisma deployment and migration status                                                           | Passed                                                                                                          |
| Isolated Finance payroll, Cash Planning, scheduling, Phase 5.5 reconciliation, and expense idempotency | 5 passed                                                                                                        |
| Payroll lifecycle, payslips, disbursements, reconciliation, and exports                                | 16 passed                                                                                                       |
| Chromium on isolated Next.js                                                                           | 9 passed, covering keyboard access, desktop light mode, mobile dark mode, read-only access, and Finance reports |
| Shared development server browser run                                                                  | Initial run hit stale hot-reload chunks and timeouts. The fresh isolated server passed the same checks.         |
| API and web TypeScript, targeted ESLint and Prettier, whitespace check                                 | Passed                                                                                                          |
| Other browser engines, live settlements, and managed deployment against a populated target             | Unexecuted. The populated test applied the migration SQL directly.                                              |

The browser tests use mocked API responses. The integrated API and PostgreSQL tests verify the real writes and reporting calculations separately.

- [Desktop light mode](../../apps/web/test-results/phase-5-3-1-screenshots/payroll-runs-approved-payroll-payment-schedule-in-light-mode-chromium/payment-schedule-light.png)
- [Mobile dark mode](../../apps/web/test-results/phase-5-3-1-screenshots/payroll-runs-approved-payroll-payment-schedule-in-dark-mode-chromium/payment-schedule-dark.png)

## Local smoke test

The Payroll Runs browser workflow used approved run `PR-2026-00006` with an outstanding balance of ₱995,200.00. Cash Planning showed ₱995,200.00 on December 9 after setting the date, then moved the full amount to December 16 on rescheduling. Clearing the date restored ₱0.00 in scheduled payroll for both days and returned the same obligation to Unscheduled. The clear retained the schedule at version 3, and all three changes were audited. The approved run and revision snapshots and expense count matched their pre-test state.

## Reuse and changed files

- **Schema and API** — added the schedule model and migration, the versioned mutation in the existing payroll runs service and controller, and the workforce audit action. Reused approved snapshot selection, the payroll run lock, calendar-date validation, permission gates, and the audit writer.
- **Finance** — updated the existing Payroll Report, settlement helper and Cash Planning service. The shared helper validates payable items and keeps projection statuses consistent. Cash Planning consumes the typed payroll balances, date and reference. It no longer parses those values from display cells.
- **Web** — extended the existing Summary tab, Payroll API client and Billing report renderer. The Summary section uses the existing side panel, date input, confirmation dialog, button, badge and form controls. The new component groups schedule state and history within the current panel.
- **Tests** — reused the embedded QA harness, native database isolation pattern, payroll fixture and snapshot helpers, and existing Playwright suites. Added `payment-schedule.test.ts` to exercise cross-module behavior and populated migration safety. Updated Cash Planning expectations and added light and dark schedule flows to the Payroll Runs browser spec.

## Deployment prerequisites

Local `nexus_dev` has the migration. Apply the additive migration to showcase or production only after separate authorization and before starting the updated API against that target. Then deploy the matching web code and generated Prisma client. Historical payroll will remain unscheduled until an authorized Admin supplies a date. The financial total and actual payment evidence remain independent of that planning date.

Changes are uncommitted. Work stops at Phase 5.3.1.
