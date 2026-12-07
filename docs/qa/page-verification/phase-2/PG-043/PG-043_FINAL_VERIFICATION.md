# PG-043 Phase 2.2 final verification

Across all 31 implementable cases: 31 PASS, 0 FAIL, 0 PARTIAL, 0 INTERMITTENT, 0 BLOCKED. Four additional cases are BLOCKED — CONTRACT. Across 102 atomic entries: 95 verified, 0 failed, 0 partial, 0 unexecuted, 7 deferred. Passing runner selections are accounted for separately in the execution report. Initial failures and superseding reruns remain in the archived evidence.

## Unique cases

| Case        | Outcome            | Evidence                                                                                                                                                                              |
| ----------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-043-T001 | PASS               | Route-policy Unit 01. Both missing-grant variants, inactive and each lower role denied.                                                                                               |
| PG-043-T002 | PASS               | API 05. Retained fixed mappings and explicit UNKNOWN_EVENT fallback.                                                                                                                  |
| PG-043-T003 | PASS               | API 05. Pure diagnostic taxonomy and raw sentinel exclusion.                                                                                                                          |
| PG-043-T004 | PASS               | API 05. Retained anonymous, three roles, POST and immediate demotion.                                                                                                                 |
| PG-043-T005 | PASS               | API 05. Independent stored subject ID, actor ID/name/role, typed transition and response trace.                                                                                       |
| PG-043-T006 | PASS               | API 05. Exact independent owner and Head attribution and server-issued submission, acceptance and action traces.                                                                      |
| PG-043-T007 | PASS               | API 03 plus API 05. Rollback and invalid write; independent compensation migration selection retained.                                                                                |
| PG-043-T008 | PASS               | API 05. Expected fixture 500, independent rollback and distinct persisted sanitized incident.                                                                                         |
| PG-043-T009 | PASS               | API 05. All ten original status checks plus exact bounded error envelopes.                                                                                                            |
| PG-043-T010 | PASS               | API 05. Exact request scope, safe canonical summary, recorded/legacy names and literal wildcard checks.                                                                               |
| PG-043-T011 | PASS               | API 05. Rolling retention and independent exact purge boundary.                                                                                                                       |
| PG-043-T012 | PASS               | Mock 04. Both 390/1440 registrations, single navigation link, compact rows and original desktop header condition.                                                                     |
| PG-043-T013 | PASS               | Mock 04. Both widths exercise safe drawer details, correlation guidance copy, request href and search/denial.                                                                         |
| PG-043-T014 | PASS               | API 05. Independently issued inactive/archived/expired/revoked sessions; real owner, Head and ADMIN; exact denial body.                                                               |
| PG-043-T015 | PASS               | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-T016 | PASS               | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-T017 | PASS               | API 05. Exact projection, malformed and legacy typed rows, independent state and separately observed fresh/stale session deltas.                                                      |
| PG-043-T018 | PASS               | API 05. Recorded, hydrated, unavailable, blank current name and system attribution with exact role and ID.                                                                            |
| PG-043-T019 | PASS               | API 05. Conjunctive exact filters, stored and hydrated-search partitions, description/UUID search and trim parity.                                                                    |
| PG-043-T020 | PASS               | API 05. Exact write/read bounds and malformed scalar/field separation.                                                                                                                |
| PG-043-T021 | PASS               | API 07. Exact concealed denial, unchanged state including requirements, authorized receipt/log and idempotent replay, reader and stored marker exclusion.                             |
| PG-043-T022 | PASS               | API 05. Fixture-owned local 503, excluded ordinary 4xx and unrelated 500, safe persisted code/reason and matching trace.                                                              |
| PG-043-T023 | PASS               | Mock 04. Fixed clock, date serialization, page resets and toolbar only after drawer dismissal.                                                                                        |
| PG-043-T024 | PASS               | Mock 04. Initial failure and retry; independently exercised focus, online and visibility, coalescing, retained-500 and clearing-403.                                                  |
| PG-043-T025 | PASS               | Mock 04. Started fetch and actual AbortError/AbortSignal rejection, accepted replacement row/footer.                                                                                  |
| PG-043-T026 | PASS               | Mock 04. Uncancelled designated old response decoded after newer acceptance; current row/footer/drawer remained.                                                                      |
| PG-043-T027 | PASS               | Mock 04 and focused rerun. All four width variants, keyboard options, tab pagination and row, Enter/Escape, focus restoration and no overflow.                                        |
| PG-043-T028 | PASS               | Mock 04 and focused rerun. Literal safe values, absent marker element and encoded link/current destination versus null-link state.                                                    |
| PG-043-T029 | PASS               | Focused mock rerun. Independent navigation abort and post-unmount body delivery, protected destination and ordinary signout.                                                          |
| PG-043-T030 | PASS               | Actual rewrite. Chromium ADMIN mutation, real SUPERADMIN reader and drawer, independent protected state, Express receipts and separate ADMIN redirect/403.                            |
| PG-043-T031 | PASS               | Native 03. Four successful lanes; exact unsorted-in-test ordered arrays, lookup/count/rows/hydration, same Repeatable Read snapshot, independent commit/rollback and persisted state. |
| PG-043-T032 | BLOCKED — CONTRACT | Contract decision deferred.                                                                                                                                                           |
| PG-043-T033 | BLOCKED — CONTRACT | Contract decision deferred.                                                                                                                                                           |
| PG-043-T034 | BLOCKED — CONTRACT | Contract decision deferred.                                                                                                                                                           |
| PG-043-T035 | BLOCKED — CONTRACT | Contract decision deferred.                                                                                                                                                           |

