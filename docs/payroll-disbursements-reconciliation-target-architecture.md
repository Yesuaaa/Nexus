# Payroll disbursements and reconciliation target architecture

Audit date: 2026-12-10. This is a proposed direction, subject to product decisions, provider verification and implementation review.

```mermaid
flowchart LR
  A[Immutable approved payroll revision] --> O[Employee obligation and verified balance]
  D[Protected verified destination] --> P[Authorized payout preparation]
  O --> P
  P --> L[(Payout instruction and attempt history)]
  L --> X[Existing Xendit client and payout adapter]
  X --> V[Xendit test or live environment]
  V --> W[Existing authenticated webhook router]
  W --> I[Durable provider observation and idempotent processing]
  V --> Q[Status retrieval and recovery]
  Q --> I
  I --> L
  L --> R[Reconciliation evaluator]
  O --> R
  I --> R
  R --> E[Existing exception and decision workflow]
  R --> S[Verified settlements and reversals]
  S --> O
```

## Phased sequence

1. Agree financial semantics for obligations, allocation, provider confirmation, cancellations, retries, reversals and manual evidence. Resolve PAY-01, PAY-02 and PAY-05 before treating provider results as paid.
2. Extend existing payout records to represent instruction and attempt histories, uncertain outcomes, provider observations and stable request identity. Establish transaction and lock ordering, webhook idempotency and recovery. Use disposable fixtures and mocked provider responses for fault and concurrency testing.
3. Design destination enrollment, validation, access control, encryption or tokenization, masking, changes and independent review. Confirm requirements for each Xendit channel. Keep synthetic destinations in test mode.
4. Extend the existing test adapter, webhook router, reconciliation evaluator and exception decisions. Validate exact amount and currency, provider ID, status, timestamp, duplicate callbacks, reversals and uncertain responses. Run authorized test-mode provider acceptance separately when permitted.
5. Before a live release, establish deployment and secret isolation, least-privilege credentials, operator roles, independent approvals, monitoring, incident recovery, provider account setup and controlled reconciliation. Obtain explicit authorization for actual payouts.

## Reuse decisions

| Existing implementation                                                                                                                      | Proposed use and boundary                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approvedRevision` and approved snapshot guards                                                                                              | Preserve revision and immutable obligation identity.                                                                                                                               |
| `verifiedObligationBalance` and `PayrollVerifiedSettlement`                                                                                  | Extend for attributable verified provider evidence and reversals after defining manual/provider coexistence and duplicate-reference rules.                                         |
| `payroll-xendit-payout.ts` and `xendit-client.ts`                                                                                            | Extend existing adapter, authentication, timeout, status validation and stable idempotency. Add payout-specific errors rather than copying checkout messages.                      |
| Existing Xendit webhook router and token verification                                                                                        | Extend for durable payout observations and safe reprocessing. Avoid a parallel ingress system.                                                                                     |
| `evaluateReconciliation`, observation and decision functions                                                                                 | Extend existing reconciliation and exception lifecycle; retain evidence versioning and independent finalization.                                                                   |
| `writeWorkforceManagementChange` and `createManagementOperation`                                                                             | Continue transactional audit attribution, with sensitive payloads excluded.                                                                                                        |
| `apiRequest`, `useAsyncResource`, `useTableSearchQuery`, `SidePanel`, `DetailList`, `Pill`, `FilterSelect`, responsive tables and pagination | Reuse for interface changes and status presentation.                                                                                                                               |
| Billing payment methods and invoice reconciliation                                                                                           | Reuse established verification patterns where appropriate. Billing payment methods are labels and incoming collection records, so they do not supply employee payout destinations. |
| `workflow.notifications.ts`                                                                                                                  | Inspect its recipient and authorization model before extending notification delivery for payroll events. No payroll-specific notification reuse has been proven.                   |

The proposed instruction/attempt and provider-observation concepts require persistence that the current one-payout-per-item and latest-status-only models cannot express. Extend those existing models and services first; a new provider abstraction, repository, webhook system or shared UI component is not required by the evidence reviewed.

## Verification and unknowns

Use existing Node API/unit and Playwright suites, PG-035/037 fixtures, database concurrency tests and mocked Xendit fetch patterns. Add targeted cases for provider success, pending, failed, reversal, duplicate/out-of-order callbacks, cancellation races, response loss, manual/provider evidence overlap and multi-attempt identity. Verify server-side role and page grants, destination redaction and independent approval with synthetic identities.

Unknowns include active deployment environment and migrations, actual Xendit account products and callback registration, current credential permissions, provider retry timing, production database permissions, existing external payout history, destination ownership policy, authorized channels and operational acceptance criteria. Source inspection and historical test reports cannot establish these. Provider test calls and live transfers require separate authorization.
