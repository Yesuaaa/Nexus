# Converyn performance benchmark results

These results come from a disposable local stack running Next.js in development mode, Express, and PostgreSQL 16. The synthetic fixture contains one staff department head, one client, one test service, 20 projects, and 20 service requests. The load levels are test assumptions. Staging measurements require an approved deployment and representative fixtures.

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

| Run | Workspace p95 | Inbox p95 | Submission p95 |
| --- | ------------: | --------: | -------------: |
| 1   |      45.14 ms |  38.44 ms |       54.56 ms |
| 2   |      55.07 ms |  45.63 ms |       67.01 ms |
| 3   |      40.82 ms |  34.69 ms |       49.68 ms |

All three runs passed, totaling 518 measured iterations with zero HTTP failures or dropped iterations. PostgreSQL confirmed 32 distinct submissions.

With Chromium running alongside the same traffic, all three workspace renders completed during the workload. Browser times ranged from 740 ms to 5.39 s, with a median of 914 ms. API p95 was 138.11 ms for workspace reads, 123.19 ms for inbox reads, and 57.49 ms for submissions. All thresholds passed and PostgreSQL confirmed 11 submissions.

## Capacity and recovery

The capacity sweep passed at 8.5, 17, and 34 requests per second, then passed at 8.5 requests per second during recovery. Submission p95 was 601 ms at 34 requests per second and 602 ms in the short recovery step, compared with 356 ms at the opening baseline.

The separate stability run held 34 requests per second for two minutes. It passed all thresholds across 4,772 iterations with zero HTTP failures or dropped iterations. PostgreSQL confirmed 283 submissions. Submission p95 was 96 ms during the opening baseline, 81 ms during sustained load, and 119, 62, and 77 ms across the three recovery windows. Each recovery window had about ten submissions.

Use 34 requests per second as the highest tested local load. Repeat on the same deployed staging build with representative fixture sizes and record API CPU, memory, and database connections alongside the k6 results before drawing deployment capacity conclusions.

The [benchmark guide](performance-benchmarks.md) lists the commands and fixture requirements. Recorded runs save the metrics and run metadata under `.tmp/performance/runs/`.
