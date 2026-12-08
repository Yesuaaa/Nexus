# Billing & Finance Phase 5.2

Phase 5.1.1 had a consolidated Expenses destination with header links between its two views. The shared sidebar already supported a nested disclosure through Management. The Payroll Report already used approved snapshots, verified settlements, business references and the Payroll reconciliation evaluator. Its record inspector already supported a run-specific link to People & HR Payroll Reconciliation.

## Navigation and reuse

- The Payroll Report header links to the existing Reconciliation page. The route selects the Payroll workspace and uses its existing breadcrumbs and sidebar. The header link opens the run picker and record inspection retains the supported `run` query parameter.
- Reports → Expenses contains Overview and Records. Both use the shared sidebar disclosure, matching, active styling, keyboard behavior and collapsed menu. The sidebar configuration now lets a nested group appear before sibling links for Reports.
- Expense Overview is at `/billing-finance/reports/expenses/overview`. It reuses the existing report table, KPIs, charts, filters, sorting, CSV, and loading and empty states.
- Expense Records is at `/billing-finance/reports/expenses/records`. It keeps the existing filters, table, receipts, project picker and authorized expense actions. Both pages use the existing PageHeader. Their breadcrumbs follow Reports → Expenses → Overview or Records.
- Existing `/billing-finance/expenses` bookmarks keep their grant-aware landing behavior, including `?view=summary`. Legacy `/billing-finance/reports/expense-summary` transfers its supported filter query to the same resolver.

The Finance reconciliation panel distinguishes an empty approved-run selection, no current discrepancies, unavailable data, and simulator activity without verified payments. Two aggregate response fields describe approved-run count and simulator activity independently of search and pagination. The report uses its existing evaluator and keeps the same financial and CSV calculations. Net Collections remains Total Collected minus Total Expenses.

## Permission matrix

| Account                                         | Expense Overview      | Expense Records                                           | Reconciliation action                               |
| ----------------------------------------------- | --------------------- | --------------------------------------------------------- | --------------------------------------------------- |
| Admin with expense reporting and records grants | Yes                   | Yes. Write actions follow the existing individual grants. | Requires Payroll reconciliation access.             |
| Admin with Reports read only                    | Yes                   | Hidden and denied                                         | Hidden without Payroll reconciliation access.       |
| Admin with Expenses read only                   | Hidden and denied     | Yes                                                       | Requires Reports and Payroll reconciliation access. |
| Admin with neither expense grant                | Expenses group hidden | Expenses group hidden                                     | Requires Reports and Payroll reconciliation access. |
| Superadmin with module access                   | Yes                   | Read-only                                                 | Follows existing Payroll read access.               |
| Staff and Client                                | Denied                | Denied                                                    | Denied                                              |

Backend report, expense mutation and Payroll authorization checks are unchanged.

## Files and verification

Changed the Billing catch-all route, workspace route and breadcrumb policy, shared sidebar, Payroll report reader, Finance page shell, Expense Records and shared report screens. Updated the Finance and Expenses Chromium specs for the new routes and links.

Browser captures use synthetic data. Phase 5.1 Payroll Report captures are available in `apps/web/test-results/phase-5-1/`. Phase 5.2 captures are in `apps/web/test-results/phase-5-2/`. A matching pre-change Expenses capture is unavailable.

The phase required no schema change. Database tests use disposable fixtures.

## Screenshots

| Screen                          | Light                                                                     | Dark                                                                    |
| ------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Payroll Report before Phase 5.2 | [Light](../../apps/web/test-results/phase-5-1/payroll-report-light.png)   | [Dark](../../apps/web/test-results/phase-5-1/payroll-report-dark.png)   |
| Payroll Report after Phase 5.2  | [Light](../../apps/web/test-results/phase-5-2/payroll-report-light.png)   | [Dark](../../apps/web/test-results/phase-5-2/payroll-report-dark.png)   |
| Expense Overview                | [Light](../../apps/web/test-results/phase-5-2/expense-overview-light.png) | [Dark](../../apps/web/test-results/phase-5-2/expense-overview-dark.png) |
| Expense Records                 | [Light](../../apps/web/test-results/phase-5-2/expense-records-light.png)  | [Dark](../../apps/web/test-results/phase-5-2/expense-records-dark.png)  |

[Payroll Reconciliation header action](../../apps/web/test-results/phase-5-2/payroll-reconciliation-action.png)

## Verification results

- **Chromium:** 13 distinct focused scenarios passed, including the authorized Payroll link and browser Back, Finance-only action visibility, separate Expenses grants, legacy filter preservation, active links, keyboard disclosure, collapsed Reports menu, expense receipt preview, and narrow viewport checks. Earlier fixture and locator failures passed on rerun.
- **Billing and Finance API:** 17 tests passed. These cover report and overview totals, equivalent expense filters and CSV, expense role enforcement, stale records and idempotency safeguards, simulation exclusion, approved snapshot selection, and Finance privacy.
- **Payroll regression:** The existing Phase 5 integration test passed, including retained reconciliation cases and Payroll CSV and Excel exports.
- **Unexecuted:** The full repository suite, non-Chromium browsers, and a production or showcase walkthrough. A matching before screenshot for Expenses is unavailable.

Phase 5.2 is ready for review. Future Finance report navigation can use Overview for aggregate reporting and Records for detailed data, with each page's existing access rules. Only Expenses uses the nested layout in this phase.
