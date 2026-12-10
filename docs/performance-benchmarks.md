# Performance benchmarks

The k6 suite measures authenticated workflows through Next.js, Express, and PostgreSQL. Each scenario uses a dedicated test account and measures one endpoint per iteration.

See the [benchmark results](performance-results.md) for the local baseline, capacity sweep, and recovery measurements.

## Run locally or in staging

1. Install [Grafana k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) and make it available on your PATH. On Windows, run `winget install k6 --source winget`.
2. Start the stack using the [local setup](../README.md#run-locally) or use a staging web origin with synthetic data. For repeatable performance comparisons, use the same staging hardware and deployment configuration each time.
3. Create or seed a dedicated `STAFF` account. Give it access to at least one project workspace and confirm the list is populated when you sign in. Record the number of workspaces visible to the account and the dataset used.
4. Run the commands below from the repository root. Use the web port so the benchmark includes the application proxy.

```powershell
$env:BENCHMARK_ORIGIN = 'http://localhost:5173'
pnpm test:perf:smoke

$env:BENCHMARK_EMAIL = Read-Host 'Benchmark staff email'
$env:BENCHMARK_PASSWORD = Read-Host 'Benchmark staff password' -MaskInput
try {
  pnpm test:perf:baseline
  pnpm test:perf:inbox
} finally {
  Remove-Item Env:BENCHMARK_PASSWORD
  Remove-Item Env:BENCHMARK_EMAIL
}
```

`-MaskInput` requires PowerShell 7. Use your shell or CI secret store to supply the password in other environments.

For the inbox run, use a staff account that heads a department with visible requests. The benchmark loads the first page with the same default filters as the portal. The account may be the same one used for Project Workspace if it can access both fixtures.

## Benchmark sign-in

With a dedicated staff test account, run `pnpm test:perf:sign-in`. For 30 seconds, the test opens one session every three seconds and signs it out. The `sign_in_ms` metric measures the login response only, with a provisional p95 target under 1,000 ms.

## Benchmark request submission

Use a disposable local stack with a dedicated client account (role `USER`) and an active test service with no active packages. Link the service to a department with an active head. Set `BENCHMARK_EMAIL` and `BENCHMARK_PASSWORD` to the client credentials and `BENCHMARK_SERVICE_ID` to the test service ID.

```powershell
pnpm test:perf:submission
```

The write benchmark uses a loopback web origin and submits ten requests with distinct submission keys through the client API. All ten must return HTTP 201 and a submitted request, with p95 under 1,000 ms. The requests and their audit records persist in the disposable database, so restore the fixture between runs when comparing results.

## Run mixed traffic

On the same disposable local stack, set `BENCHMARK_EMAIL` and `BENCHMARK_PASSWORD` for a staff department head who can see both workspaces and inbox requests. Set `BENCHMARK_CLIENT_EMAIL` and `BENCHMARK_CLIENT_PASSWORD` for the client account and `BENCHMARK_SERVICE_ID` for the active test service.

```powershell
pnpm test:perf:mixed
```

For 20 seconds, k6 runs all three workflows concurrently. The initial traffic mix is 5 workspace reads and 3 inbox reads per second, plus 1 submission every 2 seconds. These rates are test assumptions. The run schedules about 10 writes and uses the same fixture reset procedure as the submission benchmark.

The summary reports p95 latency and response checks for each workflow. Reads must stay under 500 ms p95 and writes under 1,000 ms p95, with zero dropped iterations. Compare each read against its individual baseline on the same stack and dataset.

## Run a short capacity sweep

Use the same disposable local stack and credentials as the mixed run.

```powershell
pnpm test:perf:capacity
```

Each step runs for 20 seconds, with up to six seconds for in-flight requests before the next step. The sweep takes about 1 minute and 40 seconds plus setup.

| Step      | Workspace reads/s | Inbox reads/s | Submissions/s | Total requests/s |
| --------- | ----------------: | ------------: | ------------: | ---------------: |
| Baseline  |                 5 |             3 |           0.5 |              8.5 |
| Double    |                10 |             6 |             1 |               17 |
| Quadruple |                20 |            12 |             2 |               34 |
| Recovery  |                 5 |             3 |           0.5 |              8.5 |

Read the thresholds for each step and workflow. Identify the highest tested rate that meets the latency and response checks with zero dropped iterations, then compare recovery latency against the opening baseline. The sweep schedules approximately 80 submissions. Reset the disposable database before repeating it.

## Measure stability and recovery

Use the mixed run's disposable local stack and credentials, then run `pnpm test:perf:stability`. Start with 20 seconds at 8.5 requests per second, hold 34 requests per second for two minutes, then return to 8.5 requests per second in three 20-second windows. Each stage has six seconds for in-flight requests before the next begins. Budget about four minutes plus setup and reset the fixture after the approximately 280 scheduled submissions.

Compare submission p95 in the early, middle, and late recovery windows with the opening baseline. The latency thresholds continue to enforce the absolute response-time targets. A passing threshold can still show elevated recovery latency, especially with about ten submissions per recovery window.

## Measure a browser page load

Install Chromium or Chrome and make it discoverable by k6. Set the staff benchmark credentials and set `BENCHMARK_WORKSPACE_NAME` to the exact name of a workspace visible on the first Project Workspace page. Then run `pnpm test:perf:browser`, or use `pnpm test:perf:record browser` to keep the JSON summary.

The runner signs in before timing and opens Project Workspace three times, each in a fresh browser context. `workspace_visible_ms` measures from navigation until the named workspace becomes visible. Every iteration must render the row. Compare the median and range across repeated runs, and use the same browser and deployed build for comparisons. Local Next.js development runs can include compilation on the first navigation.

On a disposable local stack, `pnpm test:perf:mixed-browser` runs the same browser check during the 20-second mixed read/write workload. Set the mixed workload's client credentials and fixture variables as well. All three browser iterations must finish within the workload window.

## Record a comparable run

Set the same origin and credentials you use for the chosen profile. Add labels for the environment and fixture, then run the profile through the recorder.

```powershell
$env:BENCHMARK_ENVIRONMENT = 'staging'
$env:BENCHMARK_FIXTURE = 'benchmark-v1, 200 visible workspaces, 500 inbox requests'
$env:BENCHMARK_DEPLOYMENT_REVISION = 'deployed revision or image tag'
pnpm test:perf:record inbox
```

The recorder accepts `smoke`, `baseline`, `inbox`, `submission`, `mixed`, `capacity`, `stability`, `browser`, `sign-in`, and `mixed-browser`. It writes a fresh directory under `.tmp/performance/runs/` with `run.json` and the [k6 JSON summary](https://grafana.com/docs/k6/latest/using-k6/k6-options/reference/#summary-export). The metadata records the local commit, whether the working tree had changes, the optional deployed revision, the k6 version, the environment and fixture labels, and the process exit status. Keep passwords and tokens out of labels.

Repeat the same profile three times on the same deployment and fixture, resetting the fixture between write runs. Compare the per-scenario p95, checks, and dropped iterations across runs. Keep threshold failures in the results. If k6 exits before producing a summary, use the exit status in `run.json` to identify the incomplete run.

## Read the results

- The smoke test makes five readiness requests. Every response must be HTTP 200 with `status: "ok"`.
- Each read baseline signs in once, verifies the account and fixture, warms up for one minute, and measures two minutes at five requests per second. Each schedules 600 measured iterations and signs out afterward. A run takes about three and a half minutes plus setup.
- Use the metrics tagged `scenario:baseline` to interpret pass/fail. The initial thresholds are p95 under 500 ms, fewer than 1% HTTP failures, more than 99% valid workspace responses, and zero dropped iterations. These are provisional targets. The unfiltered summary also includes setup, warm-up, and logout traffic.

Use longer runs with representative data to measure sustained capacity and stability. Use a separate browser scenario to measure page rendering.
