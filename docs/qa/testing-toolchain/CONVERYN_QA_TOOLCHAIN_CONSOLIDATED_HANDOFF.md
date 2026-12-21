# Converyn QA toolchain handoff

## Executive summary

The shared synthetic workflow passed again on 82cbcd6c on 21 December 2026. Nine accounts, twelve health requests and eleven dashboard queries passed. The runner removed its disposable resources. The original integrated evidence is retained alongside the new run.

**Readiness is partial.** All ten requested tools plus PostgreSQL have local artifacts and bounded checks. The Burp Desktop portable installation passed headless help on Java 21. Community edition selection and GUI compatibility still require a human. ZAP verified isolation and version only. Application scanning and proxy assessment remain blocked. Semgrep and Gitleaks processed only synthetic markers. Trivy parsed an invented dependency with a pinned offline advisory snapshot. Refresh it at the recorded expiry before relying on another run.

## Reproduction order

Use PowerShell in the repository root with Docker Desktop, Node 24, the pinned images and the two local caches described below. Each check can run independently. Treat an unexpected exit as a failure of that lane. Do not repin an unreviewed revision or use another target.

```powershell
node scripts/qa/integrity.mjs
node scripts/qa/profiles.test.mjs
node scripts/qa/fixtures.mjs
node scripts/qa/offline.mjs trivy
node scripts/qa/offline.mjs community
Push-Location apps/api
try { node scripts/run-tests.mjs tests/service-verification.test.ts } finally { Pop-Location }
node scripts/sec01/stack.mjs qa-ready
```

## Tool inventory

All Linux tools below reuse the local Docker Desktop desktop-linux cache. Resolve exact sha256 IDs in scripts/qa/fixtures.mjs, scripts/qa/ready.mjs and scripts/sec01/stack.mjs. Version mapping uses docs/qa/security-performance/TOOL_INVENTORY.md and the current digest matches. The ZAP version and browser, database and audit versions are checked at runtime. The follow-up added the advisory cache and an isolated Temurin runtime. No global installation or detached signature verification.

| Tool and metadata version                 | Source and dependency                                   | Configuration and highest demonstrated state                                              |
| ----------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Semgrep CE 1.189.0                        | semgrep/semgrep                                         | Local generic rule, SMOKE VERIFIED                                                        |
| Trivy 0.77.0                              | aquasec/trivy                                           | CycloneDX and pinned offline advisory lookup SMOKE VERIFIED                               |
| Gitleaks 8.30.0                           | ghcr.io/gitleaks/gitleaks                               | Local marker rule and redaction, SMOKE VERIFIED                                           |
| ZAP 2.17.1                                | ghcr.io/zaproxy/zaproxy with bundled Java               | INSTALLED, isolation and version verified. Dynamic use BLOCKED                            |
| Burp Desktop 2026.12.4 for Community      | PortSwigger unified portable JAR and Eclipse Temurin 21 | INSTALLED, headless help SMOKE VERIFIED. MANUAL VERIFICATION REQUIRED for edition and GUI |
| k6 2.4.0                                  | grafana/k6, observer loopback                           | SMOKE VERIFIED for health only                                                            |
| Lighthouse 13.9.1                         | local SEC-01 observer with Puppeteer and Chromium       | SMOKE VERIFIED for two viewports                                                          |
| Playwright 1.64.1, Chromium 156.0.8078.80 | observer based on Microsoft Playwright noble            | SMOKE VERIFIED                                                                            |
| Prometheus 3.5.0                          | prom/prometheus with ephemeral TSDB                     | SMOKE VERIFIED for private scrape                                                         |
| Grafana 12.2.0                            | grafana/grafana, local Prometheus                       | SMOKE VERIFIED for provisioned dashboard                                                  |
| PostgreSQL 16.16, pg_stat_statements 1.10 | postgres:16, preload, extension and migration image     | SMOKE VERIFIED                                                                            |

