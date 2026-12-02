# PG-036 regression preservation

Entry branch `293-test-full-system-audit-for-verifying-recent-changes`, HEAD `22214656edd9df07c2341e4278047db35578503d`, empty index. The admission route, front-end production sources, backend business/authorization code, migrations, package lock, CI, and earlier-page report contents are outside the test scope. The Department validation merge after PG-036 discovery is part of the inherited baseline.

## Exact regression scope

- The existing Browser role-loop title expands to its original ADMIN and SUPERADMIN slots. The final original expectation is the original search value after returning to Payslips. T007 follows that check. The original panel size, keyboard, styles, preview/download assertions, search values and role-specific branches remain in the original order.
- The original approved-run Browser declaration keeps its exact direct-publish fixture, selected run period, responsive table and named review flow. T014 and T017 are new named steps after the original expected preview iframe. No pre-existing assertion or viewport is deleted. The request response test remains byte-identical.
- The existing PGlite parent keeps its scenario structure, original assertions, final Staff relink and PG-035 retained helper. The six PG-036 additive groups follow the PG-035 helper. The PG-036 command opts into the extra preflight check for the same existing isolated PGlite fixture. No additional test declaration or shared hook is registered.
- The existing PostgreSQL parent and named PAY-CONC-002/PAY-API-006 child preserve original fresh and upgrade semantics, lock observer, dropped-response step and all existing SQL and ownership assertions. T023 adds scoped direct retention checks at the child tail. T024 has no change to its assertion path.
- The other seven PG-036 design reports, previous page reports, historical exact assertions, failure and deferral statuses, and Attendance Stage 3 suite structure and backfill boundary remain inherited.

## Entry file custody

The SHA-256 values were captured before implementation. The interval from discovery contains the Department validation merge and PG-026/028/029 test updates. Entries marked scoped addition are audited by diff instead of comparing their entire final hash.

