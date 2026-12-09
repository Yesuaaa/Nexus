# Phase 5.3.2.2 Vendor Bills implementation

## Verdict

Vendor Bills is implemented at **Billing & Finance → Management → Vendor Bills**. The migration was verified on disposable PostgreSQL and later applied to local development with explicit approval. Payroll checkpoint `333c6349` is preserved. The pre-existing Projects sidebar and browser-test changes remain separate and uncommitted.

## Workflow and rules

- An authorized Admin creates or edits a draft, selects an existing project when applicable, attaches an optional supplier invoice, and confirms the bill. A confirmed bill without a due date is **Unscheduled**. A due date change needs a reason.
- The list shows draft, open, partially paid, paid, and voided states, with overdue shown separately. A bill with an effective payment cannot be voided. The unpaid balance is derived from the original amount and eligible payments.
- Recording a payment requires the amount, actual payment date, method, reference, supporting PDF/PNG/JPEG and explicit confirmation of an externally completed payment. A payment dated outside the bill-date-through-today range is rejected. PHP is the only currency in this release.
- A locked transaction records one payment, one linked Expense and its supporting receipt, and both audit events. An exact retry returns the original IDs and HTTP 200. A changed payload under the same key returns 409. A matching live method and payment reference is rejected across the same vendor’s bills. Bill locks prevent overpayment and vendor locks serialize reference checks. The browser keeps the exact submitted payload in the existing account-scoped IndexedDB store until it receives a definitive response.
- Correct an erroneous payment through **Reverse payment** with a reason. The reversal has its own record and audit event. The original payment, Expense, and receipt remain stored. Generic Expense edit and delete reject bill-linked records. Reversal restores the payable and excludes the original linked Expense from current report totals for its payment period. Use this action for recorded-data errors. Actual refunds and payment returns require a separate approved workflow.
- The API and UI require explicit Vendor Bills page grants for Admins and preserve the existing Billing read/manage checks. Superadmins can inspect and download evidence. Staff, clients, anonymous users, and report-only Admins cannot access Bill details or mutate records. Cash Planning links to Vendor Bills only for users with Bill access.

## Migration and data integrity

Migration `20261207020000_billing_vendor_bills` adds `BillingVendor`, `VendorBill`, `VendorBillDocument`, `VendorBillPayment`, and `VendorBillPaymentReversal`, plus the bill state enum. It uses restrictive foreign keys, unique normalized invoice references per vendor, database normalization checks, one Expense FK per payment, a unique actor-and-key pair per payment command, and positive decimal amounts. Payment reversals have one row per original payment. It performs no backfill or updates to historical expenses.

| Verification                       | Result                                                                                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean disposable PostgreSQL 16     | Prisma deployed 135 migrations and reported an up-to-date schema.                                                                                                                                             |
| Populated disposable PostgreSQL 16 | Applied the new SQL over the previous migrations. A legacy project-tagged Expense and its receipt matched the pre-migration record. Direct database tests rejected duplicate and non-normalized invoice keys. |
| Local `nexus_dev`                  | The migration was applied to verified local `nexus_dev`. Prisma reported all 135 migrations up to date. Showcase and production were outside the test scope.                                                  |

Deploy the migration before pointing the updated API at a target database. Assign the Vendor Bills grants to intended Admins. Review the reversal effect on previously issued exports and downstream snapshots before deployment. No supplier backfill, bank reconciliation, or external settlement integration is required.

## Financial verification

The disposable fixture confirmed a ₱25,000 bill, recorded a ₱10,000 payment, and reduced Cash Planning’s outstanding amount to ₱15,000. A duplicate retry returned the original expense ID. Concurrent ₱15,000 attempts accepted one payment and rejected the other. After settlement the bill disappeared from the projection. Reversing the original ₱10,000 payment restored ₱10,000 outstanding while keeping its original evidence.

Cash Planning’s vendor outflows include only confirmed positive balances in the date window. Overdue and unscheduled balances are reported separately. The chart combines vendor and payroll into its existing scheduled-outflows series and retains separate KPI and breakdown rows. Project Financial Performance counts the linked, project-tagged expenditure on payment date. Expense Records, Expenses Overview, CSV, and Finance Overview all exclude reversed vendor payment expenses through the same predicate. **Net Collections = Total Collected − Total Expenses** remains in effect.

