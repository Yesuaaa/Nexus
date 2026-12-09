# PG-062 Phase 2.2 final verification

Unique cases: 3 CONTRACT-BLOCKED, 1 FAIL, 21 PASS.
Scored predicates: 4 DEFERRED, 1 FAIL, 1 PARTIAL, 126 VERIFIED.
Approved variants: 4 DEFERRED, 7 FAIL, 2 UNREACHED, 137 VERIFIED.

V052 ran four independent omitted-key inputs. V063 ran null and array. V123 ran two widths. Other compound flow steps remain in their mapped variant and receive no extra case count. Source-current T011 support independently verified A054–A056. T011 remains failed on the original regression requirements. For A057, the original logout mock expected a bearer, received no authorization header and failed before the new account's appearance assertion. A058 records the failed retained desktop overlay checks. The dependent mobile theme lanes V103 and V105 were unreached. The separate replacement fixture verified the active synthetic account and its Settings values. The seven original failing primary selections remain distinct from complete unique-case outcomes.

## Cases

| Case | Behavior                                          | Outcome          | Receipt                                                                                                               |
| ---- | ------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| T001 | Independent endpoint admission                    | PASS             | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| T002 | Settings read projection and order                | PASS             | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T003 | Preference and appearance merge                   | PASS             | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T004 | Validation and unchanged state                    | PASS             | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T005 | Read normalization and devices                    | PASS             | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| T006 | Session revoke scope and cascade                  | PASS             | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T007 | Credential max and incorrect current              | PASS             | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T008 | Own password change and minimum                   | PASS             | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| T009 | Workflow bell toggle consumer                     | PASS             | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| T010 | Settings shell and retained roles                 | PASS             | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| T011 | Retained appearance                               | FAIL             | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| T012 | Initial read and preference retry                 | PASS             | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| T013 | Revoke and password error recovery                | PASS             | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| T014 | Revoked browser and password choice               | PASS             | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| T015 | Dirty draft, cancel and downstream dates          | PASS             | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                |
| T016 | Keyboard, focus and geometry                      | PASS             | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| T017 | Password validation and pending                   | PASS             | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| T018 | Async teardown and obsolete delivery              | PASS             | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                |
| T019 | Real auth/settings rewrite                        | PASS             | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                            |
| T020 | Concurrent independent JSONB writes               | PASS             | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                      |
| T021 | Concurrent current-password snapshot              | PASS             | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                      |
| T022 | Preference ordering and uncertain acknowledgement | CONTRACT-BLOCKED | PG-062-C001                                                                                                           |
| T023 | Credential race policy                            | CONTRACT-BLOCKED | PG-062-C002                                                                                                           |
| T024 | Malformed success and focus restoration           | CONTRACT-BLOCKED | PG-062-C003                                                                                                           |
| T025 | Original responsive regression loop               | PASS             | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |

## Scored assertions

