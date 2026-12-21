# Tool inventory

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
