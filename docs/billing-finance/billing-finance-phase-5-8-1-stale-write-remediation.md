# Billing & Finance Phase 5.8.1 stale-write remediation

## Verdict and baseline

Restored BF-H01 and BF-H04 on `cj-recording` at `68b42f49`, the branch the user approved for Phase 5.7. The uncommitted audit reports, regression tests, and evidence were present at entry and retained. No branch was switched, merged, or cherry-picked. No production application outside the two stale-write workflows was changed. Existing local and production financial records and migration history were untouched.

The original Phase 5.7 fixture used two Admins. Both stale requests returned 200, cancelled the newly issued 100.00 invoice, deleted the newly edited 30.01 expense and its receipt, and wrote two audit events. [Original failing fixture output](../qa/billing-phase-5-7/stale-financial-mutations.log)

## Historical comparison and root cause

The shared Git ancestor is `7b103c96`. Commit `a9e01401` added both versioned destructive operations on branch `320-complete-billing-finance-functionality-across-all-pages`. The subsequent `f8eca6bf` merge kept those changes on that branch. Neither commit appears in `cj-recording` ancestry. The reviewed later `056a5cd4` integration did not carry the two checks. The evidence establishes branch omission. It does not establish a revert or a conflict resolution deleting these fixes on the audited branch.

| Historical control                         | Finding on the audited branch                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BF-H01 stale invoice cancellation          | Omitted. The controller did not pass a version and cancellation accepted the latest state while acting on stale intent. Restored in this phase.                                                                                                                                                                                                                                              |
| BF-H04 stale expense deletion              | Omitted. The existing row lock ensured atomic deletion of the currently stored expense but had no reviewed-version comparison. Restored in this phase.                                                                                                                                                                                                                                       |
| BF-H02 duplicate offline receipts          | Partial. The actor-scoped request-key replay and concurrent payment checks remain. The historical normalized offline-receipt index migration `20261204120000_unique_offline_receipt` and method/reference cross-key check are absent. Phase 5.7's replay coverage did not establish cross-key receipt deduplication. Validate the historical path separately before restoring its migration. |
| BF-H03 Receivables default undercounting   | All Due Dates headline behavior is present through the split Overview. The current Records route can filter its own due-date range. Phase 5.7 reconciled the full headline.                                                                                                                                                                                                                  |
| BF-M01 Verified versus test payment filter | The current `listCollections` status filter and sandbox flag distinguish production Verified, Test and Pending. Legacy sandbox classification remains in the shared payment utility.                                                                                                                                                                                                         |
| Expense creation idempotency               | Reintroduced separately in `8b7936c0`. The receipt claim and exact replay were verified during Phase 5.7. No scope change in this phase.                                                                                                                                                                                                                                                     |
| Main Overview client-ID grouping           | Present in `balancesByClient`. Separate Revenue by Client code still merges by display name.                                                                                                                                                                                                                                                                                                 |
| Additional historical invoice draft replay | The `20261204140000_invoice_creation_idempotency` migration and matching claim path from `a9e01401` are absent. This is a historical omission identified by source comparison. Its current runtime effects were not revalidated.                                                                                                                                                             |

The historical commit also contains unrelated report refactors and receipts/invoice replay changes. Restoring those wholesale would alter newer Billing workflows and migrations.

## Restored contract and reuse

Both routes now require the exact non-negative integer version of the reviewed record in a JSON body. Missing and invalid versions return HTTP 400. Mismatches return HTTP 409 while the invoice or expense is locked. Version checks run before financial writes, evidence deletion, or audit writes. Current-version operations retain existing permissions and lifecycle rules, including checkout, payment, and linked Vendor Bill safeguards.

Invoice confirmation submits the reviewed version and refreshes the same inspector on conflict. The refreshed record remains open for review before a new explicit confirmation. Expense confirmation submits the selected row version. On conflict the dialog closes, the list reloads and the existing alert displays the server error. Atlas cancellation and deletion also forward the reviewed version and check the record during confirmation. No destructive action is retried automatically.