Installed means a matching local artifact. Configured means a profile exists. Smoke verified requires an observed control. Ready for module testing requires the applicable checks and teardown in the results below. Each status applies only to its stated scope. Windows k6 2.4.0 is also installed and unused.

**READY FOR MODULE TESTING** applies to the shared browser, Express, database, bounded performance and batch monitoring infrastructure after the successful integrated check. Each new domain still needs its own expected outcomes and business workloads. The three static controls are configured for synthetic use only.

## Verification results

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

### Preserved run on 82cbcd6c

`node scripts/sec01/stack.mjs qa-ready` exited 0 for sec01-e3ccc13d-d919-48c1-bb00-253aa0b9f995. Admission rejected ten invalid scopes. All 197 migrations, nine account checks, logout verification and protected-state checks passed. No off-origin browser requests occurred. Desktop and mobile LCP were 779.369 and 479.381 ms. The following client measurements are smoke observations under local machine load.

| Virtual users | Requests | Errors | Requests/s | p95 ms |
| ------------- | -------- | ------ | ---------- | ------ |
| 1             | 4        | 0      | 1.983      | 3.422  |
| 2             | 4        | 0      | 3.955      | 6.119  |
| 1             | 4        | 0      | 1.985      | 3.327  |

Grafana returned all eleven panels including the new CPU percentage panel. Four container averages ranged from 0.896% to 7.708% of one CPU. Memory samples ranged from 24,760,320 to 256,057,344 bytes. PostgreSQL reported 421 additional calls, 228.252 ms aggregate execution and two connections. Availability was 1. Non-loopback counters were unchanged. The stack passed after 112.141 seconds before cleanup and confirmed all owned resources absent.

`node scripts/qa/profiles.test.mjs` exited 0 with two passing profile and admission tests. `pnpm format`, `pnpm lint` and `pnpm typecheck` each exited 0. Verify the final evidence with `node scripts/qa/integrity.mjs` and require exit 0. The adjacent smoke.json holds rounded, sanitized observations.

### Follow-up verification on 82cbcd6c

All commands below ran from the repository root on 2026-12-21. Earlier smoke.json remains unchanged.

- `node scripts/qa/profiles.test.mjs` exited 0. Five tests passed, including stale and future metadata rejection, module contracts, unexpected targets, worker isolation and report field validation.
- `node scripts/qa/fixtures.mjs` exited 0 for qa.fixture=3f5a2730-2f18-4a08-84f9-e2e8d3827606. Semgrep and Gitleaks each recognized one marker, Gitleaks redaction passed, Trivy inventory contained the synthetic package and ZAP reported 2.17.1. Worker containers were absent.
- The official database download exited 0. `node scripts/qa/offline.mjs trivy` exited 0 for qa.offline=57513429-a925-41eb-9202-15720403480b with schema 2 and the synthetic component present. The temporary worker was absent.
- `node scripts/sec01/stack.mjs qa-ready` exited 0 for sec01-6f497f49-b9d7-4929-af6c-c6018a349c0c after 109.571 seconds before cleanup. Ten invalid scopes were rejected and 197 migrations ran. Nine account checks, both Lighthouse profiles, logout and protected rows passed with zero off-origin browser requests. The twelve health responses passed. The two-user phase measured 3.970 requests/s, zero errors and 3.336 ms p95. PostgreSQL recorded 420 additional calls, 241.409 ms total execution and two connections. All eleven Grafana panel queries returned values and non-loopback counters stayed unchanged. The runner verified absence of owned containers, volume and network.
- The new advisory.json pin was rechecked offline in qa.offline=3afdc695-799b-402d-b703-5dff2c7d68b1, exit 0. The worker was removed.
- `node scripts/qa/offline.mjs community` exited 0 for qa.offline=a6881f07-490a-4fc9-a4df-2702153400bd. The checksum and headless help passed under OpenJDK 21.0.13.1. The temporary worker, incomplete first download and transfer directory were removed. No edition-specific desktop session was run.
- A separate Docker inventory query found zero remaining containers for the Trivy image, including the database download worker. The advisory cache, verified JAR and runtime image were retained for reuse. No unrelated resources were removed.
- `pnpm format`, `pnpm lint` and `pnpm typecheck` exited 0. Follow-up observations are in follow-up.json beside the preserved smoke.json. The evidence manifest includes both files.

