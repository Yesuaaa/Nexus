# Phase 5.9.2 release readiness

**Interim verdict: Further mandatory verification required.** The feature freeze remains in effect; no release-owner acceptance or Phase 5.10 approval is implied.

## Starting checkpoint

Branch: `cj-recording`. The starting status below was captured before creating Phase 5.9.2 reports. The invoice-collection test was already modified at the checkpoint; this phase additionally extends its test setup to run remaining migrations and adds per-stage Receivables, Receivables CSV and Cash Planning CSV checks.

```text
 M apps/api/prisma/migrations/20261208000000_invoice_creation_claim_compatibility/migration.sql
 M apps/api/tests/features/billing/invoice-collection-schedule.test.ts
 M apps/api/tests/features/billing/project-financial-revalidation.postgres.test.ts
 M apps/web/e2e/billing-expenses.spec.ts
 M apps/web/e2e/billing-navigation.spec.ts
 M apps/web/e2e/billing-settings.spec.ts
 M apps/web/e2e/billing/billing-logs.spec.ts
 M apps/web/e2e/billing/payroll-finance-report.spec.ts
 M apps/web/e2e/billing/pg016-regression.spec.ts
 M apps/web/e2e/billing/remaining-report-views.spec.ts
 M apps/web/e2e/billing/stale-write-remediation.spec.ts
 M apps/web/e2e/payroll-payslips.pg036.spec.ts
 M apps/web/src/features/billing/components/invoice-panel.tsx
 M apps/web/src/features/billing/components/invoice-pdf-download.tsx
 M apps/web/src/features/billing/pages/billing-page.tsx
 M apps/web/src/features/billing/pages/expenses-page.tsx
 M apps/web/src/features/payroll/components/payroll-documents/approved-run-details-sidebar.tsx
 M apps/web/src/features/payroll/components/payroll-documents/individual-payslip-details.tsx
 M apps/web/src/features/payroll/pages/payroll-documents-page.tsx
?? apps/api/tests/features/billing/phase-5-7-report-scale.test.ts
?? apps/api/tests/support/phase583-billing-upgrade.ts
?? docs/billing-finance/billing-finance-migration-discrepancy-register.md
?? docs/billing-finance/billing-finance-phase-5-7-comprehensive-qa.md
?? docs/billing-finance/billing-finance-phase-5-7-defect-register.md
?? docs/billing-finance/billing-finance-phase-5-7-financial-reconciliation.md
?? docs/billing-finance/billing-finance-phase-5-7-test-matrix.md
?? docs/billing-finance/billing-finance-phase-5-8-3-1-historical-migration-reconciliation.md
?? docs/billing-finance/billing-finance-phase-5-8-3-2-release-migration-implementation.md
?? docs/billing-finance/billing-finance-phase-5-8-3-4-historical-invoice-replay-remediation.md
?? docs/billing-finance/billing-finance-phase-5-8-3-migration-schema-readiness.md
?? docs/billing-finance/billing-finance-phase-5-8-4-security-and-outstanding-coverage.md
?? docs/billing-finance/billing-finance-phase-5-9-1-final-remediation.md
?? docs/billing-finance/billing-finance-phase-5-9-1-integrated-reconciliation.md
?? docs/billing-finance/billing-finance-phase-5-9-1-migration-provenance-disposition.md
?? docs/billing-finance/billing-finance-phase-5-9-final-financial-reconciliation.md
?? docs/billing-finance/billing-finance-phase-5-9-final-test-matrix.md
?? docs/billing-finance/billing-finance-phase-5-9-independent-final-regression.md
?? docs/billing-finance/billing-finance-phase-5-9-release-blocker-register.md
?? docs/qa/billing-phase-5-7/
```

## Current evidence

