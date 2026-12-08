# Phase 5.9.1 remediation

**Verdict: Mandatory financial verification incomplete.**

The payslip preview now handles Escape at the parent panel when a preview is open. This closes the preview and aborts its request while retaining the parent panel. The shared PDF preview and existing request cancellation remain in use. Invoice and payslip preview buttons take focus when opened so the existing focus restoration can identify their opener. Invoice preview state is shared with its parent panel to handle the same nested Escape case.

The existing payslip browser assertion was updated to the shared PDF viewer's actual error message. Its invalid-content and recovery checks remain. The receipt browser test waits for the named download because the synthetic PDF preview can emit a separate browser download event. The file-name assertion remains.

## Verification

The Chromium, Edge and Firefox production suites ran before the final payroll confirmation adjustment. The latest WebKit suite ran against the final production build. Original Phase 5.9 results remain in the earlier matrix.

| Browser  | Phase 5.9            | Phase 5.9.1 production suite | Follow-up                                                                                                                                                                                   |
| -------- | -------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium | 100 passed, 5 failed | 105 passed                   | Receipt assertion was subsequently refined to identify the requested blob.                                                                                                                  |
| Edge     | 103 passed, 2 failed | 105 passed                   | Payroll confirmation was changed after this run.                                                                                                                                            |
| Firefox  | 103 passed, 2 failed | 104 passed, 1 failed         | Staff access encountered a chunk-loading error; an isolated retry passed.                                                                                                                   |
| WebKit   | 84 passed, 21 failed | 98 passed, 7 failed          | Final production rerun; all four payslip preview lifecycle cases passed. Each of the seven failures passed in focused follow-up; all seven passed together in the final combined follow-up. |

- Payslip preview lifecycle: four cases passed in each of Chromium, Edge, Firefox and WebKit.
- The final seven-case WebKit follow-up passed. The delayed-response and dark stale-write cases each passed five consecutive WebKit repetitions. Five updated cases passed in each of Chromium, Edge and Firefox. The original 98/105 full WebKit outcome remains recorded above.
- Invoice preview and panel focus: two cases passed in Chromium, Edge and Firefox before the final nested Escape adjustment. WebKit passed four cases over two repetitions after that adjustment.
- Receipt download: Admin and Superadmin Chromium cases passed after identifying the requested named download.
- The final frontend production build and TypeScript checks passed. On that build, eight focused WebKit cases passed, including preview cancellation, proof dismissal, payroll confirmation, and report recovery. The payroll confirmation case also passed focused checks in Chromium, Edge and Firefox.
- Eight native PostgreSQL financial tests and 26 API tests passed. The protected-file matrix passed with 115 response checks and Finance CSV authorization checks.
- The enhanced mixed financial fixture passed its Revenue, Collections, Expense Summary, Finance Overview and Cash Planning assertions.
- Historical invoice replay on an isolated upgraded database returned the original invoice for exact and concurrent requests, rejected changed input with 409, and retained the financial and audit fingerprints.
- The original expense replay and the related payroll/report closure suite passed five cases. The replay remained at ₱8.37 with one expense, attachment and creation event.

The latest full WebKit suite finished with 98 passes and seven failures. A focused follow-up passed six of those seven together. The remaining delayed-response case passed five consecutive repetitions after its fixture was corrected. The final combined follow-up passed all seven. A complete local authenticated page sweep and cross-surface mixed financial reconciliation remain outstanding. Earlier Phase 5.9 evidence remains in the original test matrix. The working tree is uncommitted. No new abstraction was introduced.

[Phase 5.9 test matrix](billing-finance-phase-5-9-final-test-matrix.md)

## Reuse and changed files

| File                                                                | Existing behavior reused                                         | Change and verification                                                                                                                                              |
| ------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `individual-payslip-details.tsx`                                    | SidePanel, PDF preview dialog and authenticated preview hook     | Focus the preview opener and close the nested preview before the panel on Escape. The four preview lifecycle cases were run in each browser.                         |
| `invoice-panel.tsx` and `invoice-pdf-download.tsx`                  | SidePanel, PDF preview dialog and shared focus restoration       | Keep preview state available to the parent for nested Escape and focus the opener. Invoice focus scenarios were exercised in all four browsers.                      |
| `billing-page.tsx` and `expenses-page.tsx`                          | Existing row actions and SidePanel focus restoration             | Focus the selected row action before opening its panel.                                                                                                              |
| `payroll-payslips.pg036.spec.ts`                                    | Existing lifecycle scenarios                                     | Match the shared viewer's current error message while retaining recovery assertions.                                                                                 |
| `approved-run-details-sidebar.tsx` and `payroll-documents-page.tsx` | Existing SidePanel and confirmation dialogs                      | Preserve the parent panel when Escape closes a nested confirmation and restore focus to its opener.                                                                  |
| `billing-expenses.spec.ts`                                          | Existing receipt test                                            | Distinguish the preview blob's download event from the requested download and retain the filename assertion.                                                         |
| `invoice-collection-schedule.test.ts`                               | Existing guarded PostgreSQL fixture and cash planning assertions | Compare centavo deltas across Finance Overview, Revenue, Collections, Expense Summary, Cash Planning, Project Financial Performance and their exercised CSV exports. |

