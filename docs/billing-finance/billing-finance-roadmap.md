# Billing & Finance: implementation roadmap

## Current foundation

The module contains invoice drafts, issuance and cancellation, manual invoice payments, allocation of verified commencement payments, an overview, expenses, reports, settings, and an issued-invoice client list. Admin can manage billing; Superadmin can read it; clients have a separate scoped view. Consult the implementation and tests for exact capabilities.

## Phase 2: itemized invoices

The current implementation adds whole-number quantities, PHP unit prices, a fixed invoice-level discount, and an optional tax percentage on the discounted subtotal. The server calculates with Decimal and rounds tax half-up to the nearest centavo. New invoices require line items. Existing invoices retain their totals; existing non-itemized drafts remain editable as single-total drafts. A cancelled unpaid invoice can prefill a new replacement draft with a new number; the creation audit records the original invoice number. Paid invoice adjustments are deferred. The schema migration adds a nullable itemization field without rewriting historical records and was applied and verified on local nexus_dev. Never apply this or any other migration to Supabase.

## Phase 3: invoice documents and client billing

Issued invoices have authenticated PDF downloads and a client details panel with itemization, balances, and recognized payment history. Client reads and downloads are limited to their own issued invoices.

## Phase 4: expense receipts and project links

Expenses can carry one optional PDF, PNG, or JPEG receipt up to 5 MB and one optional project. Receipt bytes are stored privately in the same local PostgreSQL database. They are written with the expense, replaced atomically, and removed with the expense on deletion. Receipt reads require Billing read access. Only Admin can change the receipt or project. Existing expenses need no backfill. The project filter scopes the expense list and its filtered summary without changing organization-wide reporting.

Expense approvals are deferred. Before adding them, decide who can submit and approve expenses, whether self-approval is permitted, and which states count in reports.

## Phase 5: financial report details and CSV exports

Revenue details use invoice issue date and can be filtered by client and derived invoice status. Collections use payment date or Manila verification date and can be filtered by source and allocation. Receivables use due date and current balances, with client and current/overdue filters. Expense Summary uses expense date with category and project filters. Each report supports server-side search and pagination. Summary cards, charts, and breakdowns cover the selected period independently of detail filters.

Admin and Superadmin can download all matching detail rows as CSV. Downloads use the same filters and ordering as the table. The server currently reads the reporting period into memory to reuse its balance and sandbox classification rules. Database-level pagination and streaming exports remain follow-up work for larger datasets.

## Phase 6: local invoice checkout

Clients can pay eligible PHP invoices in Xendit Hosted Checkout from Billing Logs. Invoice checkout uses the same test and live credentials as commencement checkout. Configure Payment Session Completed, Payment Session Expired, and Unified Refunds Refund Request Succeeded to call `/api/webhooks/xendit`. Live captures enter the invoice ledger after the API verifies the session and payment. Verified refunds create separate adjustments. Test-mode captures and the local simulator leave the invoice balance unchanged. [Xendit environment setup](../features/conversation-workflow.md) · [Xendit Payment Sessions](https://docs.xendit.co/docs/payment-sessions-overview/)

Live provider checkout, signed callback verification, fee and settlement reconciliation, and any automated refund or dispute adjustments require a supported provider and agreed accounting rules.

## Phase 7: invoice delivery and reminders

Admin can capture an issued invoice message from its details panel. Admin and Superadmin can review delivery attempts. The capture uses the current client email, outstanding amount, and due date with a link to authenticated Billing Logs. It stores the message in local PostgreSQL and sends no email.

In the local API environment, enable BILLING_LOCAL_DELIVERY=true with a loopback PostgreSQL connection after applying the invoice delivery migration to that verified target. Set a reminder offset in Billing Configuration. A negative offset means before the due date, a positive offset means after it, and blank disables reminders. The API checks once per minute and catches up after downtime. It captures at most one reminder per invoice and configured offset, using Manila calendar days and the current outstanding balance.

Live delivery requires a mail provider, a verified sender, delivery and retry policies, a configured public portal URL, and a decision on PDF attachments.

## Phase 8: recurring invoice drafts

Management → Recurring Billing holds client and service-request schedules. Drafts use the existing itemization, numbering and issuance services. Monthly cycles clamp to the last day in short months. Generated drafts retain their template amounts and terms. Resume skips dates through the Manila resume day. Backlogs run oldest first in batches of up to 32 cycles per minute.

Enable BILLING_LOCAL_RECURRING=true in the local API environment after applying the recurring invoice migration to a verified loopback PostgreSQL database. Schedules default to manual review of generated drafts. The runner never issues drafts or initiates delivery or checkout.

## Remaining phases

6. **Live online payments and reconciliation:** select a provider; process verified, idempotent callbacks; handle fees, disputes, refunds, and corrections. Requires sandbox and concurrency testing before real transactions.
7. **Live invoice delivery and reminders:** choose delivery channel and sender, configure timing and permissions, retain delivery history, and exclude paid or cancelled invoices from inappropriate reminders.
8. **Accounting decision:** decide whether to export to accounting software or separately design a general ledger, accounting periods, journal entries, and bank reconciliation. Current operational reports are not a general ledger.

## Cross-cutting requirements

Use server-side authorization and decimal monetary calculations, preserve issued history and audit records, enforce request-before-invoice locking and idempotency, and exclude sandbox transactions where applicable. Test authorization, client isolation, concurrency, reconciliation, migrations, and accessible responsive workflows. Do not apply migrations to shared or production databases without authorization.
