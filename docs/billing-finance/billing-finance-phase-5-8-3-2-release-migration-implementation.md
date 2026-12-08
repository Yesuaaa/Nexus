# Billing & Finance Phase 5.8.3.2 release migration implementation

**Verdict: Historical invoice compatibility remediation required.** The guarded receipt index migration is implemented and verified on disposable PostgreSQL. The database upgrade preserves legacy invoice claims, while the current application creates duplicate drafts when replaying them. Persistent deployment has not been authorized.

## Deployment history evidence before confirmation

| Target or source           | Read-only finding                                                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local `nexus_dev`          | No ledger entry for `20261207040000_restore_unique_offline_receipt`, no matching index, and zero duplicate groups. The Phase 5.8.3.1 baseline matched.                        |
| Local PostgreSQL instance  | Only `nexus_dev` was an application database. The `postgres` maintenance database had no public Prisma ledger.                                                                |
| Published source           | Remote `main` at `eb8128e6` and `cj-recording` at `68b42f49` had no path history for the migration and did not contain checkpoint `7ef1c215`. No remote tags were advertised. |
| Production                 | The release workflow restricts production migration to `main`. Run history and an authoritative production ledger snapshot were unavailable.                                  |
| Other persistent targets   | Authoritative ledger exports and deployment logs were unavailable. Release-owner confirmation addressed this evidence gap before implementation.                              |
| Prior disposable databases | Earlier applications used isolated PostgreSQL databases.                                                                                                                      |

Before implementation the migration retained its original SHA-256 `ebd7e930df6b19331b8ed61e517592b9edd79d33e67e8e5f57c29309d497597b` in the working tree. [Local read-only comparison](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3-2/local-read-only.json) · [Production workflow](../../.github/workflows/release.yml)

## Historical invoice replay and existing evidence

Static comparison confirms that historical branch `320` validates a UUID, hashes the normalized draft and replacement ID, claims the actor/key pair in the invoice transaction, and returns the linked invoice on exact replay. The current invoice creation path uses the normal transactional draft creation and invoice-number uniqueness without consulting historical claims. Unique invoice numbers do not ensure a replay returns the same invoice. The runtime replay results below confirm the cutover block. Retain the legacy claims, foreign key and audit evidence. Before cutover, approve a compatibility path that reuses the historical fingerprint and claim contract and verify invoice IDs, event counts and totals in disposable PostgreSQL.

Phase 5.8.3.1 retains the already completed clean, current-lineage, historical, incompatible index, invalid index, duplicate receipt and lock-timeout matrix, populated preservation results, financial regressions and API build evidence. These tested the prototype. Release-branch revalidation, browser smoke and historical invoice replay execution remain pending. At that stage the candidate had not been incorporated into the release migration. [Prototype and verification](billing-finance-phase-5-8-3-1-historical-migration-reconciliation.md)

## Checksum and Prisma dispositions

MI-01 through MI-07 each remain unmatched. Preserve the original ledger and seek exact deployment artifacts or a named release-owner provenance exception. Installed catalog equivalence is evidence of current schema behavior, while historical SQL bytes and data effects remain unverified. See the discrepancy register for the exact identifiers, applied checksums, recovery attempts and object-level risks.

For the eleven schema differences, propose Prisma-only alignment for SD-01 and SD-09 after owner confirmation of existing FK actions, SD-03, SD-04 and SD-07 for the physical insert defaults, and SD-08 and SD-10 for existing constraint names. SD-02 and SD-05 can be documented as equivalent cast representations or aligned in Prisma metadata. Keep the reference trigger and default in SD-06. Preserve the unique join key in SD-11, with a separately approved forward migration only if a consumer requires primary-key metadata. No Prisma schema or persistent database changes were made. [Discrepancy register](billing-finance-migration-discrepancy-register.md)

## Release-owner decision and recovery

1. Supply or confirm an authoritative list of persistent targets and their deployed release paths. Confirm that the migration has never run on any of them, including manual and image deployments. For each target, provide a read-only ledger check for this exact migration name that accounts for successful, failed and rolled-back attempts, and any related deployment log or artifact.
2. If confirmed never applied, incorporate the tested single-statement guard in the pending file and rerun the release-branch verification from actual files. Local deployment approval remains separate.
3. If applied anywhere, preserve the original migration bytes. For targets where it already succeeded, assess a forward-only verification or correction. For branch `320` targets still blocked by the original CREATE, plan a separately approved lineage-specific bridge. A migration scheduled after the failing CREATE cannot fix that upgrade path by itself. Keep historical app cutover gated on the invoice replay decision.
4. Before approving a deployment, confirm a tested backup or point-in-time recovery point, eligibility and target lineage, duplicate scan, index signature, maintenance window and lock budget. Verify the ledger and catalog after deployment, then reconcile collections, expenses, receivables, invoices, cash projections, and audit counts. On failure, preserve diagnostics and confirm what committed before authorizing recovery. Review database compatibility before rolling the application back.

