# Billing & Finance Phase 5.8.2 functional and financial remediation

## Executive summary and checkpoint

Worked on `cj-recording`. The scoped Phase 5.8.1 checkpoint is `d59a8437`. It contains the two historical stale-write protections and their verification assets. Existing Phase 5.7 reports and unrelated changes were kept outside the checkpoint. This phase restores cross-key offline receipt protection, separates same-name Revenue buckets, corrects legacy submitted proof status and dialog focus, repairs the mobile regression fixture, and removes the duplicate UUID import.

The offline receipt migration was separately approved for disposable PostgreSQL testing. No migration was applied to local development, showcase, or production. This phase does not approve release.

## Historical integration matrix

| Control                                 | Finding on `cj-recording`                                                                                          | Phase 5.8.2 outcome                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| BF-H01 stale cancellation               | Present and verified after 5.8.1                                                                                   | Version contract and lock preserved. Native regression rerun                                                        |
| BF-H02 duplicate offline receipts       | Partially integrated at entry. Actor/key replay existed but the historical method/reference constraint was missing | Restored lookup and database constraint. Verified on disposable PostgreSQL                                          |
| BF-H03 Receivables default undercount   | Present and verified                                                                                               | All Due Dates headline and equivalent local balances preserved                                                      |
| BF-H04 stale expense deletion           | Present and verified after 5.8.1                                                                                   | Native stale, concurrent and rollback coverage retained. Vendor Bill fixture updated to supply its reviewed version |
| BF-M01 test-payment filtering           | Present and verified                                                                                               | Kept existing effective-status classification and verified payment tests                                            |
| Expense creation retry                  | Present and verified since `8b7936c0`                                                                              | Retained claim and replay mechanism. Reconciled project fixture                                                     |
| Main Overview client-ID grouping        | Present and verified                                                                                               | Reused the stable identity pattern in Revenue                                                                       |
| Project attribution                     | Present and verified                                                                                               | Same-name client projects and existing reconciliation fixtures retained separate attribution                        |
| Payroll scheduling                      | Present and verified                                                                                               | Existing approved snapshot, schedule and balance rules retained                                                     |
| Vendor Bill payment and reversal        | Present and verified                                                                                               | Existing one-expense, evidence and reversal rules retained                                                          |
| Expected collection dates               | Present and verified                                                                                               | Existing due-date fallback and mixed forecast fixture retained                                                      |
| Cash Planning financial integrity       | Present and verified                                                                                               | Mixed fixture and independent local totals reconciled                                                               |
| Historical invoice draft creation claim | Missing by source comparison, runtime behavior unverified for this branch                                          | Follow-up requiring its own verification and schema approval                                                        |

The earlier phase traced `a9e01401` and `f8eca6bf` to branch `320` and confirmed their absence from the current ancestry. Only relevant protections were ported. No historical migration was rewritten.

## Offline receipt protection

Before remediation, two fresh PostgreSQL 16.16 lanes each reproduced different-key, cross-invoice/cross-Admin and concurrent duplicates. Six rows and six audit events recorded 49.64 from fixture requests that should have resulted in three rows. Exact actor/key replay returned 200 and a modified payload with the same key returned 409. This demonstrated that the existing request-idempotency constraint alone was insufficient. [Before evidence](../qa/billing-phase-5-8-2/receipt-before.txt)

The approved new migration `20261207040000_restore_unique_offline_receipt` restores the historical partial unique index on the recorded method label (including the unspecified namespace) and trimmed nonblank reference. It does not update or delete prior records. Duplicate historical data blocks index creation. The service reuses the previous lookup and the existing locked invoice transaction and duplicate-safe insert. Optional existing blank references remain valid. The existing checkout and receivable checks stay in place.

An exact replay of the receipt for the same invoice, method, amount, date and note returns the existing record even if a new request key is supplied. Conflicting receipt reuse returns 409, including across invoices and Admins. The same reference under a different method remains valid. PostgreSQL is the final arbiter for concurrent writers. The migration fixture verifies compatible populated rows, rejects a dirty-data upgrade without changing historical rows, and injects an audit failure to verify rollback of financial values and persisted events. [Native evidence](../qa/billing-phase-5-8-2/postgres.txt)

## Revenue client identity

Revenue groups by the stable client ID, matching Main Overview and the historical branch. Shared chart accumulation remains in use. When labels collide, only the chart and Revenue filter labels add the existing authorized client email. Table and CSV continue to show the established names, and Records filtering still uses client IDs.

