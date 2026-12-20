# PERF-04 · Native database checks · PARTIAL

At 9476091cf0ec66ef14d5616d1cfdeb644b846373, `node scripts/sec01/stack.mjs workflow-lab` exited 0. Same [execution and resources](PERF02_API_BENCHMARK.md) as the API baseline. PostgreSQL 16.16 cluster 7721342088201609263, sec01, labowner, 197 migrations and isolated application role qa_app. No external DB. [Plan summaries](functional-9476091c.json) · [SQL](../../../scripts/sec01/stack.mjs) · [Transactions](../../../scripts/sec01/transactions.cjs) · [SHA-256](integrity.json).

### Query observations

Single EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) per read, as labowner. ServiceRequest and Employee analyzed first. Direct representative queries, without Prisma hydration. Times in ms. Actual scan cardinality and abbreviated nodes below. SQL execution passed in all five cases. These observations have no latency threshold.

| Read                         | Expected and observed shape            | Plan                                                                       | Planning | Execution | Shared hits |
| ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------- | -------: | --------: | ----------: |
| Client C1 offset 10 limit 10 | 10 returned of 121 matching out of 242 | Limit over index-only scan of 20, ServiceRequest_clientId_createdAt_id_idx |    0.498 |     0.070 |           7 |
| D1 active roster             | 2 of 4                                 | Sequential scan, Employee_departmentId_idx exists                          |    0.439 |     0.029 |           1 |
| S1 attendance count          | 1 aggregate over 0 matches             | Bitmap heap and AttendanceWorkday_employeeId_workDate_key                  |    0.282 |     0.052 |           2 |
| Payroll net sum              | 1 aggregate over 0 rows                | Sequential scan of PayrollRunItem                                          |    0.291 |     0.044 |           0 |
| C1 invoice sum               | 1 aggregate over 0 matches             | Invoice_clientId_createdAt_idx                                             |    0.430 |     0.042 |           0 |

pg_stat_statements for qa_app reported 1,574 cumulative calls and 767.981 ms execution before EXPLAIN. Includes startup and verification queries. No statement text, sensitive literals or per-route attribution retained. Raw full plans were reduced to node types, cardinality, indexes, timing and shared hits. Empty aggregates do not demonstrate calculation correctness at volume.

### Contention and recovery

Two independent pg sessions on the dedicated API container. One transaction temporarily changed the title of qa-one. A concurrent SELECT FOR UPDATE had to wait. pg_blocking_pids confirmed the first backend. ROLLBACK released the lock. The second session read the exact initial title Synthetic c1 and committed. PASS, 19.048 ms including coordination, excluding connection setup. Lock timeout 1 s, statement timeout 3 s. An independent owner snapshot of requests, employee and department rows and selected account fields remained f5ed590afb7ea4e59f285c8ac28cd2a0658be7eec9de808861fcfd7edea27393. This covers row locking on a real schema table, not application-level financial contention. No historical concurrency finding is closed.

## Populated native query profile · COMPLETE for five queries

[Run records](closure-3d338351.json) and [SHA-256 manifest](integrity.json). Prefix all lane names with `node scripts/sec01/stack.mjs`. Run numbers below refer to the one-based order of the JSON array. Run 5 benchmark on cluster 7721349152813445167, exit 0. After all 197 migrations the owner verified counts. scripts/sec01/benchmark.mjs then selected as qa_app with fixture row policies and checked exact values before EXPLAIN ANALYZE. Each plan is a single observation. Full JSON plans, filters and buffers are preserved in the run record. Node names below follow traversal order.

| Case       | Plan ms | Execute ms | Shared hits | Nodes                                                                                                                                                                                               |
| ---------- | ------: | ---------: | ----------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| range      |   0.648 |      0.174 |          61 | Aggregate → Nested Loop → Index Scan AttendanceWorkday_employeeId_workDate_key → Bitmap Heap Scan → Bitmap Index Scan AttendanceWorkSession_workdayId_startedAt_idx                                 |
| periods    |   1.192 |      0.196 |          68 | Aggregate → Nested Loop → Nested Loop → Nested Loop → Index Scan payroll_run_item_employee_idx → Index Scan PayrollRunCalculation_pkey → Index Scan PayrollRun_pkey → Index Scan PayrollPeriod_pkey |
| billing    |   0.533 |      0.088 |           2 | Aggregate → Index Scan Invoice_clientId_createdAt_idx                                                                                                                                               |
| department |    0.54 |      0.163 |          11 | Aggregate → Sort → Nested Loop → Index Scan Employee_departmentId_idx → Bitmap Heap Scan → Bitmap Index Scan AttendanceWorkSession_employeeId_startedAt_idx                                         |
| pagination |   0.574 |      0.278 |          11 | Limit → Sort → Index Scan ServiceRequest_clientId_submissionKey_key                                                                                                                                 |

- Range PASS. 119 workdays and closed sessions for four employees. S1 had 29 sessions totaling 14,460 minutes across November 2 through December 11 including overnight work. This measures recorded time before leave reconciliation.
- Periods PASS. Eleven monthly periods, runs and calculations with 44 employee items. Gross 20,000 minus 1,000 per item, S1 net 209,000 and total net 836,000. Synthetic calculation snapshots are for read aggregation only.
- Billing PASS. 48 drafts, C1 count 24 and sum 30,000. Both owners together 60,000.
- Department PASS. D1 includes two employees and 59 recorded sessions. The join measures department activity. Project allocation was verified independently in run 6.
- Pagination PASS. Ten C1 values at offset ten out of 121 owned rows. The observed sort and small cardinality do not justify changing indexes.

pg_stat_statements counted 2,093 cumulative application-role calls and 518.681 ms total execution across the run. [Resource snapshots](PERF02_API_BENCHMARK.md). The earlier lock wait and rollback remain separate evidence. No new financial race or historical concurrency closure inferred.
