# Disposable lab runbook

**Only the database slice is operational.** From the repository root use Node 24 and the verified local Docker Desktop Linux engine. No Docker endpoint overrides. Verify the cached postgres image ID matches scripts/sec01/lab.mjs. No pull fallback. Use a trusted single-operator engine. Do not load repository environment files.

```powershell
node scripts/sec01/lab.mjs
```

This single command starts, verifies and tears down the DB. It prints the random converyn.run label value, pinned image ID, network and container IDs, SQL identity and cleanup result. Require exit zero and every checkpoint. The bridge is internal with isolated gateway and IPv6 disabled. The only allowed member is the DB. No port publishing, host bind, provider secret or application. Only local socket SQL and loopback readiness are intended. Random bootstrap password supplied through environment. Never retain raw inspect or environment dumps. Trusted daemon administrators can inspect container environment.

1 CPU, 512 MiB, 100 PIDs, 256 MiB data tmpfs, 150 second process timeout, 20 second Docker call limit, 30 readiness attempts at one second intervals. SQL checks current database, user, owner, listener, cluster ID and empty public tables before synthetic writes. A fresh connection reads the UUID marker and aggregate statement availability. No Prisma CLI. Identity failure stops work.

On interruption use the recorded full IDs and run label. Confirm context endpoint first. Check ownership and absence of foreign network members. Run removal lines only for surviving resources with matching ID, name and label. Never prune. Requery all three inventories and require empty output. An interrupted timeout can leave a stopped container or network.

```powershell
docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
docker --context desktop-linux ps -a --no-trunc --filter "label=converyn.run=$run"
docker --context desktop-linux network ls --no-trunc --filter "label=converyn.run=$run"
docker --context desktop-linux volume ls --filter "label=converyn.run=$run"
docker --context desktop-linux container rm -fv $containerId
docker --context desktop-linux network rm $networkId
```

## Application admission still blocked

Require a reviewed clean export of the recorded Git tree, excluding secrets, local env files, historical QA artifacts and test credentials. Supply trusted offline Linux dependencies matching the lockfile. The root Dockerfile performs network installs, so do not build it directly here. Reproduce API build and standalone Next build with API_PROXY_TARGET=http://127.0.0.1:3001 in an offline builder. Record revision and lock hashes, image IDs and build logs. Never substitute November images.

Implement a separate reviewed namespace with no external interface, no host mounts, no published ports, no Docker socket and no inherited env. Allow web to API on 3001, API to DB on 5432, observer to web on 5173 and health only on 3001. Require enforced per-process filtering, deny all other traffic including DNS, verify rules before attaching clients. No external probes. Set both DATABASE_URL and DIRECT_URL explicitly to the same newly verified scratch database. Use a separate least-privilege app role, synthetic JWT secret, disabled AUTH_EMAIL_ENABLED, no delivery, storage or payment keys. Verify DB identity from the migration and application contexts before admitting reviewed local migrations and synthetic actors. Require health and ready responses through direct and rewritten paths and a matching marker. Record resource IDs and cleanup as for the DB. None of these application checks has run.

## Future observer commands

Only inside that verified lab after authorization. Never invoke against host loopback. Passive review uses locally captured sanitized observations only. No active testing configured. Playwright requires a dedicated lab config without dotenv, stored traces or webServer fallback and a reviewed synthetic spec. Those inputs are pending. Lighthouse requires the approved browser and enforced request budget. The smoke script has a manual interlock, which alone cannot verify isolation.

```sh
playwright test --config /observer/lab.config.ts /observer/session.spec.ts --workers=1
lighthouse http://127.0.0.1:5173/login --output=json --output-path=/private/login.json --no-enable-error-reporting
k6 run --no-usage-report -e SEC01_APPROVED=isolated-observer scripts/sec01/smoke.js
```

For reviewed local report integrity use the following from the root. Retain the returned table with the run record outside tracked reports. Never publish raw results.

```powershell
Get-ChildItem docs/qa/security-performance,scripts/sec01 -File | Get-FileHash -Algorithm SHA256 | Select-Object Hash,Path
```

Refer to [offline tools](TOOL_INVENTORY.md) and [disabled performance profiles](PERFORMANCE_TEST_PLAN.md).

Generate a local JSON integrity report with `node scripts/sec01/report.mjs`. It hashes the seven documents and three scripts and includes Git HEAD. It does not inspect raw logs or certify runtime outcomes.

## Current admission gate

This section supersedes the earlier observer examples. The previous smoke environment switch no longer works. Do not invoke archived commands. Keep the prior database-only runner separate from application readiness. No stack launcher or runtime attestation verifier has been approved.

From a PowerShell repository root, run these local checks individually and record each exit.

```powershell
./scripts/sec01/inventory.ps1
node scripts/sec01/cache.mjs
node scripts/sec01/gate.mjs
node scripts/sec01/report.mjs --verify
```

