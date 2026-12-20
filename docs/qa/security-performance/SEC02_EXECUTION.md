# SEC-02 · Partial defensive control review

Source 38c70b00a20924e01cb4d81001cccb5386acbb13 exported by git archive. Linux Semgrep 1.189.0 with metrics and update checks disabled, no network, 1 CPU and 1 GiB. Three TypeScript files and three local INFO rules. Rule configuration SHA-256 8533FAB5C27FD30C6EA739E8EF3C15C4C9A170B933636F5C2E0AF8B72E439BB7. Transient JSON SHA-256 8A41B0A15BAD645042B643694C9DD46741B3D3C72FBD333E57AD372AAC04ECFF. The redacted result below is retained instead of raw source excerpts.

```text
semgrep scan --metrics=off --disable-version-check --no-git-ignore --config /input/controls.yml /input --json
exit 0 · 3 rules · 3 TypeScript targets · 3 expected matches
```

| Rule                       | Path below apps/api/src                  | Expected positive pattern observed                |
| -------------------------- | ---------------------------------------- | ------------------------------------------------- |
| no-store                   | app.ts                                   | app.use("/api", noStore)                          |
| login-limiter              | features/auth/auth.controller.ts         | authRouter.post("/login", authRateLimit(60), ...) |
| current-account-middleware | features/workload/workload.controller.ts | workloadRouter.use(requireAuth)                   |

These matches establish registration. They cannot prove effectiveness across all paths. Manual contract checks observed JWT key validation and production DB checks in server.ts, current session lookup in features/auth/auth.middleware.ts and department head resolution in features/workload/workload.controller.ts. Login normalizes email and checks password size in features/auth/auth.service.ts. app.ts sets separate client and assistant body limits of 64 KiB and 128 KiB. Web features/auth/api/auth-api.ts uses sessionStorage for token persistence and clearing. No token contents retained.

The [runtime report](SEC01_FULL_STACK_READINESS_REPORT.md) has independent readiness observations. No general vulnerability-discovery rules, adversarial cases or complete authorization review were executed. SEC-02 remains partial.

## 65046bcc · supplemental regression evidence

No new Semgrep or repository-wide vulnerability assessment. New scan scope is empty. Rule count, parsed files, skips, timeouts, alert severity, confidence and false positives are not applicable to a scan that did not run. The preceding three positive checks remain historical. The application source tree is unchanged.

The existing session-location and schema-readiness tests ran with Docker network none, two CPUs, 3 GiB, 128 PIDs and 384 MiB temporary test build storage. No host volumes. Command in the immutable migration image follows.

```text
docker --context desktop-linux run --rm --pull never --label converyn.run=sec01-65046bcc-unit --network none --tmpfs /workspace/apps/api/.test-build:rw,size=384m,mode=1777 --cpus 2 --memory 3g --pids-limit 128 4c3d71bb2f9b timeout 180 node scripts/run-tests.mjs tests/features/auth/session-location.test.ts tests/features/health/schema-readiness.test.ts
```

Exit 1, five tests, four passed, one failed, no skips, 12728.64528 ms reported by Node excluding compilation. The mocked geolocation and trusted proxy test passed. The release ledger, project consultation and invoice settlement cases passed. The payroll staging fixture failed before traffic assertions. A pg concurrent-query deprecation warning was observed. See [QA-65046-01](SECURITY_FINDINGS.md). No production conclusion from this offline failure.

The independent repeat used the same command with only tests/features/health/schema-readiness.test.ts. Exit 1, four cases, three passed, one failed, 14797.986963 ms. Exact error was relation "PayrollEmployeeDestination" does not exist. The same staged payroll case failed during fixture creation. Both disposable test workers were removed.

## 3b197ed4 · comprehensive request blocked

PARTIAL. GAP-02-01. Platform restrictions precluded targeted vulnerability discovery before Semgrep or manual weakness assessment began. No discovery rules acquired. Web, API, middleware, Prisma, libraries, utilities, deployment and configuration code remain unassessed for this request, including ownership, headship, grants, session, approval and financial boundaries. The previous positive matches are historical assertions. See [execution metrics](STATIC_SECURITY_ASSESSMENT_SUMMARY.md).
