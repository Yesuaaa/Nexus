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
