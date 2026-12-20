# SEC-01 continuation 02 · IN PROGRESS

20 December 2026, Singapore. Previous and current HEAD 4ce0bdbe2eb235710e5bd7e10dae98ed0b9a6f03 on 440-testsec-security-penetration-performance-and-reliability-phases. No revision delta. git status -sb and git rev-parse HEAD returned 0. Tracked tree and index clean. Only the seven original documents, integrity.json and three scripts were untracked on entry. Root AGENTS.md applies. No Next implementation edit. No regression or production source edits.

## Build decision

**Offline preflight blocked both images.** No build invocation, exit, duration, new tag, image ID or base selection exists for either target. BuildKit RUN network restrictions alone cannot prevent registry resolution of the frontend and FROM instructions. No current trusted local base and complete Linux dependency set was established. No fallback to old images, host dependencies, network installs or environment files.

| Input                                             | Observed identity                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| git rev-parse HEAD:apps/api HEAD:apps/web, exit 0 | a6a2c476e8101539f5016b3fa39316cacf2c0ca9 and 65c0a8481b79830628d014d3b8f74bda6978dfe6 |
| Dockerfile SHA-256                                | 1E13CAE57DD520509C54C995FC8A53E8AE6F181C8723385BDC8CA0374B09C4A1                      |
| pnpm-lock.yaml SHA-256                            | 96F9C8055CEEA9D1ADAA7ACE9F4C1CA0A4506B1686D57688077D2268CE767562                      |
| pnpm-workspace.yaml SHA-256                       | 93C60E1D91EBA3D0B72C7C33423166BB5440A3CC1E8996EA4726F7672BFDD9A3                      |
| Root package.json SHA-256                         | 4F1083E618ADEE0DC7822C0E6719265CF19B2D3FC6C949A24418D7AB731E0AEA                      |
| API package.json SHA-256                          | 31E9687ECF0BA9A0D612EB2F16471627788D024D6F5A7B85E2078EE572238A1A                      |
| Web package.json SHA-256                          | C6D067B1D1CB2040BE999812B4BC443D34FFCAF00A9A76EA20059E3FDAB42709                      |
| Host versions, no container inference             | Node 24.16.0, pnpm 12.7.0, Next 16.4.6, Express 5.3.0, Prisma 7.10.1                  |

The Dockerfile needs Debian CA certificates, OpenSSL, Corepack, pnpm and frozen dependencies, including workspace overrides and patch. API uses prisma generate then TypeScript compilation and node dist/index.js. Web uses next build, scripts/prepare-standalone.mjs and node apps/web/server.js. Pin API_PROXY_TARGET at build time, leave NEXT_PUBLIC_API_URL empty and disable Next telemetry. Development Compose imports env files. Production Compose uses migrate, api and web targets. Neither stack was started.

## Local command evidence

PowerShell at repository root. Exit codes below refer to the individual check. Missing inputs and intentional denials are expected negative results.

| Command                                                                                                                                                 | Exit and observation                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| git status --short -uall                                                                                                                                | 0, eleven prior artifacts                                                                                                                                                              |
| pnpm -v and pnpm store path                                                                                                                             | 0, pinned version and local v11 store                                                                                                                                                  |
| docker --context desktop-linux image inspect node:24-bookworm-slim docker/dockerfile:1 --format '{{.Id}}'                                               | 1, both returned No such image.                                                                                                                                                        |
| docker --context desktop-linux buildx du --format '{{.Description}}'                                                                                    | 0, cache descriptions include multiple historical Node digests including sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54. No verified reusable image inferred. |
| node scripts/sec01/cache.mjs                                                                                                                            | 2, 468 candidate keys checked, eight absent. Initial sandbox SQLite access failed, repeated read-only with local store access.                                                         |
| docker --context desktop-linux image inspect ghcr.io/gitleaks/gitleaks:v8.30.0 --format '{{.Id}} {{.RepoDigests}} {{.Architecture}} {{.Config.Labels}}' | 0, digest and source labels recorded in [tool inventory](TOOL_INVENTORY.md)                                                                                                            |
| k6 version                                                                                                                                              | 0, Windows v2.4.0. File hash and embedded certificate recorded separately.                                                                                                             |
| node scripts/sec01/gate.mjs                                                                                                                             | 3, runtime evidence missing                                                                                                                                                            |
| node scripts/sec01/gate.mjs override                                                                                                                    | 1, no target overrides accepted                                                                                                                                                        |
| ./scripts/sec01/inventory.ps1                                                                                                                           | 0, counts and digest below                                                                                                                                                             |