The navigation and stale-write tests now wait for relevant requests and completed UI updates before navigating. The delayed-response test retains its obsolete-response and token assertions, uses the existing profile fixture shape, and accounts for the intentional token rotation. The settings test waits for each save to finish before changing sections. These changes do not suppress browser errors.

No new application component or service was added.

The user approved authentication-only session writes for the local sweep. The sweep uses a guarded local API without scheduled maintenance jobs and rejects non-authentication mutations. A guarded read-only query found no previously active local session. Financial records remain outside the approved write scope. The route-loading sweep completed. It used the existing showcase Admin, Superadmin and Client accounts, a local production frontend, and the guarded API. The browser harness forwarded API reads to that API and returned an empty response to the unrelated live event stream.

Before the route sweep, a guarded read-only snapshot matched the Phase 5.9 post-migration counts and digests for users, projects, invoices, payments, expenses, receipts, vendor bills, payroll runs and calculations, payslips, schedules and audit logs. Prisma migration status reports local `nexus_dev` up to date.

## Local authenticated route-loading sweep

The following records desktop route loading, headings, and observed API errors. It does not establish that all filters, pagination, previews, responsive layouts, or role restrictions were exercised against local data. Those checks remain separate. The Project Financial Performance page loaded with no table present in this local period. Legacy expense and settings paths redirected to their current views.

| Requested route                                                  | Admin                                              | Superadmin                                         | Client                            |
| ---------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------- | --------------------------------- |
| `/billing-finance/overview`                                      | 200; Overview ; no API errors                      | 200; Overview ; no API errors                      | Not run                           |
| `/billing-finance/management/invoices`                           | 200; Invoices ; no API errors                      | 200; Invoices ; no API errors                      | Not run                           |
| `/billing-finance/management/payments`                           | 200; Payments ; no API errors                      | 200; Payments ; no API errors                      | Not run                           |
| `/billing-finance/management/vendor-bills`                       | 200; Vendor Bills ; no API errors                  | 200; Vendor Bills ; no API errors                  | Not run                           |
| `/billing-finance/management/recurring-billing`                  | 200; Recurring Billing ; no API errors             | 200; Recurring Billing ; no API errors             | Not run                           |
| `/billing-finance/reports/revenue`                               | 200; Revenue Overview ; no API errors              | 200; Revenue Overview ; no API errors              | Not run                           |
| `/billing-finance/reports/revenue/records`                       | 200; Revenue Records ; no API errors               | 200; Revenue Records ; no API errors               | Not run                           |
| `/billing-finance/reports/revenue/project-financial-performance` | 200; Project Financial Performance ; no API errors | 200; Project Financial Performance ; no API errors | Not run                           |
| `/billing-finance/reports/collections`                           | 200; Collections ; no API errors                   | 200; Collections ; no API errors                   | Not run                           |
| `/billing-finance/reports/collections/records`                   | 200; Collections Records ; no API errors           | 200; Collections Records ; no API errors           | Not run                           |
| `/billing-finance/reports/receivables`                           | 200; Receivables ; no API errors                   | 200; Receivables ; no API errors                   | Not run                           |
| `/billing-finance/reports/receivables/records`                   | 200; Receivables Records ; no API errors           | 200; Receivables Records ; no API errors           | Not run                           |
| `/billing-finance/expenses`                                      | 200; Expense Records ; no API errors               | 200; Expense Records ; no API errors               | Not run                           |
| `/billing-finance/reports/expense-summary`                       | 200; Expense Overview ; no API errors              | 200; Expense Overview ; no API errors              | Not run                           |
| `/billing-finance/reports/expenses/overview`                     | 200; Expense Overview ; no API errors              | 200; Expense Overview ; no API errors              | Not run                           |
| `/billing-finance/reports/expenses/records`                      | 200; Expense Records ; no API errors               | 200; Expense Records ; no API errors               | Not run                           |
| `/billing-finance/reports/payroll`                               | 200; Payroll Report ; no API errors                | 200; Payroll Report ; no API errors                | Not run                           |
| `/billing-finance/reports/payroll/records`                       | 200; Payroll Records ; no API errors               | 200; Payroll Records ; no API errors               | Not run                           |
| `/billing-finance/reports/cash-planning`                         | 200; Cash Planning ; no API errors                 | 200; Cash Planning ; no API errors                 | Not run                           |
| `/billing-finance/settings/billing-configuration`                | 200; Billing Settings ; no API errors              | 200; Billing Settings ; no API errors              | Not run                           |
| `/billing-finance/settings/payment-methods`                      | 200; Billing Settings ; no API errors              | 200; Billing Settings ; no API errors              | Not run                           |
| `/billing-finance/settings/invoice-numbering`                    | 200; Billing Settings ; no API errors              | 200; Billing Settings ; no API errors              | Not run                           |
| `/billing-logs`                                                  | Not run                                            | Not run                                            | 200; Billing Logs ; no API errors |
