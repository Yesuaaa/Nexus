# PG-061 Phase 2.2 verification register

Unique cases: 2 CONTRACT-BLOCKED, 19 PASS.
Scored outcomes: 4 DEFERRED, 110 VERIFIED.
Concrete variant outcomes: 2 DEFERRED, 78 VERIFIED.

The [approved manifest](PG-061_PHASE_2_2_EVIDENCE/approved-manifest.json) contains the exact predicates, fixture variants and runner selection crosswalk. The outcome tables join on the stable IDs. Compound-parent and family aliases stay unscored.

## Unique cases

| Case | Behavior                                      | Selections | Outcome          | Evidence                                                                                               |
| ---- | --------------------------------------------- | ---------: | ---------------- | ------------------------------------------------------------------------------------------------------ |
| T001 | Portal admission                              |          1 | PASS             | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T002 | Independent session and grant                 |          1 | PASS             | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| T003 | Global catalog scope                          |          1 | PASS             | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| T004 | Wire projection                               |          1 | PASS             | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| T005 | Server ordering                               |          1 | PASS             | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| T006 | Read-only protected state                     |          1 | PASS             | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| T007 | Retained global metrics and filters           |          2 | PASS             | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T008 | Retained empty catalog                        |          1 | PASS             | [T008 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T009 | Retained initial failure and retry            |          1 | PASS             | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T010 | Numerical mixed catalog                       |          1 | PASS             | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T011 | Distribution and labels                       |          1 | PASS             | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T012 | Department and search contract                |          1 | PASS             | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T013 | Local ordering and pagination                 |          1 | PASS             | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T014 | Requirement marks and responsive table        |          1 | PASS             | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| T015 | Keyboard filters and handoff                  |          1 | PASS             | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| T016 | Transport cancellation and stale data         |          1 | PASS             | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| T017 | Retained-data refresh                         |          1 | PASS             | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| T018 | Genuine rewrite                               |          1 | PASS             | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| T019 | Catalog relation consistency characterization |          1 | PASS             | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| T020 | Normative mixed snapshot                      |          0 | CONTRACT-BLOCKED | PG-061-C001                                                                                            |
| T021 | Malformed success                             |          0 | CONTRACT-BLOCKED | PG-061-C002                                                                                            |

## Scored assertions

| Assertion | Case | Kind                 | Outcome  | Evidence                                                                                               |
| --------- | ---- | -------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| A001.01   | T001 | Mandatory primary    | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A001.02   | T001 | Mandatory primary    | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A001.03   | T001 | Mandatory primary    | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A002.01   | T001 | Mandatory primary    | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A002.02   | T001 | Mandatory primary    | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A003      | T002 | Mandatory primary    | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A004      | T002 | Mandatory primary    | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A005      | T002 | Mandatory primary    | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A006      | T003 | Mandatory primary    | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A007      | T003 | Mandatory primary    | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A008      | T003 | Mandatory primary    | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A009.01   | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A009.02   | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A009.03   | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A010.01   | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A010.02   | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A011      | T004 | Mandatory primary    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A012      | T005 | Mandatory primary    | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A013.01   | T005 | Mandatory primary    | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A013.02   | T005 | Mandatory primary    | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| A014      | T006 | Mandatory supporting | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A015      | T006 | Mandatory primary    | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A016      | T006 | Mandatory primary    | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| A017      | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A018.01   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A018.02   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A018.03   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A018.04   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A019.01   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A019.02   | T007 | Mandatory primary    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A020.01   | T008 | Mandatory primary    | VERIFIED | [T008 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A020.02   | T008 | Mandatory primary    | VERIFIED | [T008 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A020.03   | T008 | Mandatory primary    | VERIFIED | [T008 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A021.01   | T009 | Mandatory primary    | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A021.02   | T009 | Mandatory primary    | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A022.01   | T009 | Mandatory primary    | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A022.02   | T009 | Mandatory primary    | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A022.03   | T009 | Mandatory primary    | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.01   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.02   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.03   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.04   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.05   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.06   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A023.07   | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A024      | T010 | Mandatory primary    | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A025      | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A026.01   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A026.02   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A027.01   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A027.02   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A027.03   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A027.04   | T011 | Mandatory primary    | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A028.01   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A028.02   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A029.01   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A029.02   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A029.03   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A029.04   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A029.05   | T012 | Mandatory primary    | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A030      | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A031.01   | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A031.02   | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A032      | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A033      | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A034      | T013 | Mandatory primary    | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A035.01   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A035.02   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A036.01   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A036.02   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A036.03   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A037.01   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A037.02   | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A038      | T014 | Mandatory primary    | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A039.01   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A039.02   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A039.03   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A039.04   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A039.05   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A040      | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A041.01   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A041.02   | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A042      | T015 | Mandatory primary    | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| A043.01   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A043.02   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A044.01   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A044.02   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A044.03   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A045.01   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A045.02   | T016 | Mandatory primary    | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| A046      | T017 | Mandatory primary    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A047      | T017 | Mandatory primary    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A048.01   | T017 | Mandatory primary    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A048.02   | T017 | Mandatory primary    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A049      | T017 | Mandatory primary    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| A050      | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A051.01   | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A051.02   | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A052.01   | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A052.02   | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A052.03   | T018 | Mandatory primary    | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A053      | T018 | Mandatory supporting | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| A054.01   | T019 | Mandatory supporting | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A054.02   | T019 | Mandatory supporting | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A054.03   | T019 | Mandatory supporting | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A054.04   | T019 | Mandatory primary    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A054.05   | T019 | Mandatory primary    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A054.06   | T019 | Mandatory primary    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A055.01   | T019 | Mandatory primary    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A055.02   | T019 | Mandatory supporting | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| A056      | T020 | Contract-deferred    | DEFERRED | PG-061-C001                                                                                            |
| A057      | T020 | Contract-deferred    | DEFERRED | PG-061-C001                                                                                            |
| A058      | T021 | Contract-deferred    | DEFERRED | PG-061-C002                                                                                            |
| A059      | T021 | Contract-deferred    | DEFERRED | PG-061-C002                                                                                            |

## Concrete variants

| Variant | Case | Assertions                                                                | Outcome  | Evidence                                                                                               |
| ------- | ---- | ------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| V001    | T001 | A001.01                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V002    | T001 | A001.02                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V003    | T001 | A001.03                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V004    | T001 | A001.03                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V005    | T001 | A002.01                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V006    | T001 | A002.02                                                                   | VERIFIED | [T001 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V007    | T002 | A003                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V008    | T002 | A003                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V009    | T002 | A003                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V010    | T002 | A003                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V011    | T002 | A004                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V012    | T002 | A004                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V013    | T002 | A004                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V014    | T002 | A005                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V015    | T002 | A005                                                                      | VERIFIED | [T002 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V016    | T003 | A006, A008                                                                | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V017    | T003 | A006, A008                                                                | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V018    | T003 | A006, A007                                                                | VERIFIED | [T003 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V019    | T004 | A009.01, A009.02, A011                                                    | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V020    | T004 | A009.01, A009.02                                                          | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V021    | T004 | A010.01                                                                   | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V022    | T004 | A010.02                                                                   | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V023    | T004 | A009.03, A011                                                             | VERIFIED | [T004 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V024    | T005 | A012                                                                      | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V025    | T005 | A012                                                                      | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V026    | T005 | A013.01                                                                   | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V027    | T005 | A013.02                                                                   | VERIFIED | [T005 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-02.txt)                                          |
| V028    | T006 | A014, A015, A016                                                          | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V029    | T006 | A014, A015                                                                | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V030    | T006 | A014, A015                                                                | VERIFIED | [T006 evidence](PG-061_PHASE_2_2_EVIDENCE/api-attempt-01.txt)                                          |
| V031    | T007 | A017, A018.01, A018.02, A018.03, A018.04                                  | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V032    | T007 | A017                                                                      | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V033    | T007 | A017, A019.01, A019.02                                                    | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V034    | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | VERIFIED | [T007 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V035    | T008 | A020.01, A020.02, A020.03                                                 | VERIFIED | [T008 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V036    | T009 | A021.01, A022.01, A022.02, A022.03                                        | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V037    | T009 | A021.02                                                                   | VERIFIED | [T009 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V038    | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V039    | T010 | A024                                                                      | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V040    | T010 | A024                                                                      | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V041    | T010 | A024                                                                      | VERIFIED | [T010 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V042    | T011 | A025                                                                      | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V043    | T011 | A026.01, A026.02                                                          | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V044    | T011 | A027.01                                                                   | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V045    | T011 | A027.02                                                                   | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V046    | T011 | A027.03                                                                   | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V047    | T011 | A027.04                                                                   | VERIFIED | [T011 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V048    | T012 | A028.01                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V049    | T012 | A028.02                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V050    | T012 | A029.01                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V051    | T012 | A029.02                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V052    | T012 | A029.03                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V053    | T012 | A029.04                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V054    | T012 | A029.05                                                                   | VERIFIED | [T012 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V055    | T013 | A030, A031.01, A034                                                       | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V056    | T013 | A031.02, A034                                                             | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V057    | T013 | A032, A034                                                                | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V058    | T013 | A033, A034                                                                | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V059    | T013 | A034                                                                      | VERIFIED | [T013 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V060    | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A038                         | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V061    | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A038                         | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V062    | T014 | A035.01, A035.02, A037.01, A037.02, A038                                  | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V063    | T014 | A035.01, A035.02, A037.01, A037.02, A038                                  | VERIFIED | [T014 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V064    | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| V065    | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | VERIFIED | [T015 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-6da881b645ed43af8e08a6be38fa6c9a/pg061-results.json) |
| V066    | T016 | A043.01, A043.02                                                          | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V067    | T016 | A044.01, A044.02                                                          | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V068    | T016 | A044.03                                                                   | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V069    | T016 | A045.01, A045.02                                                          | VERIFIED | [T016 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-56eeaab83db6440c96517b4c708315b5/pg061-results.json) |
| V070    | T017 | A046, A047                                                                | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V071    | T017 | A046, A048.01, A048.02                                                    | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V072    | T017 | A046, A049                                                                | VERIFIED | [T017 evidence](PG-061_PHASE_2_2_EVIDENCE/browser-ba4b7a4e2d6d46cdbd4f73d517e347c6/pg061-results.json) |
| V073    | T018 | A050, A051.01, A051.02, A053                                              | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| V074    | T018 | A052.01                                                                   | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| V075    | T018 | A052.02, A053                                                             | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| V076    | T018 | A052.03, A053                                                             | VERIFIED | [T018 evidence](PG-061_PHASE_2_2_EVIDENCE/rewrite-attempt-02/launcher.txt)                             |
| V077    | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| V078    | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | VERIFIED | [T019 evidence](PG-061_PHASE_2_2_EVIDENCE/native-attempt-04.txt)                                       |
| V079    | T020 | A056, A057                                                                | DEFERRED | PG-061-C001                                                                                            |
| V080    | T021 | A058, A059                                                                | DEFERRED | PG-061-C002                                                                                            |

## Comprehensive coverage

| Coverage | Category       | Case | Assertion outcomes                                                                                                                                         |
| -------- | -------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CV001    | Functional     | T001 | A001.01 VERIFIED, A001.02 VERIFIED, A001.03 VERIFIED, A002.01 VERIFIED, A002.02 VERIFIED                                                                   |
| CV002    | Negative       | T001 | A001.01 VERIFIED, A001.02 VERIFIED, A001.03 VERIFIED, A002.01 VERIFIED, A002.02 VERIFIED                                                                   |
| CV003    | Edge case      | T001 | A001.01 VERIFIED, A001.02 VERIFIED, A001.03 VERIFIED, A002.01 VERIFIED, A002.02 VERIFIED                                                                   |
| CV004    | Recovery       | T001 | A001.01 VERIFIED, A001.02 VERIFIED, A001.03 VERIFIED, A002.01 VERIFIED, A002.02 VERIFIED                                                                   |
| CV005    | Accessibility  | T001 | A001.01 VERIFIED, A001.02 VERIFIED, A001.03 VERIFIED, A002.01 VERIFIED, A002.02 VERIFIED                                                                   |
| CV006    | Functional     | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV007    | Negative       | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV008    | Edge case      | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV009    | Security       | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV010    | Abuse case     | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV011    | Data integrity | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV012    | Integration    | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                                                                |
| CV013    | Functional     | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV014    | Negative       | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV015    | Edge case      | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV016    | Security       | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV017    | Abuse case     | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV018    | Data integrity | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV019    | Integration    | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED                                                                                                                |
| CV020    | Functional     | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV021    | Negative       | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV022    | Edge case      | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV023    | Security       | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV024    | Abuse case     | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV025    | Data integrity | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV026    | Integration    | T004 | A009.01 VERIFIED, A009.02 VERIFIED, A009.03 VERIFIED, A010.01 VERIFIED, A010.02 VERIFIED, A011 VERIFIED                                                    |
| CV027    | Functional     | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV028    | Negative       | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV029    | Edge case      | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV030    | Security       | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV031    | Abuse case     | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV032    | Data integrity | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV033    | Integration    | T005 | A012 VERIFIED, A013.01 VERIFIED, A013.02 VERIFIED                                                                                                          |
| CV034    | Functional     | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV035    | Negative       | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV036    | Edge case      | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV037    | Security       | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV038    | Abuse case     | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV039    | Data integrity | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV040    | Integration    | T006 | A014 VERIFIED, A015 VERIFIED, A016 VERIFIED                                                                                                                |
| CV041    | Functional     | T007 | A017 VERIFIED, A018.01 VERIFIED, A018.02 VERIFIED, A018.03 VERIFIED, A018.04 VERIFIED, A019.01 VERIFIED, A019.02 VERIFIED                                  |
| CV042    | Negative       | T007 | A017 VERIFIED, A018.01 VERIFIED, A018.02 VERIFIED, A018.03 VERIFIED, A018.04 VERIFIED, A019.01 VERIFIED, A019.02 VERIFIED                                  |
| CV043    | Edge case      | T007 | A017 VERIFIED, A018.01 VERIFIED, A018.02 VERIFIED, A018.03 VERIFIED, A018.04 VERIFIED, A019.01 VERIFIED, A019.02 VERIFIED                                  |
| CV044    | Recovery       | T007 | A017 VERIFIED, A018.01 VERIFIED, A018.02 VERIFIED, A018.03 VERIFIED, A018.04 VERIFIED, A019.01 VERIFIED, A019.02 VERIFIED                                  |
| CV045    | Accessibility  | T007 | A017 VERIFIED, A018.01 VERIFIED, A018.02 VERIFIED, A018.03 VERIFIED, A018.04 VERIFIED, A019.01 VERIFIED, A019.02 VERIFIED                                  |
| CV046    | Functional     | T008 | A020.01 VERIFIED, A020.02 VERIFIED, A020.03 VERIFIED                                                                                                       |
| CV047    | Negative       | T008 | A020.01 VERIFIED, A020.02 VERIFIED, A020.03 VERIFIED                                                                                                       |
| CV048    | Edge case      | T008 | A020.01 VERIFIED, A020.02 VERIFIED, A020.03 VERIFIED                                                                                                       |
| CV049    | Recovery       | T008 | A020.01 VERIFIED, A020.02 VERIFIED, A020.03 VERIFIED                                                                                                       |
| CV050    | Accessibility  | T008 | A020.01 VERIFIED, A020.02 VERIFIED, A020.03 VERIFIED                                                                                                       |
| CV051    | Functional     | T009 | A021.01 VERIFIED, A021.02 VERIFIED, A022.01 VERIFIED, A022.02 VERIFIED, A022.03 VERIFIED                                                                   |
| CV052    | Negative       | T009 | A021.01 VERIFIED, A021.02 VERIFIED, A022.01 VERIFIED, A022.02 VERIFIED, A022.03 VERIFIED                                                                   |
| CV053    | Edge case      | T009 | A021.01 VERIFIED, A021.02 VERIFIED, A022.01 VERIFIED, A022.02 VERIFIED, A022.03 VERIFIED                                                                   |
| CV054    | Recovery       | T009 | A021.01 VERIFIED, A021.02 VERIFIED, A022.01 VERIFIED, A022.02 VERIFIED, A022.03 VERIFIED                                                                   |
| CV055    | Accessibility  | T009 | A021.01 VERIFIED, A021.02 VERIFIED, A022.01 VERIFIED, A022.02 VERIFIED, A022.03 VERIFIED                                                                   |
| CV056    | Functional     | T010 | A023.01 VERIFIED, A023.02 VERIFIED, A023.03 VERIFIED, A023.04 VERIFIED, A023.05 VERIFIED, A023.06 VERIFIED, A023.07 VERIFIED, A024 VERIFIED                |
| CV057    | Negative       | T010 | A023.01 VERIFIED, A023.02 VERIFIED, A023.03 VERIFIED, A023.04 VERIFIED, A023.05 VERIFIED, A023.06 VERIFIED, A023.07 VERIFIED, A024 VERIFIED                |
| CV058    | Edge case      | T010 | A023.01 VERIFIED, A023.02 VERIFIED, A023.03 VERIFIED, A023.04 VERIFIED, A023.05 VERIFIED, A023.06 VERIFIED, A023.07 VERIFIED, A024 VERIFIED                |
| CV059    | Recovery       | T010 | A023.01 VERIFIED, A023.02 VERIFIED, A023.03 VERIFIED, A023.04 VERIFIED, A023.05 VERIFIED, A023.06 VERIFIED, A023.07 VERIFIED, A024 VERIFIED                |
| CV060    | Accessibility  | T010 | A023.01 VERIFIED, A023.02 VERIFIED, A023.03 VERIFIED, A023.04 VERIFIED, A023.05 VERIFIED, A023.06 VERIFIED, A023.07 VERIFIED, A024 VERIFIED                |
| CV061    | Functional     | T011 | A025 VERIFIED, A026.01 VERIFIED, A026.02 VERIFIED, A027.01 VERIFIED, A027.02 VERIFIED, A027.03 VERIFIED, A027.04 VERIFIED                                  |
| CV062    | Negative       | T011 | A025 VERIFIED, A026.01 VERIFIED, A026.02 VERIFIED, A027.01 VERIFIED, A027.02 VERIFIED, A027.03 VERIFIED, A027.04 VERIFIED                                  |
| CV063    | Edge case      | T011 | A025 VERIFIED, A026.01 VERIFIED, A026.02 VERIFIED, A027.01 VERIFIED, A027.02 VERIFIED, A027.03 VERIFIED, A027.04 VERIFIED                                  |
| CV064    | Recovery       | T011 | A025 VERIFIED, A026.01 VERIFIED, A026.02 VERIFIED, A027.01 VERIFIED, A027.02 VERIFIED, A027.03 VERIFIED, A027.04 VERIFIED                                  |
| CV065    | Accessibility  | T011 | A025 VERIFIED, A026.01 VERIFIED, A026.02 VERIFIED, A027.01 VERIFIED, A027.02 VERIFIED, A027.03 VERIFIED, A027.04 VERIFIED                                  |
| CV066    | Functional     | T012 | A028.01 VERIFIED, A028.02 VERIFIED, A029.01 VERIFIED, A029.02 VERIFIED, A029.03 VERIFIED, A029.04 VERIFIED, A029.05 VERIFIED                               |
| CV067    | Negative       | T012 | A028.01 VERIFIED, A028.02 VERIFIED, A029.01 VERIFIED, A029.02 VERIFIED, A029.03 VERIFIED, A029.04 VERIFIED, A029.05 VERIFIED                               |
| CV068    | Edge case      | T012 | A028.01 VERIFIED, A028.02 VERIFIED, A029.01 VERIFIED, A029.02 VERIFIED, A029.03 VERIFIED, A029.04 VERIFIED, A029.05 VERIFIED                               |
| CV069    | Recovery       | T012 | A028.01 VERIFIED, A028.02 VERIFIED, A029.01 VERIFIED, A029.02 VERIFIED, A029.03 VERIFIED, A029.04 VERIFIED, A029.05 VERIFIED                               |
| CV070    | Accessibility  | T012 | A028.01 VERIFIED, A028.02 VERIFIED, A029.01 VERIFIED, A029.02 VERIFIED, A029.03 VERIFIED, A029.04 VERIFIED, A029.05 VERIFIED                               |
| CV071    | Functional     | T013 | A030 VERIFIED, A031.01 VERIFIED, A031.02 VERIFIED, A032 VERIFIED, A033 VERIFIED, A034 VERIFIED                                                             |
| CV072    | Negative       | T013 | A030 VERIFIED, A031.01 VERIFIED, A031.02 VERIFIED, A032 VERIFIED, A033 VERIFIED, A034 VERIFIED                                                             |
| CV073    | Edge case      | T013 | A030 VERIFIED, A031.01 VERIFIED, A031.02 VERIFIED, A032 VERIFIED, A033 VERIFIED, A034 VERIFIED                                                             |
| CV074    | Recovery       | T013 | A030 VERIFIED, A031.01 VERIFIED, A031.02 VERIFIED, A032 VERIFIED, A033 VERIFIED, A034 VERIFIED                                                             |
| CV075    | Accessibility  | T013 | A030 VERIFIED, A031.01 VERIFIED, A031.02 VERIFIED, A032 VERIFIED, A033 VERIFIED, A034 VERIFIED                                                             |
| CV076    | Functional     | T014 | A035.01 VERIFIED, A035.02 VERIFIED, A036.01 VERIFIED, A036.02 VERIFIED, A036.03 VERIFIED, A037.01 VERIFIED, A037.02 VERIFIED, A038 VERIFIED                |
| CV077    | Negative       | T014 | A035.01 VERIFIED, A035.02 VERIFIED, A036.01 VERIFIED, A036.02 VERIFIED, A036.03 VERIFIED, A037.01 VERIFIED, A037.02 VERIFIED, A038 VERIFIED                |
| CV078    | Edge case      | T014 | A035.01 VERIFIED, A035.02 VERIFIED, A036.01 VERIFIED, A036.02 VERIFIED, A036.03 VERIFIED, A037.01 VERIFIED, A037.02 VERIFIED, A038 VERIFIED                |
| CV079    | Recovery       | T014 | A035.01 VERIFIED, A035.02 VERIFIED, A036.01 VERIFIED, A036.02 VERIFIED, A036.03 VERIFIED, A037.01 VERIFIED, A037.02 VERIFIED, A038 VERIFIED                |
| CV080    | Accessibility  | T014 | A035.01 VERIFIED, A035.02 VERIFIED, A036.01 VERIFIED, A036.02 VERIFIED, A036.03 VERIFIED, A037.01 VERIFIED, A037.02 VERIFIED, A038 VERIFIED                |
| CV081    | Functional     | T015 | A039.01 VERIFIED, A039.02 VERIFIED, A039.03 VERIFIED, A039.04 VERIFIED, A039.05 VERIFIED, A040 VERIFIED, A041.01 VERIFIED, A041.02 VERIFIED, A042 VERIFIED |
| CV082    | Negative       | T015 | A039.01 VERIFIED, A039.02 VERIFIED, A039.03 VERIFIED, A039.04 VERIFIED, A039.05 VERIFIED, A040 VERIFIED, A041.01 VERIFIED, A041.02 VERIFIED, A042 VERIFIED |
| CV083    | Edge case      | T015 | A039.01 VERIFIED, A039.02 VERIFIED, A039.03 VERIFIED, A039.04 VERIFIED, A039.05 VERIFIED, A040 VERIFIED, A041.01 VERIFIED, A041.02 VERIFIED, A042 VERIFIED |
| CV084    | Recovery       | T015 | A039.01 VERIFIED, A039.02 VERIFIED, A039.03 VERIFIED, A039.04 VERIFIED, A039.05 VERIFIED, A040 VERIFIED, A041.01 VERIFIED, A041.02 VERIFIED, A042 VERIFIED |
| CV085    | Accessibility  | T015 | A039.01 VERIFIED, A039.02 VERIFIED, A039.03 VERIFIED, A039.04 VERIFIED, A039.05 VERIFIED, A040 VERIFIED, A041.01 VERIFIED, A041.02 VERIFIED, A042 VERIFIED |
| CV086    | Functional     | T016 | A043.01 VERIFIED, A043.02 VERIFIED, A044.01 VERIFIED, A044.02 VERIFIED, A044.03 VERIFIED, A045.01 VERIFIED, A045.02 VERIFIED                               |
| CV087    | Negative       | T016 | A043.01 VERIFIED, A043.02 VERIFIED, A044.01 VERIFIED, A044.02 VERIFIED, A044.03 VERIFIED, A045.01 VERIFIED, A045.02 VERIFIED                               |
| CV088    | Edge case      | T016 | A043.01 VERIFIED, A043.02 VERIFIED, A044.01 VERIFIED, A044.02 VERIFIED, A044.03 VERIFIED, A045.01 VERIFIED, A045.02 VERIFIED                               |
| CV089    | Recovery       | T016 | A043.01 VERIFIED, A043.02 VERIFIED, A044.01 VERIFIED, A044.02 VERIFIED, A044.03 VERIFIED, A045.01 VERIFIED, A045.02 VERIFIED                               |
| CV090    | Accessibility  | T016 | A043.01 VERIFIED, A043.02 VERIFIED, A044.01 VERIFIED, A044.02 VERIFIED, A044.03 VERIFIED, A045.01 VERIFIED, A045.02 VERIFIED                               |
| CV091    | Functional     | T017 | A046 VERIFIED, A047 VERIFIED, A048.01 VERIFIED, A048.02 VERIFIED, A049 VERIFIED                                                                            |
| CV092    | Negative       | T017 | A046 VERIFIED, A047 VERIFIED, A048.01 VERIFIED, A048.02 VERIFIED, A049 VERIFIED                                                                            |
| CV093    | Edge case      | T017 | A046 VERIFIED, A047 VERIFIED, A048.01 VERIFIED, A048.02 VERIFIED, A049 VERIFIED                                                                            |
| CV094    | Recovery       | T017 | A046 VERIFIED, A047 VERIFIED, A048.01 VERIFIED, A048.02 VERIFIED, A049 VERIFIED                                                                            |
| CV095    | Accessibility  | T017 | A046 VERIFIED, A047 VERIFIED, A048.01 VERIFIED, A048.02 VERIFIED, A049 VERIFIED                                                                            |
| CV096    | Functional     | T018 | A050 VERIFIED, A051.01 VERIFIED, A051.02 VERIFIED, A052.01 VERIFIED, A052.02 VERIFIED, A052.03 VERIFIED, A053 VERIFIED                                     |
| CV097    | Security       | T018 | A050 VERIFIED, A051.01 VERIFIED, A051.02 VERIFIED, A052.01 VERIFIED, A052.02 VERIFIED, A052.03 VERIFIED, A053 VERIFIED                                     |
| CV098    | Data integrity | T018 | A050 VERIFIED, A051.01 VERIFIED, A051.02 VERIFIED, A052.01 VERIFIED, A052.02 VERIFIED, A052.03 VERIFIED, A053 VERIFIED                                     |
| CV099    | Integration    | T018 | A050 VERIFIED, A051.01 VERIFIED, A051.02 VERIFIED, A052.01 VERIFIED, A052.02 VERIFIED, A052.03 VERIFIED, A053 VERIFIED                                     |
| CV100    | Functional     | T019 | A054.01 VERIFIED, A054.02 VERIFIED, A054.03 VERIFIED, A054.04 VERIFIED, A054.05 VERIFIED, A054.06 VERIFIED, A055.01 VERIFIED, A055.02 VERIFIED             |
| CV101    | Data integrity | T019 | A054.01 VERIFIED, A054.02 VERIFIED, A054.03 VERIFIED, A054.04 VERIFIED, A054.05 VERIFIED, A054.06 VERIFIED, A055.01 VERIFIED, A055.02 VERIFIED             |
| CV102    | Concurrency    | T019 | A054.01 VERIFIED, A054.02 VERIFIED, A054.03 VERIFIED, A054.04 VERIFIED, A054.05 VERIFIED, A054.06 VERIFIED, A055.01 VERIFIED, A055.02 VERIFIED             |
| CV103    | Recovery       | T019 | A054.01 VERIFIED, A054.02 VERIFIED, A054.03 VERIFIED, A054.04 VERIFIED, A054.05 VERIFIED, A054.06 VERIFIED, A055.01 VERIFIED, A055.02 VERIFIED             |
| CV104    | Integration    | T019 | A054.01 VERIFIED, A054.02 VERIFIED, A054.03 VERIFIED, A054.04 VERIFIED, A054.05 VERIFIED, A054.06 VERIFIED, A055.01 VERIFIED, A055.02 VERIFIED             |
| CV105    | Edge case      | T020 | A056 DEFERRED, A057 DEFERRED                                                                                                                               |
| CV106    | Edge case      | T021 | A058 DEFERRED, A059 DEFERRED                                                                                                                               |

## Edge-case coverage

| Edge | Variant | Case | Variant outcome |
| ---- | ------- | ---- | --------------- |
| E001 | V001    | T001 | VERIFIED        |
| E002 | V002    | T001 | VERIFIED        |
| E003 | V003    | T001 | VERIFIED        |
| E004 | V004    | T001 | VERIFIED        |
| E005 | V005    | T001 | VERIFIED        |
| E006 | V006    | T001 | VERIFIED        |
| E007 | V007    | T002 | VERIFIED        |
| E008 | V008    | T002 | VERIFIED        |
| E009 | V009    | T002 | VERIFIED        |
| E010 | V010    | T002 | VERIFIED        |
| E011 | V011    | T002 | VERIFIED        |
| E012 | V012    | T002 | VERIFIED        |
| E013 | V013    | T002 | VERIFIED        |
| E014 | V014    | T002 | VERIFIED        |
| E015 | V015    | T002 | VERIFIED        |
| E016 | V016    | T003 | VERIFIED        |
| E017 | V017    | T003 | VERIFIED        |
| E018 | V018    | T003 | VERIFIED        |
| E019 | V019    | T004 | VERIFIED        |
| E020 | V020    | T004 | VERIFIED        |
| E021 | V021    | T004 | VERIFIED        |
| E022 | V022    | T004 | VERIFIED        |
| E023 | V023    | T004 | VERIFIED        |
| E024 | V024    | T005 | VERIFIED        |
| E025 | V025    | T005 | VERIFIED        |
| E026 | V026    | T005 | VERIFIED        |
| E027 | V027    | T005 | VERIFIED        |
| E028 | V028    | T006 | VERIFIED        |
| E029 | V029    | T006 | VERIFIED        |
| E030 | V030    | T006 | VERIFIED        |
| E031 | V031    | T007 | VERIFIED        |
| E032 | V032    | T007 | VERIFIED        |
| E033 | V033    | T007 | VERIFIED        |
| E034 | V034    | T007 | VERIFIED        |
| E035 | V035    | T008 | VERIFIED        |
| E036 | V036    | T009 | VERIFIED        |
| E037 | V037    | T009 | VERIFIED        |
| E038 | V038    | T010 | VERIFIED        |
| E039 | V039    | T010 | VERIFIED        |
| E040 | V040    | T010 | VERIFIED        |
| E041 | V041    | T010 | VERIFIED        |
| E042 | V042    | T011 | VERIFIED        |
| E043 | V043    | T011 | VERIFIED        |
| E044 | V044    | T011 | VERIFIED        |
| E045 | V045    | T011 | VERIFIED        |
| E046 | V046    | T011 | VERIFIED        |
| E047 | V047    | T011 | VERIFIED        |
| E048 | V048    | T012 | VERIFIED        |
| E049 | V049    | T012 | VERIFIED        |
| E050 | V050    | T012 | VERIFIED        |
| E051 | V051    | T012 | VERIFIED        |
| E052 | V052    | T012 | VERIFIED        |
| E053 | V053    | T012 | VERIFIED        |
| E054 | V054    | T012 | VERIFIED        |
| E055 | V055    | T013 | VERIFIED        |
| E056 | V056    | T013 | VERIFIED        |
| E057 | V057    | T013 | VERIFIED        |
| E058 | V058    | T013 | VERIFIED        |
| E059 | V059    | T013 | VERIFIED        |
| E060 | V060    | T014 | VERIFIED        |
| E061 | V061    | T014 | VERIFIED        |
| E062 | V062    | T014 | VERIFIED        |
| E063 | V063    | T014 | VERIFIED        |
| E064 | V064    | T015 | VERIFIED        |
| E065 | V065    | T015 | VERIFIED        |
| E066 | V066    | T016 | VERIFIED        |
| E067 | V067    | T016 | VERIFIED        |
| E068 | V068    | T016 | VERIFIED        |
| E069 | V069    | T016 | VERIFIED        |
| E070 | V070    | T017 | VERIFIED        |
| E071 | V071    | T017 | VERIFIED        |
| E072 | V072    | T017 | VERIFIED        |
| E073 | V073    | T018 | VERIFIED        |
| E074 | V074    | T018 | VERIFIED        |
| E075 | V075    | T018 | VERIFIED        |
| E076 | V076    | T018 | VERIFIED        |
| E077 | V077    | T019 | VERIFIED        |
| E078 | V078    | T019 | VERIFIED        |
| E079 | V079    | T020 | DEFERRED        |
| E080 | V080    | T021 | DEFERRED        |
