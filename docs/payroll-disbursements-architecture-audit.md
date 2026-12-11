# Payroll disbursements architecture audit

Audit date: 2026-12-10. Scope: repository at `e6007871` and the existing dirty working tree. Findings are source observations, not verification of deployment or provider behavior. No application operations were executed.

## Inventory

| Area                | Classification        | Actual behavior                                                                                                                                                      |
| ------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Batch list          | Implemented           | Search by batch ID or cutoff, status filter and server pagination; creation-date ordering. Loading, empty and error states exist.                                    |
| Prepare             | Implemented           | Searches approved runs, previews source and posts the selected run ID. Preparation validates the current approved revision and outstanding balance.                  |
| Detail and source   | Implemented           | Drawer shows run, revision, approved, verified paid, outstanding, allocated, available and staleness.                                                                |
| Employee payouts    | Partially implemented | Search, status filter, name/net sorting and pagination. Local simulation and Xendit test actions are separately gated. Positive items remain blocked for production. |
| Activity            | Implemented           | Displays recorded workforce management changes for the batch, with actor names.                                                                                      |
| Validate and cancel | Partially implemented | Validation checks allocation and sets `BLOCKED`; cancellation sets `CANCELLED`. Cancellation does not check outstanding provider requests.                           |
| Live transfers      | Missing               | The server declares live payroll disbursements unavailable.                                                                                                          |

Source: `apps/web/src/app/(portal)/module/payroll/disbursements/page.tsx`, `apps/api/src/features/payroll/payroll-disbursements.controller.ts`.

## Architecture and lifecycle

```mermaid
flowchart LR
  UI[Disbursements page] --> API[Payroll router and disbursement controller]
  API --> REV[Approved revision and item snapshots]
  API --> BAL[Verified settlement balance]
  API --> DB[(Batch, item, destination, attempt and audit)]
  API --> SIM[Local simulator]
  API --> X[Xendit test payout adapter]
  X -->|test only| XP[Xendit v3 payouts]
  XP -->|callback| WH[Payroll test webhook]
  WH --> X
```

```mermaid
stateDiagram-v2
  [*] --> DRAFT: prepare approved revision
  DRAFT --> BLOCKED: validate
  DRAFT --> CANCELLED: cancel
  BLOCKED --> CANCELLED: cancel
  CANCELLED --> DRAFT: prepare again if no attempt or provider record
```

Employee status is a projection, not a persisted state machine. Zero allocation yields `NO_PAYMENT`. Positive items without a local attempt are `BLOCKED`; local attempts have immutable `PENDING`, `FAILED` or `SUCCEEDED` outcomes. Separately the Xendit record begins `SUBMITTING` and stores returned provider statuses. No batch completion transition exists.

## Source and constraints

`approvedRevision` in `payroll-documents.controller.ts` selects a run whose status is APPROVED and its current, complete approved calculation and items. `payableBalances` calls `approvedPayrollObligations` and `verifiedObligationBalance`. Preparation takes run and reconciliation advisory locks, uses a transaction, returns the existing active batch, and creates items for available obligations. Database uniqueness permits one batch per calculation and one disbursement item per payroll item. Amounts are `DECIMAL(14,2)` and snapshots must be calculated, nonnegative and PHP. Existing canceled batches can be reused only without simulation or Xendit history.

The local destination contains a generated four-digit display suffix and TEST_BANK or TEST_EWALLET type. It is not a real destination. One simulation attempt per item and one UUID idempotency key are enforced. Same-key replay with the same outcome returns the existing result. Failed and pending attempts cannot be replaced. Audit writes for preparation, validation, cancellation and simulation occur inside the transaction. The provider request occurs after creation of a local Xendit payout record and commit.

See `apps/api/prisma/schema.prisma`, migrations `20261118100000_payroll_disbursement_foundation`, `20261118110000_payroll_disbursement_sandbox` and `20261206050000_xendit_sandbox_payroll_payout`, and `docs/payroll-financial-integrity-audit.md` for formulas and gaps.