- A clean, separate disposable PostgreSQL 16 database applied all 138 current migrations with Prisma. The existing mixed fixture passed on another fresh database after its setup was extended to apply the complete migration chain.
- Vendor Bills, Cash Planning and payroll scheduling: three existing isolated tests passed. The existing native PostgreSQL offline-receipt replay, collision, concurrency and rollback test also passed. These do not establish all cross-surface requirements.
- Local Prisma status reported 138 migrations and up to date. Guarded read-only SQL found 138 successful migration records and zero unresolved failures, with the offline receipt index unique, valid and ready.
- Previous Phase 5.9.1 full WebKit result was 98/105; the seven affected cases passed together in follow-up. No new full-suite pass is claimed.
- The user separately approved authentication-only session writes. A guarded API with scheduled jobs disabled rejected other write methods while a local Chromium sweep exercised selected pages. Further interactions and document cases remain unverified as detailed below.

## Release gates

Cross-surface UI/PDF and other specified reconciliation remain incomplete. Genuine persisted partial payroll settlement is not supported by the present integration and needs a release-scope decision. Seven historical checksums need individual owner dispositions; a matching current catalog cannot establish original SQL. Do not classify these as accepted without the release owner.

See [financial reconciliation](billing-finance-phase-5-9-2-financial-reconciliation.md), [payroll assessment](billing-finance-phase-5-9-2-payroll-settlement-assessment.md), and [migration dispositions](billing-finance-phase-5-9-2-migration-provenance-disposition.md).

## Readiness matrix and consolidated findings

| Area / historical finding                                                       | Current evidence and status                                                                                                                                          | Release effect / decision                                                                                                                                                         |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invoice lifecycle and historical replay                                         | Current synthetic schedule fixture and PostgreSQL invoice claim retries passed. Phase 5.9 independently checked historical replay on an upgraded historical fixture. | API evidence exists; remaining requested cross-surface lifecycle checks are incomplete.                                                                                           |
| Payment, expense, Vendor Bills                                                  | Current vendor test passed; mixed vendor payment, replay and reversal passed. Native expense replay retained one expense, receipt and audit event.                   | UI and applicable exports remain to be reconciled across all requested stages.                                                                                                    |
| Payroll schedule and reporting                                                  | Existing schedule test and mixed forecast passed; approved snapshots remain immutable in the tested scenario.                                                        | Genuine persisted settlement is not supplied to Finance. Owner must decide whether the limitation is in release scope.                                                            |
| Revenue, Collections, Receivables, Project Financial Performance, Cash Planning | The mixed fixture checks selected persisted values, API results, project inspection, CSV rows and Cash Planning totals.                                              | Some requested aging, unallocated, UI, PDF and date-window combinations remain unexecuted. No complete cross-surface sign-off.                                                    |
| BF57-H03/H04 stale writes                                                       | Prior native concurrency verification and Phase 5.9.1 focused browser follow-up passed; original findings remain in Phase 5.7.                                       | The historic defects have remediation evidence; this phase did not rerun every original native test.                                                                              |
| BF57-M01/M02/M03                                                                | Refer to original defect register and subsequent phase evidence.                                                                                                     | Current phase has not independently re-executed each original reproduction. Do not newly mark resolved.                                                                           |
| BF584-E01/E02 protected-file authorization                                      | Prior Phase 5.8.4 and 5.9 native/API and browser results documented in earlier reports.                                                                              | No fresh full matrix was run in this phase; prior browser limitations remain as documented.                                                                                       |
| Receipt uniqueness / expense idempotency                                        | Local receipt index is unique, ready and valid. Current native expense replay passed.                                                                                | Current isolated PostgreSQL test verified exact receipt replay, cross-key and cross-invoice collisions, concurrency and audit-failure rollback.                                   |
| BF57-H01 / MI-01–MI-07                                                          | Current clean deployment passed; exact source for seven historical applied checksums remains unknown.                                                                | Owner must disposition each affected target separately; current schema evidence does not prove historical data effects.                                                           |
| Local preservation                                                              | Guarded read-only counts, row digests, claims columns, receipt index and sequence were recorded. Migration status was up to date.                                    | The same counts and digests matched before and after the local interaction sweep. This phase has not compared them against the earlier phase using an identical digest algorithm. |
| Browsers                                                                        | Previous full WebKit 98/105 and seven-case passing follow-up; earlier Chromium, Edge and Firefox results retained.                                                   | No full suite repeated this phase. The user explicitly prohibited counting the WebKit follow-up as a 105/105 full run.                                                            |
| Authenticated local sweep                                                       | Phase 5.9.1 route-loading observations remain available. A read-only query in this phase found zero unexpired sessions active in the last five minutes.              | The user separately approved authentication-only writes. The follow-up covered the selected interactions below, but the full requested sweep remains incomplete.                  |

