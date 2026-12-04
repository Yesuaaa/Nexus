# Billing & Finance: implementation roadmap

## Current foundation

The module contains invoice drafts, issuance and cancellation, manual invoice payments, allocation of verified commencement payments, an overview, expenses, reports, settings, and an issued-invoice client list. Admin can manage billing; Superadmin can read it; clients have a separate scoped view. Consult the implementation and tests for exact capabilities.

Offline invoice payments require the original receipt or transaction reference. Use the issued receipt number for cash, including its printed series if numbers repeat between receipt books. Record retries under the same payment method. The reference is case-sensitive, with surrounding whitespace removed on entry. Each configured method has its own namespace, and entries without a method share one namespace. A matching receipt on the same invoice can be replayed with the original details. A match on a different invoice or with conflicting details returns a conflict. Amount and date alone cannot establish receipt identity. Keep provider labels consistent and review historical entries that lack a usable reference or list the wrong method before recording those receipts again.

Before deploying the offline receipt index, group existing nonblank references by `COALESCE("methodLabel", '')` and `btrim("reference")` and review groups with more than one row. The migration fails if any such group exists. It preserves all payments, including historical rows without a reference. If a group contains distinct receipts, confirm the source references and method before authorizing a documented data correction. If it contains a duplicate posting, reconcile it under an approved reversal policy. The current module has no reversal workflow. An eventual Admin correction must retain the original receipt, record the reason and actor in the audit trail, and apply the compensating amount consistently to invoice and report balances.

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

The existing Xendit commencement flow is a prototype simulator. Invoice checkout uses its own local simulation and persistent checkout attempts. Set BILLING_LOCAL_SIMULATOR=true in the development API environment with a loopback PostgreSQL connection and apply the checkout migration only to the verified local database. Clients can simulate success or failure on their own eligible issued invoices. Billing Payments shows sandbox attempts and exceptions. Sandbox attempts never create invoice payments or affect balances or reports.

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
