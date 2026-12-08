# Billing & Finance Phase 5.7 financial reconciliation

All values are PHP. This evidence distinguishes current local balances from clean and populated synthetic datasets. Sources were independent SQL in a read-only transaction, centavo-based fixture arithmetic, and the application responses checked against the expected figures.

## Local development baseline

PostgreSQL 16.16, `nexus_dev`, as of December 7, 2026 in Asia/Manila. The first and last read-only snapshots matched. No QA operation modified local financial rows.

| Metric                                                  | Independent SQL |
| ------------------------------------------------------- | --------------: |
| Invoice records                                         |              39 |
| Invoice payment records                                 |              25 |
| Workflow payment records                                |               6 |
| Expense records                                         |              22 |
| Vendor bills                                            |               1 |
| Payroll runs                                            |               6 |
| Issued invoice total                                    |    1,391,500.00 |
| Collections against issued invoices                     |      723,000.00 |
| Unallocated genuine workflow collections                |            0.00 |
| Outstanding receivables                                 |      668,500.00 |
| Overdue receivables                                     |      580,500.00 |
| Recorded expenses excluding reversed vendor settlements |       83,695.00 |
| Net Collections                                         |      639,305.00 |
| Confirmed Vendor Bill outstanding                       |            0.00 |
| Approved payroll obligations before genuine settlement  |    3,747,200.00 |
| Provider payout records                                 |               0 |
| Dated expected inflows, 30 days                         |       88,000.00 |
| Dated payroll and vendor outflows, 30 days              |            0.00 |
| Dated net movement                                      |       88,000.00 |

Net Collections equals 723,000.00 minus 83,695.00. Dated movement equals 88,000.00 minus zero. Overdue receivables and unscheduled obligations are visible separately from dated movement. The local cash projection matches the previous baseline for the equivalent horizon. Current plus overdue equals 88,000.00 plus 580,500.00. Approved payroll was taken from the latest approved snapshots and no local provider payout was observed. [Read-only snapshot](../../apps/api/.test-build/qa-evidence-archive/qa/billing-phase-5-7/local-read-only.json)

## Replayed project fixtures

| Clean fixture metric    | Expected and observed |
| ----------------------- | --------------------: |
| Eligible issued revenue |            347,000.00 |
| Attributed revenue      |            310,000.00 |
| Unattributed revenue    |             37,000.00 |
| Revenue attribution     |                89.34% |
| Recorded expenses       |            148,000.00 |
| Project-tagged expenses |            130,000.00 |
| Unallocated expenses    |             18,000.00 |
| Expense attribution     |                87.84% |
| Collections             |            105,000.00 |
| Net Collections         |            −43,000.00 |

Added to the retained fixture’s baseline, the observed figures were 347,011.23 issued, 105,002.34 collected, 242,008.89 outstanding, 148,003.45 expenses and −43,001.11 Net Collections. The clean subset stayed separate from these combined totals. The CSV pagination check returned all eleven records with ten on the first page and one on the second. [Embedded API output](../qa/billing-phase-5-7/api-pglite.log)

## Same-name clients and retries

Two distinct clients each had one invoice and an attributed project. Invoiced amounts were 100.10 and 200.20. Dashboard totals, Main Overview, ID-based Records filtering, Revenue CSV and project performance/CSV passed. Revenue by Client returned a single 300.30 category, which is incorrect at client level. [Same-name fixture](../qa/billing-phase-5-7/same-name-revenue.log)

Native keyed expense replay returned 201 then 200 with the same ID, one expense, one attachment and one creation audit event. The total moved 0.10 → 8.37 → 8.37. Same receipt upload identity under separately authorized actor/key identities remains distinct from an operation replay. This fixture reproduced the existing contract. [Expense upgrade evidence](../qa/billing-phase-5-7/native-expense-upgrade.log)

## Mixed native Cash Planning lifecycle

The existing invoice collection scheduling suite includes a mixed PostgreSQL forecast. It asserts each KPI against independently specified amounts, then sums included rows and chart series to match. It starts with a 150,000.00 invoice, 30,000.00 vendor obligation and 80,000.00 approved payroll obligation.

| Operation                                           | Dated inflows | Dated outflows | Net movement |
| --------------------------------------------------- | ------------: | -------------: | -----------: |
| Schedule all three obligations                      |    150,000.00 |     110,000.00 |    40,000.00 |
| Receive a 20,000.00 client payment                  |    130,000.00 |     110,000.00 |    20,000.00 |
| Settle 10,000.00 vendor payment and replay it       |    130,000.00 |     100,000.00 |    30,000.00 |
| Move payroll beyond the short horizon               |    130,000.00 |      20,000.00 |   110,000.00 |
| Widen the horizon to include the moved payroll date |    130,000.00 |     100,000.00 |    30,000.00 |
| Clear payroll date                                  |    130,000.00 |      20,000.00 |   110,000.00 |
| Reverse the vendor settlement                       |    130,000.00 |      30,000.00 |   100,000.00 |

The vendor replay created one linked expense. Reversal preserved its history. Clearing payroll left 80,000.00 visible as unscheduled and did not change approved net pay. Native Vendor Bill, Payroll, and collection schedule tests separately verified populated migration preservation and individual workflow behavior. The mixed fixture compared forecast KPIs, chart and rows. It did not compare every report and document at every transition. [Mixed native fixture](../../apps/api/tests/features/billing/invoice-collection-schedule.test.ts:469) · [Native financial evidence](../qa/billing-phase-5-7/native-financial.log)

**Financial reconciliation verdict:** The tested balance computations and forecast transitions reconciled, but financial integrity sign-off is blocked. The stale-write fixture cancelled a newer 100.00 issued invoice and deleted a newer 30.01 expense and its receipt, leaving two audit events. The client-level Revenue breakdown also remains open. [Stale write evidence](../qa/billing-phase-5-7/stale-financial-mutations.log)
