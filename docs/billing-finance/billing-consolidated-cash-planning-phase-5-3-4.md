# Phase 5.3.4 consolidated Cash Planning

Cash Planning presents client collections, scheduled payroll, and confirmed Vendor Bills in one read-only forecast. Three cards show expected inflows, expected outflows, and projected net movement. The source breakdown keeps overdue and unscheduled amounts visible outside the dated projection. The chart, records, and CSV use the same financial sources.

For bookings with an accepted quotation, the forecast caps expected collections at the agreed total less net recorded payments. If multiple invoices share that balance, it assigns funds by earliest expected collection date, using the invoice due date when no collection date is set.

Billing Overview and Receivables apply the same collectible balance in invoice due-date order. Earlier invoices consume their share before a report filters the date range. Cancelled or declined bookings have a zero collectible balance, including when their issued invoices remain on record.

## Previous phase checkpoint

Phase 5.3.3 is checkpointed at `5fcf291`. The reviewed evidence covers clean and populated PostgreSQL migration, collection-date changes, installment settlement, Manila date boundaries, stale writes, and report integrity. The separately authorized local smoke test applied the invoice schedule migration and verified that `SC-INV-00031` returned to its contractual due date after clearing the estimate. Vendor Bills checkpoint `7b779517` and Payroll Payment Scheduling checkpoint `333c6349` remain in branch history. The unrelated Projects sidebar and browser-test changes remain outside both phases. [Phase 5.3.3 report](billing-expected-client-collection-dates-phase-5-3-3.md)

## Existing architecture and financial sources

The pre-existing Cash Planning service already assembled one record per eligible invoice, approved payroll obligation, and open Vendor Bill. The report already had chart buckets, source and status filters, permissions, pagination, and export. This phase consolidates the totals, labels the scheduling basis consistently, adds the 60-day horizon, and provides formatted chart details. It adds no schema, ledger, or second aggregation service.

| Source                | Date used by the forecast                                       | Amount used                                                                                |
| --------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Issued PHP invoice    | Expected collection date, with contractual due date as fallback | Invoice total less recorded invoice payments and eligible verified commencement settlement |
| Approved payroll      | Expected payment date on the authoritative approved revision    | Approved obligation less confirmed settlement as of the Manila observation day             |
| Confirmed Vendor Bill | Bill due date, or Unscheduled when absent                       | Bill amount less verified payments that remain unreversed                                  |

Settled, cancelled, or otherwise ineligible records do not contribute to projections. Simulator outcomes do not settle balances. A verified Vendor Bill payment generates a linked expense under the existing workflow. Cash Planning counts only the bill's outstanding balance as a future obligation. Reversals restore the applicable obligation and preserve the expense and reversal evidence. [Cash Planning service](../../apps/api/src/features/billing/billing-cash-planning.ts)

## Calculations and planning horizons

**Projected Net Movement = Expected Inflows − Expected Outflows.** Expected outflows combine eligible scheduled payroll and vendor balances. The forecast is partial. Net Collections remains Total Collected minus Total Expenses and measures recorded financial activity.

Presets include Next 7, 30, 60, and 90 Days and Custom Range. Both dates are inclusive in Asia/Manila. The effective start is the later of today and the selected start. A wholly past selection contains no dated projection. Past effective dates and missing dates remain visible through Overdue and Unscheduled filters and summaries. A contractual receivable can remain overdue in Receivables while Cash Planning projects it at a future expected collection date.

Cash Planning uses daily buckets for short windows and monthly buckets when the effective range spans more than 31 calendar days. Daily and monthly groupings use the same eligible records and amounts. Daily detail remains available in the records and CSV for long windows. Weekly buckets were considered. The daily and monthly modes retain sufficient detail at each planning horizon.

## Interface and reuse

| Area              | Reused or extended implementation                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page and forecast | Existing Finance page shell, period selector, DateInput, KpiCards, OverviewPanel, and obligation breakdown                                                                                |
| Chart             | Existing MonthlyComparison with optional formatting and shared HoverTooltip. Cash Planning formats each bucket in PHP and gives each bucket a keyboard-focusable label with both amounts. |
| Records           | Existing ResponsiveDataTable, filters, status pills, pagination, and details panel. All sources now show a Scheduling Basis column.                                                       |
| Export            | Existing CSV generation, with Scheduling Basis in the table columns and the contractual invoice date retained as export context                                                           |
| Access            | Existing Billing and Reports policies and source-specific route checks                                                                                                                    |
| Testing           | Existing disposable PostgreSQL fixture, Billing API helpers, and Playwright Cash Planning and Invoice Details coverage                                                                    |