The initial inspection reused the existing guarded snapshot and release workflow. Phase 5.8.4 remains paused.

## Release-owner confirmation and implementation

The release owner confirmed that `20261207040000_restore_unique_offline_receipt` has never been applied in any persistent environment, including manual and image deployments. The earlier incomplete evidence remains above as the record before confirmation.

The guarded SQL is now incorporated into the actual pending migration on `cj-recording`. It preserves a catalog-equivalent, valid historical index, creates the index if absent, and rejects a same-name incompatible or invalid index, normalized duplicate groups, and lock timeouts. It uses one atomic statement with a five-second lock timeout. The existing native PostgreSQL regression exposed scope leakage when the prototype ran inside a caller's explicit transaction. The release version restores the original search path and lock timeout on both successful paths. The regression now verifies both paths and asserts the precise duplicate diagnostic while retaining the row preservation assertions. No application runtime behavior or historical migration file was changed. [Release SQL](../../apps/api/prisma/migrations/20261207040000_restore_unique_offline_receipt/migration.sql) · [Native regression source](../../apps/api/tests/features/billing/offline-receipt-protection.postgres.test.ts) · [Initial regression evidence](../qa/billing-phase-5-8-3-2/financial-regression-first-attempt.txt)

## Historical invoice replay result

**Historical invoice compatibility remediation required.** The actual branch `320` application created two original invoice drafts under two request keys. Discarding the first response and replaying returned HTTP 200 with the original invoice. Changed payload under that key returned 409. The pair of concurrent same-key creations returned one 201 and one 200 with the same invoice ID. One original invoice was then issued. The database held two linked claims, two creation events, one issuance event and ₱100.00 issued.

After the release migration, the historical invoices, claim rows and audit events were identical before resubmission. The current application returned HTTP 201 for the exact historical replay, HTTP 201 for the changed payload and two HTTP 201 responses for concurrent retries. Four extra drafts and four extra creation audit events appeared. Aggregate face value across draft and issued invoices rose from ₱200.00 to ₱601.00. Issued revenue stayed ₱100.00 because the duplicate drafts were never issued. Original invoice numbers, claim fingerprints and audit rows survived. This reproduces an application compatibility defect, and branch `320` application cutover remains blocked. No historical records were changed outside the disposable test. [Historical application replay](../qa/billing-phase-5-8-3-2/replay-final-before.txt) · [Current application replay](../qa/billing-phase-5-8-3-2/replay-final-after.txt)

The proposed follow-up is to recognize legacy invoice claims using the original normalized fingerprint and actor/key identity, return the linked invoice on exact replay, reject a changed payload under the same key, and serialize new claims with invoice creation and its audit event. Verify the design separately on current and historical lineages before authorizing branch `320` cutover. Do not merge or delete financial records to compensate for replay. Deployment to local `nexus_dev` requires separate approval even after disposable verification.

## Release-file verification and financial preservation

The runner read the actual release migration files on `cj-recording`. The current and historical upgraded ledgers recorded the final file's SHA-256. The clean deployment applied 137 migrations. The populated current lineage advanced from 136 to 137 and preserved all 15 table digests. The historical clone advanced from 127 to 139, preserving the valid index's object ID and the legacy claim. The deliberate schema additions explain whole-row digest differences for User and InvoicePayment, and the legacy stable financial projections matched. No branch `320` source was edited. [Release checksums](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3-2/release-checksums.json) · [Clean deploy](../qa/billing-phase-5-8-3-2/deploy-clean.txt) · [Current upgrade](../qa/billing-phase-5-8-3-2/deploy-pop.txt) · [Historical clone upgrade](../qa/billing-phase-5-8-3-2/deploy-history.txt)

The current-lineage fixture reconciled to ₱100.00 issued, ₱20.00 collected, ₱80.00 outstanding, ₱10.01 recorded expenses and ₱9.99 Net Collections. Cash Planning showed ₱80.00 inflows, ₱80.00 payroll and vendor outflows, and zero projected net movement. The migration preserved these values. Native inserts confirmed the expected uniqueness violation on the two populated upgrade paths. [Before](../qa/billing-phase-5-8-3-2/fixture-seed.txt) · [After](../qa/billing-phase-5-8-3-2/fixture-read.txt) · [Digest and catalog evidence](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3-2/verification.json)