## Final assertion register

| Assertion      | Case        | Layer             | Outcome  | Evidence                                                                                                                                                                              |
| -------------- | ----------- | ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-043-B001.01 | PG-043-T001 | Unit              | VERIFIED | Route-policy Unit 01. Both missing-grant variants, inactive and each lower role denied.                                                                                               |
| PG-043-B001.02 | PG-043-T001 | Unit              | VERIFIED | Route-policy Unit 01. Both missing-grant variants, inactive and each lower role denied.                                                                                               |
| PG-043-B001.03 | PG-043-T001 | Unit              | VERIFIED | Route-policy Unit 01. Both missing-grant variants, inactive and each lower role denied.                                                                                               |
| PG-043-B002.01 | PG-043-T002 | Unit              | VERIFIED | API 05. Retained fixed mappings and explicit UNKNOWN_EVENT fallback.                                                                                                                  |
| PG-043-B002.02 | PG-043-T002 | Unit              | VERIFIED | API 05. Retained fixed mappings and explicit UNKNOWN_EVENT fallback.                                                                                                                  |
| PG-043-B003.01 | PG-043-T003 | Unit              | VERIFIED | API 05. Pure diagnostic taxonomy and raw sentinel exclusion.                                                                                                                          |
| PG-043-B004.01 | PG-043-T004 | API/PGlite        | VERIFIED | API 05. Retained anonymous, three roles, POST and immediate demotion.                                                                                                                 |
| PG-043-B004.02 | PG-043-T004 | API/PGlite        | VERIFIED | API 05. Retained anonymous, three roles, POST and immediate demotion.                                                                                                                 |
| PG-043-B004.03 | PG-043-T004 | API/PGlite        | VERIFIED | API 05. Retained anonymous, three roles, POST and immediate demotion.                                                                                                                 |
| PG-043-B004.04 | PG-043-T004 | API/PGlite        | VERIFIED | API 05. Retained anonymous, three roles, POST and immediate demotion.                                                                                                                 |
| PG-043-B005.01 | PG-043-T005 | API/PGlite        | VERIFIED | API 05. Independent stored subject ID, actor ID/name/role, typed transition and response trace.                                                                                       |
| PG-043-B005.02 | PG-043-T005 | API/PGlite        | VERIFIED | API 05. Independent stored subject ID, actor ID/name/role, typed transition and response trace.                                                                                       |
| PG-043-B006.01 | PG-043-T006 | API/PGlite        | VERIFIED | API 05. Exact independent owner and Head attribution and server-issued submission, acceptance and action traces.                                                                      |
| PG-043-B006.02 | PG-043-T006 | API/PGlite        | VERIFIED | API 05. Exact independent owner and Head attribution and server-issued submission, acceptance and action traces.                                                                      |
| PG-043-B006.03 | PG-043-T006 | API/PGlite        | VERIFIED | API 05. Exact independent owner and Head attribution and server-issued submission, acceptance and action traces.                                                                      |
| PG-043-B007.01 | PG-043-T007 | API/PGlite        | VERIFIED | API 03 plus API 05. Rollback and invalid write; independent compensation migration selection retained.                                                                                |
| PG-043-B007.02 | PG-043-T007 | API/PGlite        | VERIFIED | API 03 plus API 05. Rollback and invalid write; independent compensation migration selection retained.                                                                                |
| PG-043-B007.03 | PG-043-T007 | API/PGlite        | VERIFIED | API 03 plus API 05. Rollback and invalid write; independent compensation migration selection retained.                                                                                |
| PG-043-B008.01 | PG-043-T008 | API/PGlite        | VERIFIED | API 05. Expected fixture 500, independent rollback and distinct persisted sanitized incident.                                                                                         |
| PG-043-B008.02 | PG-043-T008 | API/PGlite        | VERIFIED | API 05. Expected fixture 500, independent rollback and distinct persisted sanitized incident.                                                                                         |
| PG-043-B008.03 | PG-043-T008 | API/PGlite        | VERIFIED | API 05. Expected fixture 500, independent rollback and distinct persisted sanitized incident.                                                                                         |
| PG-043-B008.04 | PG-043-T008 | API/PGlite        | VERIFIED | API 05. Expected fixture 500, independent rollback and distinct persisted sanitized incident.                                                                                         |
| PG-043-B009.01 | PG-043-T009 | API/PGlite        | VERIFIED | API 05. All ten original status checks plus exact bounded error envelopes.                                                                                                            |
| PG-043-B009.02 | PG-043-T009 | API/PGlite        | VERIFIED | API 05. All ten original status checks plus exact bounded error envelopes.                                                                                                            |
| PG-043-B010.01 | PG-043-T010 | API/PGlite        | VERIFIED | API 05. Exact request scope, safe canonical summary, recorded/legacy names and literal wildcard checks.                                                                               |
| PG-043-B010.02 | PG-043-T010 | API/PGlite        | VERIFIED | API 05. Exact request scope, safe canonical summary, recorded/legacy names and literal wildcard checks.                                                                               |
| PG-043-B010.03 | PG-043-T010 | API/PGlite        | VERIFIED | API 05. Exact request scope, safe canonical summary, recorded/legacy names and literal wildcard checks.                                                                               |
| PG-043-B010.04 | PG-043-T010 | API/PGlite        | VERIFIED | API 05. Exact request scope, safe canonical summary, recorded/legacy names and literal wildcard checks.                                                                               |
| PG-043-B011.01 | PG-043-T011 | API/PGlite        | VERIFIED | API 05. Rolling retention and independent exact purge boundary.                                                                                                                       |
| PG-043-B011.02 | PG-043-T011 | API/PGlite        | VERIFIED | API 05. Rolling retention and independent exact purge boundary.                                                                                                                       |
| PG-043-B011.03 | PG-043-T011 | API/PGlite        | VERIFIED | API 05. Rolling retention and independent exact purge boundary.                                                                                                                       |
| PG-043-B012.01 | PG-043-T012 | Mock Chromium     | VERIFIED | Mock 04. Both 390/1440 registrations, single navigation link, compact rows and original desktop header condition.                                                                     |
| PG-043-B012.02 | PG-043-T012 | Mock Chromium     | VERIFIED | Mock 04. Both 390/1440 registrations, single navigation link, compact rows and original desktop header condition.                                                                     |
| PG-043-B012.03 | PG-043-T012 | Mock Chromium     | VERIFIED | Mock 04. Both 390/1440 registrations, single navigation link, compact rows and original desktop header condition.                                                                     |
| PG-043-B012.04 | PG-043-T012 | Mock Chromium     | VERIFIED | Mock 04. Both 390/1440 registrations, single navigation link, compact rows and original desktop header condition.                                                                     |
| PG-043-B013.01 | PG-043-T013 | Mock Chromium     | VERIFIED | Mock 04. Both widths exercise safe drawer details, correlation guidance copy, request href and search/denial.                                                                         |
| PG-043-B013.02 | PG-043-T013 | Mock Chromium     | VERIFIED | Mock 04. Both widths exercise safe drawer details, correlation guidance copy, request href and search/denial.                                                                         |
| PG-043-B013.03 | PG-043-T013 | Mock Chromium     | VERIFIED | Mock 04. Both widths exercise safe drawer details, correlation guidance copy, request href and search/denial.                                                                         |
| PG-043-B014.01 | PG-043-T014 | API/PGlite        | VERIFIED | API 05. Independently issued inactive/archived/expired/revoked sessions; real owner, Head and ADMIN; exact denial body.                                                               |
| PG-043-B014.02 | PG-043-T014 | API/PGlite        | VERIFIED | API 05. Independently issued inactive/archived/expired/revoked sessions; real owner, Head and ADMIN; exact denial body.                                                               |
| PG-043-B014.03 | PG-043-T014 | API/PGlite        | VERIFIED | API 05. Independently issued inactive/archived/expired/revoked sessions; real owner, Head and ADMIN; exact denial body.                                                               |
| PG-043-B015.01 | PG-043-T015 | API/PGlite        | VERIFIED | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-B015.02 | PG-043-T015 | API/PGlite        | VERIFIED | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-B015.03 | PG-043-T015 | API/PGlite        | VERIFIED | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-B015.04 | PG-043-T015 | API/PGlite        | VERIFIED | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-B015.05 | PG-043-T015 | API/PGlite        | VERIFIED | API 05. Scalar and page boundaries, millisecond fixtures and explicit future versus default upper bound.                                                                              |
| PG-043-B016.01 | PG-043-T016 | API/PGlite        | VERIFIED | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-B016.02 | PG-043-T016 | API/PGlite        | VERIFIED | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-B016.03 | PG-043-T016 | API/PGlite        | VERIFIED | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-B016.04 | PG-043-T016 | API/PGlite        | VERIFIED | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-B016.05 | PG-043-T016 | API/PGlite        | VERIFIED | API 04 and API 05. Exact tie order on both pages, clamping and empty response fields. Initial fixture expectation failure retained.                                                   |
| PG-043-B017.01 | PG-043-T017 | API/PGlite        | VERIFIED | API 05. Exact projection, malformed and legacy typed rows, independent state and separately observed fresh/stale session deltas.                                                      |
| PG-043-B017.02 | PG-043-T017 | API/PGlite        | VERIFIED | API 05. Exact projection, malformed and legacy typed rows, independent state and separately observed fresh/stale session deltas.                                                      |
| PG-043-B017.03 | PG-043-T017 | API/PGlite        | VERIFIED | API 05. Exact projection, malformed and legacy typed rows, independent state and separately observed fresh/stale session deltas.                                                      |
| PG-043-B017.04 | PG-043-T017 | API/PGlite        | VERIFIED | API 05. Exact projection, malformed and legacy typed rows, independent state and separately observed fresh/stale session deltas.                                                      |
| PG-043-B018.01 | PG-043-T018 | API/PGlite        | VERIFIED | API 05. Recorded, hydrated, unavailable, blank current name and system attribution with exact role and ID.                                                                            |
| PG-043-B018.02 | PG-043-T018 | API/PGlite        | VERIFIED | API 05. Recorded, hydrated, unavailable, blank current name and system attribution with exact role and ID.                                                                            |
| PG-043-B019.01 | PG-043-T019 | API/PGlite        | VERIFIED | API 05. Conjunctive exact filters, stored and hydrated-search partitions, description/UUID search and trim parity.                                                                    |
| PG-043-B019.02 | PG-043-T019 | API/PGlite        | VERIFIED | API 05. Conjunctive exact filters, stored and hydrated-search partitions, description/UUID search and trim parity.                                                                    |
| PG-043-B019.03 | PG-043-T019 | API/PGlite        | VERIFIED | API 05. Conjunctive exact filters, stored and hydrated-search partitions, description/UUID search and trim parity.                                                                    |
| PG-043-B019.04 | PG-043-T019 | API/PGlite        | VERIFIED | API 05. Conjunctive exact filters, stored and hydrated-search partitions, description/UUID search and trim parity.                                                                    |
| PG-043-B020.01 | PG-043-T020 | Unit              | VERIFIED | API 05. Exact write/read bounds and malformed scalar/field separation.                                                                                                                |
| PG-043-B020.02 | PG-043-T020 | Unit              | VERIFIED | API 05. Exact write/read bounds and malformed scalar/field separation.                                                                                                                |
| PG-043-B020.03 | PG-043-T020 | Unit              | VERIFIED | API 05. Exact write/read bounds and malformed scalar/field separation.                                                                                                                |
| PG-043-B021.01 | PG-043-T021 | API/PGlite        | VERIFIED | API 07. Exact concealed denial, unchanged state including requirements, authorized receipt/log and idempotent replay, reader and stored marker exclusion.                             |
| PG-043-B021.02 | PG-043-T021 | API/PGlite        | VERIFIED | API 07. Exact concealed denial, unchanged state including requirements, authorized receipt/log and idempotent replay, reader and stored marker exclusion.                             |
| PG-043-B021.03 | PG-043-T021 | API/PGlite        | VERIFIED | API 07. Exact concealed denial, unchanged state including requirements, authorized receipt/log and idempotent replay, reader and stored marker exclusion.                             |
| PG-043-B022.01 | PG-043-T022 | API/PGlite        | VERIFIED | API 05. Fixture-owned local 503, excluded ordinary 4xx and unrelated 500, safe persisted code/reason and matching trace.                                                              |
| PG-043-B022.02 | PG-043-T022 | API/PGlite        | VERIFIED | API 05. Fixture-owned local 503, excluded ordinary 4xx and unrelated 500, safe persisted code/reason and matching trace.                                                              |
| PG-043-B022.03 | PG-043-T022 | API/PGlite        | VERIFIED | API 05. Fixture-owned local 503, excluded ordinary 4xx and unrelated 500, safe persisted code/reason and matching trace.                                                              |
| PG-043-B023.01 | PG-043-T023 | Mock Chromium     | VERIFIED | Mock 04. Fixed clock, date serialization, page resets and toolbar only after drawer dismissal.                                                                                        |
| PG-043-B023.02 | PG-043-T023 | Mock Chromium     | VERIFIED | Mock 04. Fixed clock, date serialization, page resets and toolbar only after drawer dismissal.                                                                                        |
| PG-043-B023.03 | PG-043-T023 | Mock Chromium     | VERIFIED | Mock 04. Fixed clock, date serialization, page resets and toolbar only after drawer dismissal.                                                                                        |
| PG-043-B024.01 | PG-043-T024 | Mock Chromium     | VERIFIED | Mock 04. Initial failure and retry; independently exercised focus, online and visibility, coalescing, retained-500 and clearing-403.                                                  |
| PG-043-B024.02 | PG-043-T024 | Mock Chromium     | VERIFIED | Mock 04. Initial failure and retry; independently exercised focus, online and visibility, coalescing, retained-500 and clearing-403.                                                  |
| PG-043-B024.03 | PG-043-T024 | Mock Chromium     | VERIFIED | Mock 04. Initial failure and retry; independently exercised focus, online and visibility, coalescing, retained-500 and clearing-403.                                                  |
| PG-043-B024.04 | PG-043-T024 | Mock Chromium     | VERIFIED | Mock 04. Initial failure and retry; independently exercised focus, online and visibility, coalescing, retained-500 and clearing-403.                                                  |
| PG-043-B025.01 | PG-043-T025 | Mock Chromium     | VERIFIED | Mock 04. Started fetch and actual AbortError/AbortSignal rejection, accepted replacement row/footer.                                                                                  |
| PG-043-B026.01 | PG-043-T026 | Mock Chromium     | VERIFIED | Mock 04. Uncancelled designated old response decoded after newer acceptance; current row/footer/drawer remained.                                                                      |
| PG-043-B026.02 | PG-043-T026 | Mock Chromium     | VERIFIED | Mock 04. Uncancelled designated old response decoded after newer acceptance; current row/footer/drawer remained.                                                                      |
| PG-043-B027.01 | PG-043-T027 | Mock Chromium     | VERIFIED | Mock 04 and focused rerun. All four width variants, keyboard options, tab pagination and row, Enter/Escape, focus restoration and no overflow.                                        |
| PG-043-B027.02 | PG-043-T027 | Mock Chromium     | VERIFIED | Mock 04 and focused rerun. All four width variants, keyboard options, tab pagination and row, Enter/Escape, focus restoration and no overflow.                                        |
| PG-043-B028.01 | PG-043-T028 | Mock Chromium     | VERIFIED | Mock 04 and focused rerun. Literal safe values, absent marker element and encoded link/current destination versus null-link state.                                                    |
| PG-043-B028.02 | PG-043-T028 | Mock Chromium     | VERIFIED | Mock 04 and focused rerun. Literal safe values, absent marker element and encoded link/current destination versus null-link state.                                                    |
| PG-043-B028.03 | PG-043-T028 | Mock Chromium     | VERIFIED | Mock 04 and focused rerun. Literal safe values, absent marker element and encoded link/current destination versus null-link state.                                                    |
| PG-043-B029.01 | PG-043-T029 | Mock Chromium     | VERIFIED | Focused mock rerun. Independent navigation abort and post-unmount body delivery, protected destination and ordinary signout.                                                          |
| PG-043-B029.02 | PG-043-T029 | Mock Chromium     | VERIFIED | Focused mock rerun. Independent navigation abort and post-unmount body delivery, protected destination and ordinary signout.                                                          |
| PG-043-B029.03 | PG-043-T029 | Mock Chromium     | VERIFIED | Focused mock rerun. Independent navigation abort and post-unmount body delivery, protected destination and ordinary signout.                                                          |
| PG-043-B029.04 | PG-043-T029 | Mock Chromium     | VERIFIED | Focused mock rerun. Independent navigation abort and post-unmount body delivery, protected destination and ordinary signout.                                                          |
| PG-043-B030.01 | PG-043-T030 | Actual rewrite    | VERIFIED | Actual rewrite. Chromium ADMIN mutation, real SUPERADMIN reader and drawer, independent protected state, Express receipts and separate ADMIN redirect/403.                            |
| PG-043-B030.02 | PG-043-T030 | Actual rewrite    | VERIFIED | Actual rewrite. Chromium ADMIN mutation, real SUPERADMIN reader and drawer, independent protected state, Express receipts and separate ADMIN redirect/403.                            |
| PG-043-B030.03 | PG-043-T030 | Actual rewrite    | VERIFIED | Actual rewrite. Chromium ADMIN mutation, real SUPERADMIN reader and drawer, independent protected state, Express receipts and separate ADMIN redirect/403.                            |
| PG-043-B031.01 | PG-043-T031 | Native PostgreSQL | VERIFIED | Native 03. Four successful lanes; exact unsorted-in-test ordered arrays, lookup/count/rows/hydration, same Repeatable Read snapshot, independent commit/rollback and persisted state. |
| PG-043-B031.02 | PG-043-T031 | Native PostgreSQL | VERIFIED | Native 03. Four successful lanes; exact unsorted-in-test ordered arrays, lookup/count/rows/hydration, same Repeatable Read snapshot, independent commit/rollback and persisted state. |
| PG-043-B031.03 | PG-043-T031 | Native PostgreSQL | VERIFIED | Native 03. Four successful lanes; exact unsorted-in-test ordered arrays, lookup/count/rows/hydration, same Repeatable Read snapshot, independent commit/rollback and persisted state. |
| PG-043-B032.01 | PG-043-T032 | Mock Chromium     | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B032.02 | PG-043-T032 | Mock Chromium     | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B033.01 | PG-043-T033 | API/PGlite        | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B034.01 | PG-043-T034 | API/PGlite        | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B034.02 | PG-043-T034 | API/PGlite        | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B035.01 | PG-043-T035 | Mock Chromium     | DEFERRED | Contract unresolved.                                                                                                                                                                  |
| PG-043-B035.02 | PG-043-T035 | Mock Chromium     | DEFERRED | Contract unresolved.                                                                                                                                                                  |

