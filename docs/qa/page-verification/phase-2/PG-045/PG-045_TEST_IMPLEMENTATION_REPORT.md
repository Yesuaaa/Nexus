# PG-045 implementation manifest

Entry HEAD 0f5c4323c8b4e075823c49f0556218e0fcfa31c0. Eight design reports and ledger append inherited; index empty.

| Case        | Atoms                                                          | Layer             | Runner                        |
| ----------- | -------------------------------------------------------------- | ----------------- | ----------------------------- |
| PG-045-T001 | PG-045-B001.01, PG-045-B001.02                                 | Unit              | module-registry.test.mjs      |
| PG-045-T002 | PG-045-B002.01, PG-045-B002.02                                 | Unit              | my-payroll.pg045.test.mjs     |
| PG-045-T003 | PG-045-B003.01, PG-045-B003.02, PG-045-B003.03                 | API/PGlite        | phase5.test.ts                |
| PG-045-T004 | PG-045-B004.01, PG-045-B004.02                                 | API/PGlite        | phase5.test.ts                |
| PG-045-T005 | PG-045-B005.01, PG-045-B005.02, PG-045-B005.03                 | API/PGlite        | phase5.test.ts                |
| PG-045-T006 | PG-045-B006.01, PG-045-B006.02, PG-045-B006.03                 | API/PGlite        | phase5.test.ts                |
| PG-045-T007 | PG-045-B007.01, PG-045-B007.02, PG-045-B007.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T008 | PG-045-B008.01, PG-045-B008.02, PG-045-B008.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T009 | PG-045-B009.01, PG-045-B009.02, PG-045-B009.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T010 | PG-045-B010.01, PG-045-B010.02, PG-045-B010.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T011 | PG-045-B011.01, PG-045-B011.02, PG-045-B011.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T012 | PG-045-B012.01, PG-045-B012.02, PG-045-B012.03, PG-045-B012.04 | API/PGlite        | pg045.test.ts                 |
| PG-045-T013 | PG-045-B013.01, PG-045-B013.02, PG-045-B013.03, PG-045-B013.04 | API/PGlite        | pg045.test.ts                 |
| PG-045-T014 | PG-045-B014.01, PG-045-B014.02                                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T015 | PG-045-B015.01, PG-045-B015.02, PG-045-B015.03                 | API/PGlite        | pg045.test.ts                 |
| PG-045-T016 | PG-045-B016.01, PG-045-B016.02, PG-045-B016.03                 | Unit              | pg045-pdf.test.ts             |
| PG-045-T017 | PG-045-B017.01                                                 | Mock Chromium     | payroll-phase5.spec.ts        |
| PG-045-T018 | PG-045-B018.01                                                 | Mock Chromium     | payroll-phase5.spec.ts        |
| PG-045-T019 | PG-045-B019.01                                                 | Mock Chromium     | payroll-phase5.spec.ts        |
| PG-045-T020 | PG-045-B020.01                                                 | Mock Chromium     | payroll-phase5.spec.ts        |
| PG-045-T021 | PG-045-B021.01, PG-045-B021.02, PG-045-B021.03                 | Mock Chromium     | my-payroll.pg045.spec.ts      |
| PG-045-T022 | PG-045-B022.01, PG-045-B022.02, PG-045-B022.03                 | Mock Chromium     | my-payroll.pg045.spec.ts      |
| PG-045-T023 | PG-045-B023.01, PG-045-B023.02, PG-045-B023.03                 | Mock Chromium     | my-payroll.pg045.spec.ts      |
| PG-045-T024 | PG-045-B024.01, PG-045-B024.02, PG-045-B024.03                 | Mock Chromium     | my-payroll.pg045.spec.ts      |
| PG-045-T025 | PG-045-B025.01, PG-045-B025.02, PG-045-B025.03                 | Mock Chromium     | my-payroll.pg045.spec.ts      |
| PG-045-T026 | PG-045-B026.01, PG-045-B026.02, PG-045-B026.03                 | Actual rewrite    | Integrated spec               |
| PG-045-T027 | PG-045-B027.01, PG-045-B027.02, PG-045-B027.03                 | Native PostgreSQL | pg045-postgres.integration.ts |
| PG-045-T028 | PG-045-B028.01, PG-045-B028.02, PG-045-B028.03                 | Native PostgreSQL | pg045-postgres.integration.ts |
| PG-045-T029 | PG-045-B029.01                                                 | API/PGlite        | Deferred                      |
| PG-045-T030 | PG-045-B030.01                                                 | Native PostgreSQL | Deferred                      |
| PG-045-T031 | PG-045-B031.01                                                 | Mock Chromium     | Deferred                      |
| PG-045-T032 | PG-045-B032.01                                                 | Mock Chromium     | Deferred                      |

## Implementation and registration

The manifest was created before test edits. All 19 new declarations and runner slots are present. Nine existing-sufficient cases retain six declarations and six slots. Four approved API cases share one existing declaration. No additive groups or nested primary subtests were added. The test-only support supplies owned synthetic fixtures, a guarded Express observer and a scoped browser configuration. Production source and the original runner declarations are byte-preserved at the repository entry commit.

The financial fixture seeds a calculation with independent gross PHP 1,050.50, deductions PHP 10.50 and net PHP 1,040.00. Read models and PDF content are compared independently of the fixture's binary equality check. No real payment or provider transaction was enabled.

The full assertion register records missing or incomplete variants separately from declaration and runner counts.
