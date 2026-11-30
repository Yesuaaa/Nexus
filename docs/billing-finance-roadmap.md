# Billing & Finance: implementation roadmap

## Current foundation

The module contains invoice drafts, issuance and cancellation, manual invoice payments, allocation of verified commencement payments, an overview, expenses, reports, settings, and an issued-invoice client list. Admin can manage billing; Superadmin can read it; clients have a separate scoped view. Consult the implementation and tests for exact capabilities.

## Phase 2: itemized invoices

The current implementation adds whole-number quantities, PHP unit prices, a fixed invoice-level discount, and an optional tax percentage on the discounted subtotal. The server calculates with Decimal and rounds tax half-up to the nearest centavo. New invoices require line items. Existing invoices retain their totals; existing non-itemized drafts remain editable as single-total drafts. A cancelled unpaid invoice can prefill a new replacement draft with a new number; the creation audit records the original invoice number. Paid invoice adjustments are deferred. The schema migration adds a nullable itemization field without rewriting historical records and was applied and verified on local nexus_dev. Never apply this or any other migration to Supabase.

## Remaining phases

1. **Invoice documents and client billing:** PDF generation, richer client invoice details, payment history, and client access controls. Decide whether documents are generated or stored and what business details they must contain. Depends on stable issued snapshots.
2. **Expenses:** receipts, project association, and approval workflows. Decide who submits and approves expenses, and which states count in reports.
3. **Reports and exports:** scalable filtering, financial breakdowns, exports, and reconciliation against source data. Define date semantics, report basis, and supported export formats.
4. **Online payments and reconciliation:** select a provider; process verified, idempotent callbacks; handle fees, disputes, refunds, and corrections. Requires sandbox and concurrency testing before real transactions.
5. **Invoice delivery and reminders:** choose delivery channel and sender, configure timing and permissions, retain delivery history, and exclude paid or cancelled invoices from inappropriate reminders.
6. **Recurring billing:** define schedules, draft versus automatic issuance, retry behavior, pause and cancellation, and one-invoice-per-cycle idempotency.
7. **Accounting decision:** decide whether to export to accounting software or separately design a general ledger, accounting periods, journal entries, and bank reconciliation. Current operational reports are not a general ledger.

## Cross-cutting requirements

Use server-side authorization and decimal monetary calculations, preserve issued history and audit records, enforce request-before-invoice locking and idempotency, and exclude sandbox transactions where applicable. Test authorization, client isolation, concurrency, reconciliation, migrations, and accessible responsive workflows. Do not apply migrations to shared or production databases without authorization.
