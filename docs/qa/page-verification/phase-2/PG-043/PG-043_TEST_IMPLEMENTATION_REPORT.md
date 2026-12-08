# PG-043 implementation report

## Approved runner manifest

| Case        | Atomic assertions                                                              | Disposition          | Layer             | Approved runner                                                                  |
| ----------- | ------------------------------------------------------------------------------ | -------------------- | ----------------- | -------------------------------------------------------------------------------- |
| PG-043-T001 | PG-043-B001.01, PG-043-B001.02, PG-043-B001.03                                 | EXISTING SUFFICIENT  | Unit              | web/test/route-policy.test.mjs                                                   |
| PG-043-T002 | PG-043-B002.01, PG-043-B002.02                                                 | EXISTING SUFFICIENT  | Unit              | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T003 | PG-043-B003.01                                                                 | EXISTING SUFFICIENT  | Unit              | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T004 | PG-043-B004.01, PG-043-B004.02, PG-043-B004.03, PG-043-B004.04                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T005 | PG-043-B005.01, PG-043-B005.02                                                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T006 | PG-043-B006.01, PG-043-B006.02, PG-043-B006.03                                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T007 | PG-043-B007.01, PG-043-B007.02, PG-043-B007.03                                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts + legacy-rollback.test.ts |
| PG-043-T008 | PG-043-B008.01, PG-043-B008.02, PG-043-B008.03, PG-043-B008.04                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T009 | PG-043-B009.01, PG-043-B009.02                                                 | ADDITIONAL ASSERTION | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T010 | PG-043-B010.01, PG-043-B010.02, PG-043-B010.03, PG-043-B010.04                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T011 | PG-043-B011.01, PG-043-B011.02, PG-043-B011.03                                 | EXISTING SUFFICIENT  | API/PGlite        | api/tests/features/service-operation-logs/logs.test.ts                           |
| PG-043-T012 | PG-043-B012.01, PG-043-B012.02, PG-043-B012.03, PG-043-B012.04                 | EXISTING SUFFICIENT  | Mock Chromium     | web/e2e/service-operation-logs.spec.ts                                           |
| PG-043-T013 | PG-043-B013.01, PG-043-B013.02, PG-043-B013.03                                 | EXISTING SUFFICIENT  | Mock Chromium     | web/e2e/service-operation-logs.spec.ts                                           |
| PG-043-T014 | PG-043-B014.01, PG-043-B014.02, PG-043-B014.03                                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T015 | PG-043-B015.01, PG-043-B015.02, PG-043-B015.03, PG-043-B015.04, PG-043-B015.05 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T016 | PG-043-B016.01, PG-043-B016.02, PG-043-B016.03, PG-043-B016.04, PG-043-B016.05 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T017 | PG-043-B017.01, PG-043-B017.02, PG-043-B017.03, PG-043-B017.04                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T018 | PG-043-B018.01, PG-043-B018.02                                                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T019 | PG-043-B019.01, PG-043-B019.02, PG-043-B019.03, PG-043-B019.04                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T020 | PG-043-B020.01, PG-043-B020.02, PG-043-B020.03                                 | NEW                  | Unit              | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T021 | PG-043-B021.01, PG-043-B021.02, PG-043-B021.03                                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T022 | PG-043-B022.01, PG-043-B022.02, PG-043-B022.03                                 | NEW                  | API/PGlite        | api/tests/features/service-operation-logs/pg043.test.ts                          |
| PG-043-T023 | PG-043-B023.01, PG-043-B023.02, PG-043-B023.03                                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T024 | PG-043-B024.01, PG-043-B024.02, PG-043-B024.03, PG-043-B024.04                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T025 | PG-043-B025.01                                                                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T026 | PG-043-B026.01, PG-043-B026.02                                                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T027 | PG-043-B027.01, PG-043-B027.02                                                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T028 | PG-043-B028.01, PG-043-B028.02, PG-043-B028.03                                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T029 | PG-043-B029.01, PG-043-B029.02, PG-043-B029.03, PG-043-B029.04                 | NEW                  | Mock Chromium     | web/e2e/service-operation-logs.pg043.spec.ts                                     |
| PG-043-T030 | PG-043-B030.01, PG-043-B030.02, PG-043-B030.03                                 | NEW                  | Actual rewrite    | web/e2e-integrated/service-operation-logs.pg043.spec.ts                          |
| PG-043-T031 | PG-043-B031.01, PG-043-B031.02, PG-043-B031.03                                 | NEW                  | Native PostgreSQL | api/tests/features/service-operation-logs/pg043-postgres.integration.ts          |
| PG-043-T032 | PG-043-B032.01, PG-043-B032.02                                                 | CONTRACT BLOCKED     | Mock Chromium     | Deferred                                                                         |
| PG-043-T033 | PG-043-B033.01                                                                 | CONTRACT BLOCKED     | API/PGlite        | Deferred                                                                         |
| PG-043-T034 | PG-043-B034.01, PG-043-B034.02                                                 | CONTRACT BLOCKED     | API/PGlite        | Deferred                                                                         |
| PG-043-T035 | PG-043-B035.01, PG-043-B035.02                                                 | CONTRACT BLOCKED     | Mock Chromium     | Deferred                                                                         |

## Actual changes

Four new declarations and slots in the approved API test file cover T015, T016, T018 and T020. T009 adds exact error-envelope checks in the existing filter subtest, covering ten inherited requests including an invalid from date. The original status predicate, request variants and registration are preserved. T014, T017, T019, T021–T031 remain unimplemented. The manifest retains their planned runners without claiming registration or execution.

## Continuation implementation

The implementation reaches the approved **18 new declarations and 18 slots**. The API selection file contributes nine declarations (T014–T022 including pure Unit T020), mocked Chromium contributes seven (T023–T029), the integrated spec contributes T030, and the native runner contributes T031. The keyed Express fixture test wraps a server lifecycle and is a support entry. It does not count as a primary case or runner slot.

T002, T005 and T006 received the mandatory predicates missing from their existing-sufficient evidence. This leaves the approved T009 additional-assertion disposition as one additive group, with no new registration for any retained case. Six retained declaration sites, seven selected slots and eight nested API subtests remain. T012 and T013 share the original browser width registrations. T004 straddles original anonymous/lower-role and demotion nested tests. T007 includes the separate retained compensation declaration.

The API additions use genuine synthetic sessions, independently queried PGlite state, and the existing migrated disposable test database. Mock browser specs keep transport rejection and positive obsolete-body delivery as separate cases. The actual rewrite browser fixture uses explicit loopback ownership, synthetic ADMIN mutation and authorized SUPERADMIN read, keyed independent observations and Express response-finish receipts. The PostgreSQL observer only exists in the integration test. It forwards production queries and diagnostics on the actual same transaction, trips the latch after count and coordinates a separate observed writer.
