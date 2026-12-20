# PERF-02 · Single-user workflow baseline · PARTIAL

20 December 2026. Branch 440-testsec-security-penetration-performance-and-reliability-phases. HEAD 9476091cf0ec66ef14d5616d1cfdeb644b846373. Command `node scripts/sec01/stack.mjs workflow-lab` exited 0. Run sec01-2d5b8b9d-7051-4b56-ab7b-92373cf9a883 lasted 48.030 s before cleanup including setup, SQL and restart. [Measurements and resource snapshots](functional-9476091c.json) · [Worker](../../../scripts/sec01/workflows.cjs) · [Evidence hashes](integrity.json).

One Node client in the network-disabled observer, authenticated via same-origin Next.js to Express. Eight serial GETs per route with a 260 ms pause before each. Four-second timeout, no redirects or retries. Each timer starts after pacing and includes response JSON parsing. Elapsed includes pacing, excludes separate login. Rates are observed completions per second at that pace. Five-second health smoke from the previous revision is excluded.

| Actor | GET under /api/                                | Elapsed ms | Min ms | Median ms | Max ms | Reads/s |
| ----- | ---------------------------------------------- | ---------: | -----: | --------: | -----: | ------: |
| c1    | auth/me                                        |    2296.00 |  21.41 |     24.04 |  36.45 |    3.48 |
| c1    | client/service-requests                        |    2368.72 |  30.22 |     35.06 |  48.47 |    3.38 |
| c1    | client/service-requests?page=2&search=Series   |    2321.23 |  24.98 |     27.55 |  43.62 |    3.45 |
| h1    | request-inbox?view=all&page=2&search=Synthetic |    2368.28 |  28.43 |     33.21 |  55.36 |    3.38 |
| h1    | workload?week=2026-12-14                       |    2416.19 |  31.26 |     37.34 |  76.16 |    3.31 |
| s1    | attendance/me/overview                         |    2268.30 |  20.95 |     22.37 |  30.20 |    3.53 |
| m2    | payroll/overview                               |    2284.43 |  18.97 |     21.85 |  38.27 |    3.50 |
| m2    | billing/overview                               |    2354.52 |  21.49 |     33.78 |  48.29 |    3.40 |

### Correctness and dataset

All eight rows PASS, each 8/8 with status 200 and the following predicates. Total 64 responses with no unexpected status or field mismatch. A mismatch would stop the affected series. Eight values do not support useful p95 or p99 estimates. No capacity or SLO claim.

- C1 identity returned its ID and USER role. Two clients owned 121 requests apiece. First page had total 121 with ten C1 titles. Page two of the Series search returned total 120 and ten C1 titles. All records are synthetic and use the same service.
- H1 inbox returned department D1, page two, total 242 and ten records. Workload included S1 and excluded S2 across two departments with four employee records.
- S1 attendance had zero check-ins. M2 payroll had zero periods. M2 billing returned zero invoiced and collected amounts. These measure empty responses only. No financial posting or production-sized distributions.
- Invalid and missing credential checks preceded the measured series and are excluded from timing.

### Resources and limits

Five docker stats samples during the suite. API 3.78–13.95% CPU and 186.9–231.3 MiB, PostgreSQL 5.46–12.95% and 129.5–137.9 MiB, web 0.72–1.39% and 56.96–70.44 MiB. Each has one CPU, with respective memory ceilings of 1 GiB, 768 MiB and 2 GiB. pg_stat_activity reported 9, 5, 5, 5 and 5 qa_app connections including idle connections. This is a role-wide snapshot, not a measurement of pool occupancy per endpoint. Other isolated work shared the host. Timing is descriptive. Concurrent baseline not admitted. The workload read had the highest single sample. Repeat with populated finance and attendance fixtures before setting budgets.

## Populated read profile · COMPLETE for the defined ten paths

[Run records](closure-3d338351.json) and [SHA-256 manifest](integrity.json). Prefix all lane names with `node scripts/sec01/stack.mjs`. Run numbers below refer to the one-based order of the JSON array. Run 5 benchmark on 3d338351, exit 0, 79.339 s including migrations, readiness, database analysis, both stages and reconciliation before cleanup. scripts/sec01/series.cjs times same-origin fetch through JSON parse. Elapsed includes 350 ms pacing, excludes login. Each row has one user, six 200 responses, six passing body predicates and 0% observed error. No p95 or p99 estimate at this size. No pooling of these results with the earlier empty-data observations.

| Actor | GET under /api/                                      |   N | Elapsed ms | Min ms | Median ms | Max ms | Reads/s |
| ----- | ---------------------------------------------------- | --: | ---------: | -----: | --------: | -----: | ------: |
| c1    | client/service-requests?page=2&search=Series         |   6 |    2326.98 |  26.05 |    28.075 |  84.75 |    2.58 |
| h1    | request-inbox?view=all&page=2&search=Synthetic       |   6 |    2297.36 |  29.57 |    31.300 |  41.28 |    2.61 |
| h1    | workload?week=2026-12-07                             |   6 |    2310.86 |  26.61 |    32.745 |  46.13 |    2.60 |
| s1    | attendance/me/history?from=2026-11-02&to=2026-12-11  |   6 |    2294.88 |  24.15 |    28.350 |  45.14 |    2.61 |
| s1    | attendance/me/overview?from=2026-11-02&to=2026-12-11 |   6 |    2253.39 |  22.81 |    24.275 |  31.55 |    2.66 |
| m2    | payroll/periods?year=2026&page=2                     |   6 |    2220.62 |   16.2 |    18.005 |  28.09 |    2.70 |
| m2    | payroll/overview?periods=12                          |   6 |    2211.64 |  15.31 |    17.820 |  22.93 |    2.71 |
| m2    | billing/invoices?status=DRAFT&clientId=c1&page=2     |   6 |     2261.9 |  23.75 |    24.935 |  33.57 |    2.65 |
| m2    | billing/overview                                     |   6 |    2235.38 |  19.45 |    21.355 |  30.29 |    2.68 |
| r1    | users                                                |   6 |    2208.71 |  15.95 |    16.950 |  21.59 |    2.72 |

The C1 search returned page 2 with ten own titles of 120. H1 saw ten of 242 inbox records on page 2 under D1. Roster included S1 and excluded S2. S1 received its own nonempty history and 29 closed sessions. M2 saw January alone on period page 2 of 11 and no approved net on eleven calculated runs. Ten of 24 C1 drafts on page 2 had face value 1250 each. Drafts did not count toward invoiced or collected totals. R1 saw all nine accounts. This profile covers planned reads on populated tables. It does not demonstrate settled payments or approved payroll.

Across both stages 13 Docker and PostgreSQL snapshots recorded API 0–16.43% CPU and 176.1–212 MiB, database 0.04–11.99% and 129–158.9 MiB, web 0–1.17% and 56.58–60.91 MiB. Application role connections including idle ranged from five to nine. Sampling is stage-wide. [Paired results](PERF03_CONCURRENCY_ASSESSMENT.md).