The retired SEC01_APPROVED=isolated-observer switch was set for a Node-only import and call of smoke.js. The assertion wrapper caught the expected SEC-01 blocked exception and exited 0. No k6 run. This proves denial only. Live runtime condition validation remains unimplemented.

## Minimum offline provisioning request

Approve a separate trusted staging process or offline transfer of signed, digest-pinned Linux amd64 artifacts. Supply docker.io/library/node:24-bookworm-slim, docker.io/docker/dockerfile:1 or a reviewed equivalent offline builder, and matching Debian Bookworm CA certificates and OpenSSL packages. Require integrity-checked Corepack/pnpm bootstrap and the frozen npm registry closure. The following exact keys were absent from the standard v11 package index.

```text
@pnpm/exe.linux-x64@12.7.0
pnpm@12.7.0
@esbuild/linux-x64@0.28.2
@img/sharp-libvips-linux-x64@1.3.4
@img/sharp-linux-x64@0.35.5
@next/swc-linux-x64-gnu@16.4.6
@tailwindcss/oxide-linux-x64-gnu@4.3.3
lightningcss-linux-x64-gnu@1.32.0
```

The first two are package-manager entries. The host has a separate working pnpm installation. Index membership does not certify package bytes or required postinstall artifacts. Verify Prisma Linux engine availability for the pinned release, matching Playwright Chromium and libraries before use. Stage only missing artifacts through approved vendor channels. Do not submit source, lockfile, private package names or reports. No authorization requested for unrestricted egress. Require a frozen offline install and audited clean source export. Tag future images converyn-sec01-api and converyn-sec01-web with revision and run UUID and record the immutable IDs, timings and exits before runtime.

## Isolation, fixtures and application observations

Previous standalone PostgreSQL 16.16 cluster 7721324456298180654 was torn down. It cannot establish current application ownership. No new database or test actors were created. No production credentials, schema changes, login requests, browser navigation, payment or notification actions. PG-028 remains open.

The [lab admission design](QA_LAB_SETUP.md) remains unimplemented for the stack. Require a per-run internal namespace and independently enforced flow restrictions, no host listeners, privileged access, host secrets or Docker mounts. Allow observer to web 5173, web to API 3001 and API to PostgreSQL 5432. Limit direct observer access to an approved health interface. Use no external route or DNS forwarding. Require unique labels and deadlines before creation.

| Mandatory observation | Disposition and required evidence                                                                                                                                                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Express ownership     | BLOCKED. Before schema work independently compare owner, cluster, database and random marker from both SQL contexts. After startup observe dedicated application role and run-qualified application connection in pg_stat_activity. Correlate one supported synthetic login session with a fresh independent SQL read in the same marked DB. Exclude tokens and session IDs from evidence. |
| Actors                | NOT RUN. [Ten personas](SECURITY_COVERAGE_MATRIX.md) including paired staff, clients and heads plus separate HR and payroll grants. Zero accounts provisioned.                                                                                                                                                                                                                             |
| Integration isolation | NOT RUN. Require effective sanitized configuration, default-deny routes, process-specific policy counters and simulator logs. No external reachability probes.                                                                                                                                                                                                                             |
| Browser and API       | NOT RUN. Host executable presence only. Require Next render, direct and rewritten readiness, browser login, /api/auth/me, one permitted and one denied read, protected-row comparison and clean redacted network logs.                                                                                                                                                                     |
| Tools                 | PARTIAL. [Inventory](TOOL_INVENTORY.md) contains actual identities, missing bundles and approval gates. No security or performance execution.                                                                                                                                                                                                                                              |
| Safety                | PARTIAL. Revision and lock checks, override rejection and unconditional denial observed. No assertion that an active runtime could pass.                                                                                                                                                                                                                                                   |
| Teardown              | No current resources created. Full-stack lifecycle exercise remains blocked.                                                                                                                                                                                                                                                                                                               |

## Integration register

All runtime assertions are pending. Source checks identify paths to isolate, not proof of suppression.

