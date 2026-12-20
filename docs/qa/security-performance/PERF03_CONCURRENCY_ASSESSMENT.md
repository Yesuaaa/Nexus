# PERF-03 · Bounded concurrent reads COMPLETE · broader stress work DEFERRED

[Run records](closure-3d338351.json) and [SHA-256 manifest](integrity.json). Prefix all lane names with `node scripts/sec01/stack.mjs`. Run numbers below refer to the one-based order of the JSON array. Run 5 benchmark, exit 0. See [admission thresholds](PERFORMANCE_TEST_PLAN.md). The observer first completed ten serial series, 60 correct results. Each stage required the same marker, network, session identities and protected digest. Six paired GETs then ran with the same two owners in separate sessions, 700 ms between pairs. The counters cover issued requests, without a claim about simultaneous SQL execution.

| Actor | GET under /api/                              |   N | Elapsed ms |   Min | Median |   Max | Reads/s |
| ----- | -------------------------------------------- | --: | ---------: | ----: | -----: | ----: | ------: |
| c1    | client/service-requests?page=2&search=Series |   6 |    2326.98 | 26.05 | 28.075 | 84.75 |    2.58 |
| c1+c2 | client/service-requests?page=2&search=Series |  12 |    4404.67 | 20.21 | 24.825 | 74.89 |    2.72 |

All 12 paired results PASS with HTTP 200, total 120, page two and ten own titles each. No error, data drift or recovery failure. Both identity reads and readiness passed immediately in the post-stage checks. No timed return-to-baseline objective was established for this paired profile. [Resource observations](PERF02_API_BENCHMARK.md). Small samples and different pacing preclude a capacity inference. No spike, sustained stress, endurance or write-load test was run.
