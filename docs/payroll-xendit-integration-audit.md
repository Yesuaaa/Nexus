# Payroll Xendit integration audit

Audit date: 2026-12-10. This report describes source behavior. Provider configuration, credentials, deployment and successful external requests were not verified.

## Current integrations

```mermaid
flowchart LR
  Client[Client invoice or booking] --> Checkout[Hosted payment session]
  Checkout --> Payment[Retrieve captured payment and refunds]
  Payment --> Billing[Billing records]
  Admin[Payroll administrator] --> Adapter[Payroll test payout adapter]
  Adapter --> Payout[Xendit Payouts v3]
  Payout --> Callback[Payroll test callback and provider GET]
  Callback --> Record[PayrollXenditPayout]
  Record -. not consumed .-> Reconciliation[Payroll reconciliation]
```

| Implementation                                                  | Product and API                                                                                         | Caller and behavior                                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/features/request-workflow/xendit-client.ts`       | POST `/sessions`, GET `/sessions/{id}`, GET `/v3/payments/{id}`, GET `/v3/refunds/{id}` and refund list | Shared HTTPS client for incoming workflow and invoice checkout. Hosted session uses `PAYMENT_LINK`, automatic capture and cards. |
| `apps/api/src/features/billing/invoice-xendit.ts`               | Checkout session, payment and refund retrieval                                                          | Client invoice collection. Matches provider session, currency, amount and capture, then records billing evidence.                |
| `apps/api/src/features/request-workflow/workflow.xendit.ts`     | Same incoming products                                                                                  | Commencement payment checkout and confirmation.                                                                                  |
| `apps/api/src/features/payroll/payroll-xendit-payout.ts`        | POST `/v3/payouts`, GET `/v3/payouts/{id}`, API version `2025-09-01`                                    | Payroll test payouts to a single configured synthetic GCash wallet.                                                              |
| `apps/api/src/features/request-workflow/workflow.controller.ts` | POST `/api/webhooks/xendit` and `/api/webhooks/xendit/payroll-test`                                     | Separate handlers under one router for incoming checkout events and payroll test events.                                         |

No separate Xendit invoice-creation API was identified in the inspected implementation. Billing invoices are application records collected through hosted checkout. No Xendit live payroll payout route was identified.

## Request, security and persistence

`payrollXenditConfig` requires `NODE_ENV` development or test, `PAYROLL_XENDIT_TEST_ENABLED=true`, `XENDIT_TEST_SECRET_KEY` with the development prefix, `XENDIT_TEST_WEBHOOK_TOKEN` and a syntactically valid `PAYROLL_XENDIT_TEST_WALLET`. The live-provider descriptor is disabled. Checkout has separate test and live flags, secret keys, callback tokens and origin settings. Example values are blank or disabled. Compose development supplies checkout variables but does not explicitly pass the payroll test flag or wallet. Actual injected environment values and deployed network controls were not inspected.

The shared client uses HTTP Basic secret-key authentication, a fixed HTTPS base URL, no redirects and a six-second timeout. Errors are mapped to a generic 502 checkout-unavailable message, including payroll errors. The payroll POST supplies a stable local UUID as `idempotency-key`, a reference derived from it, PHP minor units, synthetic recipient details, salary purpose and a configured GCash destination. It validates provider ID, reference, destination currency, amount, status and update timestamp before persisting the ID, status and timestamp. It stores a keyed hash of wallet and amount to prevent a retry with changed request data. A timeout remains an uncertain outcome and the same key is reused on retry.

The payout callback checks `x-callback-token` with a constant-time comparison, validates the event envelope and reference, and retrieves current provider state. Updates accept only a newer provider timestamp. No durable callback inbox, event ID, response payload, failure code or callback retry worker was found. Provider fetch failure propagates an error; delivery retries depend on the provider. Unknown local payout references are acknowledged without a stored event. Existing status may update after batch cancellation.

Employee payout destinations are not managed by this adapter. The simulator stores only synthetic type and four generated digits. Employee bank account ownership, encryption, tokenization and destination access policy cannot be established from this model. Billing payment methods are labels, not employee payout accounts.

## Capability assessment

| Capability                                                    | Assessment                                                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Create and retrieve test payout                               | Implemented, external operation unverified                                                 |
| Persist provider ID and current status                        | Implemented, mock test exists                                                              |
| Handle provider pending, success, failure and reversal status | Status strings accepted; reconciliation and settlement effects missing                     |
| Safe replay of uncertain request                              | Implemented with same request ID and hash; provider-side behavior unverified in this audit |
| New attempt after confirmed failure                           | Missing from one-record-per-item model                                                     |
| Live payroll transfer                                         | Disabled and unavailable                                                                   |
| Provider-confirmed payroll settlement                         | Missing automated integration                                                              |

Xendit documents minor-unit amounts, idempotent retries and reversal events. Actual channel requirements and enabled products require dashboard and provider validation. [Create payout](https://docs.xendit.co/apidocs/create-payout-v3), [Payout webhooks](https://docs.xendit.co/apidocs/payout-v3-webhook), [Payout integration](https://docs.xendit.co/docs/integration-payouts).
