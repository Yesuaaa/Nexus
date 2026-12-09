# Billing & Finance Phase 5.8.3 migration and schema readiness

## Verdict

**Historical migration reconciliation required.** The current migrations install cleanly, and the single pending receipt migration upgrades a representative database from the current lineage. A database migrated from branch `320` cannot follow that same path. The restored index collides with the historical index, leaving a failed migration after earlier steps have applied. The local database has seven checksum mismatches whose applied bytes could not be recovered. Its inspected schema matches the clean current baseline except for the pending receipt index. No persistent database or migration file was changed.

## Previous checkpoint

The approved Phase 5.8.2 work was checkpointed on `cj-recording` at `7ef1c215`. Scope included the receipt migration, the functional fixes, regression coverage, and Phase 5.8.2 evidence. Earlier Phase 5.7 artifacts and unrelated work stayed uncommitted. Reviewed the [Phase 5.7 audit](billing-finance-phase-5-7-comprehensive-qa.md), [defect register](billing-finance-phase-5-7-defect-register.md), [Phase 5.8.1 report](billing-finance-phase-5-8-1-stale-write-remediation.md) and [Phase 5.8.2 report](billing-finance-phase-5-8-2-functional-financial-remediation.md).

## Complete inventory and history comparison

The [137-current-migration inventory](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/migration-inventory.json) contains every migration path, repository and historical hashes, local ledger states, clean and historical deployed hashes, Git history, SQL object operations, explicit foreign-key references, and financial/operational classification. SQL references and ordered installation evidence supplement each other. The extracted references are not a full dependency graph for procedural SQL or data backfills.

| History                            |                                                                   Result |
| ---------------------------------- | -----------------------------------------------------------------------: |
| Current `cj-recording`             |                                                137 migration directories |
| Branch `320` at `f8eca6bf`         |                                                127 migration directories |
| Shared names and LF-equivalent SQL |                                                                      125 |
| Current-only                       |                                                                       12 |
| Branch `320` only                  |                                                                        2 |
| Local ledger                       | 136 successful entries plus one rolled-back PayrollRun reference attempt |
| Pending on local                   |                            20261207040000_restore_unique_offline_receipt |

The two branch-only files are the original offline receipt index and invoice draft creation idempotency. The latter adds operation and invoice linkage fields, a check, a foreign key and a unique index to `ExpenseCreationReceipt`. Current files do not establish a unified history with those two migrations. There are nine reused timestamp prefixes, with unique full names. Clean installation used the committed lexicographic order without failure. The same-name common histories have no SQL divergence between the two compared heads. [Inventory](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/migration-inventory.json) · [Cross-lineage status](../qa/billing-phase-5-8-3/branch320-against-current-status.txt)

## Seven local checksum discrepancies

Each differing local hash was compared to the current file, both branch tips, matching Git blobs in refs and reflogs, and available Phase 3.2 snapshot files. LF and CRLF, UTF-8 BOM and trailing newline variants did not match any of the seven ledger hashes. The inspected Git history has one introducing commit per affected path and no later tracked SQL edit or merge resolution altering that path. The original applied byte streams and the origin of the checksum differences remain unverified. A harmless formatting difference cannot be established. The comparison also found no current catalog difference for the affected objects across local and clean. This cannot reconstruct old data operations or prove the originally run statements were equivalent.

See [checksums and candidates](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/checksum-provenance.json), [catalog comparison](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/catalog-differences.json), and the [migration discrepancy register](billing-finance-migration-discrepancy-register.md). Recover an authoritative archived file, artifact or migration log for each hash before considering any reconciliation. Retain both proven histories if the environment has diverged. Neither rewriting repository files nor modifying ledger checksums is justified by the current evidence.

## Declared schema and physical database drift

A clean PostgreSQL 16.16 deployment recorded all 137 migrations. Its catalog and the existing local database matched across the inspected columns, defaults, types, nullability, indexes other than the pending receipt index, constraints, enum values, triggers, policies and routines. The one difference was the receipt index. The read-only comparison covers these object classes and does not establish parity of every database role, privilege or extension outside the public schema.

