# Payroll financial integrity audit

Audit date: 2026-12-10. Conclusions are based on source at `e6007871` and the existing dirty working tree. No records or provider operations were exercised.

## Sources and amounts

| Measure | Source and calculation |
| --- | --- |
| Approved net | Current approved complete payroll revision's calculated PHP employee `netAmount`, stored as Decimal. |
| Verified paid | Sum of manually recorded verified settlements less valid matching reversals through Manila today. |
| Outstanding | `max(0, approved - verified paid)`. Invalid, duplicate, negative or excessive evidence causes an inconsistency. |
| Allocated | Stored batch-item amount, normally the available outstanding balance at preparation. Cancelled batch allocation is omitted from the active detail balance. |
| Available | `max(0, outstanding - active allocation)` unless evidence is inconsistent, when zero. |
| Proposed payout | Hard-coded `0.00`, reflecting unavailable production payout eligibility. |
| Blocked employees | Detail count is every positive batch item, including items with simulated/provider results. Item status derives from zero amount or the local attempt, not the Xendit status. |
| Simulated success, failure, pending | Allocated item amount selected by the one local attempt outcome. |
| Unresolved | `max(0, outstanding - simulated confirmed)` in reconciliation. |

Sources: `apps/api/src/features/billing/billing-payroll-settlements.ts`, `apps/api/src/features/payroll/payroll-disbursements.controller.ts`, and `apps/api/src/features/payroll/payroll-reconciliation.service.ts`. Monetary values use Prisma Decimal and stored payout and settlement amounts use `DECIMAL(14,2)`.

## Required cross-module answers

| Question | Result |
| --- | --- |
| Can an employee be counted as paid without provider confirmation? | Yes, a privileged user can record manual verified live-payment evidence without a Xendit confirmation. A simulator success can also make the simulation reconciliation row `MATCHED`, while `realPaid` remains separate. |
| Can a failed payout be counted as paid? | A local failed attempt is not included in simulated confirmed. Manual verified evidence is independent, and Xendit failure is not considered by the evaluator, so inconsistent independent evidence requires investigation. |
| Can retry duplicate payment? | Same Xendit request record reuses its idempotency key. One record per item prevents a second modeled request, but an uncertain provider outcome, independent manual payment or future change can still create an unverified double-payment risk. No real duplicate was demonstrated. |
| Can pending be completed? | A local pending attempt remains unresolved and cannot alone produce `MATCHED`. Xendit pending is ignored by reconciliation; independent simulation evidence could nevertheless cause a `MATCHED` result. |
| Can a batch reconcile with unresolved employees? | Overall `MATCHED` requires every evaluated employee row matched, subject to tax exceptions. `PARTIALLY_MATCHED` and `PENDING` explicitly permit unresolved rows. Provider-unresolved items are invisible to that decision. |
| Can an approved amount be allocated to multiple batches? | One batch per calculation and one item per payroll item are enforced. The application reuses a cancelled batch under constraints. Corruption or direct database writes are outside this source-only conclusion. |
| Can cancellation leave incorrect allocation? | The cancelled batch is excluded from active allocation, but cancellation can coexist with an existing provider payout. The outstanding amount can therefore appear available despite provider activity. |
| Can reversal make reconciliation inconsistent? | Manual verified settlement reversals alter verified balances. A provider `REVERSED` status does not automatically create a verified reversal or reconciliation exception. |
| Can a webhook update after cancellation? | Yes. Callback processing finds the payout by local reference and refreshes it without checking batch status. |
| Can the wrong historical revision be reconciled? | Normal reads require the current approved run revision and its approved event, with the batch keyed to that calculation. Historical revisions cannot be selected through this path. Direct data corruption and deployed migration state were not verified. |

The batch cancel and send paths serialize their local transaction with a batch advisory lock, but the outbound request occurs after commit. Cancellation may therefore occur after a local payout reservation and before or during provider processing. The provider result remains separate from verified settlements. These facts establish a reconciliation and allocation gap, while actual duplicate payments remain unverified.

## Security and evidence

The payroll router applies authentication and `guardAdminPages`, followed by payroll read/manage permissions. Superadmin's role includes payroll read and excludes payroll manage. Staff and client roles lack general payroll management in the role mapping. Approval decisions and exception finalization have separate independence checks. The payroll test webhook uses a configured callback token, and test payout execution requires development/test mode and a development-prefixed key. Secrets and full account details were not collected. No production employee destination storage was identified in the inspected payout path.

Existing coverage includes `apps/api/tests/features/payroll/pg035.test.ts`, `pg035-postgres.integration.ts`, `pg037.test.ts`, `pg037-unit.test.ts`, `reconciliation.test.ts`, Playwright PG-035/037 specs and `apps/api/tests/xendit-checkout.test.ts`. PG-035 has a mocked Xendit request, retry and callback test. Historical PG-035 and PG-037 reports describe passing subsets, some failed or blocked cases, and native tests in specific disposable environments. These records do not establish current deployed behavior or a successful Xendit test transaction. No tests were run during this audit because financial mutations and external calls were prohibited. Postman or Vitest configuration was not found in the inspected repository inventory; the identified API tests use `node:test` and browser tests use Playwright.