| Assertion | Case | Outcome  | Receipt                                                                                                                    |
| --------- | ---- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| A001      | T001 | VERIFIED | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A002      | T001 | VERIFIED | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A003      | T001 | VERIFIED | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A004      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A005      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A006      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A007      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A008      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A009      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A010      | T002 | VERIFIED | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A011      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A012      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A013      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A014      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A015      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A016      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A017      | T003 | VERIFIED | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A018      | T004 | VERIFIED | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A019      | T004 | VERIFIED | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A020      | T004 | VERIFIED | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A021      | T004 | VERIFIED | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A022      | T005 | VERIFIED | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A023      | T005 | VERIFIED | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A024      | T005 | VERIFIED | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A025      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A026      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A027      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A028      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A029      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A030      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A031      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A032      | T006 | VERIFIED | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A033      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A034      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A035      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A036      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A037      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A038      | T007 | VERIFIED | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A039      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A040      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A041      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A042      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A043      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A044      | T008 | VERIFIED | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                              |
| A045      | T009 | VERIFIED | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A046      | T009 | VERIFIED | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A047      | T009 | VERIFIED | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A048      | T009 | VERIFIED | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                              |
| A049      | T010 | VERIFIED | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A050      | T010 | VERIFIED | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A051      | T010 | VERIFIED | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A052      | T010 | VERIFIED | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A053      | T010 | VERIFIED | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A054      | T011 | VERIFIED | [Source-current appearance support](PG-062_PHASE_2_2_EVIDENCE/browser-836ea912fb954d508ad4496778e6541e/pg062-results.json) |
| A055      | T011 | VERIFIED | [Source-current appearance support](PG-062_PHASE_2_2_EVIDENCE/browser-836ea912fb954d508ad4496778e6541e/pg062-results.json) |
| A056      | T011 | VERIFIED | [Source-current appearance support](PG-062_PHASE_2_2_EVIDENCE/browser-836ea912fb954d508ad4496778e6541e/pg062-results.json) |
| A057      | T011 | PARTIAL  | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)      |
| A058      | T011 | FAIL     | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)      |
| A059      | T012 | VERIFIED | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A060      | T012 | VERIFIED | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A061      | T012 | VERIFIED | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A062      | T012 | VERIFIED | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A063      | T012 | VERIFIED | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A064      | T013 | VERIFIED | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A065      | T013 | VERIFIED | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A066      | T013 | VERIFIED | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A067      | T013 | VERIFIED | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A068      | T013 | VERIFIED | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A069      | T014 | VERIFIED | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A070      | T014 | VERIFIED | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A071      | T014 | VERIFIED | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A072      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A073      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A074      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A075      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A076      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A077      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A078      | T015 | VERIFIED | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                     |
| A079      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A080      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A081      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A082      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A083      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A084      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A085      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A086      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A087      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A088      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A089      | T016 | VERIFIED | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                     |
| A090      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A091      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A092      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A093      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A094      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A095      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A096      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A097      | T017 | VERIFIED | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                     |
| A098      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A099      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A100      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A101      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A102      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A103      | T018 | VERIFIED | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                     |
| A104      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A105      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A106      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A107      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A108      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A109      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A110      | T019 | VERIFIED | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                                 |
| A111      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A112      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A113      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A114      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A115      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A116      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A117      | T020 | VERIFIED | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                           |
| A118      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A119      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A120      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A121      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A122      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A123      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A124      | T021 | VERIFIED | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                           |
| A125      | T022 | DEFERRED | PG-062-C001                                                                                                                |
| A126      | T023 | DEFERRED | PG-062-C002                                                                                                                |
| A127      | T024 | DEFERRED | PG-062-C003                                                                                                                |
| A129      | T024 | DEFERRED | PG-062-C003                                                                                                                |
| A130      | T025 | VERIFIED | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A131      | T025 | VERIFIED | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A132      | T025 | VERIFIED | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |
| A133      | T025 | VERIFIED | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                     |

## Concrete variant families