## QA toolchain master plan

The baseline is the initially clean branch `440-testsec-security-penetration-performance-and-reliability-phases` at `27cabf877abd9b4c518fbaac3be100ef37e9f671` on 2026-12-21. This is a local working-tree implementation. No agent commit, branch switch, merge, production change or deployment.

The goal is reproducible synthetic readiness. Run the fixture controls and Express/PGlite independently, then admit a disposable stack and require both positive observations and teardown. Record failures separately from coverage. Stop before Department Management, PG-028, historical data, real integrations, stress, spike, endurance or offensive testing.

The security-performance inventory's initial missing-tool list predates its pinned-image appendix. The current cache matches the latter for the reused tools. SEC-01's standalone smoke.js intentionally refuses execution. Its historical stack modes target 3d338351. The new qa-ready action has its own revision and reuses the image, transport, fixture, admission and cleanup code. Historical assessments and page-specific Playwright configs stay separate. Neither historical passes nor fixture markers establish current security coverage.

During verification HEAD advanced externally to `82cbcd6c62b836bdbb14aa499ecd29bd10285fba`. The only changed file was .gitleaksignore. The gate rejected the transition mid-run. The reviewed new revision is pinned in scripts/sec01/gate.mjs. The synthetic Gitleaks worker never mounts the checkout.

## Environment setup

Use the repository root on Windows with Node 24, workspace dependencies, Git, Docker Desktop Linux containers and the pinned image cache. Confirm the branch and revision with `git status -sb` and `git rev-parse HEAD`. Run `node scripts/sec01/stack.mjs qa-ready` without target arguments or Docker overrides. Missing images fail closed. On a new host import matching verified offline images and compare full IDs before execution.

The cached API, web and migration images carry build revision 38c70b00a20924e01cb4d81001cccb5386acbb13. The only excluded build diff is apps/api/tests/service-verification.test.ts. Dirty application inputs or lock changes fail admission. For another revision review build inputs, update qaRevision and regenerate image pins if inputs changed. Never substitute a moving tag.

The stack creates a unique isolated internal bridge with PostgreSQL listening on loopback, an independently checked cluster ID, database sec01, role qa_app and run marker. It migrates before seeding, checks integrations and email settings and shares a read-only Unix socket endpoint with the network-disabled observer. Only Next.js on observer loopback port 5173 is forwarded. API and database ports must be unreachable there. No host listeners. Require unchanged non-loopback counters, protected rows and successful log checks.

Each primary container gets one CPU, 256 PIDs and 768–2048 MiB. Timed commands bound stack life. The runner checks run labels, removes its own containers, socket volume and network and checks all three inventories. After interruption inspect only resources with the printed converyn.run label and confirm exact IDs and names before individual cleanup. Never prune.

## Static tooling

Run `node scripts/qa/fixtures.mjs`. The runner accepts no repository or target input. It creates disposable, network-disabled containers with no host mounts, one CPU, 1 GiB, 128 PIDs, dropped capabilities and a 45-second CLI timeout. The driver prints digest-bound JSON success records and checks container absence. A failed control sets a nonzero exit while allowing independent tools to run.

Semgrep uses a local generic marker rule with metrics and version checks off. Gitleaks uses a synthetic literal rule and full redaction. Require exactly one match for each. Trivy must find qa-fixture in the CycloneDX components of an invented npm lock. Raw tool reports stay inside the worker or in memory. Direct dependency declarations and the lockfile hash are in integrity.json. The image inventory is in the pinned runner constants and tool table. No application, container vulnerability or secret assessment was performed. Broad assessment is BLOCKED.