The clean-to-current-Prisma diff returned 2 and identified 11 discrepancies. They include two actual foreign-key update-action differences, three installed defaults missing from Prisma metadata, two expression formatting differences, two names, the payroll reference default representation and the implicit service-department join-table key representation. The [discrepancy register](billing-finance-migration-discrepancy-register.md) classifies each object. The SQL generated by a wholesale comparison would drop defaults, swap foreign keys, and change a join table key. Treat that output as evidence and do not apply it.

A temporary candidate schema matched the installed defaults, FK actions, expression strings and names without issuing corrective DDL. Prisma validated it and the disposable comparison dropped from 11 discrepancies to two. The remaining objects were the trigger-managed PayrollRun reference default and the implicit `_ServiceDepartments` key. This is a metadata prototype, with no persistent schema or client-generation change from it. [Current diff](../qa/billing-phase-5-8-3/diff-clean-to-prisma.txt) · [Local diff](../qa/billing-phase-5-8-3/diff-local-to-prisma.txt) · [Unapplied generated SQL](../qa/billing-phase-5-8-3/clean-to-prisma-proposed-sql.txt) · [Prototype result](../qa/billing-phase-5-8-3/prototype-remaining-drift.txt)

## Offline receipt uniqueness and upgrade readiness

`InvoicePayment_offline_receipt_key` is a valid unique B-tree expression index in the clean target. It indexes `COALESCE("methodLabel", '')` and `btrim(reference)` where the trimmed reference is nonblank. A null method shares the unspecified namespace, null and blank references are excluded, and comparison retains the recorded method and case-sensitive receipt reference policy. The two logical protections are actor/key idempotency and method/reference collision handling. They are separate constraints.

The local read-only preflight found zero colliding receipt groups and the historical index was absent locally. The populated `d59a8437` current-lineage test applied only this migration successfully. The independently verified local catalog and zero collision count make the index mechanically compatible with the inspected local data at the snapshot. **Deployment is still on hold** pending ledger provenance review and separate approval. Repeat duplicate detection and check index identity immediately before any approved deployment.

A populated branch `320` target already has the same unique index under the historical name. Direct deployment of the current lineage applied eleven earlier pending migrations then failed with Prisma P3018 and PostgreSQL 42P07 at the new receipt migration. The experiment reproduced twice. The stable synthetic invoice, payment, expense and receipt fields, including receipt bytes, stayed unchanged. Some full row digests changed when newer schema columns were added, as expected from the preceding successful migrations. This is a partial deployment, so an application rollback alone cannot recover the old migration state. [Attempt evidence](../qa/billing-phase-5-8-3/upgrade-history.txt) · [Stable row comparison](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/historical-financial-preservation.json)

## Populated upgrade and financial constraints

The current pre-index fixture used test-only accounts, one invoice and payment, related project and expense, linked receipt, Vendor Bill settlement and reversal, approved payroll history and published payslip, and both payment schedules. After the approved index upgrade, all 15 tracked table counts and row digests matched. Generated Prisma Client and the real API produced identical before-and-after totals.

| Independent fixture total                                | Before and after |
| -------------------------------------------------------- | ---------------: |
| Issued invoice                                           |           100.00 |
| Actual collections                                       |            20.00 |
| Receivables                                              |            80.00 |
| Recorded expenses, excluding the reversed vendor expense |            10.01 |
| Net Collections                                          |             9.99 |
| Dated expected inflows                                   |            80.00 |
| Dated vendor plus payroll outflows                       |            80.00 |
| Projected net movement                                   |             0.00 |

Six native regression cases passed on separate fresh PostgreSQL databases. Coverage includes stale invoice/expense operations and audit rollback, the offline receipt index and concurrent duplicates, invoice/payment races, Vendor Bill settlement and reversal, and payroll and collection schedules. Catalog inspection confirmed unique invoice number, expense claim primary key, Vendor Bill vendor/reference and payment actor/key, and one-to-one schedule keys, along with restrictive parent relationships and Decimal scales. Existing API fixtures verified representative invalid, concurrent and replay operations and assigned the correct event counts. Eleven standard embedded suites/test cases passed for reports, expense replay, same-name Revenue, project financial attribution and Cash Planning. The test cases count refers to Node’s reported tests, not every asserted scenario.

[Populated row preservation](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/upgrade-preservation.json) · [Populated baseline API](../qa/billing-phase-5-8-3/fixture-before-pop.txt) · [Post-upgrade API](../qa/billing-phase-5-8-3/fixture-after-pop.txt) · [Native regression](../qa/billing-phase-5-8-3/native-regression.txt) · [Embedded regression](../qa/billing-phase-5-8-3/embedded-regression.txt)