| Variant | Case | Assertion IDs                                                    | Outcome   | Receipt                                                                                                               |
| ------- | ---- | ---------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| V001    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V002    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V003    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V004    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V005    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V006    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V007    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V008    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V009    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V010    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V011    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V012    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V013    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V014    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V015    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V016    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V017    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V018    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V019    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V020    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V021    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V022    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V023    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V024    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V025    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V026    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V027    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V028    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V029    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V030    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V031    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V032    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V033    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V034    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V035    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V036    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V037    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V038    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V039    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V040    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V041    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V042    | T001 | A001, A002, A003                                                 | VERIFIED  | [T001 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V043    | T002 | A004, A005, A006, A007, A008, A009, A010                         | VERIFIED  | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V044    | T002 | A004, A005, A006, A007, A008, A009, A010                         | VERIFIED  | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V045    | T002 | A004, A005, A006, A007, A008, A009, A010                         | VERIFIED  | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V046    | T002 | A004, A005, A006, A007, A008, A009, A010                         | VERIFIED  | [T002 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V047    | T003 | A011, A012, A013, A014, A015, A016, A017                         | VERIFIED  | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V048    | T003 | A011, A012, A013, A014, A015, A016, A017                         | VERIFIED  | [T003 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V049    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V050    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V051    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V052    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V053    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V054    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V055    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V056    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V057    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V058    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V059    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V060    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V061    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V062    | T004 | A018, A019, A020, A021                                           | VERIFIED  | [T004 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V063    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V064    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V065    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V066    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V067    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V068    | T005 | A022, A023                                                       | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V069    | T005 | A024                                                             | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V070    | T005 | A024                                                             | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V071    | T005 | A024                                                             | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V072    | T005 | A024                                                             | VERIFIED  | [T005 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V073    | T006 | A025, A026, A027, A028, A029, A032                               | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V074    | T006 | A025, A026, A027, A028, A029, A032                               | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V075    | T006 | A025, A026, A027, A028, A029, A030, A031, A032                   | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V076    | T006 | A025, A026, A027, A028, A029, A030, A031                         | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V077    | T006 | A025, A026, A027, A028, A029, A030, A031, A032                   | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V078    | T006 | A025, A026, A027, A028, A029, A032                               | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V079    | T006 | A025, A026, A027, A028, A029, A030, A031                         | VERIFIED  | [T006 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V080    | T007 | A033, A034                                                       | VERIFIED  | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V081    | T007 | A035, A036, A037, A038                                           | VERIFIED  | [T007 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V082    | T008 | A039, A040, A041, A042, A043, A044                               | VERIFIED  | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V083    | T008 | A039, A040, A041, A042, A043, A044                               | VERIFIED  | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V084    | T008 | A039, A040, A041, A042, A043, A044                               | VERIFIED  | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V085    | T008 | A039, A040, A041, A042, A043, A044                               | VERIFIED  | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V086    | T008 | A039, A040, A041, A042, A043, A044                               | VERIFIED  | [T008 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-05.txt)                                                         |
| V087    | T009 | A045, A046, A047, A048                                           | VERIFIED  | [T009 evidence](PG-062_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                                         |
| V088    | T010 | A049, A050, A051                                                 | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V089    | T010 | A049, A051                                                       | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V090    | T010 | A049, A050, A051                                                 | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V091    | T010 | A049, A051                                                       | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V092    | T010 | A049, A050, A051                                                 | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V093    | T010 | A049, A051                                                       | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V094    | T010 | A049, A050, A051                                                 | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V095    | T010 | A049, A051                                                       | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V096    | T010 | A052, A053                                                       | VERIFIED  | [T010 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V097    | T011 | A054, A055, A056                                                 | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V098    | T011 | A054, A055, A056                                                 | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V099    | T011 | A054, A055, A056                                                 | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V100    | T011 | A054, A055, A056                                                 | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V101    | T011 | A057                                                             | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V102    | T011 | A058                                                             | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V103    | T011 | A058                                                             | UNREACHED | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V104    | T011 | A058                                                             | FAIL      | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V105    | T011 | A058                                                             | UNREACHED | [Retained appearance failures](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt) |
| V106    | T012 | A059, A060                                                       | VERIFIED  | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V107    | T012 | A061, A062, A063                                                 | VERIFIED  | [T012 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V108    | T013 | A064, A065                                                       | VERIFIED  | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V109    | T013 | A066, A067, A068                                                 | VERIFIED  | [T013 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V110    | T014 | A070, A071                                                       | VERIFIED  | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V111    | T014 | A069, A070, A071                                                 | VERIFIED  | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V112    | T014 | A069, A070, A071                                                 | VERIFIED  | [T014 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V113    | T015 | A072, A073, A074, A075, A076, A077, A078                         | VERIFIED  | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                |
| V114    | T015 | A072, A073, A074, A075, A076, A077, A078                         | VERIFIED  | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                |
| V115    | T015 | A072, A073, A074, A075, A076, A077, A078                         | VERIFIED  | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                |
| V116    | T015 | A072, A073, A074, A075, A076, A077, A078                         | VERIFIED  | [T015 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-d630e69a40e74715bfc56dc3ff822eca/playwright-out.txt)                |
| V117    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V118    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V119    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V120    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V121    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V122    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V123    | T016 | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | VERIFIED  | [T016 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-efe8140e53a94458845114a3826775af/pg062-results.json)                |
| V124    | T017 | A090, A091                                                       | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V125    | T017 | A090, A091                                                       | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V126    | T017 | A090, A091                                                       | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V127    | T017 | A092                                                             | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V128    | T017 | A093                                                             | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V129    | T017 | A094, A095, A096, A097                                           | VERIFIED  | [T017 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-09d77ff656da4330b6a2a7ed4d9c42b4/playwright-out.txt)                |
| V130    | T018 | A098, A099                                                       | VERIFIED  | [T018 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-3da6d611b43641e18d9f4a6c4b53454b/pg062-results.json)                |
| V131    | T018 | A100, A101, A103                                                 | VERIFIED  | [Browser 08](PG-062_PHASE_2_2_EVIDENCE/browser-0fa8b22ed205463a9c56afb2bcd7a664/pg062-results.json)                   |
| V132    | T018 | A100, A101, A102, A103                                           | VERIFIED  | [Browser 08](PG-062_PHASE_2_2_EVIDENCE/browser-0fa8b22ed205463a9c56afb2bcd7a664/pg062-results.json)                   |
| V133    | T018 | A101, A103                                                       | VERIFIED  | [Browser 08](PG-062_PHASE_2_2_EVIDENCE/browser-0fa8b22ed205463a9c56afb2bcd7a664/pg062-results.json)                   |
| V134    | T019 | A104, A105, A107, A110                                           | VERIFIED  | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                            |
| V135    | T019 | A104, A106, A107, A110                                           | VERIFIED  | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                            |
| V136    | T019 | A108, A110                                                       | VERIFIED  | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                            |
| V137    | T019 | A109, A110                                                       | VERIFIED  | [T019 evidence](PG-062_PHASE_2_2_EVIDENCE/rewrite-attempt-05/launcher.txt)                                            |
| V138    | T020 | A111, A112, A113, A114, A115, A117                               | VERIFIED  | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                      |
| V139    | T020 | A111, A112, A113, A116, A117                                     | VERIFIED  | [T020 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-02.txt)                                                      |
| V140    | T021 | A118, A119, A124                                                 | VERIFIED  | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                      |
| V141    | T021 | A119, A121, A122, A124                                           | VERIFIED  | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                      |
| V142    | T021 | A119, A120, A122, A123, A124                                     | VERIFIED  | [T021 evidence](PG-062_PHASE_2_2_EVIDENCE/native-attempt-03.txt)                                                      |
| V143    | T022 | A125                                                             | DEFERRED  | PG-062-C001                                                                                                           |
| V144    | T023 | A126                                                             | DEFERRED  | PG-062-C002                                                                                                           |
| V145    | T024 | A127                                                             | DEFERRED  | PG-062-C003                                                                                                           |
| V146    | T024 | A129                                                             | DEFERRED  | PG-062-C003                                                                                                           |
| V147    | T025 | A130, A131                                                       | VERIFIED  | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V148    | T025 | A130, A131                                                       | VERIFIED  | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V149    | T025 | A130, A131                                                       | VERIFIED  | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |
| V150    | T025 | A130, A131, A132, A133                                           | VERIFIED  | [T025 evidence](PG-062_PHASE_2_2_EVIDENCE/browser-421a52edd74a45cca0be63ca320b3fba/playwright-out.txt)                |

## Comprehensive coverage

| Coverage | Category       | Case | Assertion outcomes                                                                                                                                                  |
| -------- | -------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CV001    | Negative       | T001 | A001 VERIFIED, A002 VERIFIED, A003 VERIFIED                                                                                                                         |
| CV002    | Edge case      | T001 | A001 VERIFIED, A002 VERIFIED, A003 VERIFIED                                                                                                                         |
| CV003    | Security       | T001 | A001 VERIFIED, A002 VERIFIED, A003 VERIFIED                                                                                                                         |
| CV004    | Abuse case     | T001 | A001 VERIFIED, A002 VERIFIED, A003 VERIFIED                                                                                                                         |
| CV005    | Data integrity | T001 | A001 VERIFIED, A002 VERIFIED, A003 VERIFIED                                                                                                                         |
| CV006    | Functional     | T002 | A004 VERIFIED, A005 VERIFIED, A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A010 VERIFIED                                                             |
| CV007    | Edge case      | T002 | A004 VERIFIED, A005 VERIFIED, A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A010 VERIFIED                                                             |
| CV008    | Security       | T002 | A004 VERIFIED, A005 VERIFIED, A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A010 VERIFIED                                                             |
| CV009    | Data integrity | T002 | A004 VERIFIED, A005 VERIFIED, A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A010 VERIFIED                                                             |
| CV010    | Integration    | T002 | A004 VERIFIED, A005 VERIFIED, A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A010 VERIFIED                                                             |
| CV011    | Functional     | T003 | A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A015 VERIFIED, A016 VERIFIED, A017 VERIFIED                                                             |
| CV012    | Edge case      | T003 | A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A015 VERIFIED, A016 VERIFIED, A017 VERIFIED                                                             |
| CV013    | Abuse case     | T003 | A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A015 VERIFIED, A016 VERIFIED, A017 VERIFIED                                                             |
| CV014    | Data integrity | T003 | A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A015 VERIFIED, A016 VERIFIED, A017 VERIFIED                                                             |
| CV015    | Concurrency    | T003 | A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A015 VERIFIED, A016 VERIFIED, A017 VERIFIED                                                             |
| CV016    | Negative       | T004 | A018 VERIFIED, A019 VERIFIED, A020 VERIFIED, A021 VERIFIED                                                                                                          |
| CV017    | Edge case      | T004 | A018 VERIFIED, A019 VERIFIED, A020 VERIFIED, A021 VERIFIED                                                                                                          |
| CV018    | Abuse case     | T004 | A018 VERIFIED, A019 VERIFIED, A020 VERIFIED, A021 VERIFIED                                                                                                          |
| CV019    | Data integrity | T004 | A018 VERIFIED, A019 VERIFIED, A020 VERIFIED, A021 VERIFIED                                                                                                          |
| CV020    | Functional     | T005 | A022 VERIFIED, A023 VERIFIED, A024 VERIFIED                                                                                                                         |
| CV021    | Edge case      | T005 | A022 VERIFIED, A023 VERIFIED, A024 VERIFIED                                                                                                                         |
| CV022    | Data integrity | T005 | A022 VERIFIED, A023 VERIFIED, A024 VERIFIED                                                                                                                         |
| CV023    | Functional     | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV024    | Negative       | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV025    | Edge case      | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV026    | Security       | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV027    | Abuse case     | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV028    | Data integrity | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV029    | Integration    | T006 | A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED                                              |
| CV030    | Functional     | T007 | A033 VERIFIED, A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED                                                                            |
| CV031    | Negative       | T007 | A033 VERIFIED, A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED                                                                            |
| CV032    | Edge case      | T007 | A033 VERIFIED, A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED                                                                            |
| CV033    | Security       | T007 | A033 VERIFIED, A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED                                                                            |
| CV034    | Data integrity | T007 | A033 VERIFIED, A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED                                                                            |
| CV035    | Functional     | T008 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A043 VERIFIED, A044 VERIFIED                                                                            |
| CV036    | Edge case      | T008 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A043 VERIFIED, A044 VERIFIED                                                                            |
| CV037    | Security       | T008 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A043 VERIFIED, A044 VERIFIED                                                                            |
| CV038    | Abuse case     | T008 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A043 VERIFIED, A044 VERIFIED                                                                            |
| CV039    | Data integrity | T008 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A043 VERIFIED, A044 VERIFIED                                                                            |
| CV040    | Functional     | T009 | A045 VERIFIED, A046 VERIFIED, A047 VERIFIED, A048 VERIFIED                                                                                                          |
| CV041    | Security       | T009 | A045 VERIFIED, A046 VERIFIED, A047 VERIFIED, A048 VERIFIED                                                                                                          |
| CV042    | Data integrity | T009 | A045 VERIFIED, A046 VERIFIED, A047 VERIFIED, A048 VERIFIED                                                                                                          |
| CV043    | Integration    | T009 | A045 VERIFIED, A046 VERIFIED, A047 VERIFIED, A048 VERIFIED                                                                                                          |
| CV044    | Functional     | T010 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                                                                           |
| CV045    | Negative       | T010 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                                                                           |
| CV046    | Security       | T010 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                                                                           |
| CV047    | Accessibility  | T010 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                                                                           |
| CV048    | Integration    | T010 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                                                                           |
| CV049    | Functional     | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV050    | Edge case      | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV051    | Data integrity | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV052    | Recovery       | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV053    | Accessibility  | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV054    | Integration    | T011 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 PARTIAL, A058 FAIL                                                                                                |
| CV055    | Functional     | T012 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                                                                           |
| CV056    | Negative       | T012 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                                                                           |
| CV057    | Recovery       | T012 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                                                                           |
| CV058    | Accessibility  | T012 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                                                                           |
| CV059    | Functional     | T013 | A064 VERIFIED, A065 VERIFIED, A066 VERIFIED, A067 VERIFIED, A068 VERIFIED                                                                                           |
| CV060    | Negative       | T013 | A064 VERIFIED, A065 VERIFIED, A066 VERIFIED, A067 VERIFIED, A068 VERIFIED                                                                                           |
| CV061    | Security       | T013 | A064 VERIFIED, A065 VERIFIED, A066 VERIFIED, A067 VERIFIED, A068 VERIFIED                                                                                           |
| CV062    | Recovery       | T013 | A064 VERIFIED, A065 VERIFIED, A066 VERIFIED, A067 VERIFIED, A068 VERIFIED                                                                                           |
| CV063    | Accessibility  | T013 | A064 VERIFIED, A065 VERIFIED, A066 VERIFIED, A067 VERIFIED, A068 VERIFIED                                                                                           |
| CV064    | Functional     | T014 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED                                                                                                                         |
| CV065    | Security       | T014 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED                                                                                                                         |
| CV066    | Data integrity | T014 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED                                                                                                                         |
| CV067    | Recovery       | T014 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED                                                                                                                         |
| CV068    | Integration    | T014 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED                                                                                                                         |
| CV069    | Functional     | T015 | A072 VERIFIED, A073 VERIFIED, A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A078 VERIFIED                                                             |
| CV070    | Edge case      | T015 | A072 VERIFIED, A073 VERIFIED, A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A078 VERIFIED                                                             |
| CV071    | Data integrity | T015 | A072 VERIFIED, A073 VERIFIED, A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A078 VERIFIED                                                             |
| CV072    | Recovery       | T015 | A072 VERIFIED, A073 VERIFIED, A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A078 VERIFIED                                                             |
| CV073    | Integration    | T015 | A072 VERIFIED, A073 VERIFIED, A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A078 VERIFIED                                                             |
| CV074    | Functional     | T016 | A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A082 VERIFIED, A083 VERIFIED, A084 VERIFIED, A085 VERIFIED, A086 VERIFIED, A087 VERIFIED, A088 VERIFIED, A089 VERIFIED |
| CV075    | Edge case      | T016 | A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A082 VERIFIED, A083 VERIFIED, A084 VERIFIED, A085 VERIFIED, A086 VERIFIED, A087 VERIFIED, A088 VERIFIED, A089 VERIFIED |
| CV076    | Accessibility  | T016 | A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A082 VERIFIED, A083 VERIFIED, A084 VERIFIED, A085 VERIFIED, A086 VERIFIED, A087 VERIFIED, A088 VERIFIED, A089 VERIFIED |
| CV077    | Functional     | T017 | A090 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED, A094 VERIFIED, A095 VERIFIED, A096 VERIFIED, A097 VERIFIED                                              |
| CV078    | Negative       | T017 | A090 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED, A094 VERIFIED, A095 VERIFIED, A096 VERIFIED, A097 VERIFIED                                              |
| CV079    | Edge case      | T017 | A090 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED, A094 VERIFIED, A095 VERIFIED, A096 VERIFIED, A097 VERIFIED                                              |
| CV080    | Recovery       | T017 | A090 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED, A094 VERIFIED, A095 VERIFIED, A096 VERIFIED, A097 VERIFIED                                              |
| CV081    | Accessibility  | T017 | A090 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED, A094 VERIFIED, A095 VERIFIED, A096 VERIFIED, A097 VERIFIED                                              |
| CV082    | Security       | T018 | A098 VERIFIED, A099 VERIFIED, A100 VERIFIED, A101 VERIFIED, A102 VERIFIED, A103 VERIFIED                                                                            |
| CV083    | Data integrity | T018 | A098 VERIFIED, A099 VERIFIED, A100 VERIFIED, A101 VERIFIED, A102 VERIFIED, A103 VERIFIED                                                                            |
| CV084    | Concurrency    | T018 | A098 VERIFIED, A099 VERIFIED, A100 VERIFIED, A101 VERIFIED, A102 VERIFIED, A103 VERIFIED                                                                            |
| CV085    | Recovery       | T018 | A098 VERIFIED, A099 VERIFIED, A100 VERIFIED, A101 VERIFIED, A102 VERIFIED, A103 VERIFIED                                                                            |
| CV086    | Security       | T019 | A104 VERIFIED, A105 VERIFIED, A106 VERIFIED, A107 VERIFIED, A108 VERIFIED, A109 VERIFIED, A110 VERIFIED                                                             |
| CV087    | Concurrency    | T019 | A104 VERIFIED, A105 VERIFIED, A106 VERIFIED, A107 VERIFIED, A108 VERIFIED, A109 VERIFIED, A110 VERIFIED                                                             |
| CV088    | Recovery       | T019 | A104 VERIFIED, A105 VERIFIED, A106 VERIFIED, A107 VERIFIED, A108 VERIFIED, A109 VERIFIED, A110 VERIFIED                                                             |
| CV089    | Integration    | T019 | A104 VERIFIED, A105 VERIFIED, A106 VERIFIED, A107 VERIFIED, A108 VERIFIED, A109 VERIFIED, A110 VERIFIED                                                             |
| CV090    | Functional     | T020 | A111 VERIFIED, A112 VERIFIED, A113 VERIFIED, A114 VERIFIED, A115 VERIFIED, A116 VERIFIED, A117 VERIFIED                                                             |
| CV091    | Security       | T020 | A111 VERIFIED, A112 VERIFIED, A113 VERIFIED, A114 VERIFIED, A115 VERIFIED, A116 VERIFIED, A117 VERIFIED                                                             |
| CV092    | Data integrity | T020 | A111 VERIFIED, A112 VERIFIED, A113 VERIFIED, A114 VERIFIED, A115 VERIFIED, A116 VERIFIED, A117 VERIFIED                                                             |
| CV093    | Integration    | T020 | A111 VERIFIED, A112 VERIFIED, A113 VERIFIED, A114 VERIFIED, A115 VERIFIED, A116 VERIFIED, A117 VERIFIED                                                             |
| CV094    | Security       | T021 | A118 VERIFIED, A119 VERIFIED, A120 VERIFIED, A121 VERIFIED, A122 VERIFIED, A123 VERIFIED, A124 VERIFIED                                                             |
| CV095    | Abuse case     | T021 | A118 VERIFIED, A119 VERIFIED, A120 VERIFIED, A121 VERIFIED, A122 VERIFIED, A123 VERIFIED, A124 VERIFIED                                                             |
| CV096    | Data integrity | T021 | A118 VERIFIED, A119 VERIFIED, A120 VERIFIED, A121 VERIFIED, A122 VERIFIED, A123 VERIFIED, A124 VERIFIED                                                             |
| CV097    | Concurrency    | T021 | A118 VERIFIED, A119 VERIFIED, A120 VERIFIED, A121 VERIFIED, A122 VERIFIED, A123 VERIFIED, A124 VERIFIED                                                             |
| CV098    | Data integrity | T022 | A125 DEFERRED                                                                                                                                                       |
| CV099    | Concurrency    | T022 | A125 DEFERRED                                                                                                                                                       |
| CV100    | Recovery       | T022 | A125 DEFERRED                                                                                                                                                       |
| CV101    | Security       | T023 | A126 DEFERRED                                                                                                                                                       |
| CV102    | Abuse case     | T023 | A126 DEFERRED                                                                                                                                                       |
| CV103    | Concurrency    | T023 | A126 DEFERRED                                                                                                                                                       |
| CV104    | Negative       | T024 | A127 DEFERRED, A129 DEFERRED                                                                                                                                        |
| CV105    | Recovery       | T024 | A127 DEFERRED, A129 DEFERRED                                                                                                                                        |
| CV106    | Accessibility  | T024 | A127 DEFERRED, A129 DEFERRED                                                                                                                                        |
| CV107    | Functional     | T025 | A130 VERIFIED, A131 VERIFIED, A132 VERIFIED, A133 VERIFIED                                                                                                          |
| CV108    | Edge case      | T025 | A130 VERIFIED, A131 VERIFIED, A132 VERIFIED, A133 VERIFIED                                                                                                          |
| CV109    | Accessibility  | T025 | A130 VERIFIED, A131 VERIFIED, A132 VERIFIED, A133 VERIFIED                                                                                                          |

## Edge cases

| Edge | Variant | Case | Outcome   |
| ---- | ------- | ---- | --------- |
| E001 | V001    | T001 | VERIFIED  |
| E002 | V002    | T001 | VERIFIED  |
| E003 | V003    | T001 | VERIFIED  |
| E004 | V004    | T001 | VERIFIED  |
| E005 | V005    | T001 | VERIFIED  |
| E006 | V006    | T001 | VERIFIED  |
| E007 | V007    | T001 | VERIFIED  |
| E008 | V008    | T001 | VERIFIED  |
| E009 | V009    | T001 | VERIFIED  |
| E010 | V010    | T001 | VERIFIED  |
| E011 | V011    | T001 | VERIFIED  |
| E012 | V012    | T001 | VERIFIED  |
| E013 | V013    | T001 | VERIFIED  |
| E014 | V014    | T001 | VERIFIED  |
| E015 | V015    | T001 | VERIFIED  |
| E016 | V016    | T001 | VERIFIED  |
| E017 | V017    | T001 | VERIFIED  |
| E018 | V018    | T001 | VERIFIED  |
| E019 | V019    | T001 | VERIFIED  |
| E020 | V020    | T001 | VERIFIED  |
| E021 | V021    | T001 | VERIFIED  |
| E022 | V022    | T001 | VERIFIED  |
| E023 | V023    | T001 | VERIFIED  |
| E024 | V024    | T001 | VERIFIED  |
| E025 | V025    | T001 | VERIFIED  |
| E026 | V026    | T001 | VERIFIED  |
| E027 | V027    | T001 | VERIFIED  |
| E028 | V028    | T001 | VERIFIED  |
| E029 | V029    | T001 | VERIFIED  |
| E030 | V030    | T001 | VERIFIED  |
| E031 | V031    | T001 | VERIFIED  |
| E032 | V032    | T001 | VERIFIED  |
| E033 | V033    | T001 | VERIFIED  |
| E034 | V034    | T001 | VERIFIED  |
| E035 | V035    | T001 | VERIFIED  |
| E036 | V036    | T001 | VERIFIED  |
| E037 | V037    | T001 | VERIFIED  |
| E038 | V038    | T001 | VERIFIED  |
| E039 | V039    | T001 | VERIFIED  |
| E040 | V040    | T001 | VERIFIED  |
| E041 | V041    | T001 | VERIFIED  |
| E042 | V042    | T001 | VERIFIED  |
| E043 | V043    | T002 | VERIFIED  |
| E044 | V044    | T002 | VERIFIED  |
| E045 | V045    | T002 | VERIFIED  |
| E046 | V046    | T002 | VERIFIED  |
| E047 | V047    | T003 | VERIFIED  |
| E048 | V048    | T003 | VERIFIED  |
| E049 | V049    | T004 | VERIFIED  |
| E050 | V050    | T004 | VERIFIED  |
| E051 | V051    | T004 | VERIFIED  |
| E052 | V052    | T004 | VERIFIED  |
| E053 | V053    | T004 | VERIFIED  |
| E054 | V054    | T004 | VERIFIED  |
| E055 | V055    | T004 | VERIFIED  |
| E056 | V056    | T004 | VERIFIED  |
| E057 | V057    | T004 | VERIFIED  |
| E058 | V058    | T004 | VERIFIED  |
| E059 | V059    | T004 | VERIFIED  |
| E060 | V060    | T004 | VERIFIED  |
| E061 | V061    | T004 | VERIFIED  |
| E062 | V062    | T004 | VERIFIED  |
| E063 | V063    | T005 | VERIFIED  |
| E064 | V064    | T005 | VERIFIED  |
| E065 | V065    | T005 | VERIFIED  |
| E066 | V066    | T005 | VERIFIED  |
| E067 | V067    | T005 | VERIFIED  |
| E068 | V068    | T005 | VERIFIED  |
| E069 | V069    | T005 | VERIFIED  |
| E070 | V070    | T005 | VERIFIED  |
| E071 | V071    | T005 | VERIFIED  |
| E072 | V072    | T005 | VERIFIED  |
| E073 | V073    | T006 | VERIFIED  |
| E074 | V074    | T006 | VERIFIED  |
| E075 | V075    | T006 | VERIFIED  |
| E076 | V076    | T006 | VERIFIED  |
| E077 | V077    | T006 | VERIFIED  |
| E078 | V078    | T006 | VERIFIED  |
| E079 | V079    | T006 | VERIFIED  |
| E080 | V080    | T007 | VERIFIED  |
| E081 | V081    | T007 | VERIFIED  |
| E082 | V082    | T008 | VERIFIED  |
| E083 | V083    | T008 | VERIFIED  |
| E084 | V084    | T008 | VERIFIED  |
| E085 | V085    | T008 | VERIFIED  |
| E086 | V086    | T008 | VERIFIED  |
| E087 | V087    | T009 | VERIFIED  |
| E088 | V088    | T010 | VERIFIED  |
| E089 | V089    | T010 | VERIFIED  |
| E090 | V090    | T010 | VERIFIED  |
| E091 | V091    | T010 | VERIFIED  |
| E092 | V092    | T010 | VERIFIED  |
| E093 | V093    | T010 | VERIFIED  |
| E094 | V094    | T010 | VERIFIED  |
| E095 | V095    | T010 | VERIFIED  |
| E096 | V096    | T010 | VERIFIED  |
| E097 | V097    | T011 | FAIL      |
| E098 | V098    | T011 | FAIL      |
| E099 | V099    | T011 | FAIL      |
| E100 | V100    | T011 | FAIL      |
| E101 | V101    | T011 | FAIL      |
| E102 | V102    | T011 | FAIL      |
| E103 | V103    | T011 | UNREACHED |
| E104 | V104    | T011 | FAIL      |
| E105 | V105    | T011 | UNREACHED |
| E106 | V106    | T012 | VERIFIED  |
| E107 | V107    | T012 | VERIFIED  |
| E108 | V108    | T013 | VERIFIED  |
| E109 | V109    | T013 | VERIFIED  |
| E110 | V110    | T014 | VERIFIED  |
| E111 | V111    | T014 | VERIFIED  |
| E112 | V112    | T014 | VERIFIED  |
| E113 | V113    | T015 | VERIFIED  |
| E114 | V114    | T015 | VERIFIED  |
| E115 | V115    | T015 | VERIFIED  |
| E116 | V116    | T015 | VERIFIED  |
| E117 | V117    | T016 | VERIFIED  |
| E118 | V118    | T016 | VERIFIED  |
| E119 | V119    | T016 | VERIFIED  |
| E120 | V120    | T016 | VERIFIED  |
| E121 | V121    | T016 | VERIFIED  |
| E122 | V122    | T016 | VERIFIED  |
| E123 | V123    | T016 | VERIFIED  |
| E124 | V124    | T017 | VERIFIED  |
| E125 | V125    | T017 | VERIFIED  |
| E126 | V126    | T017 | VERIFIED  |
| E127 | V127    | T017 | VERIFIED  |
| E128 | V128    | T017 | VERIFIED  |
| E129 | V129    | T017 | VERIFIED  |
| E130 | V130    | T018 | VERIFIED  |
| E131 | V131    | T018 | VERIFIED  |
| E132 | V132    | T018 | VERIFIED  |
| E133 | V133    | T018 | VERIFIED  |
| E134 | V134    | T019 | VERIFIED  |
| E135 | V135    | T019 | VERIFIED  |
| E136 | V136    | T019 | VERIFIED  |
| E137 | V137    | T019 | VERIFIED  |
| E138 | V138    | T020 | VERIFIED  |
| E139 | V139    | T020 | VERIFIED  |
| E140 | V140    | T021 | VERIFIED  |
| E141 | V141    | T021 | VERIFIED  |
| E142 | V142    | T021 | VERIFIED  |
| E143 | V143    | T022 | DEFERRED  |
| E144 | V144    | T023 | DEFERRED  |
| E145 | V145    | T024 | DEFERRED  |
| E146 | V146    | T024 | DEFERRED  |
| E147 | V147    | T025 | VERIFIED  |
| E148 | V148    | T025 | VERIFIED  |
| E149 | V149    | T025 | VERIFIED  |
| E150 | V150    | T025 | VERIFIED  |