For review, record the revision, digest, rule ID, sanitized location, disposition, reviewer and expiry. Reproduce disputed detections with a harmless minimal example. Require independent review before accepting a false positive and retest after a rule change. Never publish source fragments, credentials, full scanner output or broad suppressions.

### Control verification on 82cbcd6c

The marker rules now run with clean controls. Semgrep must report both files scanned and one positive on sample.txt. Gitleaks must return one expected rule and omit the literal marker from the entire JSON report. The output formatter permits only tool, digest, numeric exit and expected outcome. It discards raw stderr. This tests reporting for synthetic content. It makes no claim about production secrets or rule coverage.

### Offline advisory database

The pinned Aqua 0.77.0 image downloaded schema 2 from `ghcr.io/aquasecurity/trivy-db:2` at 2026-12-21 13:20:56 UTC. [Aqua's database guidance](https://trivy.dev/docs/latest/advanced/self-hosting/) describes this registry and offline layout. The local trivy.db was 1,969,504,256 bytes with SHA-256 `6d344b2fc8d7d76c7ef3bf17898cbe2de716dbedc51fe0137f2ec6ba58f22e31`. This is a local integrity pin after download from the official repository. No detached vendor signature was checked.

Updated 2026-12-21 11:02:03 UTC. The driver rejects this snapshot from **2026-12-22 11:02:03 UTC** at the recorded fractional second, or if timestamps, schema or digest differ. Run `node scripts/qa/offline.mjs trivy` with the local ignored cache. It mounts only the db directory read-only with network none, forces memory caching, disables updates and requires the synthetic package in the JSON inventory. This verifies database compatibility without examining any application dependency.

To refresh, use a new folder under .local-testing/qa-cache. The following PowerShell provisioning command needs registry access. Never attach the repository or a target during download.

```powershell
$name = 'trivy-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
$folder = New-Item -ItemType Directory -Path ".local-testing/qa-cache/$name" -ErrorAction Stop
$image = 'sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36'
docker --context desktop-linux run --rm --pull=never --cap-drop=ALL --security-opt=no-new-privileges --memory=2g --cpus=1 --pids-limit=96 --mount "type=bind,src=$($folder.FullName),dst=/cache" $image image --cache-dir /cache --db-repository ghcr.io/aquasecurity/trivy-db:2 --download-db-only --no-progress --timeout 4m
if ($LASTEXITCODE -ne 0) { throw 'Database download failed' }
Get-Content "$folder/db/metadata.json"
Get-FileHash "$folder/db/trivy.db"
```

After reviewing timestamps, schema and origin, record the folder name, exact metadata and lowercase SHA-256 in scripts/qa/advisory.json. Re-run the contract and offline checks before updating the evidence manifest. Keep prior evidence separate.

## Dynamic and manual boundaries

ZAP was invoked only for its version on network none. The gate rejects scan actions and arbitrary origins. There is no scanner route, proxy listener or host CA change. Dynamic assessment remains BLOCKED. The approved browser workload uses ephemeral synthetic accounts after independent network, origin and database checks. Browser authorization does not admit another tool.

Before startup, controls.mjs independently checks the created fixture container's identity, run label, user, lack of mounts, network mode, ports, capabilities, security options and limits. The worker checks for no default route and no socket. Only the pinned version command runs for ZAP. The scope contract rejects zap, burp, scan, arbitrary origins, additional fields and stale revisions. This verifies denial. No scanner is admitted to Converyn, including the synthetic stack. No proxying, active or passive application assessment, or real credentials are involved.

### Burp Community readiness

The [PortSwigger downloads page](https://portswigger.net/burp/downloads) and release metadata identify a unified Desktop JAR for 2026.12.4. The first transfer timed out (curl exit 28). Retrying with HTTPS ranges assembled 837,335,212 bytes and matched the vendor SHA-256 `52c8562165b23322092c1e670966a342f430e8131eec811bf90cd70530dac87c`. The portable installation lives in the ignored .local-testing/qa-cache/community-2026.12.4/community.jar. For another lab obtain the same Desktop release from PortSwigger and verify that digest. The [vendor Java requirements](https://portswigger.net/burp/documentation/desktop/troubleshooting/launch-from-command-line) specify Java 21 minimum. Docker pulled eclipse-temurin:21-jre-jammy with digest `sha256:c49679030e6d840bd2ec87f6f0fe4bef44f788db4b80128c2b09f71563aa1a7f`.

The offline.mjs community profile checks the binary hash and mounts only that file read-only. The runtime has network none, an ephemeral home, no published ports, one CPU, 2 GiB and 128 PIDs. Its only Burp action is headless help with a 45-second timeout. The cached artifact and JRE are reusable provisioning assets. They are outside the evidence manifest and require their independent pins.

#### Manual record still required

1. An operator must confirm that the disposable offline desktop has no shared profile, project data, trusted CA changes, external route or application connection.
2. Review the vendor terms and decide on acceptance personally. Confirm Community in the UI and record the edition, exact build and Java version. No licensed activation or account sign-in is part of this lane.
3. In an empty temporary session confirm that listeners, integrations and extensions are disabled. Record only the outcome, operator and time. Stop if isolation cannot be demonstrated.
4. Close the session, discard its temporary home and confirm no processes, listeners or exported traffic remain. Attach the manual result separately. Converyn compatibility through a proxy remains unverified and blocked.

## Performance profiles

In scripts/qa/ready.mjs the shared profile runs Lighthouse on /login with desktop and mobile emulation and provided throttling. Require positive LCP under 30 seconds, correct final path and no external requests. These are functional guardrails. A single observation cannot set an application budget.

The k6 phase uses only /api/health through the web proxy with 1, 2 and 1 virtual users for baseline, small concurrent work and return to baseline. Each phase requires four responses, status 200, JSON status ok, no redirect, zero errors and p95 below 1 second. Each request has 2 seconds, each phase 12 seconds and no grace period. Abort on invalid response. Workers are limited to 512 MiB, one CPU and 128 PIDs. Check memory under 95% of each primary limit at sampling points, positive database call delta and under 5 seconds aggregate execution time for the observed window.

Edit the reviewed limits object for future budgets. Keep workload and endpoint changes separately reviewed. Module profiles supply navigation and workload shapes. Business-specific API assertions still need fixtures and expected results. No saturation, outage injection, endurance or capacity conclusions.

## Monitoring and dashboards

The monitor function provisions Prometheus and Grafana inside the observer's network namespace after the workload. Loopback ports 9170, 9090 and 3000 are private. The exporter serves only numeric measurements. A random temporary Grafana administrator credential is supplied at launch. No persistent dashboard or host access remains.

The Synthetic workload dashboard is generated from measured series. The observer creates a Prometheus datasource, saves and reloads the dashboard and queries every panel through the Grafana proxy. A missing series fails verification. Prometheus scrapes every second. Evidence is the sanitized panel output and run ID. The check covers provisioning and data access, without visual inspection.

Interpret each series as a batch snapshot. p95_ms, requests, errors and rps describe the concurrent health phase. available summarizes successful health checks. queries and query_ms are qa_app deltas including browser traffic. connections includes the sampling session. memory_bytes and cpu_seconds_total are cgroup measurements by container. cpu_percent averages consumption over the workload window including admission overhead. Peak memory, continuous uptime, server-side route histograms, background queue times and per-query attribution need separate instrumentation. Do not infer them from repeated scrapes.

## Browser and database fixtures

From apps/api run `node scripts/run-tests.mjs tests/service-verification.test.ts` for the existing offline Express workflow fixture backed by PGlite. Keep dependent writes transactional. Use the shared tests/support/pglite-app.ts harness for new backend suites. Web unit and Playwright cases remain in apps/web/test and apps/web/e2e. The Docker probe uses the SEC-01 Playwright helper directly and avoids page-specific historical runners.

The stack seeds nine random-password accounts, two departments, four employees, a service and two client requests. c1 and c2 are separate users, s1 and s2 staff, h1 and h2 department heads with STAFF role, m1 and m2 HR and payroll admins, r1 superadmin. Helpers check same-origin browser fetch results, user identity, permissions, client visibility, workload access and logout. Database checks independently require eight distinct active session owners, no remaining c2 session and unchanged protected rows. The browser blocks service workers and off-origin requests. Authenticated Lighthouse state uses sessionStorage. Capture only aggregate checks, metrics and fixture aliases.

For new coverage select a reviewed profile from scripts/qa/modules.mjs inside the admitted runner. Add deterministic domain records, browser response witnesses, independent before and after SQL and an expected denial for the peer where applicable. Reuse the existing migration and cleanup lifecycle. Never source a historical datasource.

## Module integration

Each row inherits Express/PGlite, Playwright/Chromium, SQL state checks, desktop and mobile Lighthouse, k6 baseline/concurrent/recovery and Prometheus/Grafana snapshots. Require correct status and shape, authorized visibility, protected-state invariance for denied actions, thresholds and complete teardown. Save sanitized browser/API observations, SQL deltas, timing summaries and panel values. Share dependency inventory only at matching revision and scope. Static fixtures are tool controls. ZAP and Burp assessments remain blocked across all rows.

| Module and profile                           | Candidate actors | Additional evidence and acceptance             |
| -------------------------------------------- | ---------------- | ---------------------------------------------- |
| Service Management, service                  | c1/c2            | Own requests visible, peer rows absent         |
| Department Management, department            | r1/c1            | Membership counts agree with permitted scope   |
| Employee Management, employee                | m1/c1            | HR fields visible only with applicable grant   |
| Account and Permission Management, account   | r1/s1            | Role and active state preserved on self edits  |
| Project Management, project                  | s1/c1            | Workspace rows agree with assignments          |
| Attendance, Leave and Scheduling, attendance | s1/c1            | Calendar dates and balances reconcile          |
| Payroll Management, payroll                  | m2/m1            | Payroll scope and synthetic totals reconcile   |
| Billing and Financial Management, billing    | r1/c1            | Ledger balances match without provider calls   |
| Shared system features, shared               | anonymous/c1     | Login renders, session and health checks agree |
| Cross-module integration, integration        | h1/s1            | Request and downstream status changes agree    |

These are integration candidates. Verify entitlements and expected responses for each feature before execution. Only shared readiness and existing fixture controls were selected here.

## Progress ledger

| Work   | Outcome and follow-up                                                                    |
| ------ | ---------------------------------------------------------------------------------------- |
| QA-T01 | Reconciled cache, old revision gates, observer helpers, database and historical profiles |
| QA-T02 | Cached tools reused. Advisory snapshot verified. Headless help passed. GUI pending       |
| QA-T03 | Added qa-ready admission, checked disposable stack and teardown                          |
| QA-T04 | Verified marker and inventory controls. No application security assessment               |
| QA-T05 | Verified worker isolation, version and denial. Dynamic and manual lanes blocked          |
| QA-T06 | Bounded health and login profiles passed. Business workloads deferred                    |
| QA-T07 | Private scrape and dashboard queries verified. Continuous monitoring remains open        |
| QA-T08 | Reused nine actors, browser helper, SQL and PGlite fixtures                              |
| QA-T09 | Integrated pass and drift rejection recorded with separate run identifiers               |
| QA-T10 | Ten profile contracts and acceptance matrix supplied. No new module program started      |

For reuse, verify `node scripts/qa/integrity.mjs` before consuming the evidence. The manifest covers the runner files, selected dependencies and reports with LF-normalized SHA-256. It detects drift but provides no signature. After a reviewed rerun, update the reports and use `node scripts/qa/integrity.mjs --write` at the pinned HEAD to seal the new snapshot. Retain previous evidence separately.

Next steps are to complete the manual desktop readiness record, refresh the advisory pin before reuse when expired and define domain-specific assertions before scheduling new work. Dynamic assessment remains disabled.