## Comprehensive coverage reconciliation

All 91 rows retain their original acceptance text in the case specification. The table rolls up mandatory case outcomes per linked row. Q1–Q6 tags occur on 46, 21, 46, 55, 29 and 23 coverage rows respectively, with overlap. The corresponding hypothesis tag counts are 17, 8, 17, 20, 12 and 9. Ten categories are represented. There are 82 verified-in-scope rows and nine contract-deferred rows.

| Row | Category       | Case        | Questions      | Outcome            |
| --- | -------------- | ----------- | -------------- | ------------------ |
| 1   | Functional     | PG-043-T001 | Q2, Q6         | PASS               |
| 2   | Functional     | PG-043-T002 | Q1, Q4         | PASS               |
| 3   | Functional     | PG-043-T005 | Q2, Q3, Q4, Q6 | PASS               |
| 4   | Functional     | PG-043-T006 | Q1, Q4, Q6     | PASS               |
| 5   | Functional     | PG-043-T010 | Q1, Q3, Q4     | PASS               |
| 6   | Functional     | PG-043-T011 | Q1, Q4         | PASS               |
| 7   | Functional     | PG-043-T012 | Q1, Q2         | PASS               |
| 8   | Functional     | PG-043-T013 | Q1, Q3, Q5     | PASS               |
| 9   | Functional     | PG-043-T015 | Q1, Q4         | PASS               |
| 10  | Functional     | PG-043-T016 | Q1, Q4         | PASS               |
| 11  | Functional     | PG-043-T018 | Q1, Q3         | PASS               |
| 12  | Functional     | PG-043-T019 | Q1, Q3, Q4     | PASS               |
| 13  | Functional     | PG-043-T023 | Q1, Q4         | PASS               |
| 14  | Functional     | PG-043-T024 | Q5             | PASS               |
| 15  | Functional     | PG-043-T032 | Q1, Q6         | BLOCKED — CONTRACT |
| 16  | Functional     | PG-043-T033 | Q1, Q4         | BLOCKED — CONTRACT |
| 17  | Negative       | PG-043-T003 | Q3, Q5         | PASS               |
| 18  | Negative       | PG-043-T004 | Q2, Q3, Q6     | PASS               |
| 19  | Negative       | PG-043-T009 | Q1, Q2, Q3     | PASS               |
| 20  | Negative       | PG-043-T014 | Q2, Q3, Q6     | PASS               |
| 21  | Negative       | PG-043-T015 | Q1, Q4         | PASS               |
| 22  | Negative       | PG-043-T022 | Q3, Q5         | PASS               |
| 23  | Edge-case      | PG-043-T009 | Q1, Q2, Q3     | PASS               |
| 24  | Edge-case      | PG-043-T010 | Q1, Q3, Q4     | PASS               |
| 25  | Edge-case      | PG-043-T011 | Q1, Q4         | PASS               |
| 26  | Edge-case      | PG-043-T015 | Q1, Q4         | PASS               |
| 27  | Edge-case      | PG-043-T016 | Q1, Q4         | PASS               |
| 28  | Edge-case      | PG-043-T018 | Q1, Q3         | PASS               |
| 29  | Edge-case      | PG-043-T020 | Q3, Q4         | PASS               |
| 30  | Edge-case      | PG-043-T023 | Q1, Q4         | PASS               |
| 31  | Edge-case      | PG-043-T027 | Q1, Q5         | PASS               |
| 32  | Edge-case      | PG-043-T033 | Q1, Q4         | BLOCKED — CONTRACT |
| 33  | Security       | PG-043-T001 | Q2, Q6         | PASS               |
| 34  | Security       | PG-043-T003 | Q3, Q5         | PASS               |
| 35  | Security       | PG-043-T004 | Q2, Q3, Q6     | PASS               |
| 36  | Security       | PG-043-T005 | Q2, Q3, Q4, Q6 | PASS               |
| 37  | Security       | PG-043-T008 | Q3, Q4, Q5     | PASS               |
| 38  | Security       | PG-043-T009 | Q1, Q2, Q3     | PASS               |
| 39  | Security       | PG-043-T010 | Q1, Q3, Q4     | PASS               |
| 40  | Security       | PG-043-T014 | Q2, Q3, Q6     | PASS               |
| 41  | Security       | PG-043-T017 | Q3, Q4         | PASS               |
| 42  | Security       | PG-043-T018 | Q1, Q3         | PASS               |
| 43  | Security       | PG-043-T019 | Q1, Q3, Q4     | PASS               |
| 44  | Security       | PG-043-T020 | Q3, Q4         | PASS               |
| 45  | Security       | PG-043-T021 | Q2, Q4, Q6     | PASS               |
| 46  | Security       | PG-043-T022 | Q3, Q5         | PASS               |
| 47  | Security       | PG-043-T028 | Q1, Q3         | PASS               |
| 48  | Security       | PG-043-T029 | Q3, Q5, Q6     | PASS               |
| 49  | Security       | PG-043-T030 | Q2, Q3, Q4, Q6 | PASS               |
| 50  | Security       | PG-043-T034 | Q1, Q3         | BLOCKED — CONTRACT |
| 51  | Abuse-case     | PG-043-T014 | Q2, Q3, Q6     | PASS               |
| 52  | Abuse-case     | PG-043-T021 | Q2, Q4, Q6     | PASS               |
| 53  | Abuse-case     | PG-043-T028 | Q1, Q3         | PASS               |
| 54  | Abuse-case     | PG-043-T034 | Q1, Q3         | BLOCKED — CONTRACT |
| 55  | Data-integrity | PG-043-T002 | Q1, Q4         | PASS               |
| 56  | Data-integrity | PG-043-T006 | Q1, Q4, Q6     | PASS               |
| 57  | Data-integrity | PG-043-T007 | Q4, Q5         | PASS               |
| 58  | Data-integrity | PG-043-T008 | Q3, Q4, Q5     | PASS               |
| 59  | Data-integrity | PG-043-T011 | Q1, Q4         | PASS               |
| 60  | Data-integrity | PG-043-T016 | Q1, Q4         | PASS               |
| 61  | Data-integrity | PG-043-T017 | Q3, Q4         | PASS               |
| 62  | Data-integrity | PG-043-T019 | Q1, Q3, Q4     | PASS               |
| 63  | Data-integrity | PG-043-T020 | Q3, Q4         | PASS               |
| 64  | Data-integrity | PG-043-T021 | Q2, Q4, Q6     | PASS               |
| 65  | Data-integrity | PG-043-T030 | Q2, Q3, Q4, Q6 | PASS               |
| 66  | Data-integrity | PG-043-T031 | Q4, Q5         | PASS               |
| 67  | Data-integrity | PG-043-T033 | Q1, Q4         | BLOCKED — CONTRACT |
| 68  | Concurrency    | PG-043-T025 | Q4, Q5         | PASS               |
| 69  | Concurrency    | PG-043-T026 | Q4, Q5         | PASS               |
| 70  | Concurrency    | PG-043-T031 | Q4, Q5         | PASS               |
| 71  | Concurrency    | PG-043-T035 | Q4, Q5         | BLOCKED — CONTRACT |
| 72  | Recovery       | PG-043-T007 | Q4, Q5         | PASS               |
| 73  | Recovery       | PG-043-T008 | Q3, Q4, Q5     | PASS               |
| 74  | Recovery       | PG-043-T013 | Q1, Q3, Q5     | PASS               |
| 75  | Recovery       | PG-043-T022 | Q3, Q5         | PASS               |
| 76  | Recovery       | PG-043-T024 | Q5             | PASS               |
| 77  | Recovery       | PG-043-T025 | Q4, Q5         | PASS               |
| 78  | Recovery       | PG-043-T026 | Q4, Q5         | PASS               |
| 79  | Recovery       | PG-043-T029 | Q3, Q5, Q6     | PASS               |
| 80  | Recovery       | PG-043-T031 | Q4, Q5         | PASS               |
| 81  | Recovery       | PG-043-T035 | Q4, Q5         | BLOCKED — CONTRACT |
| 82  | Accessibility  | PG-043-T012 | Q1, Q2         | PASS               |
| 83  | Accessibility  | PG-043-T013 | Q1, Q3, Q5     | PASS               |
| 84  | Accessibility  | PG-043-T027 | Q1, Q5         | PASS               |
| 85  | Accessibility  | PG-043-T028 | Q1, Q3         | PASS               |
| 86  | Integration    | PG-043-T005 | Q2, Q3, Q4, Q6 | PASS               |
| 87  | Integration    | PG-043-T006 | Q1, Q4, Q6     | PASS               |
| 88  | Integration    | PG-043-T023 | Q1, Q4         | PASS               |
| 89  | Integration    | PG-043-T030 | Q2, Q3, Q4, Q6 | PASS               |
| 90  | Integration    | PG-043-T031 | Q4, Q5         | PASS               |
| 91  | Integration    | PG-043-T032 | Q1, Q6         | BLOCKED — CONTRACT |

