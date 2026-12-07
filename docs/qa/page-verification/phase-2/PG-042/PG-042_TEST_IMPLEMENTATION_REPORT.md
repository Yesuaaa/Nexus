# PG-042 test implementation

The approved manifest was reconciled before edits: 31 unique cases, 76 assertion IDs and 28 implementable cases. The existing case specification and atomic inventory remain the approved oracles. Cases T029–T031 are deferred.

| File / selection                                                                    | Assigned case slots and preservation                                                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| apps/web/test/route-policy.test.mjs                                                 | T001 existing Project Management iteration, one selected slot                                                                        |
| apps/web/e2e/project-management-logs.spec.ts                                        | T002/T010, one existing declaration site, two width slots                                                                            |
| apps/api/tests/features/project-management-logs/logs.test.ts                        | T003–T009, one retained declaration. T004 adds exact body assertions for the same six responses and retains the original 400 checks. |
| apps/api/tests/features/project-management-logs/pg042.test.ts                       | Seven new API declarations T011–T014/T016–T018 and one projection unit declaration T015                                              |
| apps/web/e2e/project-management-logs.pg042.spec.ts                                  | Eight new mocked Chromium declarations T019–T026                                                                                     |
| apps/web/e2e-integrated/project-management-logs.pg042.spec.ts                       | One new T027 actual rewrite declaration                                                                                              |
| apps/api/tests/features/project-management-logs/pg042-postgres.integration.ts       | One new T028 native declaration                                                                                                      |
| apps/api/tests/support/pg042-browser-server.ts; apps/web/playwright.pg042.config.ts | Owned fixture lifecycle and scoped Chromium config. The fixture declaration is not a case slot.                                      |

Total: **18 new case declarations and slots, one additive group in one original declaration, three retained source declaration sites and four selected retained slots**. All original test conditions and registration loops are preserved. The native wrapper and browser lifecycle are support instrumentation. No production or earlier-page source was edited. The final verification report distinguishes primary runner passes from mandatory evidence completeness.