- Authentication uses local JWT and database sessions. Disable AUTH_EMAIL_ENABLED and omit Resend credentials. Leave SESSION_GEOLOCATION unset to avoid ipapi. No independent SMS or cloud identity adapter established.
- Disable Xendit live and test workflow switches and payroll test dispatch. Omit provider and webhook credentials. Keep callback, checkout and payment simulators disconnected until verified local. Use synthetic-only encryption material where required.
- Omit Supabase storage and realtime credentials and endpoints. Use inert storage and messaging adapters only after review. No external database fallback. Never mount dotenv files.
- Omit OpenAI credentials and remote assistant origins. Block browser video embeds, external references, analytics and telemetry. No dedicated analytics provider confirmed. Check browser request logs and denied flows.
- Account for purge, meeting, reminder and staff chat timers before attributing state changes. Observe one bounded quiet interval. Review any unexpected activity before proceeding.

## Custody and disposition

Opening and repeat inventory returned five containers, five networks, ten volumes and twelve image entries. SHA-256 of sorted IDs and volume names 515EA17CE18100CF8379A3B19D0D47DA37ABFDE30C7D06BAEB9BD0949E7D1591. No build, container, volume, network, port binding or temporary image was created by this continuation. No cleanup or global prune performed. This comparison covers resource identity, not unrelated application data.

[Original checkpoint](checkpoint-01.json) preserves the eleven inputs. [Integrity manifest](integrity.json) covers fifteen current artifacts excluding itself. The [ledger](PROGRESS_LEDGER.md) retains historical outcomes. SEC-01 remains IN PROGRESS pending offline supply, full application evidence, runtime safety validation and required tool approvals. Stop for independent review.

## Continuation quality checks

pnpm format and pnpm typecheck exited 0. pnpm lint initially exited 1 for no-regex-spaces in cache.mjs. After using an explicit repetition count the same 468 entries and eight missing keys were observed, and pnpm lint exited 0 with no warnings. git diff --check exited 0. Original checkpoint archive SHA-256 D07619DD2589F148F07A776B46F31555B3B1080C25B57DEEFD43DE94E1D81690. Use node scripts/sec01/report.mjs --verify to reconcile current files and archived originals.

## Continuation 03 · current assessment · 20 December 2026

**Full-stack synthetic readiness passed. SEC-01 remains IN PROGRESS for dynamic isolation.** Earlier offline preflight failures are preserved above. Owner authorization now permits official provisioning. HEAD 38c70b00a20924e01cb4d81001cccb5386acbb13 changed only the preceding SEC-01 files. Application tree and lock identities above still apply. Clean checkout at entry.

### Provenance and build evidence

Used git archive HEAD with Dockerfile, .dockerignore, root manifests, patches, public CA certificate, apps/api and apps/web in a temporary directory. No developer env files or Git metadata in the context. Temporary Dockerfile SHA-256 082C942858F3C1BACE697F902A7F4189740DD3E5B14339362B091D35AA2F498A. Pinned the [Node and frontend digests](TOOL_INVENTORY.md) and set RUN --network=none for both application builds. Build-time downloads were separate from runtime. Docker used Debian signed packages and the frozen pnpm install. 464 packages resolved. No source or lockfile modification. Prisma 7.10.1 generated its client offline. Next 16.4.6 emitted CSS parser warnings and finished successfully. No defect changes.

All eight named package gaps above plus playwright@1.64.1 returned expected package names and versions from registry.npmjs.org. Published SHA-512 values matched lockfile integrity entries. The Linux build used pnpm 12.7.0. No claim that the original Windows v11 index now contains every Linux optional package. The isolated observer used the pinned Microsoft image and npm install --no-audit --no-fund --ignore-scripts playwright@1.64.1 lighthouse@13.9.1 under /observer, then USER pwuser. Observer transitive dependencies were not frozen separately. Retain its immutable ID.

For API and web the build command used docker --context desktop-linux build --progress=plain --label converyn.run=sec01-38c70b00-732e --label org.opencontainers.image.revision=38c70b00a20924e01cb4d81001cccb5386acbb13 --build-arg API_PROXY_TARGET=http://127.0.0.1:3001 --target TARGET -t converyn-sec01-TARGET:38c70b00-732e . with TARGET replaced by the row name. The migrate build omitted the web argument. The observer used a separate context with the run label. All four retained local images have the same tag suffix. Digests are docker image inspect IDs in SHA-256.