## Edge coverage reconciliation

15 verified-in-scope rows and one contract-deferred row.

| Case        | Boundary                                    | Outcome            |
| ----------- | ------------------------------------------- | ------------------ |
| PG-043-T008 | Independent enriched failure                | PASS               |
| PG-043-T009 | Query validation                            | PASS               |
| PG-043-T010 | Filter and legacy-name projection           | PASS               |
| PG-043-T011 | Cutoff and purge                            | PASS               |
| PG-043-T014 | Independent session and relationship checks | PASS               |
| PG-043-T015 | Scalar and exact filter partitions          | PASS               |
| PG-043-T016 | Row pagination and exact order              | PASS               |
| PG-043-T018 | Four actor provenance branches              | PASS               |
| PG-043-T020 | Safe detail validation                      | PASS               |
| PG-043-T023 | Filter and page serialization               | PASS               |
| PG-043-T024 | Foreground and refresh recovery             | PASS               |
| PG-043-T025 | Transport cancellation                      | PASS               |
| PG-043-T026 | Delivered stale completion                  | PASS               |
| PG-043-T027 | Keyboard and modal feasibility              | PASS               |
| PG-043-T031 | Native log and actor snapshot               | PASS               |
| PG-043-T033 | Future upper time bound                     | BLOCKED — CONTRACT |

PG-043-C001 exact destination contract, C002 explicit future upper-bound policy, C003 billing viewer scope and C004 cross-request moving versus pinned window remain deferred. The currently observable request-link behavior and current date semantics do not resolve their contracts. PG-028 is OPEN. Earlier limitations and findings are retained.
