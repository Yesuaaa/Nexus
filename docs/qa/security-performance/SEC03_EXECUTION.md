# SEC-03 · Partial dependency and build inventory

20 December 2026. Trivy 0.77.0, read-only export of root package.json and pnpm-lock.yaml at 38c70b00, network none, 1 CPU and 1 GiB. No private package or project submission.

```text
trivy fs --timeout 45s --offline-scan --skip-db-update --skip-java-db-update --skip-check-update --format cyclonedx /input
exit 0 · one language-specific input · 377 components
```

Transient JSON SHA-256 2DDC82FA5B4E8DE32314CF1EA59E3CA87C134AE140FB70C915C1902552D3CDAA. Only the aggregate result is retained. Trivy explicitly disabled security scanning for CycloneDX and suppressed development and testing dependencies. No license completeness claim. The count differs in scope from the frozen Linux install and the previous host cache preflight.

The Dockerfile review confirmed separate dependency and runtime stages and non-root node users for the API and standalone web targets. Temporary QA builds pinned base and frontend digests and disabled network for application compilation. Registry installation occurred before isolated runtime. See [build evidence](SEC01_FULL_STACK_READINESS_REPORT.md).

No advisory database imported, image vulnerability analysis, pnpm audit submission or known-vulnerability determination. No security clearance. Retain SEC-03 as partial.

## 65046bcc · no new advisory assessment

The application build inputs match the prior image revision. The lockfile SHA-256 remains 96F9C8055CEEA9D1ADAA7ACE9F4C1CA0A4506B1686D57688077D2268CE767562. The runtime runner checked immutable image IDs. No new Trivy vulnerability execution, pnpm audit submission or advisory metadata acquisition. No database timestamp, CVE disposition or fix version is available. Workspace production and development dependencies, transitive paths, OS packages and four application image vulnerability states remain unverified. The prior 377-component record remains inventory only.

## 3b197ed4 · comprehensive request blocked

PARTIAL. GAP-03-01. No Trivy vulnerability assessment, advisory acquisition or pnpm audit submission occurred. Platform restrictions on targeted vulnerability discovery applied before execution. No dependency information was sent. Production, development, direct, transitive, OS, deployment and image advisory applicability remain NOT ASSESSED.

Read-only provenance reconciliation succeeded. Git diff from 38c70b00 through 3b197ed4 returned no changed paths for apps, certs, Dockerfile, .dockerignore, patches, pnpm-lock.yaml, pnpm-workspace.yaml and package.json. Lock SHA-256 96F9C8055CEEA9D1ADAA7ACE9F4C1CA0A4506B1686D57688077D2268CE767562. Local docker image inspect returned the four immutable IDs recorded in [build evidence](SEC01_FULL_STACK_READINESS_REPORT.md). The API, web and migration images also carry the build revision. The independently built observer matches the recorded image ID and run label but has no application revision label. No vulnerability inference follows from matching images.
