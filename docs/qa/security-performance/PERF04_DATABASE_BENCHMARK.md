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
