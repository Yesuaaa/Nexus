# PG-057 Existing Test Baseline

The following is source evidence only. Before execution preserve every original assertion, conditional, local variable and fixture, and collect nested titles separately from the parent process.

- `apps/api/tests/request-inbox.test.ts:11` uses a 120s parent and applies migrations plus the retained idempotency replay. The parent contains 12 subtests: decline/log (162), accept/decline race (252), delete (281), filters and sort (363), admission (518), scope/DTO (536), accept and client visibility (636), accept race (676), handoffs (697), pagination (732), enum normalization (771), and workload (795). Twelve nested outcomes must remain visible if the parent runs. Eight are primary selectors for T003–T009. The two competing-action outcomes and enum-normalization outcome support native and compatibility characterization. Workload is an adjacent regression. The parent exit also includes fixture setup and sibling outcomes. Retain both source race predicates while using native observations for deterministic contention.
- `apps/api/tests/features/request-inbox/request-inbox-visibility.test.ts:7,85,96,129` separately covers shared unaccepted, post-acceptance isolation and pagination. Keep as supporting/cross-check selections. Existing request workflow context/activation/checkout suites cover downstream work and do not satisfy inbox transaction assertions automatically.
- `apps/web/test/service-management-access.test.mjs:58` retains the current STAFF head predicate. `business-conversation-access.test.mjs:58–71` and `workspace-access-characterization.test.mjs:102` establish indirect context. Unit parser coverage for the precise inbox parser is planned separately.
- `apps/web/e2e/request-inbox/request-inbox.spec.ts` uses the existing mocked fixture. Standalone PG-057 titles are at 46, 250 and 764. Four width loop sites at 110, 139, 606 and 652 expand to eight primary selections. Four actor lanes at 816 are separate registrations. The overview titles at 489, 548 (two), 567 and 582 belong to PG-058. Contract recovery at `request-inbox-contract-recovery.spec.ts:6` supplies one direct additional retained selection. Total PG-057 retained Chromium slots: 16. T014 and T015 support from the same two acceptance browser slots at 653; count once. Preserve screenshots and fixture calls in existing bodies. Playwright retries/worker settings belong in the future dedicated configuration with zero retries.
- Exact retained primary count: 25 (one unit, eight nested API and 16 Chromium), plus the API parent harness kept as a wrapper result. T003, T004, T005, T006, T007, T008, T009, T013, T014 and T015 extend or add supporting checks on retained lanes. These ten case groups do not create ten independent runner declarations. Group T004 and T005 into the same original scope/DTO selection, with separately tagged lanes. Group T014 and T015 retain the existing shared width declarations.

| Case | Layer    | Disposition                     | Site                                                                         |
| ---- | -------- | ------------------------------- | ---------------------------------------------------------------------------- |
| T001 | Unit     | EXISTING COVERAGE SUFFICIENT    | service-management-access.test.mjs:58                                        |
| T002 | Unit     | NEW TEST REQUIRED               | pg057-inbox-filters.test.ts                                                  |
| T003 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:517,696                                                |
| T004 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:535                                                    |
| T005 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:535                                                    |
| T006 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:362,731,770                                            |
| T007 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:635                                                    |
| T008 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:161                                                    |
| T009 | API      | ADDITIONAL ASSERTION REQUIRED   | request-inbox.test.ts:280                                                    |
| T010 | API      | NEW TEST REQUIRED               | pg057-inbox.test.ts                                                          |
| T011 | API      | NEW TEST REQUIRED               | pg057-inbox.test.ts                                                          |
| T012 | Browser  | EXISTING COVERAGE SUFFICIENT    | request-inbox.spec.ts:816                                                    |
| T013 | Browser  | ADDITIONAL ASSERTION REQUIRED   | request-inbox.spec.ts:46,111,140                                             |
| T014 | Browser  | ADDITIONAL ASSERTION REQUIRED   | request-inbox.spec.ts:653                                                    |
| T015 | Browser  | ADDITIONAL ASSERTION REQUIRED   | request-inbox.spec.ts:607,653,764; request-inbox-contract-recovery.spec.ts:6 |
| T016 | Browser  | EXISTING COVERAGE SUFFICIENT    | request-inbox.spec.ts:250                                                    |
| T017 | Browser  | NEW TEST REQUIRED               | pg057-inbox.spec.ts                                                          |
| T018 | Rewrite  | NEW TEST REQUIRED               | pg057-inbox.spec.ts integration project                                      |
| T019 | Native   | NEW TEST REQUIRED               | pg057-inbox.postgres.integration.ts                                          |
| T020 | Native   | NEW TEST REQUIRED               | pg057-inbox.postgres.integration.ts                                          |
| T021 | Native   | NEW TEST REQUIRED               | pg057-inbox.postgres.integration.ts                                          |
| T022 | Deferred | CONTRACT CLARIFICATION REQUIRED | PG-057-C001                                                                  |

21 implementable cases, one deferred. Eight new primary declarations/selections are planned across Unit (1), API (2), browser (1), rewrite (1) and native (3). The full primary register has 33 distinct slots, with case coverage and supporting execution accounted for separately.
