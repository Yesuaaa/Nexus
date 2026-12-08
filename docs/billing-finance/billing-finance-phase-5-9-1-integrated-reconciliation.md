# Phase 5.9.1 integrated reconciliation

**Status: Incomplete.** A fresh end-to-end mixed lifecycle has not been executed for this phase. The Phase 5.9 native fixture and local read-only snapshot are documented in the earlier reconciliation. They do not establish results for every requested report, UI, CSV and PDF after each new operation.

An expanded mixed forecast fixture ran on fresh PostgreSQL. It independently calculated Finance Overview deltas in integer centavos and compared them after invoice issuance, collection, vendor payment, reversal, and final settlement. Revenue, Collections and Expense Summary dashboard totals matched the corresponding deltas at each stage. Project Financial Performance, its project inspection endpoint and its CSV matched the project-tagged invoice and vendor expense values at each stage. The fixture also checked Cash Planning metrics, chart sums, and included rows. The expected amounts and observed API deltas were as follows.

| Stage                              |   Issued | Collected | Receivable | Expenses | Net Collections |
| ---------------------------------- | -------: | --------: | ---------: | -------: | --------------: |
| Issued and scheduled               | ₱150,000 |        ₱0 |   ₱150,000 |       ₱0 |              ₱0 |
| Partial client payment             | ₱150,000 |   ₱20,000 |   ₱130,000 |       ₱0 |         ₱20,000 |
| Partial vendor payment and replay  | ₱150,000 |   ₱20,000 |   ₱130,000 |  ₱10,000 |         ₱10,000 |
| Vendor reversal                    | ₱150,000 |   ₱20,000 |   ₱130,000 |       ₱0 |         ₱20,000 |
| Final client and vendor settlement | ₱150,000 |  ₱150,000 |         ₱0 |  ₱30,000 |        ₱120,000 |

The Revenue CSV's invoice row matched the billed, collected and outstanding values at every listed stage. Collections CSV contained the expected payment rows, and Expense Summary CSV included the active vendor payment while excluding its reversed predecessor. The test also exercises retries and checks persisted payment and expense counts. UI, other CSV exports, PDF and every requested report were not independently reconciled at each stage.

Payroll scheduling and the settlement calculation were tested separately. The current `payrollSettlements` service supplies an empty evidence list because live settlement evidence is unavailable. Consequently, a persisted genuine partial payroll settlement cannot be demonstrated through the current application workflow. The pure settlement calculation test verifies the arithmetic with synthetic evidence, and simulator outcomes remain excluded.

The independently replayed expense fixture remained at ₱8.37 after an initial ₱0.10 and one ₱8.27 submission followed by its retry. PostgreSQL retained one expense, one attachment and one creation audit event for that operation. The existing five-test closure suite passed.

| Metric at final mixed stage                                                                       | Fixture expectation |                     API | UI           | CSV/PDF              | Result  |
| ------------------------------------------------------------------------------------------------- | ------------------: | ----------------------: | ------------ | -------------------- | ------- |
| Issued revenue                                                                                    |            ₱150,000 |                ₱150,000 | Not executed | Revenue CSV ₱150,000 | Partial |
| Verified collections                                                                              |            ₱150,000 |                ₱150,000 | Not executed | Revenue CSV ₱150,000 | Partial |
| Receivables                                                                                       |                  ₱0 |                      ₱0 | Not executed | Revenue CSV ₱0       | Partial |
| Total expenses                                                                                    |             ₱30,000 |                 ₱30,000 | Not executed | Not executed         | Partial |
| Net Collections                                                                                   |            ₱120,000 |                ₱120,000 | Not executed | Not executed         | Partial |
| Vendor Bill outstanding                                                                           |                  ₱0 |            ₱0 projected | Not executed | Not executed         | Partial |
| Payroll obligation                                                                                | ₱80,000 unscheduled | ₱80,000 unscheduled row | Not executed | Not executed         | Partial |
| Project-attributed revenue                                                                        |            ₱150,000 |                ₱150,000 | Not executed | Project CSV ₱150,000 | Partial |
| Project-attributed expenses                                                                       |             ₱30,000 |                 ₱30,000 | Not executed | Project CSV ₱30,000  | Partial |
| Expected inflows                                                                                  |                  ₱0 |                      ₱0 | Not executed | Not executed         | Partial |
| Expected outflows                                                                                 |                  ₱0 |                      ₱0 | Not executed | Not executed         | Partial |
| Projected net movement                                                                            |                  ₱0 |                      ₱0 | Not executed | Not executed         | Partial |
| [Phase 5.9 financial reconciliation](billing-finance-phase-5-9-final-financial-reconciliation.md) |