An incompatible or invalid index and duplicate receipt records were rejected without changing payment rows. A deliberately held lock produced PostgreSQL 55P03. A repeat deploy reported Prisma P3009 and stopped. The recovery check does not clear the ledger. Before recovery, preserve the failed row, verify that the atomic SQL did not leave a partial index change, clear the lock condition, and obtain approval for the supported Prisma recovery procedure. [Wrong index](../qa/billing-phase-5-8-3-2/deploy-wrong.txt) · [Invalid index](../qa/billing-phase-5-8-3-2/deploy-invalid.txt) · [Duplicates](../qa/billing-phase-5-8-3-2/deploy-duplicate.txt) · [Lock timeout](../qa/billing-phase-5-8-3-2/deploy-interrupt.txt) · [Retry block](../qa/billing-phase-5-8-3-2/deploy-interrupt-retry.txt)

Prisma comparison retained the 11 classified differences on both clean and current-lineage databases. The historical clone additionally retained its legacy invoice-claim schema, including its invoice foreign key and unique index. Preserve that schema until the historical replay compatibility plan is reviewed. [Clean diff](../qa/billing-phase-5-8-3-2/diff-clean.txt) · [Populated diff](../qa/billing-phase-5-8-3-2/diff-pop.txt) · [Historical diff](../qa/billing-phase-5-8-3-2/diff-history.txt)

The final read-only `nexus_dev` snapshot matched the baseline ledger, catalogs and financial rows. There is still no entry for the restored migration, no matching index, and no duplicate receipt groups. No persistent deployment or live payment was performed. [Local preservation](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3-2/local-read-only-final.json)

## Regression and build results

All 22 targeted API and native/embedded financial tests passed. They cover offline payment replay and concurrent duplicates, stale cancellation and deletion, invoice lifecycle and rounding, idempotent expense creation, Vendor Bill settlement and reversal, payroll and collection schedules, receivables, same-name client grouping, project financial performance and Cash Planning. The three migrated lanes also have separate payment and expense replay API evidence. These checks cover the guard and current payment and expense behavior. Historical invoice creation compatibility remains the explicit failure documented above. [Financial tests](../qa/billing-phase-5-8-3-2/financial-regression.txt) · [Clean API](../qa/billing-phase-5-8-3-2/api-smoke-clean.txt) · [Current API](../qa/billing-phase-5-8-3-2/api-smoke-pop.txt) · [Historical API](../qa/billing-phase-5-8-3-2/api-smoke-history.txt)

Prisma validation, client generation, API typechecking and the API build passed. The frontend production build passed with Webpack. Four production browser smoke tests passed in Chromium and four in Edge using the existing mocked routes. The cold development browser runs timed out on the light Revenue overview case before the production retry passed. The redundant Turbopack attempt was stopped after the Webpack build passed. [API checks](../qa/billing-phase-5-8-3-2/quality.txt) · [Frontend build](../qa/billing-phase-5-8-3-2/web-build-webpack.txt) · [Chromium](../qa/billing-phase-5-8-3-2/browser-prod-chromium.txt) · [Edge](../qa/billing-phase-5-8-3-2/browser-prod-msedge.txt)

The modified implementation files are the pending migration and its existing PostgreSQL regression. This report, the prior discrepancy and test registers, and the QA logs are uncommitted. The work reused the existing Prisma deploy lane, historical archive and test-only fixtures, 15-table digests, application API harness, financial tests and browser fixtures. A replay probe was needed to exercise the same historical request against both application versions and compare financial data and audit events. No separate framework was introduced.

For a future approved `nexus_dev` deployment, verify the current-lineage preflight, restore point and maintenance window, apply the guarded database migration before relying on its constraint, and reconcile ledger, index, payment and report totals afterward. This local decision does not lift the separate historical application-cutover block. Phase 5.8.4 remains paused.

## Approved local deployment on December 8, 2026

After separate approval, Prisma applied `20261207040000_restore_unique_offline_receipt` as the sole pending migration on loopback `nexus_dev`. A local backup was created and its archive listing checked before deployment. The installed unique index is valid and matches the disposable release catalog definition. There were no duplicate receipt groups. All 15 tracked table digests and report totals matched immediately before and after deployment. Prisma reports no pending migrations. [Local deployment evidence](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3-2/local-deployment.json)

## Historical invoice replay follow-up

Phase 5.8.3.4 restores the historical invoice claim contract through a separate forward-only migration and a corresponding application change. Review its migration ordering, regression and recovery evidence before approving either deployment or historical application cutover. The local receipt-index migration is independent and remains applied without changes.

[Phase 5.8.3.4 remediation and recovery plan](billing-finance-phase-5-8-3-4-historical-invoice-replay-remediation.md)

## Phase 5.8.4 readiness follow-up

Protected-file security verification remains incomplete. Do not use Phase 5.8.4 as final security sign-off. The local invoice-claim migration remains pending and requires a separate deployment decision.

[Phase 5.8.4 outstanding coverage](billing-finance-phase-5-8-4-security-and-outstanding-coverage.md)