## Validation and local preservation

Used PostgreSQL 16.16, Node 22.16.0 and Prisma 7.10.1. Clean and compatible upgrades used the installed Prisma CLI `migrate deploy` and `migrate status`. Schema comparisons used `migrate diff --from-config-datasource --to-schema ... --exit-code`. The standard API typecheck steps, Prisma `validate`, `generate`, and `tsc --noEmit -p tests/tsconfig.json`, all passed using the installed binaries. Deployment subprocesses used test-only environment URLs and checked the isolated database identity.

Both local snapshots enforced a read-only transaction and matched across history, catalog and financial data. The recorded 39 invoices, 25 invoice payments, 22 expenses, one Vendor Bill and six payroll runs are unchanged. Issued 1,391,500.00, linked collections 723,000.00, receivables 668,500.00, expenses 83,695.00 and Net Collections 639,305.00 matched the previous equivalent snapshot. Open vendor obligations were zero, approved payroll obligations before settlement were 3,747,200.00 and no provider payout records existed. Dated Cash Planning remained 88,000.00 inflows, zero outflows and 88,000.00 projected movement. [Standard checks](../qa/billing-phase-5-8-3/prisma-standard-checks.txt) · [Read-only data](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/local-read-only.json) · [Equality check](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-8-3/local-before-after.json)

## Proposed remediation and deployment plan

1. **Before deployment.** Verify the target database ID, branch, release SHA, PostgreSQL version, native backup/PITR recovery point, and actual migration lineage. Capture its ledger and physical catalogs. Ask the operator for the seven applied files or deploy artifacts. Compare exact bytes. Do not run migrations on a branch `320` lineage. Determine whether its historical invoice-creation claim records are in use before planning reconciliation.
2. **Reconcile the release path.** For a current-lineage database, reproduce its metadata on a disposable clone using synthetic fixtures. Select an approved way to document or recover the historical checksums. For branch `320`, prepare a separately authorized compatibility path that verifies the existing index’s table, uniqueness, validity, expressions and predicate before treating it as equivalent. Preserve the original ledger and the invoice claim information. A name-only `IF NOT EXISTS` approach is insufficient. Any ledger repair or persistent schema metadata update requires an explicit follow-up approval.
3. **Review schema metadata.** Review the temporary nine-adjustment prototype with the owning modules. Match declared defaults, names and existing FK actions where intended. Leave the trigger-managed reference and legacy join key documented unless a concrete consumer requires a forward change. If a physical change is approved, add a targeted forward-only migration with independent before/after checks.
4. **Deploy only after approval.** Use the existing release workflow and environment-specific direct migration role. Regenerate the client, run TypeScript and build, check approved migration order, and repeat the duplicate receipt scan immediately before deployment. Ordinary index creation takes a write-blocking lock on InvoicePayment. Estimate the scan and lock budget on a representative restored database, schedule it in a maintenance window or approve a separate online plan, and stop if prerequisite checks fail. Deploy database protection before deploying code that relies on its unique index.
5. **After deployment.** Verify ledger, valid exact index definition, schema readiness and app health, then reconcile issued revenue, payments, outstanding, expenses and cash planning. Confirm authorized and read-only workflows, version-protected writes and duplicate-retry behavior with controlled smoke fixtures.
6. **Failure and recovery.** Freeze writes if ledger or financial effects are uncertain. Preserve the error, ledger rows, execution logs, existing evidence and backup. Identify which statements actually committed. Roll back the app only after confirming compatibility with the current schema. A failed cross-lineage run may leave earlier migrations committed. Do not delete a receipt, drop an index, mark a migration, or restore a whole database without review. A database restore can discard later legitimate transactions and needs an approved recovery point and evidence reconciliation.

Reused the repository Prisma configuration and release guard, existing disposable PostgreSQL and PGlite tests, payroll fixture tools and standard runner. The new test-support fixture supplies synthetic data for the before/after API and row snapshots because the existing tests stage individual migrations separately. The evidence lists current and historical results. No new migration framework or persistent corrective SQL was introduced.

**Recommended next decision:** approve a historical provenance and branch-compatibility reconciliation proposal before applying any correction or moving to Phase 5.8.4.
