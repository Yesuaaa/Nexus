# PG-044 implementation

Entry HEAD 8ea0b9fbd6075ebdc197ebba4176dfa1f5f437d1. Inherited eight reports and scoped ledger modification were preserved. The index was empty.

| Case        | Atomic entries                                                 | Primary           | Runner                                               |
| ----------- | -------------------------------------------------------------- | ----------------- | ---------------------------------------------------- |
| PG-044-T001 | PG-044-B001.01, PG-044-B001.02                                 | Unit              | route-policy.test.mjs                                |
| PG-044-T002 | PG-044-B002.01, PG-044-B002.02                                 | Unit              | workload.test.mjs                                    |
| PG-044-T003 | PG-044-B003.01, PG-044-B003.02                                 | Unit              | workload.test.mjs                                    |
| PG-044-T004 | PG-044-B004.01, PG-044-B004.02, PG-044-B004.03, PG-044-B004.04 | Unit              | workload.pg044.test.mjs                              |
| PG-044-T005 | PG-044-B005.01, PG-044-B005.02, PG-044-B005.03                 | API/PGlite        | administrative-workload.test.ts                      |
| PG-044-T006 | PG-044-B006.01, PG-044-B006.02, PG-044-B006.03, PG-044-B006.04 | API/PGlite        | administrative-workload.test.ts                      |
| PG-044-T007 | PG-044-B007.01, PG-044-B007.02, PG-044-B007.03                 | API/PGlite        | administrative-workload.test.ts                      |
| PG-044-T008 | PG-044-B008.01, PG-044-B008.02, PG-044-B008.03                 | API/PGlite        | administrative-workload.test.ts                      |
| PG-044-T009 | PG-044-B009.01, PG-044-B009.02, PG-044-B009.03, PG-044-B009.04 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T010 | PG-044-B010.01, PG-044-B010.02, PG-044-B010.03, PG-044-B010.04 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T011 | PG-044-B011.01, PG-044-B011.02, PG-044-B011.03                 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T012 | PG-044-B012.01, PG-044-B012.02, PG-044-B012.03, PG-044-B012.04 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T013 | PG-044-B013.01, PG-044-B013.02, PG-044-B013.03                 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T014 | PG-044-B014.01, PG-044-B014.02, PG-044-B014.03                 | API/PGlite        | pg044.test.ts                                        |
| PG-044-T015 | PG-044-B015.01, PG-044-B015.02, PG-044-B015.03                 | Mock Chromium     | administrative-workload.spec.ts                      |
| PG-044-T016 | PG-044-B016.01                                                 | Mock Chromium     | administrative-workload.spec.ts                      |
| PG-044-T017 | PG-044-B017.01, PG-044-B017.02                                 | Mock Chromium     | administrative-workload.spec.ts                      |
| PG-044-T018 | PG-044-B018.01, PG-044-B018.02, PG-044-B018.03, PG-044-B018.04 | Mock Chromium     | administrative-workload.pg044.spec.ts                |
| PG-044-T019 | PG-044-B019.01, PG-044-B019.02, PG-044-B019.03, PG-044-B019.04 | Mock Chromium     | administrative-workload.pg044.spec.ts                |
| PG-044-T020 | PG-044-B020.01, PG-044-B020.02, PG-044-B020.03, PG-044-B020.04 | Mock Chromium     | administrative-workload.pg044.spec.ts                |
| PG-044-T021 | PG-044-B021.01, PG-044-B021.02, PG-044-B021.03, PG-044-B021.04 | Mock Chromium     | administrative-workload.pg044.spec.ts                |
| PG-044-T022 | PG-044-B022.01, PG-044-B022.02, PG-044-B022.03                 | Mock Chromium     | administrative-workload.pg044.spec.ts                |
| PG-044-T023 | PG-044-B023.01, PG-044-B023.02, PG-044-B023.03                 | Actual rewrite    | e2e-integrated/administrative-workload.pg044.spec.ts |
| PG-044-T024 | PG-044-B024.01, PG-044-B024.02, PG-044-B024.03, PG-044-B024.04 | Native PostgreSQL | pg044-postgres.integration.ts                        |
| PG-044-T025 | PG-044-B025.01                                                 | API/PGlite        | Deferred                                             |
| PG-044-T026 | PG-044-B026.01                                                 | Mock Chromium     | Deferred                                             |
| PG-044-T027 | PG-044-B027.01                                                 | API/PGlite        | Deferred                                             |

## Implementation and scoped fixtures

Fourteen new case declarations and slots were implemented: metric Unit T004, six PGlite API selections T009–T014, five mock Chromium selections T018–T022, actual rewrite T023 and native T024. The T008 exact-envelope and unused-selector group extends one retained API declaration. Original five invalid-query requests, status assertions, role changes, mutation checks, fixture order and browser declarations were retained. Support-only files include the synthetic fixture/state helper, Playwright config and the keyed Express lifecycle, which do not increase the approved primary registration count.

The approved F1–F4 values are independent of production metric helpers. For the native fixture, 36 assigned hours is a literal seed. The administrative API returns 40 or 56 scheduled hours with 8 time-off hours. The native test holds after the first Employee read, verifies exact response ordering and DTO equality across the entire scoped roster, and rechecks independent DB rows before releasing the reader. The browser applies the real Head capacity operation and checks actual response and rendered values in a separate SUPERADMIN context.