| Target   | Exit and observed timing           | Immutable ID                                                     |
| -------- | ---------------------------------- | ---------------------------------------------------------------- |
| api      | 0 in 92.005 s                      | 98b696417719abc9fbe7b59a8c6938de70290bb81869ae02fe88ebce2108759c |
| web      | 0 in 67.319 s                      | f8e00f7efd57d9a096b8852ffdf214b1336b2b1c4c4adfdc4afad3e5280fb8cb |
| migrate  | 0, export 54.4 s, total unrecorded | 4c3d71bb2f9b0826f53bfba8033d610da787fa1c0504b26902bcb9f3ae9db40d |
| observer | 0, export 9.1 s, total unrecorded  | e0bafa03106d70806133ae45ce92dbba0122ab018aff1e8da4cde85023ecebd8 |

### Execution evidence

node scripts/sec01/stack.mjs produced these disposable runs. First iteration used SQL files without migration ledger entries. /api/ready did not pass. The next iteration used node node_modules/prisma/build/index.js migrate deploy within an independently verified disposable namespace. Both URL variables pointed to its loopback connection. No repository dotenv or historical external target used.

| Run UUID after sec01-                | Cluster identifier  | Outcome                                          |
| ------------------------------------ | ------------------- | ------------------------------------------------ |
| 23879137-e6d7-45db-a79e-ccb74e4a08b5 | 7721330851051929648 | Exit 1, readiness failed, torn down              |
| e8222cc3-2f81-44cc-a26d-7b5df73416d4 | 7721331248594133039 | Exit 0, browser passed, 18.947 s before teardown |
| e716b9ca-e6e8-480b-b712-f9a16e63a6ca | 7721331591217700911 | Exit 0, strengthened gate, 19.482 s              |
| 036474ed-61ab-469b-933a-42ea3d927335 | 7721332029776011311 | Exit 0, final checks, 19.412 s                   |

Final resource ID prefixes were network ce34970501ba, database d940f6c5d19e, migrator ea4a900a1aac, API 1fbabdf387fc, web 10bcb1cd5c3c and observer b608202d24b1. Runtime topology and budgets appear in the [runbook](QA_LAB_SETUP.md).

- DB name sec01, owner and migration identity labowner, listener 127.0.0.1. Fresh public schema, 197 completed migration records, pg_stat_statements active. API image queried the run marker as qa_app. Express readiness succeeded and a synthetic C1 login created a session independently observed via SQL. pg_stat_activity matched the run-specific application name and DB user. Same cluster and marker after browser execution.
- Anonymous Chromium 156.0.8078.80 rendered the login password control. Nine fresh contexts used browser fetch through the same-origin Next rewrite to Express login and /me. Each account returned its own ID, expected role, status, department and headship. C1/C2 USER, S1/S2 STAFF, H1/H2 STAFF heads of D1/D2, M1 HR ADMIN, M2 PAYROLL ADMIN and R1 SUPERADMIN. Both admins matched expected employees:read and payroll:manage grants. Nine distinct users had live session rows. These checks did not submit the UI form or test client-owned service requests.
- H1 received HTTP 200 and S1's synthetic staff name in the D1 workload. Ordinary S1 received HTTP 403 for the same read. Protected employee and department rows plus account status, role, membership and admin profiles had identical before/after SHA-256 1b56f5d1534f7a65fa5ad82499e7a4aa92cae7eb1ec151dd9a3804e0add92097. Session writes were expected.
- Internal isolated bridge, no default IPv4 route, IPv6 disabled, no published ports or host mounts. No provider configuration supplied. Auth email explicitly disabled. No off-origin browser requests or matched provider and network-error indicators in captured application stdout or stderr. Observations cover the readiness interval only. No external reachability probes, live integrations or proof of every background timer.
- The final gate admitted one bounded scope and rejected eight null field variants, an unapproved action and a different port. Standalone gate exited 3. Direct network access between processes sharing loopback is not independently filtered. No scanner or performance admission. No active testing, dynamic configuration or benchmarking.

### Independent cleanup and remaining scope

Queries by all four run labels returned no containers, networks or volumes. No version worker remained. Five original containers, five networks and ten volumes persisted. Image entries rose from 12 to 25, comprising nine new official images and four retained QA images. Gitleaks was already present. Final inventory SHA-256 842DE6D6DBD14CFFC6A65D16AE4BF65B3BC3E03DB07164CD85D5A654BD383F8E. Excluding the 13 new image IDs exactly reproduced the original 515EA17CE18100CF8379A3B19D0D47DA37ABFDE30C7D06BAEB9BD0949E7D1591. No global prune. Docker-managed build cache remains.

Before dynamic admission, independently enforce per-observer port restrictions and collect network-level evidence for integration suppression. Client request fixture ownership and full background integration coverage remain unverified. PG-028 remains OPEN. See the [finding register](SECURITY_FINDINGS.md) for separate static phase limits.

