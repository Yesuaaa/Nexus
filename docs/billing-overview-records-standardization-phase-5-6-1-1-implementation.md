# Phase 5.6.1.1 Finance Overview and Records standardization

Revenue Overview and Revenue Records now have separate destinations. The existing Revenue Overview URL retains the date controls, KPI cards, Billed vs Collected chart, and Revenue by Client breakdown. Revenue Records uses the same date range controls and the existing invoice table, filters, sort, pagination, CSV export, and details actions.

This work uses the current branch and the reviewed Phase 5.3.4 checkpoint `9aa0a3fa` tagged `billing-phase-5.3.4-checkpoint`. The earlier [standardization audit](billing-overview-records-standardization-phase-5-6-1-audit.md) remains available.

## Navigation before and after

| Before                                                             | After                        | Route                                                            |
| ------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------- |
| Reports → Revenue → Overview with invoice records below the charts | Reports → Revenue → Overview | `/billing-finance/reports/revenue`                               |
| Invoice records embedded in Revenue Overview                       | Reports → Revenue → Records  | `/billing-finance/reports/revenue/records`                       |
| Reports → Revenue → Projects                                       | Reports → Revenue → Projects | `/billing-finance/reports/revenue/project-financial-performance` |

The Projects heading continues to read **Project Financial Performance**. Expanded navigation uses Overview, Records, and Projects within Revenue. Collapsed navigation names the two views **Revenue Overview** and **Revenue Records** and highlights the matching route. Direct links between Overview and Records carry the chosen period and custom dates. Revenue Records accepts and retains search, client ID, status and sort in the URL. Pagination continues to use the existing table footer and API. The browser verified reload and history navigation with a selected client.

The new route uses the existing Reports read policy. Admin and Superadmin browser fixtures reached both views. Staff and Client fixtures were redirected away on direct entry. Record drill-through still uses its existing source permission checks.

## Shared layout changes

- At 560px or narrower, the shared portal top bar puts breadcrumbs below the navigation and account controls. The current page label can wrap on narrow screens. Desktop breadcrumb order and the mobile drawer stay in the existing shell.
- The shared underline tab list wraps on narrow screens. The Invoice Numbering tab fits at 320px, supports keyboard navigation to Payment Methods, and retains direct hash access.
- Revenue Records, Collections, and Receivables use the shared stacked report table at narrow widths. Revenue Records keeps desktop sortable headers and uses the existing FilterSelect for sorting when those headers are hidden. Vendor Bills aligns total and outstanding values with their headers. Recurring Billing uses the shared responsive records table and skeleton rows.
- Main Overview, Cash Planning, Expense Overview, and Expense Records retain their page composition. Their shared header benefits from the mobile layout. Existing side panels and document workflows were preserved.

## Files and reuse

| Area               | Implementation                                                                                                                                                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Changed routes     | Finance catch-all page adds the records path. BillingPage selects one of two render modes for BillingReport. The common sidebar, breadcrumbs, and route policy describe the new destination.                                                                                                    |
| Reused directly    | PageHeader, ResponsiveDataTable, TableSortButton, FilterSelect, DateInput, SearchField, pagination, CSV helper, useAsyncResource, Alerts, skeletons, EmptyState, status badges, and existing record inspectors. Revenue Overview and Records both call the existing Revenue dashboard endpoint. |
| Extended           | Shared Topbar, Breadcrumbs, and underline TabsList. BillingReport gained two presentation modes and Revenue Records URL state. Recurring Billing and Vendor Bills adopt existing table components and alignment conventions.                                                                    |
| New implementation | The records route entry and browser coverage. The Revenue presentation mode is a small prop on the existing report, so the table and report orchestration remain in one place. No new component, API, or financial calculation.                                                                 |
| Regression tests   | Updated Billing navigation and Settings assertions for the current route and control labels. The existing Service Inquiries suite now uses the current shared appearance toggle.                                                                                                                |

## Financial regression results

- On local `nexus_dev`, the default Revenue Overview matched the audit snapshot. It showed **₱1,162,000 billed**, **₱629,000 collected**, and **27 issued invoices**. The current local Revenue Records view loaded the same underlying report source. Local Cash Planning matched **₱88,000 inflows**, **₱0 dated outflows**, and **₱88,000 projected net movement** over 30, 60 and 90 days.
- Disposable PostgreSQL covered the established nonzero forecast fixture. **₱150,000** client inflows and **₱110,000** combined payroll and vendor outflows yielded **₱40,000** projected net movement. Partial settlement, rescheduling, clearing, reversals, classification, and record and chart reconciliation passed.
- Twenty-one isolated API tests passed across invoice and payment reads and writes, Revenue date totals and client filtering, sort and CSV pagination, Expenses, Receivables, Collections, Project Financial Performance, Vendor Bills, Payroll, and Cash Planning. Net Collections remains Total Collected minus Total Expenses.
- Client selection and the invoice filter use client IDs. Source review found that the existing Revenue by Client chart groups by display name, so clients sharing a name can appear in one bucket. The UI split preserves the existing chart grouping and financial services. [Existing Revenue aggregation](../apps/api/src/features/billing/billing-dashboard.ts)

## Browser and screenshot evidence

Chromium covered the new Revenue routes as Admin and Superadmin, Staff and Client restrictions, direct refresh, history, URL filter state, expanded and collapsed navigation, the mobile drawer, responsive filters, CSV behavior, and loading, empty, and error states. The Service Inquiries test passed using its shared tabs and appearance control. Project Financial Performance, Cash Planning, Settings, and the recurring template flow passed their targeted coverage.

| View              | Desktop light                                                                                                                             | Desktop dark                                                                                                                              | Mobile light                                                                                                                             | Mobile dark                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Revenue Overview  | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/overview-desktop.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/overview-desktop.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/overview-mobile.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/overview-mobile.png) |
| Revenue Records   | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/records-desktop.png)  | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/records-desktop.png)  | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/records-mobile.png)  | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/records-mobile.png)  |
| Invoice Numbering | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/settings-desktop.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/settings-desktop.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-096f7-ared-mobile-layout-in-light-chromium/settings-mobile.png) | [View](../apps/web/test-results/phase-5-6-1-1/billing-revenue-views-Reve-4f4d4-hared-mobile-layout-in-dark-chromium/settings-mobile.png) |

The report screenshots use synthetic browser fixtures and are local Playwright artifacts. The separate local smoke test checked live read-only Finance data. Browser verification covered Chromium. The existing floating support control can still overlap the bottom-right pagination area in a narrow viewport. This phase did not change its placement.

**Verdict — Phase 5.6.1.1 implemented and verified.** The changes remain uncommitted. No migrations were applied to local, showcase, or production, and no local financial records or seeds were edited. Phase 5.6.2 awaits approval.
