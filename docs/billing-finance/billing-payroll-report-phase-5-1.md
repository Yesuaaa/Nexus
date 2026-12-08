# Payroll financial reporting in Billing & Finance

Phase 5.1 adds a Payroll Summary to Finance Overview and an aggregate Payroll Report under Reports. Both read the same Payroll records using the same server aggregation. The report supports preset, calendar-month and custom ranges, an as-of date, run search, status filters, toolbar sorting, pagination, inspection, and CSV. The Overview link carries its range and as-of date into the report.

## Audit and implementation

- Billing & Finance already provides page grants, report dashboards, CSV escaping and download, and a separate Expenses ledger. The existing Expenses page continues to link to its own Expense Summary.
- Payroll approval applies to an immutable calculation revision. Finance uses the same approved-snapshot predicate as Payroll Overview and selects the revision matching the approved run's current calculation count.
- The local simulator and the Xendit sandbox store test evidence. Live payroll disbursements are disabled and the current schema has no verified live settlement feed.
- Finance reuses the reporting shell, page header, overview panels, KPI cards, chart, date and filter controls, responsive table, pagination, side panel, exact Payroll money formatter, and authenticated CSV download. Finance uses the existing Payroll reconciliation evaluator and displays aggregate counts without returning its employee evidence.
- The Finance report service adapts approved Payroll snapshots to Finance's existing dashboard response. The settlement helper keeps payment-period totals and obligation balances distinct and lets isolated tests verify future settlement semantics without creating fake live records. The shared approval predicate avoids drift from Payroll Overview.

## Routes and permissions

| Route                                        | Access                                                               |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `/billing-finance/reports/payroll`           | Existing Billing Reports read access                                 |
| `GET /api/billing/reports/payroll/dashboard` | Billing Reports read access, including aggregate row inspection data |
| `GET /api/billing/reports/payroll/export`    | Billing Reports read access                                          |
| `GET /api/billing/overview/payroll-summary`  | Finance Overview and Billing Reports read access                     |
| `/module/payroll/reconciliation?run=<id>`    | Existing Payroll Reconciliation access, enforced by the destination  |

Admins use their existing page grants. Superadmin retains read access. Staff and Client accounts cannot open Finance reporting. Report readers can inspect aggregate rows without Payroll access. Only users with Payroll Reconciliation access see the drill-through. Finance report responses omit employee names, line-item compensation, payslips, and payment destination details.

## Financial values and dates

| Metric                    | Basis                                                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved Payroll          | Current approved net snapshots whose `PayrollPeriod.endDate` falls inside the inclusive range                                                                                            |
| Confirmed Payouts         | Unique verified live settlement references in the settlement date range                                                                                                                  |
| Outstanding Payroll       | Sum of each selected obligation's unpaid balance after applying its linked verified payments through the inclusive as-of date                                                            |
| Payouts Needing Attention | Distinct obligations with current missing or unmatched payout records across the selected runs                                                                                           |
| Simulated activity        | Test outcomes in the selected range, using the simulator attempt date or Xendit sandbox provider update date with creation date as a fallback. Each obligation contributes at most once. |

The default as-of date is the current Manila calendar day. Run approval and reconciliation status reflect their current state. This report does not reconstruct a historical approval or reconciliation snapshot. Genuine payout dates in different months affect the settlement month and reduce the linked obligation only once the as-of date includes the payment. The helper tests this behavior using synthetic verified evidence.

With the current integration, Confirmed Payouts displays **No confirmed live payouts**. Confirmed amounts remain zero, and test outcomes leave real outstanding balances intact. Pending and failed sandbox attempts appear in the simulator detail. Existing Expense and Net Collections logic is untouched.

## CSV and inspection

CSV exports the complete filtered and sorted run dataset. Each run appears once, with its cutoff dates, approved revision, aggregate headcount and monetary amounts, batch and settlement references, discrepancy count, simulator classification, selected range, and effective as-of date. The confirmed amount in a run row is the amount linked to that run through the as-of date. The dashboard's period-based Confirmed Payouts KPI uses settlement date across runs. The shared CSV serializer handles quoting and formula protection.

The report uses existing database relationships and read-only queries. No database changes, real payments, employee record changes, or expense postings are part of Phase 5.1.

## Files

- API: Billing controller, Finance payroll report and settlement aggregation, shared Payroll approved-snapshot predicate, Payroll Overview reuse, and focused Finance payroll reporting tests.
- Web: Finance route and permission map, sidebar and breadcrumbs, report and overview pages, shared browser fixtures, Finance navigation regression, and the Payroll Finance browser scenario.

## Verification

Verification uses disposable PostgreSQL fixtures and mocked Chromium data. The live provider absence is a product limitation, so verified settlement arithmetic is tested in isolation and no live payment is attempted.

- API: two focused payroll reporting tests passed, including settlement date, partial payments, duplicate references, approval and grant boundaries, aggregate privacy, CSV, and Overview/report consistency. The eleven existing Billing and Payroll API regression cases also passed.
- Browser: six focused Chromium cases passed. They cover both appearances, Overview-only access, Finance sidebar active states, existing Overview/report totals, and shared Finance report controls. The Payroll cases cover monthly and custom dates, as-of selection, status and search filters, sorting, pagination, CSV, aggregate inspection, and a 390 px viewport.
- Static verification: API and web TypeScript checks, changed-file ESLint and Prettier checks, and diff whitespace checks passed.
- Screenshots are in `apps/web/test-results/phase-5-1/` as `finance-overview-light.png`, `finance-overview-dark.png`, `payroll-report-light.png`, and `payroll-report-dark.png`. The screenshots use synthetic values.

Phase 5.1 is ready for review with focused regression coverage. The complete repository test suite was outside the verification run. A future live settlement source will need its own provider integration and verification before its data enters these totals.
