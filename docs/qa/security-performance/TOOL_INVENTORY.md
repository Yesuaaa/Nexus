# Local tool readiness

Windows host with Docker Desktop Linux engine. Versions below are local observations. Missing means absent from the checked command path. No installs, registry queries or advisory submissions. License families are planning notes. Verify the exact release, rule packs, bundled components and distribution terms before approval.

| Tool and version                                     | Local provisioning and compatibility                                                    | Limits and licensing                                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Docker 29.9.2, Compose 5.6.1                         | Existing desktop-linux context only                                                     | Desktop subscription eligibility needs owner review                                                 |
| Node 24.16.0, pnpm 12.15.0 fallback, repo pin 12.7.0 | Use pinned package manager from approved offline cache                                  | MIT family. pnpm audit sends package metadata, disabled without approval                            |
| ZAP missing                                          | Stage approved desktop distribution with supported bundled JVM for passive observations | Apache-2.0 core. Check add-ons, disable updates and active features                                 |
| Burp Suite Community missing                         | Optional vendor desktop installer, separate disposable profile                          | Proprietary terms, manual review only, no automated scanner assumption                              |
| Semgrep CE missing                                   | Stage digest-pinned Linux image and local reviewed rules                                | LGPL core, rule licenses separate, limited cross-file coverage                                      |
| Trivy missing                                        | Stage verified binary and dated offline advisory and checks bundles                     | Apache-2.0, stale databases limit results                                                           |
| Gitleaks image tag v8.30.0 present                   | Verify image digest and version before use, mount snapshot read-only                    | MIT, patterns cannot prove absence                                                                  |
| k6 2.4.0 dd9395906 host                              | Stage matching approved Linux binary inside isolated observer                           | AGPL, no cloud output, protocol timing only                                                         |
| Lighthouse missing                                   | Install pinned npm artifact offline in observer with matching Chrome                    | Apache-2.0, lab variability and browser licensing                                                   |
| Playwright 1.64.1 package                            | Stage matching Chromium bundle and verify launch inside observer                        | Apache-2.0 library, browser build unverified                                                        |
| PostgreSQL 16.16 and pg_stat_statements              | Local postgres:16 image pinned by ID in runner, preload and create extension per DB     | PostgreSQL license, query text may contain sensitive data                                           |
| Prometheus and Grafana missing                       | Optional pinned local images with offline provisioning and anonymous metrics disabled   | Apache-2.0 and Grafana OSS AGPL respectively, plugins separate. No public listeners or remote write |

Before installation obtain authorization for machine changes. Import verified offline artifacts into a disposable environment, record checksums and version outputs, disable telemetry, updates, uploads and external DNS. Do not substitute latest tags. No version inferred for unavailable tools.

## Later local commands

Examples only for approved offline workers with no network, /src a sanitized read-only export, private scratch output and local rules. Restrict reporting to reviewed aggregate summaries. No scan ran in this phase.

```sh
semgrep scan --metrics=off --disable-version-check --config /rules /src
trivy fs --offline-scan --skip-db-update --skip-java-db-update --skip-check-update --scanners vuln,misconfig /src
trivy image --offline-scan --skip-db-update --skip-java-db-update --input /inputs/app.tar
gitleaks dir --redact=100 --no-banner /src
```

Do not use pnpm audit against a public registry. Passive browser review requires an approved local observer. No active scanner or penetration automation supplied.

## Continuation verification and approval queue

The earlier table supplies licensing notes. PATH checks and local image inventory do not exclude other installations. No downloads, rule fetches, scans or tool installs. Use read-only inputs and unprivileged offline workers with private temporary output, no host or Docker socket access and explicit CPU, RAM and time ceilings. Approve version, exact vendor digest or signature, license and offline import before installation. No online activation, telemetry, updates, registry submission or cloud reporting during runs.