inventory.ps1 checks the Docker Desktop endpoint and hashes the sorted inventory of local resource IDs and volume names without logging names. Compare before and after along with counts. cache.mjs compares Linux x64 glibc package keys from both lock sections with the Windows pnpm v11 SQLite index in read-only mode. Exit 2 means missing entries. It cannot attest file completeness or execute builds. gate.mjs requires the pinned HEAD, clean tracked tree, exact lock hash and no arguments. It denies all execution with exit 3 pending independent runtime observations. It accepts no JSON attestation, host override or environment unlock. It cannot return an approval. Do not chain these commands as an automatic launcher.

Before replacing the denial, implement fresh independent checks of image and source provenance, allowed endpoints, container labels, namespace membership, internal routes, integration evidence, DB identity, fixture set, resource limits, rate enforcement and deadline. Missing, stale or mismatched values must deny launch. Require negative tests per condition and independent review. No active scanner configuration is included.

report.mjs now checks the archived original manifest and all prior file bytes before emitting a replacement manifest. Use --verify to compare the current 15 entries. checkpoint-01.json contains the original UTF-8 file strings, including original byte order marks where present. It is evidence only.

## Revision-bound readiness runner · 38c70b00

This supersedes the earlier application block and hypothetical observer commands. From the workspace root with the four [pinned QA images](SEC01_FULL_STACK_READINESS_REPORT.md) present on the verified desktop-linux engine, use the following commands.

```powershell
./scripts/sec01/inventory.ps1
node scripts/sec01/report.mjs --verify
node scripts/sec01/stack.mjs
./scripts/sec01/inventory.ps1
```

stack.mjs accepts no target arguments. It checks HEAD, Git status of the application inputs, lock hash, local engine, image IDs and revision labels. It creates a UUID-labelled internal bridge with isolated gateway, DNS set to loopback and no published ports. All workers share the database network namespace. No host mounts or Docker socket. A temporary migration worker verifies the owner and cluster before running Prisma against loopback. It exits before the least-privilege application login is used. Secrets are generated in memory and never included in retained logs. Docker administrators remain trusted.

The DB has 768 MiB, API and migration worker 1 GiB each, web 2 GiB and observer 1.5 GiB. Each gets one CPU and 256 PIDs. DB tmpfs 512 MiB. Process limits are 240, 180, 120, 150 and 120 seconds for DB, API, migrator, web and observer. Runner checks elapsed time against 210 seconds. Docker calls have a 60-second timeout. Browser contexts execute sequentially. No performance mode.

gate.mjs denies standalone execution (exit 3). The internal readiness check uses fresh identity, fixture and resource assertions. browser.cjs runs inside the observer, restricts page requests to the local web origin and uses isolated contexts. No user-provided target or bearer token. The smoke interlock is unchanged. The shared namespace allows internal loopback ports at the OS layer. Do not attach a scanner to it. A future observer needs separate enforced port scope and egress telemetry before dynamic use.

On normal exit or caught error the runner removes only container IDs with matching names and labels and its own verified network. After interruption independently recheck the printed UUID with the earlier recovery steps. No global cleanup. Build resources and checksums are recorded in the [readiness report](SEC01_FULL_STACK_READINESS_REPORT.md). The new manifest includes 21 files. Prior manifest and prior scripts are retained in Git at 38c70b00. The original eleven remain in checkpoint-01.json.

## 65046bcc · isolated browser transport

This supersedes the shared observer topology. The API, web and disposable DB still use one internal namespace. The Chromium container uses Docker network none, drops all capabilities and mounts only the labelled socket volume read-only. The web side creates /handoff/web.sock in a 1 MiB tmpfs-backed local volume. scripts/sec01/transport.cjs links observer loopback 5173 to web loopback 5173 with no selectable upstream. Two web-side and one browser-side loopback listeners are audit witnesses only. No management socket or published ports.

Run node scripts/sec01/stack.mjs without arguments from the pinned checkout. Its preflight checks unchanged application build inputs against 38c70b00 before accepting the original image labels. It verifies both live namespaces and socket contents, compares the observed port matrix and checks the marked DB and protected rows again after a 65-second quiet period. The observer remains a browser-only lane. No scanner or performance approval. Cleanup now includes the UUID-labelled socket volume after both consumers exit. After interruption verify volume ownership and no remaining mounts before removing that individual volume.

## 3b197ed4 session regression mode

At this revision node scripts/sec01/stack.mjs runs the [bounded session and smoke profile](SESSION_AND_PERFORMANCE_REGRESSION.md). It requires the authorized branch, pinned HEAD and unchanged application build inputs. This mode replaces the 65-second readiness observation with explicit logout, five paced local health reads and an isolated counter transaction check. No standalone benchmark or scanner entry point is enabled. Prior readiness timing and nine-session postconditions remain historical.