A two-client fixture with the same name independently reconciled 100.10 and 200.20, 300.30 issued overall, two distinct project attributions, and separate client chart buckets. The Records filter and CSV included only the requested client invoice. Project CSV retained both projects. A separate browser fixture checked both distinct chart labels and the selected client’s filtered results. Financial calculation, data scope, and export semantics were retained.

## Legacy proof and browser status

Client Billing Logs previously classified every non-VERIFIED payment as due. The persisted `SUBMITTED` state now displays **Awaiting verification** in Payment history with the existing View proof action. `PENDING` remains due and `VERIFIED` retains genuine, simulated and refund labels. The shared focus-restoration hook returns focus to the invoking control after dismissal.

Manual proof submission and manual verification/rejection for commencement payments are retired on this branch. The API returns 410 with the existing Xendit checkout instruction. The workflow regression verifies those 410 responses. Persisted legacy SUBMITTED, PENDING and VERIFIED states were projected through the real client API; browser fixtures exercised proof, download recovery and focus. Supported checkout, partial settlement, refunds and simulated classification were exercised by fixture-backed API suites. No legacy workflow was re-enabled and display changes do not allocate or verify any payment.

## Verification and local reconciliation

Chromium and Edge each ran six passed cases, covering proof focus and recovery, same-name Revenue charts and filtering, mobile Revenue navigation, and offline payment conflict and recovery. Both financial contexts remained under their existing permissions. API fixtures covered client ownership, Admin/Superadmin/Staff/Client report boundaries, legitimate payment settlement and stale or unauthorized mutations. End-to-end protected-file authorization remains deferred.

The API compiler duplicate `randomUUID` declaration was removed without changing UUID generation. The package-manager wrapper could not fetch and verify its pinned pnpm version, so the standard API typecheck's Prisma generation and TypeScript commands ran directly from the repository-installed binaries. Both passed without overrides. Web TypeScript and targeted ESLint and Prettier passed. [API typecheck](../qa/billing-phase-5-8-2/api-typecheck.txt) · [Browser evidence](../qa/billing-phase-5-8-2/browser.txt)

The final embedded API run passed 47 tests. Six final native cases passed, including two receipt runs, stale writes, the mixed Cash Planning fixture, Vendor Bills and Payroll. The receipt runs persisted three approved records and three audit events, recognizing 24.81 or 24.82 depending on the winning concurrent payment, with 175.19 or 175.18 outstanding against 200.00 issued. A first mixed-forecast rerun surfaced repeated fixture references on separate actual payments. Assigning a new receipt to each distinct fixture payment preserved the forecast assertions and the genuine duplicate rule. [Embedded API](../qa/billing-phase-5-8-2/api.txt) · [Native PostgreSQL](../qa/billing-phase-5-8-2/postgres.txt)

The local read-only snapshot matches Phase 5.7: 39 invoices, 25 invoice payments, 22 expense records, one Vendor Bill and six payroll runs. Issued invoices were 1,391,500.00, linked collections 723,000.00, receivables 668,500.00, and recorded expenses 83,695.00. Net Collections remains 639,305.00 for the equivalent dataset. Expected 30-day dated inflows were 88,000.00 with zero dated Vendor Bill or payroll outflows, giving 88,000.00 net movement. Local history still has 136 applied migrations. The read-only preflight found zero normalized receipt collisions in that snapshot. [Local snapshot](../qa/billing-phase-5-8-2/local-read-only.json)

## Reuse and changed files

- Billing writes, dashboard aggregation, and the single approved index migration.
- Client Billing Logs, using its existing payment status badges, proof viewer and dialog focus hook.
- Regression fixtures for native receipt uniqueness, existing API consumers and lifecycle projections, same-name Revenue, mobile drawer navigation, and receipt conflict recovery.
- This report and append-only Phase 5.7 register and matrix updates. No new application components or framework.

## Remaining work

- **Phase 5.8.3:** seven migration checksum discrepancies, Prisma schema drift, deployment readiness and historical database compatibility beyond the index fixture. The local database still needs a separately approved deployment decision.
- **Phase 5.8.4:** end-to-end protected-file authorization and remaining fixture coverage, Firefox and WebKit. The standard TypeScript blocker is fixed. The previously blocked real-backed browser case was intentionally left to this phase.
- Verify the historical invoice draft submission claim separately before proposing a restoration. No schema or behavior changes for it were made.

Phase 5.8.2 changes remain uncommitted. Stop at review before 5.8.3.
