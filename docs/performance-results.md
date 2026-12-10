# Converyn performance benchmark results

The automated runs used a disposable local stack running Next.js in development mode, Express, and PostgreSQL 16. The synthetic fixture contained one staff department head, one client, one test service, 20 projects, and 20 service requests. The load levels were test assumptions. The manual runs used the existing local development stack and its seeded data. The manual fixture size is unknown.

All latency figures are in milliseconds unless shown in seconds. For tests with a warm-up, request counts and latency come from the measured scenario. Browser timings measure navigation to a visible seeded workspace.

## Manual runs on the local development stack

The web app was running at `http://[::1]:5174` after the local database migrations were applied. The authenticated runs used the staff department-head account.

| Run                                   | Measured requests |  Average |   Median |      p95 | HTTP failures | Dropped iterations |
| ------------------------------------- | ----------------: | -------: | -------: | -------: | ------------: | -----------------: |
| Readiness smoke                       |                 5 | 14.32 ms | 12.50 ms | 20.84 ms |             0 |                  0 |
| Project Workspace API, measured phase |               601 | 24.43 ms | 23.69 ms | 29.10 ms |             0 |                  0 |
| Department inbox API, initial run     |               600 | 21.80 ms | 19.44 ms | 33.43 ms |    13 (2.16%) |                  0 |
| Department inbox API, rerun           |               601 | 17.61 ms | 17.26 ms | 20.04 ms |             0 |                  0 |

The readiness and Project Workspace runs passed every threshold. The Project Workspace run completed 902 total iterations, including warm-up. Its measured p99 was 33.46 ms and its measured maximum was 37.79 ms.

The initial inbox run passed its latency and dropped-iteration thresholds and failed its reliability thresholds. In the measured phase, 97.83% of responses passed the populated-inbox check against a target above 99%. HTTP failures accounted for 2.16% of requests against a target below 1%. The run completed 901 iterations including warm-up and exited with code 99. The measured p99 was 44.31 ms and the measured maximum was 191.32 ms.

The Next.js development log contains 13 failures forwarding the inbox route to the API on port 3002 over about 2.4 seconds. Each entry reported a proxy `AggregateError`. The upstream cause is unknown. A later readiness probe returned HTTP 200.

The inbox rerun passed every threshold at the same five requests per second. All 601 measured responses passed the populated-inbox check, with zero HTTP failures or dropped iterations. Its measured p99 was 24.41 ms and its measured maximum was 27.07 ms. The run completed 902 total iterations including warm-up. This rerun shows that the failure did not recur during the measured window.

### Readiness troubleshooting

| Attempt                           | Result                                                                                               | Resolution                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Default web origin on port 5173   | Five failed smoke checks. The readiness path returned HTTP 500.                                      | Used the active web app on port 5174.                                                              |
| Port 5174 before migrations       | API and database connectivity checks passed. Readiness returned HTTP 503 with 11 migrations pending. | Applied the 11 migrations to the intended local development database. Readiness returned HTTP 200. |
| `localhost:5174` after migrations | k6 attempted IPv4 `127.0.0.1:5174` and all five connections were refused.                            | Used the explicit IPv6 address `http://[::1]:5174`.                                                |
| Explicit IPv6 verification        | The first smoke rerun passed all five checks at 12.87 ms p95.                                        | The manual smoke and workspace results above followed this verification.                           |

## Readiness and individual workflows

| Check                       | Result                                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Readiness                   | Passed all five probes through the web proxy                                                                     |
| Staff sign-in               | Eleven sessions opened and signed out, 165.18 ms login p95, zero HTTP failures                                   |
| Staff Project Workspace API | 600 measured requests, 37.88 ms p95, zero HTTP failures                                                          |
| Department inbox API        | 601 measured requests, 43.62 ms p95, zero HTTP failures                                                          |
| Client request submission   | Ten successful submissions, 56.18 ms p95, all ten persisted                                                      |
| Chromium Project Workspace  | Three successful renders at 744 ms, 850 ms, and 6.18 s. The longest navigation included development compilation. |

## Mixed traffic and repeatability

Each run scheduled 5 workspace reads, 3 inbox reads, and 0.5 submissions per second for 20 seconds. The fixture was rebuilt before each run.

The initial mixed run completed 101 workspace reads, 60 inbox reads, and 11 submissions. The corresponding p95 values were 66.84 ms, 67.22 ms, and 63.25 ms. All thresholds passed with zero HTTP failures or dropped iterations.

| Run | Workspace p95 | Inbox p95 | Submission p95 |
| --- | ------------: | --------: | -------------: |
| 1   |      45.14 ms |  38.44 ms |       54.56 ms |
| 2   |      55.07 ms |  45.63 ms |       67.01 ms |
| 3   |      40.82 ms |  34.69 ms |       49.68 ms |

All three runs passed, totaling 518 measured iterations with zero HTTP failures or dropped iterations. PostgreSQL confirmed 32 distinct submissions.

With Chromium running alongside the same traffic, all three workspace renders completed during the workload. Browser times ranged from 740 ms to 5.39 s, with a median of 914 ms. API p95 was 138.11 ms for workspace reads, 123.19 ms for inbox reads, and 57.49 ms for submissions. All thresholds passed and PostgreSQL confirmed 11 submissions.

## Capacity and recovery

The capacity sweep passed all four stages. It completed 1,370 measured iterations with zero HTTP failures or dropped iterations, and PostgreSQL confirmed 82 distinct submissions.

| Stage          | Target requests/s | Workspace p95 | Inbox p95 | Submission p95 |
| -------------- | ----------------: | ------------: | --------: | -------------: |
| Baseline       |               8.5 |      56.86 ms |  47.89 ms |      356.26 ms |
| Double         |                17 |      42.87 ms |  34.89 ms |      417.22 ms |
| Quadruple      |                34 |      53.66 ms |  46.31 ms |      600.73 ms |
| Short recovery |               8.5 |      35.55 ms |  29.55 ms |      601.68 ms |

The separate stability run held 34 requests per second for two minutes. It passed all thresholds across 4,772 iterations with zero HTTP failures or dropped iterations. PostgreSQL confirmed 283 submissions.

| Stage           | Workspace p95 | Inbox p95 | Submission p95 |
| --------------- | ------------: | --------: | -------------: |
| Baseline        |      68.80 ms |  55.29 ms |       95.68 ms |
| Sustained load  |      88.02 ms |  70.11 ms |       81.05 ms |
| Early recovery  |      95.22 ms |  74.27 ms |      119.00 ms |
| Middle recovery |      64.14 ms |  63.21 ms |       62.02 ms |
| Late recovery   |     126.97 ms |  66.67 ms |       77.25 ms |

Submission p95 remained elevated in the short capacity-sweep recovery. In the separate stability run it fell below that run's opening baseline by the middle window. Each stability recovery window contained about ten submissions.

Use 34 requests per second as the highest tested local load. Repeat on the same deployed staging build with representative fixture sizes and record API CPU, memory, and database connections alongside the k6 results before drawing deployment capacity conclusions.

## Recorder verification

The recorder saved JSON metrics and metadata for both a passing readiness fixture and a deliberately failing fixture. The passing run exited with code 0, and the failing run preserved k6's threshold failure code 99. These fixtures tested report generation.

The [benchmark guide](performance-benchmarks.md) lists the commands and fixture requirements. Recorded runs save the metrics and run metadata under `.tmp/performance/runs/`. Staging results remain pending.