Reused the historical version contract, `withInvoice`, expense `lockRows` transaction, version fields and existing confirmation dialogs, error handling and refresh hooks. No schema, migration, or new application abstraction was needed.

## Native PostgreSQL, concurrency and rollback

Two fresh, independent PostgreSQL 16.16 runs of the restored regression passed. Two authorized Admin accounts issued/edited and retried stale operations. Both stale endpoints returned 409 repeatedly, with the invoice still ISSUED, the edited expense still 30.01, the PDF bytes intact, and zero rejected-operation audit events. Missing, negative, fractional, string and null versions returned 400. Superadmin, Staff and Client attempts returned 403.

An audit-write failure injected only in each disposable database returned HTTP 500 for valid cancellation/deletion. Financial mutations rolled back and the expense receipt was preserved. Two concurrent current-version cancellation attempts returned 200/409. Two concurrent deletions returned 200/404, since the winning delete removed the expense. The final database contained one cancellation event and one deletion event for accepted operations. The adjacent native Billing financial-race suite also passed. [Native evidence](../qa/billing-phase-5-8-1/native-postgres.txt)

## Browser verification

Chromium and Edge each passed the light desktop and dark mobile cases. Separate browser contexts represented Admin A and Admin B. Shared fixture-backed API routes provided record versions and asserted the submitted JSON. Both dialogs handled a simulated stale 409, showed the conflict, refreshed current details, and allowed an explicit fresh confirmation. Browser mocks verify UI behavior. The separate native tests verify actual server enforcement and database outcomes. Firefox and WebKit remain unexecuted. [Browser evidence](../qa/billing-phase-5-8-1/browser.txt) · [Chromium light invoice conflict](../qa/billing-phase-5-8-1/screenshots/chromium-light-invoice-stale-conflict.png) · [Edge dark expense conflict](../qa/billing-phase-5-8-1/screenshots/msedge-dark-expense-stale-conflict.png)

## Financial reconciliation and authorization

The synthetic scope contained one issued 100.00 invoice and one updated 30.01 expense. Before and after rejected requests, independent expected amounts matched the API.

| Financial metric        | Expected and observed |
| ----------------------- | --------------------: |
| Issued revenue          |                100.00 |
| Actual collections      |                  0.00 |
| Outstanding receivables |                100.00 |
| Recorded expenses       |                 30.01 |
| Net Collections         |                -30.01 |

Receivables, Project Financial Performance and Cash Planning responses also matched their pre-rejection snapshots. The expense receipt and audit invariants held on both runs. This phase exercised authorized Admin management and denied Superadmin, Staff and Client mutations without changing permissions.

The final embedded API regression run passed 52 tests, including Billing writes and reads, the project financial fixture and archived replay evidence, simulated Xendit checkout, and the Atlas cancellation/deletion callers. It used an isolated transpile-only copy because the standard API TypeScript gate still fails on the previously documented duplicate import. Web TypeScript and targeted ESLint passed. [Embedded test evidence](../qa/billing-phase-5-8-1/embedded-api.txt)

## Modified files

- Billing controller, invoice write and expense services. Atlas tool adapters for the same cancellation and deletion routes.
- Invoice inspector and expense Records page, using their existing dialogs and refresh behavior.
- Restored stale-write regression, adjacent Billing and Atlas caller fixtures, plus an isolated two-context browser regression.
- This report, new verification evidence and append-only notes in the Phase 5.7 defect register and matrix.

## Remaining findings and recommended sequence

BF57-H01 migration checksums and schema parity and BF57-H02 ordinary API compiler/fixture startup remain open. The duplicate randomUUID import is outside this phase. BF57-M01 Revenue same-name grouping, BF57-M02 submitted proof labeling and BF57-M03 mobile harness drawer prerequisite remain open. End-to-end file authorization and Firefox/WebKit coverage are outstanding, and the newly identified historical omissions above need their own verification.

After approval, restore the normal test gate, verify the missing normalized offline receipt and invoice draft replay paths, then reconcile migration history and address the remaining product regressions. Run the final regression and authorization checks on the same reviewed branch. No commit or next-phase changes were made here.
