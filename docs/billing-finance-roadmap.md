# Billing and Finance

## Available workflows

- **Invoices.** Admin can create drafts, issue and cancel invoices, and record payments. Drafts support whole-number quantities, PHP unit prices, a fixed discount, and optional tax. The server calculates totals with Decimal. Existing single-total drafts remain editable. Eligible unpaid cancellations can prefill a replacement draft.
- **Client Billing Logs.** Clients see their own issued invoices, PDF downloads, balances, and recognized payment history. Eligible invoices can use Xendit Hosted Checkout. The API verifies live captures and refunds. Sandbox and local simulation leave live balances unchanged. [Payment setup](features/conversation-workflow.md)
- **Expenses and reports.** Expenses can link to a project and carry one private PDF, PNG, or JPEG receipt up to 5 MB. Reports cover revenue, collections, receivables, and expenses. Admin and Superadmin can export matching detail rows as CSV. [Permissions](rbac.md)
- **Local delivery and reminders.** `BILLING_LOCAL_DELIVERY=true` captures notices for an issued invoice in local PostgreSQL. Reminder offsets use Manila calendar days and the outstanding balance. A blank offset disables reminders.
- **Local recurring drafts.** `BILLING_LOCAL_RECURRING=true` creates scheduled drafts from client and service-request templates. Monthly dates clamp to the last day of shorter months. Admins with billing management access review each draft before issuance.

## Remaining work

- Decide how to reconcile provider fees, settlements, disputes, and adjustments to paid invoices.
- Select a mail provider and define delivery retries, sender verification, and optional attachments.
- Decide whether expense approvals and general-ledger integration belong in Converyn.

Keep issued history, check access on the server, and preserve idempotency when retrying payment or billing operations. For schema changes, follow the [database and release guides](deployment.md).
