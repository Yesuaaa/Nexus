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