| Priority and phase                          | Local evidence and provenance                                                                                                                                                                                                                               | Required approval and data handling                                                                                                                                                                       |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Semgrep CE SEC-02                         | No CLI or approved local rule bundle identified                                                                                                                                                                                                             | Stage verified semgrep/semgrep release and reviewed rules with hashes and license. Source stays local. Disable metrics.                                                                                   |
| 2 Trivy SEC-03                              | No CLI, default .cache/trivy/db/metadata.json absent. No approved DB snapshot                                                                                                                                                                               | Stage Aqua Security trivy release, trivy-db, checks and Java DB if needed with dates and digests. No remote image resolution or private dependency queries.                                               |
| 3 Gitleaks SEC-04                           | Local Linux amd64 ghcr.io/gitleaks/gitleaks:v8.30.0. Image ID and RepoDigest both sha256:691af3c7c5a48b16f187ce3446d5f194838f91238f27270ed36eef6359a574d9. OCI source github.com/gitleaks/gitleaks, revision 6eaad039603a4de39fddd1cf5f727391efe9974e, MIT. | Require independent publisher digest or signature and reviewed rule configuration. Local metadata alone is insufficient. Binary not executed. Redact matches, no credential validation.                   |
| 4 ZAP SEC-05                                | No CLI or attested image                                                                                                                                                                                                                                    | Approve ZAP distribution, supported JVM and pinned passive add-ons. Limit retained HTTP data to sanitized observations. No external browser profile.                                                      |
| 5 k6 PERF-02                                | C:\Program Files\k6\k6.exe, Windows amd64 2.4.0 dd9395906d, SHA-256 6B68DBAE8DE12AE761DA8722F1A182EE3FF47FE68E829B89E74A2796DED83FCB. Embedded certificate subject Grafana Labs, thumbprint EB796E6712061365152DB8B05F52A827AD19887F.                       | No chain, revocation or independent release checksum verification. Approve matching Grafana Linux artifact separately. No remote modules or usage reporting.                                              |
| 6 Lighthouse PERF-01                        | No CLI. Playwright resolves existing Windows Chromium 1248 executable                                                                                                                                                                                       | Approve locked Google Lighthouse npm distribution, browser and compatible Linux libraries. Keep traces and reports private. No browser launched.                                                          |
| 7 Burp Community SEC-06                     | No verified installation                                                                                                                                                                                                                                    | Deferred until manual lane. Require owner approval of PortSwigger installer and terms, disposable local profile and local-only history. No host trust store changes.                                      |
| 8 Prometheus and Grafana PERF-03 and REL-01 | No verified binaries or images                                                                                                                                                                                                                              | Deferred to telemetry gate. Approve prometheus/prometheus and grafana/grafana distributions, offline dashboards and plugins. Aggregate metrics only. No credentials in labels, remote write or public UI. |

pnpm 12.7.0 resolved under normal user store permissions. The earlier fallback reflected sandbox restrictions. No audit submission. No external verification services were queried.

## Provisioned Docker artifacts · 38c70b00

Current local installation evidence supersedes earlier availability notes. Values below are SHA-256 registry digests from official repository pulls. Runtime checks used immutable local IDs in network-disabled containers. Tags are distribution references only. Registry content identity does not establish independent signing-key verification. No system PATH changes.

| Source                                     | Observed version or purpose                 | Digest                                                           |
| ------------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------- |
| docker.io/library/node:24-bookworm-slim    | Node 24.24.0 builder and application base   | 57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 |
| docker.io/docker/dockerfile:1              | Dockerfile frontend                         | 572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183 |
| mcr.microsoft.com/playwright:v1.64.1-noble | Playwright 1.64.1, Chromium 156.0.8078.80   | 2f05f8a734509a7b3f26a912639488ee08f58a7b292d14d62271bcff9038768f |
| ghcr.io/gitleaks/gitleaks:v8.30.0          | v8.30.0, existing digest matched fresh pull | 691af3c7c5a48b16f187ce3446d5f194838f91238f27270ed36eef6359a574d9 |
| grafana/k6:2.4.0                           | Linux 2.4.0 dd9395906d                      | d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276 |
| prom/prometheus:v3.5.0                     | 3.5.0                                       | 63805ebb8d2b3920190daf1cb14a60871b16fd38bed42b857a3182bc621f4996 |
| grafana/grafana:12.2.0                     | 12.2.0                                      | 74144189b38447facf737dfd0f3906e42e0776212bf575dc3334c3609183adf7 |
| aquasec/trivy:latest                       | 0.77.0                                      | 6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 |
| semgrep/semgrep:latest                     | 1.189.0                                     | 2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40 |
| ghcr.io/zaproxy/zaproxy:stable             | 2.17.1, Java 17.0.21.1                      | d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c |

All pulls exited 0. Semgrep initially printed its version but hung and was stopped (137). A 15-second bounded retry with metrics and version checking off exited 0. ZAP logged a hostname resolution warning under network none before reporting its version and exiting 0. No ZAP session against Converyn. Lighthouse 13.9.1 installed with Playwright in the [observer](SEC01_FULL_STACK_READINESS_REPORT.md), version command exited 0. Corepack under the runtime node user could not download pnpm offline. Builder cache check as root returned 12.7.0. Runtime uses node directly. Existing PostgreSQL 16.16 image and pg_stat_statements were reused.

Burp Community deferred until manual review. Trivy advisory databases and broad scanner rules are outside the executed inventory and control checks. No monitoring services left running. Retain these local images and the four labelled QA images for reproducibility. No cloud processing.

## Revision 65046bcc

No installations or advisory downloads. Reused the pinned Linux images above. Chromium reported 156.0.8078.80. The migration image supplied the repository Node test runner and offline PGlite. No scanner tool version or database freshness inference from previous setup. No new Semgrep rules, Trivy databases, pnpm advisory requests, Gitleaks content inspection or ZAP proxy work.
