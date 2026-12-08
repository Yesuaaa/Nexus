# Billing & Finance Phase 5.9 financial reconciliation

## Controlled local deployment

A read-only SQL snapshot compared source records before and after deployment on December 8, 2026 (Manila). All listed totals and all compared row digests matched.

| Metric                                   |        Before |         After |
| ---------------------------------------- | ------------: | ------------: |
| Eligible issued invoices                 | ₱1,391,500.00 | ₱1,391,500.00 |
| Linked collections                       |   ₱723,000.00 |   ₱723,000.00 |
| Receivables                              |   ₱668,500.00 |   ₱668,500.00 |
| Recorded expenses                        |    ₱83,695.00 |    ₱83,695.00 |
| Net Collections                          |   ₱639,305.00 |   ₱639,305.00 |
| Outstanding vendor bills                 |         ₱0.00 |         ₱0.00 |
| Approved payroll net before settlements  | ₱3,747,200.00 | ₱3,747,200.00 |
| Provider payout records                  |             0 |             0 |
| Dated 30-day inflows                     |    ₱88,000.00 |    ₱88,000.00 |
| Dated 30-day vendor and payroll outflows |         ₱0.00 |         ₱0.00 |
| Dated 30-day net movement                |    ₱88,000.00 |    ₱88,000.00 |

Receivables equal ₱1,391,500.00 less ₱723,000.00. Net Collections equal ₱723,000.00 less ₱83,695.00. A payroll obligation without a scheduled date does not enter the dated forecast. These are local SQL results. The test matrix records runtime report coverage separately.

## Historical cutover fixture

Before and after retries: two invoices, ₱200.00 including drafts, ₱100.00 issued, two creation audit events and one issue event. The invoice sequence remained 2. The old and upgraded application both returned the issued invoice for the original request and rejected changed input. The upgraded application kept Overview, Receivables, Project Financial Performance and Cash Planning report digests constant across retries.

## Fixture evidence boundary

The native forecast test compared API metrics, chart sums and included table rows using independently specified fixture amounts. The invoice started at ₱150,000, the bill at ₱30,000, and approved payroll at ₱80,000.

| Material state                                               | Dated inflows | Dated outflows | Projected movement |
| ------------------------------------------------------------ | ------------: | -------------: | -----------------: |
| All three scheduled inside the window                        |      ₱150,000 |       ₱110,000 |            ₱40,000 |
| After ₱20,000 invoice collection                             |      ₱130,000 |       ₱110,000 |            ₱20,000 |
| After ₱10,000 vendor payment and exact replay                |      ₱130,000 |       ₱100,000 |            ₱30,000 |
| Payroll moved outside short window                           |      ₱130,000 |        ₱20,000 |           ₱110,000 |
| Payroll cleared and vendor payment reversed                  |      ₱130,000 |        ₱30,000 |           ₱100,000 |
| After final invoice and vendor settlement, including retries |            ₱0 |             ₱0 |                 ₱0 |

The 60-day window included payroll after rescheduling and before clearing. The final state reconciled across 7, 30, 60 and 90 days, with ₱80,000 still present in the unscheduled rows. PostgreSQL retained two payments on the fixture invoice and one additional linked expense per verified vendor payment. The native Project Financial fixture also passed independently. Cross-report document and CSV reconciliation after every mixed-lifecycle operation remains outstanding.

The earlier verified Project Financial Performance fixture used ₱347,000 issued revenue, ₱148,000 recorded expenses, and ₱105,000 collections. Those are Phase 5.5 baseline expectations. The test matrix records any fresh Phase 5.9 execution independently.

The original independent expense replay passed again on PostgreSQL. The report moved from ₱0.10 to ₱8.37 on the first ₱8.27 submission and stayed at ₱8.37 on retry. The responses were 201 and 200 and identified the same persisted expense, with one attachment and one creation audit entry. Requests that omitted the idempotency key returned 400. Distinct actor/key identities remained separate persisted expenses when the fixture reused an upload identifier. Receipt upload identifiers and expense request identities serve different purposes.

The same-name client test preserved ₱100.10 and ₱200.20 in separate client groups and reconciled ₱300.30 in invoiced revenue.

## Phase 5.9.2 verification update

On fresh disposable PostgreSQL 16, the full 138-migration clean deployment succeeded, the mixed invoice/vendor/payroll fixture passed with the full SQL chain, and the existing PostgreSQL invoice-claim and expense-replay tests passed. The forced audit failure in the invoice test was intentional and the transaction rolled back. Three existing isolated Vendor Bills, Cash Planning and payroll schedule tests passed. A separate current native PostgreSQL test also passed offline receipt replay, collision, concurrency and rollback checks. The local read-only check found 138 successful migrations, no unresolved failures and a valid unique offline receipt index. An apparent ₱10,000 difference between raw expense rows and recorded expenses is the retained expense of one reversed vendor payment, which the existing recorded-expense filter excludes.

These checks do not close the outstanding cross-surface UI/PDF matrix, genuine payroll settlement capability decision, or the seven target-specific historical checksum dispositions. No release-owner acceptance is assumed. [Phase 5.9.2 release readiness](billing-finance-phase-5-9-2-release-readiness.md)
