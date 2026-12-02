# PG-033 regression preservation

## Baseline and concurrent CI audit

Entry branch `293-test-full-system-audit-for-verifying-recent-changes`, HEAD `ca1bc5b758396c2dd1109577478c1a4083acff82`, parent `2a1add0fa01ce94b434ad6736d9e0b934788f6b4`. Index empty. One inherited tracked modification (the scoped ledger) and eight inherited untracked Phase 2.1 reports. The clean historical discovery entry was the parent revision. The actual CI commit changed only `.gitleaksignore`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` (cross-spawn override); it changed no Payroll source, route/authorization, fixtures, harness source, Prisma or CI workflow. Current package resolution was used for execution. No later commit was present at entry.

| Captured worktree path                                              | Entry SHA-256                                                    |
| ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| apps/web/next-env.d.ts                                              | 0F70629890B72A0A82E91972CC032C04B658B26C265373CB711CF576BFBF8FCC |
| apps/web/.next/types/validator.ts                                   | BDEB35F81EDFDDDBF9C28DFBC325FF12B49B9255080AA7532501B0CE4D0F2B37 |
| apps/web/.next/dev/types/validator.ts                               | 0E1D0B35EB23C82CC33968C9A4A2F928389061E706D5693670744F4C333B5AF9 |
| apps/web/e2e/payroll-runs.spec.ts                                   | 1A89B79A4BB65A106C1F94B7F74CAEC975FF4DDAF2DC1B397078706C25C1678F |
| apps/api/tests/features/payroll/phase3.test.ts                      | E58A18B527E87A5E5D3D0092C3DC216DFDAE8A4E12E55B4094C3FBAC721D3E73 |
| apps/api/tests/features/payroll/postgres-concurrency.integration.ts | 1BC508007FA5CA0464E281F62BB4D9933E40771D4C455603570A41B46B88ED27 |
| docs/qa/page-verification/PHASE_2_PROGRESS_LEDGER.md                | D366358823A2B7DF01893153057A77622BE90E86F79A78EF02CC11A7B7E9616A |

`compose.override.yaml` was absent. Observed entry Node PIDs were 6500, 7764, 20920, 23960, 26836 and 28508. User services were preserved, including the running local Docker application and database. The task used no compose profiles, services or mounts.

## Preserved assertions and historical findings

All original declaration titles, loop scenarios, shared browser hooks, native fixture opt-in, implicit paging behavior and original API phase assertions remain. The sole native setup adapter applies only in the guarded PG-033 launch, using explicit 55433 for the localhost publish and exact metadata for the server-observed address. The legacy 5432 and unbound DIRECT_URL guard remains in the original mode. No `.skip`, `.fixme`, `.only`, retry increase, schema change, or production accommodation.

The two original unit declarations run unchanged. PG-032’s 18/18, bounded abort result, unverified delivered-obsolete branch, native pinned 27/fresh 29 and deferred C001 remain recorded. Earlier Payroll native, API/PGlite, browser and integrated runner totals are historical. PG-023’s 201/500 contention and unreached final persistence, PG-028’s open incident, PG-031’s partials and conditional or earlier gate history are retained. No earlier page reports, Attendance Stage 3 tests, ongoing lineage, or pending PG-001–PG-018 backfill were changed. All prior findings remain indexed in the cumulative ledger.

## Final changed-file inventory and custody

The branch and full HEAD remained `293-test-full-system-audit-for-verifying-recent-changes` / `ca1bc5b758396c2dd1109577478c1a4083acff82`. The final index was empty. Seven non-adversarial design files retained their entry hashes; the adversarial discovery prefix also retained its entry SHA-256. A static comparison found 93/93 matrix rows matched exact category, case and hypothesis in specification order, and 24 separately counted execution hypothesis rows.

- Modified test templates `apps/api/tests/features/payroll/phase3.test.ts`, `apps/api/tests/features/payroll/postgres-concurrency.integration.ts` and `apps/web/e2e/payroll-runs.spec.ts`.
- Added tests `apps/api/tests/features/payroll/pg033.test.ts`, `apps/api/tests/features/payroll/pg033-postgres.integration.ts`, `apps/web/e2e/payroll-approvals.pg033.spec.ts` and `apps/web/e2e-integrated/payroll/payroll-approvals.pg033.spec.ts`.
- Added test-only support `apps/api/tests/support/pg033-payroll.ts`, `apps/api/tests/support/pg033-browser-server.ts` and `apps/web/playwright.pg033-integration.config.ts`.
- Added `PG-033_TEST_IMPLEMENTATION_REPORT.md`, `PG-033_TEST_EXECUTION_RESULTS.md`, `PG-033_REGRESSION_PRESERVATION.md`, and `PG-033_FINAL_VERIFICATION.md` under `docs/qa/page-verification/phase-2/PG-033/`.
- Appended to `PG-033_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md` and updated only the PG-033/current baseline portions of `docs/qa/page-verification/PHASE_2_PROGRESS_LEDGER.md`.

Both validators and `next-env.d.ts` matched entry SHA-256 values after the exact generated-only import restoration. No compose override appeared. The Docker resource audit returned no PG-033 owner-labeled container or network, no task loopback listener, no copied Next scratch directory and no task-time API compiler scratch directory. The existing `nexus-api-1`, `nexus-local-dev-db-1` and `nexus-web-1` continued running; the historical 5432 listener was untouched. No task-owned resource or cleanup failure remains.
