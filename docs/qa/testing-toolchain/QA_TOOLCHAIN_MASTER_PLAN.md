# QA toolchain master plan

The baseline is the initially clean branch `440-testsec-security-penetration-performance-and-reliability-phases` at `27cabf877abd9b4c518fbaac3be100ef37e9f671` on 2026-12-21. This is a local working-tree implementation. No agent commit, branch switch, merge, production change or deployment.

The goal is reproducible synthetic readiness. Run the fixture controls and Express/PGlite independently, then admit a disposable stack and require both positive observations and teardown. Record failures separately from coverage. Stop before Department Management, PG-028, historical data, real integrations, stress, spike, endurance or offensive testing.

The security-performance inventory's initial missing-tool list predates its pinned-image appendix. The current cache matches the latter for the reused tools. SEC-01's standalone smoke.js intentionally refuses execution. Its historical stack modes target 3d338351. The new qa-ready action has its own revision and reuses the image, transport, fixture, admission and cleanup code. Historical assessments and page-specific Playwright configs stay separate. Neither historical passes nor fixture markers establish current security coverage.

During verification HEAD advanced externally to `82cbcd6c62b836bdbb14aa499ecd29bd10285fba`. The only changed file was .gitleaksignore. The gate rejected the transition mid-run. The reviewed new revision is pinned in scripts/sec01/gate.mjs. The synthetic Gitleaks worker never mounts the checkout.
