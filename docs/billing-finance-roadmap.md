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

## Remaining phases

3. **Reports and exports:** scalable filtering, financial breakdowns, exports, and reconciliation against source data. Define date semantics, report basis, and supported export formats.
4. **Online payments and reconciliation:** select a provider; process verified, idempotent callbacks; handle fees, disputes, refunds, and corrections. Requires sandbox and concurrency testing before real transactions.
5. **Invoice delivery and reminders:** choose delivery channel and sender, configure timing and permissions, retain delivery history, and exclude paid or cancelled invoices from inappropriate reminders.
6. **Recurring billing:** define schedules, draft versus automatic issuance, retry behavior, pause and cancellation, and one-invoice-per-cycle idempotency.
7. **Accounting decision:** decide whether to export to accounting software or separately design a general ledger, accounting periods, journal entries, and bank reconciliation. Current operational reports are not a general ledger.

## Cross-cutting requirements

Use server-side authorization and decimal monetary calculations, preserve issued history and audit records, enforce request-before-invoice locking and idempotency, and exclude sandbox transactions where applicable. Test authorization, client isolation, concurrency, reconciliation, migrations, and accessible responsive workflows. Do not apply migrations to shared or production databases without authorization.
