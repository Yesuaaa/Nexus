# Phase 5.9.2 payroll settlement capability assessment

**Recommendation: Payroll release-scope decision required.** Existing approved-payroll and expected-date reporting can be assessed as obligation planning, subject to its verified scope. The application does not presently demonstrate genuine, persisted partial settlement reducing Finance or Cash Planning balances. Whether that missing capability blocks this release depends on the release owner's agreed scope. It has not been accepted here.

## Existing contract

- An approved run has immutable calculation revisions and payroll items with employee, compensation and attendance snapshots. Finance validates payable calculated PHP items and uses their approved net amounts as obligations. The existing scheduling test passed with approved snapshots preserved.
- `PayrollPaymentSchedule` is keyed by calculation ID and holds an expected date and version. Setting, rescheduling or clearing this date plans an obligation; it is not settlement evidence.
- A disbursement batch is unique per calculation. Preparing it copies approved net amounts into one disbursement item per payroll item, and repeats return the existing batch under an advisory lock. The attempt and payout relations are each unique per item.
- The local simulator has explicit `SUCCEEDED`, `FAILED` and `PENDING` outcomes and idempotency protections. Payroll reconciliation labels its confirmed amounts as simulated and returns `realPaid` as zero. A simulated success is not a real payout. Sandbox Xendit test configuration is explicitly restricted, while `livePayrollDisbursements.enabled` is false.
- Finance's `payrollSettlements` currently calls `summarizePayrollSettlements` with an empty evidence list. The arithmetic helper can subtract supplied verified evidence and de-duplicate references, but the application does not supply live verified settlement records or obligation links to it. Therefore Finance Payroll and Cash Planning currently continue to show approved obligations outstanding, independent of simulated results. No real settlement, partial or full, was represented as verified by this phase.
- A simulated failed outcome is shown as failed in reconciliation; because simulator outcomes are excluded from Finance settlement evidence, Finance does not reduce and then restore an actual balance. Retry/idempotency behavior for simulator operations is not evidence of real-transfer idempotency.

## Implications and evidence

Scheduling and the reported approved snapshot remain useful as planning information, provided the absence of real settlement evidence is understood. Forecast outflows can overstate the remaining obligation if payroll has been settled outside this application. A release which promises actual settlement tracking or genuine partial balance reduction needs a separately designed and authorized implementation; this phase does not add one. Any future design needs authoritative evidence, allocation to immutable payroll obligations, audited corrections, idempotency and concurrency controls, and independent report reconciliation.

The 5.9.1 fixture exercised pure arithmetic with synthetic evidence, and the Phase 5.9.2 existing payroll schedule test passed. Neither proves a persisted genuine partial-settlement workflow. No provider transfer was initiated.