## Local development smoke test

Labeled test bill `VB-E9967DDD07BA4BAA` (`SMOKE-VENDOR-32E61F95`) projected ₱25,000.00 on December 8, 2026. A ₱10,000.00 partial payment reduced the projection to ₱15,000.00 and produced one linked project-tagged Expense. Replaying the request returned the same expense ID. Reversal restored the ₱25,000.00 forecast, excluded the Expense from Expense Records and Overview totals, restored Net Collections, and retained the original expense row and receipt. The synthetic bill was then voided to restore the baseline Cash Planning projection. Its audit history remains available, and the synthetic account was deactivated.

## Verification results

| Check                                                                                                                                     | Result                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Disposable native migration, duplicate reference, retries, overpayment race, reversal and RBAC                                            | Passed                                                                                                                                                                   |
| Embedded Vendor Bills, billing writes, Expense idempotency, Cash Planning, Project Financial Performance and Payroll schedule regressions | 11 passed                                                                                                                                                                |
| Chromium                                                                                                                                  | 6 passed. Desktop light and mobile dark flows covered draft confirmation, lost-response retry and reversal. Superadmin read-only and Cash Planning access checks passed. |
| API/web TypeScript, targeted ESLint, Prettier and Git whitespace                                                                          | Passed                                                                                                                                                                   |
| Real payments and payment gateway activity                                                                                                | Unexecuted and outside scope. There is no payout path for this feature.                                                                                                  |

Browser fixtures stub API responses. PostgreSQL and embedded API tests verify the real transaction and report behavior.

- [Desktop light mode](../../apps/web/test-results/phase-5-3-2-2/billing-vendor-bills-Vendo-83ea4-ified-payment-in-light-mode-chromium/vendor-bills-light.png)
- [Mobile dark mode](../../apps/web/test-results/phase-5-3-2-2/billing-vendor-bills-Vendo-4c5ac-rified-payment-in-dark-mode-chromium/vendor-bills-dark.png)

## Reuse and architectural deviations

| Existing implementation                                               | Applied reuse and justification                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expense validation, transactional creation and service-operation logs | Extracted the existing Expense write-and-audit operation into a transaction-aware service entry point. Standalone Expense creation keeps its existing idempotency claim and behavior.                                                                                                                                                          |
| Expense idempotency and browser recovery                              | Used the same durable UUID and normalized payload hash pattern in the payment’s unique actor/key fields, avoiding a second receipt table and keeping standalone Expense keys separate. Reused the IndexedDB helper for verified-payment retries.                                                                                               |
| Upload handling, dates, and money                                     | Reused Expense receipt validation and authenticated downloads for the supplier document and payment evidence. Reused strict date parsing, Manila calendar days, positive Decimal validation and the existing UI date and money fields.                                                                                                         |
| Concurrency and reporting                                             | Reused the row-lock allowlist, Prisma transactions, Cash Planning rows and charts, and the shared CSV formatter. The Vendor Bills service owns the bill lifecycle and single balance formula. Its typed balances feed Cash Planning. The shared recorded-expense query predicate keeps reversal treatment consistent across Expense consumers. |
| Management sidebar and finance route guards                           | Added a single Vendor Bills route in the existing Management group. Reused the parent route policy, breadcrumb pattern, and shared Finance page grants.                                                                                                                                                                                        |
| Web controls                                                          | Reused PageHeader, responsive tables, pagination, search, filters, side panels, status pills, confirmation dialog, inputs and expense project picker. The Bills page owns the new workflow; the draft, confirmation and verified-payment forms have distinct lifecycles, including immutable retry data.                                       |
| QA                                                                    | Reused payroll fixture account/session helpers, the embedded PostgreSQL harness, migration SQL reader, and Playwright regression support. Added the Vendor Bills scenario for native and embedded execution and the browser scenario for isolated UI behavior.                                                                                 |

Management placement supersedes the audit’s Reports placement. Payment method is a required evidence label instead of the client collection-method configuration; it has no gateway side effects. The first release has one supplier invoice document per bill and one receipt per payment. Existing Expense adoption, payments split across bills, external refunds or chargebacks, managed forward deployment against a populated host, and reconciliation of reports as previously issued remain outside this scope.

No commit was made for this phase.
