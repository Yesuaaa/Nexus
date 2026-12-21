# Verification results

Run from the repository root unless indicated. Expected exits are zero except for explicit denial. The following observations summarize local terminal output. No raw request bodies, logs, tokens or screenshots are retained.

| Command                                                                       | Expected                                                                                | Actual                                                 |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `node scripts/sec01/gate.mjs`                                                 | 3, deny standalone                                                                      | 3, denied                                              |
| `node scripts/qa/fixtures.mjs`                                                | One marker per rule, one known component, correct ZAP version                           | 0, all controls passed, fixture containers absent      |
| `node scripts/run-tests.mjs tests/service-verification.test.ts` from apps/api | All tests pass using PGlite                                                             | 0, six passed, pg concurrent-query deprecation warning |
| `node scripts/sec01/stack.mjs qa-ready`                                       | Admission, browser, API, database, two viewport audits, bounded k6, dashboard, teardown | 0, initial integrated run passed                       |

The sandbox initially denied Docker access and the Node test worker (exit 1). Reruns used approved local access. Fixture attempt 8d7a6882-6b4c-4904-918d-8fcc0d88067a exited 1 because Trivy vulnerability analysis needs a local database. Its containers were removed. The subsequent inventory-only run 6b9fdcb6-5598-4ba3-84dd-597f9d2b4169 passed offline. The original attempt had no advisory cache. The follow-up below verified a dedicated offline cache.

Integrated run sec01-672ebad3-ad68-40ab-9b39-240b9d54953c passed in 112.933 seconds before cleanup. All ten invalid scopes failed admission. After 197 migrations Chromium rendered login, verified nine accounts and observed zero off-origin requests. The logout and protected-state SQL checks passed. Desktop and mobile LCP measured 556.678 and 286.531 ms. The three four-request phases returned no errors with p95 of 2.807, 2.548 and 3.708 ms. The concurrent phase measured 3.970 requests/s. PostgreSQL recorded 423 additional calls, 222.333 ms execution time and two connections at sampling. Grafana returned all ten initial series. Network counters remained unchanged and the run's containers, network and volume were absent.

The next attempt sec01-97ad7145-5e04-44db-82c9-41536d7ccec7 exited 1 when HEAD changed after the mobile audit. The gate stopped before k6 and verified cleanup. Only .gitleaksignore changed between commits. The initial integrated and fixture results belong to 27cabf87.

## Preserved run on 82cbcd6c

`node scripts/sec01/stack.mjs qa-ready` exited 0 for sec01-e3ccc13d-d919-48c1-bb00-253aa0b9f995. Admission rejected ten invalid scopes. All 197 migrations, nine account checks, logout verification and protected-state checks passed. No off-origin browser requests occurred. Desktop and mobile LCP were 779.369 and 479.381 ms. The following client measurements are smoke observations under local machine load.

| Virtual users | Requests | Errors | Requests/s | p95 ms |
| ------------- | -------- | ------ | ---------- | ------ |
| 1             | 4        | 0      | 1.983      | 3.422  |
| 2             | 4        | 0      | 3.955      | 6.119  |
| 1             | 4        | 0      | 1.985      | 3.327  |

Grafana returned all eleven panels including the new CPU percentage panel. Four container averages ranged from 0.896% to 7.708% of one CPU. Memory samples ranged from 24,760,320 to 256,057,344 bytes. PostgreSQL reported 421 additional calls, 228.252 ms aggregate execution and two connections. Availability was 1. Non-loopback counters were unchanged. The stack passed after 112.141 seconds before cleanup and confirmed all owned resources absent.

`node scripts/qa/profiles.test.mjs` exited 0 with two passing profile and admission tests. `pnpm format`, `pnpm lint` and `pnpm typecheck` each exited 0. Verify the final evidence with `node scripts/qa/integrity.mjs` and require exit 0. The adjacent smoke.json holds rounded, sanitized observations.

## Follow-up verification on 82cbcd6c

All commands below ran from the repository root on 2026-12-21. Earlier smoke.json remains unchanged.

- `node scripts/qa/profiles.test.mjs` exited 0. Five tests passed, including stale and future metadata rejection, module contracts, unexpected targets, worker isolation and report field validation.
- `node scripts/qa/fixtures.mjs` exited 0 for qa.fixture=3f5a2730-2f18-4a08-84f9-e2e8d3827606. Semgrep and Gitleaks each recognized one marker, Gitleaks redaction passed, Trivy inventory contained the synthetic package and ZAP reported 2.17.1. Worker containers were absent.
- The official database download exited 0. `node scripts/qa/offline.mjs trivy` exited 0 for qa.offline=57513429-a925-41eb-9202-15720403480b with schema 2 and the synthetic component present. The temporary worker was absent.
- `node scripts/sec01/stack.mjs qa-ready` exited 0 for sec01-6f497f49-b9d7-4929-af6c-c6018a349c0c after 109.571 seconds before cleanup. Ten invalid scopes were rejected and 197 migrations ran. Nine account checks, both Lighthouse profiles, logout and protected rows passed with zero off-origin browser requests. The twelve health responses passed. The two-user phase measured 3.970 requests/s, zero errors and 3.336 ms p95. PostgreSQL recorded 420 additional calls, 241.409 ms total execution and two connections. All eleven Grafana panel queries returned values and non-loopback counters stayed unchanged. The runner verified absence of owned containers, volume and network.
- The new advisory.json pin was rechecked offline in qa.offline=3afdc695-799b-402d-b703-5dff2c7d68b1, exit 0. The worker was removed.
- `node scripts/qa/offline.mjs community` exited 0 for qa.offline=a6881f07-490a-4fc9-a4df-2702153400bd. The checksum and headless help passed under OpenJDK 21.0.13.1. The temporary worker, incomplete first download and transfer directory were removed. No edition-specific desktop session was run.
- A separate Docker inventory query found zero remaining containers for the Trivy image, including the database download worker. The advisory cache, verified JAR and runtime image were retained for reuse. No unrelated resources were removed.
- `pnpm format`, `pnpm lint` and `pnpm typecheck` exited 0. Follow-up observations are in follow-up.json beside the preserved smoke.json. The evidence manifest includes both files.
