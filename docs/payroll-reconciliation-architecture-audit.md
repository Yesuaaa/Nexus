# Payroll reconciliation architecture audit

Audit date: 2026-12-10. Source and historical evidence review only.

## Interface and API

`apps/web/src/app/(portal)/module/payroll/reconciliation/page.tsx` provides an approved-run selector, summary, employee search and payout-status filter, independently paginated employee and exception tables, exception category and current/historical filters, details, recorded decision history, observation recording and decision actions. Loading, error and empty states are present. The page also links deduction collections, remittances and transition review. A reconciliation-specific export and general sort control were not found. Batch and employee evidence are displayed through the detail views. The summary repeats figures also presented in Disbursements, but uses simulator outcomes and verified settlements with different meanings.

`GET /api/payroll/runs/:runId/reconciliation` reads the current approved revision in a repeatable-read transaction. `POST .../observations` records observed exceptions, `GET .../exceptions/:category/:subjectId/decisions` reads decision history and `POST .../decisions` records review actions. Reads require payroll read permission and mutations require payroll management plus page grants. See `apps/api/src/features/payroll/payroll.controller.ts` and `payroll-reconciliation.service.ts`.

```mermaid
flowchart LR
  R[Current approved revision and employee net] --> B[Verified settlement balance]
  V[Manual verified settlements and reversals] --> B
  B --> E[Reconciliation evaluation]
  D[Active batch and payout items] --> E
  S[Local simulator attempt] --> E
  T[Tax payment discrepancies] --> E
  E --> UI[Summary and employee rows]
  E --> O[Explicit record observations]
  O --> X[(Exceptions and decisions)]
  P[Xendit payout record] -. not queried .-> E
```

## Rules and exceptions

For each obligation, approved is snapshot net and real paid is the sum of valid verified settlement entries less valid reversals through the current Manila date. Outstanding is max(0, approved minus real paid). Allocation is the active item amount. Simulated confirmed, pending and failed each equal allocation only when the one local attempt has the corresponding outcome. Unresolved is max(0, outstanding minus simulated confirmed). These are separate measures and must not be added together as independent money balances.

`evaluateReconciliation` flags `MISSING_PAYOUT_RECORD`, `FAILED_PAYOUT`, `AMOUNT_MISMATCH` for a successful simulated attempt whose amount differs from current outstanding, and `UNMATCHED_PAYOUT`. Tax-period discrepancies add `TAX_PAYMENT_PERIOD_MISMATCH`. Differences shown for an exception are observed minus expected where both exist. There is no separate general unallocated or reconciliation-difference total in this evaluator. Multiple active batches and multiple attempts per item are prevented by the current schema. A cancelled batch is omitted from evaluation, including its simulation history. Xendit outcomes and reversals are not evaluated.

Exceptions are calculated at read time. The explicit observation operation persists/upserts by calculation, category and subject, marks no-longer-current entries historical, and increments evidence versions. Decisions support review, resolve, dismiss, reopen and assessment with reason, optimistic version, idempotency request ID and transactional audit. Resolution or dismissal requires an independent administrator where attributable evidence exists. Current detected exceptions drive overall `EXCEPTION` even when a historical decision exists. An observation can become stale as underlying evidence changes; decisions compare current evidence and version before proceeding. See `payroll-reconciliation.service.ts` and `PayrollReconciliationException` and `PayrollReconciliationDecision` in `apps/api/prisma/schema.prisma`.

Provider references, provider-confirmed outcomes, provider event deduplication and provider reversals are not inputs to the current reconciliation evaluator. It cannot independently reconcile real Xendit payouts.
