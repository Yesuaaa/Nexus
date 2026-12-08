# Billing & Finance Phase 5.1.1

This phase makes Payroll monthly on Finance Overview, consolidates expense records and reporting into one destination, and displays persistent Payroll run references. The Payroll Report follows the existing Finance report layout and keeps plain column headers with sorting in the toolbar.

## Audit and changes

- **Overview.** Phase 5.1 already placed Payroll between Monthly Expenses and Receivable Aging but used the Financial Performance range. Monthly Payroll now uses the full current Manila calendar month, with today's date as the default outstanding as-of date. Its report link carries the same dates and as-of parameter. The card and report use the existing shared Payroll aggregation.
- **Expenses.** Phase 5.1 removed the duplicate sidebar item while retaining a separate report page. The canonical destination is now `/billing-finance/expenses`. It shows operational records by default for Expenses readers, with **View Expense Summary** taking them to `?view=summary` when they also have Reports access. Reports-only users land on the summary. The legacy report URL redirects to the canonical path and carries the reporting range, search, category, project and sort parameters.
- **Expense capabilities.** The Records view keeps its existing receipt preview and download, create, edit, delete, category and project association. The Summary view reuses the existing Expense Summary dashboard and export APIs. It keeps the expense KPIs, timeline, category chart, filters, and pagination. Date, amount and category sorting use the same ordering for the Summary table and CSV.
- **Navigation.** Reports contains Expenses, Revenue, Collections, Receivables and Payroll. The canonical path and legacy alias resolve to the same Expenses sidebar item. Existing Management, Settings, Overview and shared links remain in place.
- **Payroll dates.** The main toolbar uses the standard reporting period selector. Custom Range shows From and To. Choose Month shows its month field. Reporting basis opens a keyboard-accessible panel with the effective as-of date and a reset to today. The Outstanding Payroll KPI spells out the effective date and identifies a historical selection.

## Permissions

| Access                     | Expenses Records       | Expense Summary       | Monthly Payroll                | Payroll Report and CSV |
| -------------------------- | ---------------------- | --------------------- | ------------------------------ | ---------------------- |
| Billing Expenses read      | Yes                    | With Reports read     | With Overview and Reports read | With Reports read      |
| Billing Reports read       | With Expenses read     | Yes                   | With Overview read             | Yes                    |
| Billing Overview read only | Requires Expenses read | Requires Reports read | No                             | No                     |
| Superadmin                 | Read-only              | Read-only             | Yes                            | Yes                    |
| Staff or Client            | No                     | No                    | No                             | No                     |

Existing Expenses and Billing Reports endpoint guards continue to enforce independent grants. Expense list, receipt, and write endpoints use the Expenses page grants and existing management capability. Summary requests and exports use Reports read. Payroll drill-through uses the separate Payroll Reconciliation permission.

## Payroll reference and migration

The audit found no existing Payroll run number. Invoice numbering uses a PostgreSQL sequence and is scoped to invoice configuration, so Payroll uses a separate annual counter. References use `PR-YYYY-NNNNN`. The year comes from the payroll cutoff end date stored on `PayrollPeriod.endDate`, and numbering restarts at 1 each year. The reference is unique across the application database. Five digits are the minimum width.

The migration adds `PayrollRun.reference`, a unique index, one counter row per cutoff year, and a trigger. Backfill sorts each cutoff year by the run's creation timestamp, then its existing ID. During backfill, only the approved-run update/delete trigger is paused while the migration holds an exclusive lock on PayrollRun. The migration re-enables the trigger before commit, and rollback restores its original state. A disposable test verified that an approved run receives a reference and still rejects updates and deletes afterward. Each new run atomically increments its year's counter inside the insert transaction. The trigger enforces immutability and preserves the internal ID and foreign keys. Failed transactions roll the counter update back. Historical audit events, approvals, payout links, and issued documents keep their original values.

Payroll Runs, Approvals, run details, Disbursements, Reconciliation, Finance reporting, and applicable CSV exports resolve the same reference. New run-creation audit events include it while keeping the internal run ID for navigation and relationships.

**Rollout requires approval for any persistent database.** Apply the migration before deploying the code that reads the new field. Take a verified backup and allow for the table lock during backfill and index creation. A code rollback can leave the new column and trigger in place to retain assigned references. The migration was exercised using disposable fixtures only.

## Financial integrity and reuse

Monthly Payroll uses the same read-only approved payroll, verified settlement, as-of, and reconciliation rules as the report. Simulator and sandbox evidence stay separate. Net Collections remains Total Collected minus Total Expenses. No expense postings or payment integrations were added.

This phase extends the existing Finance pages, permission map, report sorter, CSV serializer, payroll services and audit validation. The shared information tooltip has an interactive variant for the date picker. The existing tooltip remains suitable for purely explanatory content. The database counter and trigger are the new persistence mechanisms needed for annual, immutable references under concurrency.

## Files and screenshots

- API and schema changes cover the payroll reference migration, Payroll run/read/audit/export paths, Finance payroll reporting, and Expense Summary sorting.
- Web changes cover the Finance overview, report, consolidated Expenses route and page permissions, the shared information control, and the Payroll run, approval, disbursement and reconciliation displays.
- Relevant tests cover payroll references, Finance payroll reporting, the existing Payroll workflows, and the Finance navigation and report browser scenarios.
- Before captures are in `apps/web/test-results/phase-5-1/`. After captures are in `apps/web/test-results/phase-5-1-1/`. Both sets contain Finance Overview and Payroll Report in light and dark mode using synthetic values.

## Verification

| Check                                                   | Result                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium Finance workflows                              | 8 passed. Covered the Payroll report in light and dark mode, keyboard access to Reporting basis, historical date and reset, custom ranges, narrow layouts, separate Expenses and Reports grants, legacy routing, sidebar active state, and expense recording. |
| Finance Payroll API, reporting math, and access control | 2 passed. Covered approved snapshots, cross-month settlements, simulation exclusion, overview and report totals, reference consistency in CSV, and direct API and drill-through permissions.                                                                  |
| Existing Billing API reads                              | 8 passed in the focused Billing read run.                                                                                                                                                                                                                     |
| Payroll reference migration and API                     | Passed on disposable fixtures. Covered deterministic backfill, annual restart, immutable references, concurrent creation, and reference search.                                                                                                               |
| Native Payroll regressions                              | 8 passed across Phase 3 and Phase 5, including retained CSV and Excel exports and payslip protection.                                                                                                                                                         |
| PostgreSQL 16 concurrency                               | Passed. Two independent sessions assigned distinct sequential references for the same cutoff year.                                                                                                                                                            |
| TypeScript and lint                                     | API and web type checks passed. ESLint passed for changed TypeScript files.                                                                                                                                                                                   |

The full repository suite and rollout against a persistent database were outside these test runs. Browser captures use mocked Finance data. The API and migration tests use synthetic records in isolated database instances. Persistent rollout is pending approval and requires applying the new migration before running code that reads the reference.

## Phase verdict

Phase 5.1.1 is implemented and ready for review. The focused checks passed. Persistent rollout remains pending approval.