No new financial functionality, permission, schema, or application behavior was introduced. The existing disposable fixture now runs the remaining approved migration SQL and checks per-stage Receivables and Receivables/Cash Planning invoice CSV values. No persistent migration was applied. The earlier 500 in the current invoice replay test was an intentionally injected synthetic audit failure, and the test verified rollback.

## Local snapshot

The `BEGIN READ ONLY` query recorded these row counts and order-independent MD5 digests. A repeated read-only query after the local interaction sweep returned the same values for all listed tables. This does not claim equality with earlier-phase hashes calculated by a different method.

| Table                    | Rows | Digest                             |
| ------------------------ | ---: | ---------------------------------- |
| Invoice                  |   39 | `3ce6293fa573c55093fa61d0c1bde9d8` |
| InvoicePayment           |   25 | `f35a88fcb391a7b69de52942613d538c` |
| Expense                  |   22 | `ab58cd0d9c84ea9c9d6f9f8a25c7133e` |
| ExpenseReceipt           |    1 | `f93adeee0520ba60fe1e0b672193fcf6` |
| ExpenseCreationReceipt   |    1 | `69456b7b67a60eb7813c43dd93ebd69e` |
| VendorBill               |    1 | `a423534cdd86c718e298ed6d3f249118` |
| PayrollRun               |    6 | `622204e1546e3a4ea6c135179307d4d4` |
| PayrollRunCalculation    |    6 | `00e529d517d2a4a4a9c0ee4044a67305` |
| PayrollDisbursementBatch |    4 | `8c30ae55696f1c3501b794e238aec9e4` |
| PayrollDisbursementItem  |   96 | `037e2adddc314a8b500cac869d8c1362` |
| ServiceOperationLog      |   72 | `a5479b6de74ba3599531b49bafb1f0dc` |

The invoice number sequence was `last_value=1, is_called=false`; the expense/invoice claim table contained one `EXPENSE` claim and had the operation, invoice and expense columns. The offline receipt index reported unique, valid and ready. Total values and the reversed-expense distinction are in the financial report.

## Local interaction follow-up

After the user approved authentication-only writes, a temporary guarded local API permitted login and reads while rejecting other write methods. It bypassed normal scheduled jobs. A Chromium helper used existing showcase accounts and the existing production frontend. For Admin and Superadmin, it filled and cleared search on Invoices, Payments, Vendor Bills, Expense Records, Revenue Records and Cash Planning and observed no horizontal document overflow at 390 px. This checks that controls were usable; it does not independently verify filtered results. No enabled Next page control was found by the helper, so pagination remains unverified.

Both roles opened an invoice side panel and the named Invoice PDF preview dialog, with one iframe and no alert observed, then closed the dialogs. The helper did not find a visible expense receipt action in the records it inspected or a Client Billing Logs proof action. Payslip preview, receipt download, payment proof, theme switching, error recovery and broader responsive and role-specific interaction coverage remain unexecuted in this local follow-up. Synthetic browser suites from the earlier phase provide separate, not substitute, evidence. The temporary helper is removed after the sweep; the route list and outcomes here document the manual reproduction scope.

## Phase 5.9.3 final release acceptance

**Verdict: Approved for feature freeze with documented limitations and explicit release-owner acceptance.**

| Area                   | Final disposition                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Payroll                | Planning and simulated disbursement accepted. Actual verified partial settlement is outside the agreed scope.              |
| Migration provenance   | All seven named exceptions accepted for local nexus_dev only. Original historical SQL and data effects remain unrecovered. |
| Local UI and documents | Remaining gaps accepted. Unexecuted checks retain their recorded status.                                                   |
| Feature freeze         | Approved with the above limitations. Production deployment requires separate authorization.                                |

[Final closure and verification matrix](billing-finance-phase-5-9-3-final-release-closure.md)