### Final helper compatibility rerun

After changing browser.cjs to dynamic imports for repository lint compatibility, node scripts/sec01/stack.mjs exited 0 again in 23.833 seconds before teardown. Run sec01-da7ba259-94cd-470b-91f0-7e0c40e79628 used cluster 7721332703840796719. Network ef16483f27f1, DB a39144981984, migrator 3077ac28aaca, API 112e1ae9df18, web d2992ba93d99, observer 48c59f15b778. Protected SHA-256 e5b8163c00ba92487a96c28d556c853f0ae2ce558eb9f8a8b9c872156a191ae7 was stable within this new fixture. All ten personas, 197 migrations, ten negative gate cases, both workload decisions and zero off-origin browser requests reproduced. Independent label checks for all five runs returned empty and the final inventory digest above was unchanged. Temporary source export, local build logs and transient raw reports were removed after verifying the owned directory and Dockerfile digest. Only documented aggregates and hashes remain.

## 65046bcc · isolated observer run

Current HEAD 65046bcc7a2060659de5f9d1447d4922fe02ad8e. Entry tree clean. Prior HEAD 38c70b00a20924e01cb4d81001cccb5386acbb13 added no subsequent application delta through this checkpoint. git diff --name-only over apps, certs, Dockerfile, .dockerignore, patches, pnpm-lock.yaml, pnpm-workspace.yaml and package.json returned no paths. Git trees apps/api a6a2c476e8101539f5016b3fa39316cacf2c0ca9 and apps/web 65c0a8481b79830628d014d3b8f74bda6978dfe6. Exact image IDs and application labels above were checked live against the build revision. All 21 previous manifest entries matched before edits. The previous manifest SHA-256 was 7E98E73A3DE6803C7F80ADBA865EAE081AB014E461478799FB83CE4132B9BA4C.

Two runs of node scripts/sec01/stack.mjs exited 0. See [machine-readable observations](readiness-65046bcc.json) and [topology](QA_LAB_SETUP.md). Both verified 197 committed migrations, loopback owner, cluster, synthetic marker, application connection and session, nine authenticated users plus anonymous Chromium, delegated admin checks and protected state. C1 and C2 each received HTTP 200 from GET /api/client/service-requests with their own synthetic title and without the other title. This establishes list filtering only. H1's workload read returned 200 and ordinary staff S1 received 403. No direct client-object denial or workflow mutation claimed.

- Browser infrastructure passed. Browser namespace differed from web. It had no non-loopback interface or non-loopback IPv4 routes. Only web.sock appeared in its read-only handoff. No Docker socket, host bindings or public ports. The app bridge had only the DB namespace attached, isolated gateway, no default route and IPv6 disabled. The observer received successful /api/ready through Next.js. Direct 3001 and 5432 refused on observer loopback while responding on backend loopback. Test-only backend listeners 12375 and 18080 and observer listener 18443 proved the boundary in both directions. No host, management daemon, unrelated service or provider was contacted. Isolation from those destinations is based on topology and controlled witnesses.
- Browser requests outside the fixed web origin were intercepted by policy. Zero off-origin attempts observed. No service workers. The login journey did not load the landing video embeds. Geolocation was unset and local addresses excluded. The mocked geolocation regression passed. Email was explicitly disabled. No configured provider or matched network error in the inspected logs. The extended run kept the backend interface counters unchanged through the browser journey and 65-second idle window. This bounds observed traffic, without proving that every external code path ran.
- apps/api/src/server.ts invokes log cleanup at startup and schedules hourly log and expired-message maintenance. Meeting completion, staff chat reconciliation and billing reminders or recurring drafts have startup and 15, 30 and 60 second schedules respectively. The extended observation covered those shorter intervals with no matched job-error logs. No claim of per-job invocation counts or an hourly cycle. The account, department, employee and service request snapshot remained unchanged.
- Live ID, label, resource, network, role and fixture checks ran around the journey. All ten scope negatives passed per run. Standalone gate exited 3. An extra stack argument exited 1 before launch. Only synthetic browser readiness was authorized. No separate scanner identity or proxy attestation. SEC-01 remains IN PROGRESS for that requirement.

Independent queries for both run labels and the offline regression label found no surviving containers, networks or volumes. The full before and after inventory hash matched with five containers, five networks, ten volumes and 25 images. No published listeners. No global cleanup. PG-028 remains OPEN.