Report totals and the chart describe the selected horizon. Search, source, direction, and status filters narrow the records and CSV. Payment and schedule changes stay in the source modules.

## Financial reconciliation

The combined fixture ran on disposable PostgreSQL 16. Test clients, payroll, vendor evidence, and recorded payments were synthetic.

| Scenario                                             |  Inflows | Outflows | Net movement |
| ---------------------------------------------------- | -------: | -------: | -----------: |
| A. Starting forecast                                 | ₱150,000 | ₱110,000 |      ₱40,000 |
| B. Record ₱20,000 client payment                     | ₱130,000 | ₱110,000 |      ₱20,000 |
| C. Record ₱10,000 vendor payment                     | ₱130,000 | ₱100,000 |      ₱30,000 |
| D. Move payroll outside the 31-day window            | ₱130,000 |  ₱20,000 |     ₱110,000 |
| E. Clear the payroll date                            | ₱130,000 |  ₱20,000 |     ₱110,000 |
| F. Reverse the vendor payment after clearing payroll | ₱130,000 |  ₱30,000 |     ₱100,000 |

The vendor payment retry returned the existing result and the fixture recorded one linked expense. The reversal kept that historical row. The existing Vendor Bills regression verified that reversed payments stop contributing to current expense totals and restore Net Collections. Moving payroll put it back into the wider 61-day test window. Clearing the date kept the ₱80,000 in Unscheduled and preserved approved pay. The overdue invoice scenario moved the forecast date while contractual Receivables aging stayed unchanged. Chart and included-record sums reconciled to the KPI totals in each consolidated scenario. [PostgreSQL scenario tests](../../apps/api/tests/features/billing/invoice-collection-schedule.test.ts)

## Authorization and verification

An Admin with Reports read and an authorized Superadmin can view the forecast. An Admin without Reports read, Staff, and Clients cannot access it. Source-level permissions still determine which drill-through actions appear. The client invoice API and PDF omit planning data. No payment integrations were contacted.

| Check                                                                                  | Result                                                                                                                                                           |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL 16 consolidated reconciliation, Manila cutoff, and clean migration baseline | Passed                                                                                                                                                           |
| Billing and payroll regression tests                                                   | 13 passed, including invoices, verified payments, Expenses, Vendor Bills, revenue and collections, Project Financial Performance, and Payroll Payment Scheduling |
| Browser verification                                                                   | 7 passed in Chromium with synthetic API fixtures. Desktop at 1440px and mobile at 390px, each in light and dark modes.                                           |

### Screenshots

- [Desktop light](../../apps/web/test-results/phase-5-3-4/billing-cash-planning-Cash-8c3ad-cted-activity-in-light-mode-chromium/cash-planning-desktop-light.png)
- [Desktop dark](../../apps/web/test-results/phase-5-3-4/billing-cash-planning-Cash-ae7ec-ected-activity-in-dark-mode-chromium/cash-planning-desktop-dark.png)
- [Mobile light](../../apps/web/test-results/phase-5-3-4/billing-cash-planning-Cash-8c3ad-cted-activity-in-light-mode-chromium/cash-planning-mobile-light.png)
- [Mobile dark](../../apps/web/test-results/phase-5-3-4/billing-cash-planning-Cash-ae7ec-ected-activity-in-dark-mode-chromium/cash-planning-mobile-dark.png)

## Limitations, deployment, and verdict

Cash Planning covers recorded eligible obligations and collection assumptions. Short windows show only dates with financial activity. The browser suite uses Chromium and the screenshots are local test artifacts. The report retains the existing source-side management panels.

Deploy matching API and web code after the existing payroll, vendor, and invoice scheduling migrations are present in the target database. Phase 5.3.4 introduces no database migration. No changes were applied to local, showcase, or production databases during this phase.

**Phase 5.3.4 is implemented and verified.** The changes remain uncommitted. Phase 5.6.1 awaits approval.