| Entry file                                                                                 | SHA-256 or absence                                                 | Treatment                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------- |
| `apps/api/src/features/departments/departments.schema.ts`                                  | `40BE31E4C7F85077946F00CBDB2F1CF7E99B0D26C7ADDAE40864ADC04D33CF1D` | Preserved entry file or absence |
| `apps/api/src/features/departments/departments.service.ts`                                 | `9DCEA64AAADA1AD1DCBEFCCFED9B3672AF224B0776FA12B5E497940BD2D1D8BA` | Preserved entry file or absence |
| `apps/api/tests/department-integrity.test.ts`                                              | `6DF9990E06A3ECC70F8EA1256647F7066352A03EBE3F5C2A2C91539C677193CB` | Preserved entry file or absence |
| `apps/api/tests/features/auth/superadmin-people-hr.test.ts`                                | `35C11D55E16C1E95882E761F87EA720DD74A6995F972DF4EA42E44BA751EA677` | Preserved entry file or absence |
| `apps/api/tests/features/payroll/phase5.test.ts`                                           | `53AE4B7F72C92101CDB0D5565507477A69CDD61674E2240263689716AAC36BF3` | Scoped addition in this task    |
| `apps/api/tests/features/payroll/postgres-concurrency.integration.ts`                      | `BBCA017E9406CAE10A9EB03226AD9F811C1EECE4F526D43A50593F335B83D2A6` | Scoped addition in this task    |
| `apps/api/tests/pg026-refresh-postgres.test.ts`                                            | `64154D640BD75A1B633DAC1CE97709ED5479ABC668FFDC372FE6242B248958D6` | Preserved entry file or absence |
| `apps/api/tests/postgres/pg028-messages.test.ts`                                           | `421937C25B38EA6353290A1340F895BDE8DA6C533D7FC918F4D8DBC5C4D38BC4` | Preserved entry file or absence |
| `apps/api/tests/postgres/pg029-oversight.test.ts`                                          | `71F16F0B4A13010FD118F7517F82766CE8105E4AC7D64A48DBA963A166464D9B` | Preserved entry file or absence |
| `apps/web/.next/dev/types/validator.ts`                                                    | `0E1D0B35EB23C82CC33968C9A4A2F928389061E706D5693670744F4C333B5AF9` | Preserved entry file or absence |
| `apps/web/.next/types/validator.ts`                                                        | `BDEB35F81EDFDDDBF9C28DFBC325FF12B49B9255080AA7532501B0CE4D0F2B37` | Preserved entry file or absence |
| `apps/web/e2e/departments/department-management.spec.ts`                                   | `FE26EFBA322111DA558FAC206EFC4EDBA89E32DCE05C52E2D7050F24BB388F63` | Preserved entry file or absence |
| `apps/web/e2e/payroll-phase5.spec.ts`                                                      | `08A2E43CD6B48DFFCF6FA14BF1271BEA3BDFD7FAD33D5C72B58EB696D57CFD31` | Scoped addition in this task    |
| `apps/web/e2e/payroll-request-details.spec.ts`                                             | `43061483D135F6F3D948277B026EC6F06958D8C9069C2F8773D3ADE9AE479262` | Preserved entry file or absence |
| `apps/web/e2e/shared/department-member-workflows.spec.ts`                                  | `942C59CA5750DE87E358F2539E60D0BE2A0716189EC8DE117922D1FDE7A8F94F` | Preserved entry file or absence |
| `apps/web/next-env.d.ts`                                                                   | `0F70629890B72A0A82E91972CC032C04B658B26C265373CB711CF576BFBF8FCC` | Preserved entry file or absence |
| `apps/web/src/features/departments/api/departments-api.ts`                                 | `651A29DED87E00C84CF49A06366F1D8F89971663057A41687EA1AFF111B41FC5` | Preserved entry file or absence |
| `apps/web/src/features/departments/components/department-form-panel.tsx`                   | `2EC4BE1F8E810241790E641A3060F83BDACD0118A1D6CC28F90D6528B7CBD20A` | Preserved entry file or absence |
| `apps/web/src/features/departments/components/edit-member-form.tsx`                        | `126782D1AD0E23CECE5F3DB0DF477F40761E2DF27468058525F3FBD77E2C598A` | Preserved entry file or absence |
| `apps/web/src/features/departments/components/manage-members-drawer.tsx`                   | `B3908FD3C535752D97DF5DCBE80DA21954A83EE3353EB41A25A29F9537D54E84` | Preserved entry file or absence |
| `apps/web/src/features/departments/model/department-validation.ts`                         | `A9C131C6DD75E36A34D681AFA2247FCA5CF516355F1DB0BECA3D37185EEFAFA4` | Preserved entry file or absence |
| `apps/web/test/department-validation.test.mjs`                                             | `3378B2D6EBCA535889AD776602FF05E13EF77A3F1542055F2E01E9CC1073515A` | Preserved entry file or absence |
| `compose.override.yaml`                                                                    | `ABSENT`                                                           | Preserved entry file or absence |
| `docs/qa/page-verification/PHASE_2_PROGRESS_LEDGER.md`                                     | `B7545E8CD9E7FECF3719151527D1BA3BD999FF47CA3B33671044AD0630E3D1A7` | Scoped addition in this task    |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md` | `997C25741878BB0513B919A0D07BD3A79A9EFDF728FC260644AF9176186AAA83` | Scoped addition in this task    |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_ATOMIC_FEATURE_INVENTORY.md`              | `3526010F8D82300A89ECD836E603B2690922E5A86CA4602A50A1E24E9B71AD06` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_EDGE_CASE_MATRIX.md`                      | `BAD42C7C74656359ED132AD14448FD31446DE843CA127FFE585570F4D6BBA4D7` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_EXISTING_TEST_BASELINE.md`                | `CB4071D0510B459A26A2C1B11A6C76DABB3BD03DEB06E14F6F29A44233ED7117` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_FUNCTIONAL_DISCOVERY.md`                  | `FB27AE4F28E9CAF8E791784DB7F184ADC470DDF1F8D9C88CECDD49105C116D97` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_GAPS_AND_DEPENDENCIES.md`                 | `4D434ED8B820D4691D20EE568000D08FDFB705EE19AB381837BF0F9B2B1836A5` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_TEST_CASE_SPECIFICATION.md`               | `3C5FAD1F54693E4AEF1129109E811D33CD2FA98D4287CFF4087F2710416F6928` | Preserved entry file or absence |
| `docs/qa/page-verification/phase-2/PG-036/PG-036_UNIT_API_E2E_PLAN.md`                     | `160DEEB23B2FD4834BA11B96D2341A98FA90D063EA61FD78FBB17888D44526E6` | Preserved entry file or absence |

No provider build or production repair was used as a verification substitute. PG-035 retained 30 PASS and two FAIL, all six deferrals and exact conditional evidence. PG-035-C001 retains authorized synthetic field-name observations. The open PG-028 external datasource incident remains open and the external target was not contacted. Historical gates and Docker-build limitations retain their original scope.

## Concurrent work

The worktree moved to `4641b216d08db33d806b9379256e0eea8fe0e38c` on the same branch during execution. Its only commit change since entry was `.gitleaksignore`, first observed as a concurrent working edit and then as the committed content. The captured concurrent SHA-256 `CCF74D95697530059C9C3AF8D8CB4FD541F0291CEC1E2C89AE77F7F39AEB291F` matched. No task command changed branch, HEAD, index, or that file. Task verification depends on identical application and test source across this external commit.

## Final changed paths

The index was empty. The tracked task diff is the three additive test files named above plus the scoped `PHASE_2_PROGRESS_LEDGER.md` update. The other task files are the eleven test/support files below, four new execution reports and the appended execution assessment. The seven other untracked design reports are inherited and hash-matched.

- `apps/api/tests/features/payroll/pg036-pdf.test.ts`
- `apps/api/tests/features/payroll/pg036.test.ts`
- `apps/api/tests/features/payroll/pg036-postgres.integration.ts`
- `apps/api/tests/support/pg036-browser-server.ts`
- `apps/api/tests/support/pg036-native-retained.ts`
- `apps/api/tests/support/pg036-payroll-documents.ts`
- `apps/api/tests/support/pg036-retained.ts`
- `apps/web/e2e/payroll-payslips.pg036.spec.ts`
- `apps/web/e2e/pg036-payroll-support.ts`
- `apps/web/e2e-integrated/payroll/payroll-payslips.pg036.spec.ts`
- `apps/web/playwright.pg036.config.ts`

No task-owned runtime resources remain. The unrelated older API build folders and user Next service lock are preserved.
