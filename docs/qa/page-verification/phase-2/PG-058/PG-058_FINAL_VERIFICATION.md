# PG-058 Final Verification

20 PASS, 26 primary selections passed, 94 mandatory assertions verified and 86 runtime variant families verified.

Three additional cases, scored assertions and variant families remain contract-deferred. The 26 primary selections exclude unrelated parent/sibling failures and supporting observations. The Phase 1 umbrella alias PG-058-F001 is unscored.

| Case | Scope                                                             | Outcome           | Evidence                                                                      |
| ---- | ----------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| T001 | Portal admission and account refresh                              | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T002 | Session validation and denial shape                               | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| T003 | Current active head enforcement and succession                    | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T004 | Original overview nested checks                                   | PASS              | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| T005 | Exact cohorts, ordering and foreign invariance                    | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T006 | Sparse and capped exact rows                                      | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T007 | Projection and excluded fields                                    | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T008 | Protected population and session deltas                           | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| T009 | Original module and sidebar routing                               | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T010 | Metrics, distribution and additive variants                       | PASS              | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| T011 | Order, reference and zoned dates                                  | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T012 | Keyboard and exact directory handoffs                             | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| T013 | Eleven measured viewport lanes                                    | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| T014 | Loading, failures, retry and empty                                | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| T015 | Positive obsolete delivery, rejection, network abort and teardown | PASS              | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| T016 | Real rewrite with three actor lanes                               | PASS              | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| T017 | Native held/fresh around commit and rollback                      | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| T018 | Native headship and routing writer deltas                         | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| T019 | PG-058-C001 single snapshot policy                                | CONTRACT-DEFERRED | PG-058-C001 single snapshot policy                                            |
| T020 | PG-058-C002 previous department label                             | CONTRACT-DEFERRED | PG-058-C002 previous department label                                         |
| T021 | PG-058-C003 authorized metadata minimization                      | CONTRACT-DEFERRED | PG-058-C003 authorized metadata minimization                                  |
| T022 | Six retained static policy selections                             | PASS              | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| T023 | Original empty overview UI                                        | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |

## Scored assertion outcomes

| Assertion | Case | Role                 | Outcome  | Evidence                                                                      |
| --------- | ---- | -------------------- | -------- | ----------------------------------------------------------------------------- |
| A001      | T001 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A002      | T001 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A003      | T001 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A004      | T001 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A005      | T001 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A006      | T002 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A007      | T002 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A008      | T002 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A009      | T002 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A010      | T002 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A011      | T003 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A012      | T003 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A013      | T003 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A014      | T003 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A015      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| A016      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| A017      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| A018      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| A019      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| A020      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A021      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A022      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A023      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A024      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A025      | T005 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A026      | T006 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A027      | T006 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A028      | T006 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A029      | T006 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A030      | T006 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A031      | T007 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A032      | T007 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A033      | T007 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A034      | T007 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A035      | T008 | mandatory supporting | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A036      | T008 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A037      | T008 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A038      | T008 | mandatory primary    | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| A039      | T009 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A040      | T009 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A041      | T009 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A042      | T009 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A043      | T010 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A044      | T010 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A045      | T010 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A046      | T010 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A047      | T010 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A048      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A049      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A050      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A051      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A052      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A053      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A054      | T011 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A055      | T012 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A056      | T012 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A057      | T012 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A058      | T012 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A059      | T013 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A060      | T013 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A061      | T013 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A062      | T013 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A063      | T014 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A064      | T014 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A065      | T014 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A066      | T014 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A067      | T014 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A068      | T015 | mandatory primary    | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| A069      | T015 | mandatory primary    | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| A070      | T015 | mandatory primary    | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| A071      | T015 | mandatory primary    | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| A072      | T015 | mandatory primary    | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| A073      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A074      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A075      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A076      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A077      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A078      | T016 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A079      | T016 | mandatory supporting | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| A080      | T017 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A081      | T017 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A082      | T017 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A083      | T017 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A084      | T017 | mandatory supporting | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A085      | T018 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A086      | T018 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A087      | T018 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A088      | T018 | mandatory primary    | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A089      | T018 | mandatory supporting | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| A090      | T019 | deferred             | DEFERRED | PG-058-C001 single snapshot policy                                            |
| A091      | T020 | deferred             | DEFERRED | PG-058-C002 previous department label                                         |
| A092      | T021 | deferred             | DEFERRED | PG-058-C003 authorized metadata minimization                                  |
| A093      | T022 | mandatory primary    | VERIFIED | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| A094      | T022 | mandatory primary    | VERIFIED | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| A095      | T023 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A096      | T023 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A097      | T023 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |

## Required variant outcomes

| Variant | Case | Applicable assertions        | Outcome  | Evidence                                                                      |
| ------- | ---- | ---------------------------- | -------- | ----------------------------------------------------------------------------- |
| V001    | T001 | A001                         | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V002    | T001 | A002, A003                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V003    | T001 | A002, A003                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V004    | T001 | A002, A003                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V005    | T001 | A002, A003                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V006    | T001 | A003, A004                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V007    | T002 | A006, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V008    | T002 | A006, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V009    | T002 | A007, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V010    | T002 | A007, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V011    | T002 | A008, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V012    | T002 | A008, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V013    | T002 | A009, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V014    | T002 | A009, A010                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V015    | T003 | A011                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V016    | T003 | A011                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V017    | T003 | A011                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V018    | T003 | A011                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V019    | T003 | A012                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V020    | T003 | A013, A014                   | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V021    | T004 | A015, A016, A017, A018, A019 | VERIFIED | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| V022    | T005 | A020, A021, A022, A023       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V023    | T005 | A024                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V024    | T005 | A025                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V025    | T005 | A020, A021, A022, A023       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V026    | T006 | A026, A027, A028, A029       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V027    | T006 | A026, A027, A028, A029, A030 | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V028    | T006 | A026, A027, A028, A029       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V029    | T006 | A026, A027, A028, A029       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V030    | T006 | A026, A027, A028, A029       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V031    | T007 | A031, A032, A033, A034       | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V032    | T007 | A034                         | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V033    | T008 | A035, A036                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V034    | T008 | A035, A037                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V035    | T008 | A035, A037                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V036    | T008 | A035, A038                   | VERIFIED | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| V037    | T009 | A039, A040, A041, A042       | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V038    | T010 | A043, A044, A045, A046, A047 | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| V039    | T010 | A043, A044, A045, A046, A047 | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| V040    | T010 | A043, A044, A045, A046, A047 | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| V041    | T010 | A043, A044, A045, A046, A047 | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| V042    | T011 | A048, A049, A052, A053, A054 | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V043    | T011 | A052, A053                   | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V044    | T011 | A051                         | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V045    | T011 | A050                         | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V046    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V047    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V048    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V049    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V050    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V051    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V052    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V053    | T012 | A055, A056, A057, A058       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V054    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V055    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V056    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V057    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V058    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V059    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V060    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V061    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V062    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V063    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V064    | T013 | A059, A060, A061, A062       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V065    | T014 | A063                         | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V066    | T014 | A064, A065, A066             | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V067    | T014 | A064, A065, A066, A067       | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V068    | T014 | A064, A065, A066             | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V069    | T015 | A068                         | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| V070    | T015 | A069, A070                   | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| V071    | T015 | A068, A071                   | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| V072    | T015 | A071, A072                   | VERIFIED | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| V073    | T016 | A073, A074, A075, A079       | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| V074    | T016 | A073, A076, A079             | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| V075    | T016 | A077, A078, A079             | VERIFIED | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| V076    | T017 | A080, A081, A082, A083, A084 | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V077    | T017 | A080, A081, A082, A083, A084 | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V078    | T017 | A080, A081, A082, A083, A084 | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V079    | T018 | A085, A086, A087, A088, A089 | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V080    | T018 | A085, A088, A089             | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V081    | T018 | A085, A088, A089             | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V082    | T018 | A085, A088, A089             | VERIFIED | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| V083    | T019 | A090                         | DEFERRED | PG-058-C001 single snapshot policy                                            |
| V084    | T020 | A091                         | DEFERRED | PG-058-C002 previous department label                                         |
| V085    | T021 | A092                         | DEFERRED | PG-058-C003 authorized metadata minimization                                  |
| V086    | T022 | A093                         | VERIFIED | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| V087    | T022 | A094                         | VERIFIED | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| V088    | T023 | A095, A096, A097             | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V089    | T001 | A005, A002, A003             | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |

## Coverage matrix reconciliation

| Category       | Case | Assertion evidence                       | Required-variant evidence                                        | Outcome           |
| -------------- | ---- | ---------------------------------------- | ---------------------------------------------------------------- | ----------------- |
| Security       | T001 | A001, A002, A003, A004, A005             | V001, V002, V003, V004, V005, V006, V089                         | PASS              |
| Integration    | T001 | A001, A002, A003, A004, A005             | V001, V002, V003, V004, V005, V006, V089                         | PASS              |
| Negative       | T002 | A006, A007, A008, A009, A010             | V007, V008, V009, V010, V011, V012, V013, V014                   | PASS              |
| Security       | T002 | A006, A007, A008, A009, A010             | V007, V008, V009, V010, V011, V012, V013, V014                   | PASS              |
| Security       | T003 | A011, A012, A013, A014                   | V015, V016, V017, V018, V019, V020                               | PASS              |
| Abuse-case     | T003 | A011, A012, A013, A014                   | V015, V016, V017, V018, V019, V020                               | PASS              |
| Functional     | T004 | A015, A016, A017, A018, A019             | V021                                                             | PASS              |
| Integration    | T004 | A015, A016, A017, A018, A019             | V021                                                             | PASS              |
| Functional     | T005 | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | PASS              |
| Security       | T005 | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | PASS              |
| Data-integrity | T005 | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | PASS              |
| Abuse-case     | T005 | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | PASS              |
| Edge-case      | T006 | A026, A027, A028, A029, A030             | V026, V027, V028, V029, V030                                     | PASS              |
| Data-integrity | T006 | A026, A027, A028, A029, A030             | V026, V027, V028, V029, V030                                     | PASS              |
| Security       | T007 | A031, A032, A033, A034                   | V031, V032                                                       | PASS              |
| Data-integrity | T007 | A031, A032, A033, A034                   | V031, V032                                                       | PASS              |
| Data-integrity | T008 | A035, A036, A037, A038                   | V033, V034, V035, V036                                           | PASS              |
| Abuse-case     | T008 | A035, A036, A037, A038                   | V033, V034, V035, V036                                           | PASS              |
| Functional     | T009 | A039, A040, A041, A042                   | V037                                                             | PASS              |
| Integration    | T009 | A039, A040, A041, A042                   | V037                                                             | PASS              |
| Functional     | T010 | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | PASS              |
| Edge-case      | T010 | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | PASS              |
| Accessibility  | T010 | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | PASS              |
| Functional     | T011 | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | PASS              |
| Edge-case      | T011 | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | PASS              |
| Accessibility  | T011 | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | PASS              |
| Accessibility  | T012 | A055, A056, A057, A058                   | V046, V047, V048, V049, V050, V051, V052, V053                   | PASS              |
| Integration    | T012 | A055, A056, A057, A058                   | V046, V047, V048, V049, V050, V051, V052, V053                   | PASS              |
| Accessibility  | T013 | A059, A060, A061, A062                   | V054, V055, V056, V057, V058, V059, V060, V061, V062, V063, V064 | PASS              |
| Edge-case      | T013 | A059, A060, A061, A062                   | V054, V055, V056, V057, V058, V059, V060, V061, V062, V063, V064 | PASS              |
| Recovery       | T014 | A063, A064, A065, A066, A067             | V065, V066, V067, V068                                           | PASS              |
| Negative       | T014 | A063, A064, A065, A066, A067             | V065, V066, V067, V068                                           | PASS              |
| Concurrency    | T015 | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | PASS              |
| Recovery       | T015 | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | PASS              |
| Security       | T015 | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | PASS              |
| Integration    | T016 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | PASS              |
| Security       | T016 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | PASS              |
| Data-integrity | T016 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | PASS              |
| Concurrency    | T017 | A080, A081, A082, A083, A084             | V076, V077, V078                                                 | PASS              |
| Data-integrity | T017 | A080, A081, A082, A083, A084             | V076, V077, V078                                                 | PASS              |
| Concurrency    | T018 | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | PASS              |
| Security       | T018 | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | PASS              |
| Data-integrity | T018 | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | PASS              |
| Concurrency    | T019 | A090                                     | V083                                                             | CONTRACT-DEFERRED |
| Data-integrity | T019 | A090                                     | V083                                                             | CONTRACT-DEFERRED |
| Recovery       | T020 | A091                                     | V084                                                             | CONTRACT-DEFERRED |
| Security       | T020 | A091                                     | V084                                                             | CONTRACT-DEFERRED |
| Security       | T021 | A092                                     | V085                                                             | CONTRACT-DEFERRED |
| Security       | T022 | A093, A094                               | V086, V087                                                       | PASS              |
| Functional     | T022 | A093, A094                               | V086, V087                                                       | PASS              |
| Edge-case      | T023 | A095, A096, A097                         | V088                                                             | PASS              |
| Functional     | T023 | A095, A096, A097                         | V088                                                             | PASS              |

## Edge reconciliation

| Edge | Case | Outcome           | Evidence                                                                      |
| ---- | ---- | ----------------- | ----------------------------------------------------------------------------- |
| E001 | T001 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E002 | T002 | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| E003 | T003 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E004 | T004 | PASS              | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| E005 | T005 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E006 | T006 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E007 | T007 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E008 | T008 | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| E009 | T009 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E010 | T010 | PASS              | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| E011 | T011 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E012 | T012 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| E013 | T013 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| E014 | T014 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| E015 | T015 | PASS              | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| E016 | T016 | PASS              | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| E017 | T017 | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| E018 | T018 | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| E019 | T019 | CONTRACT-DEFERRED | PG-058-C001 single snapshot policy                                            |
| E020 | T020 | CONTRACT-DEFERRED | PG-058-C002 previous department label                                         |
| E021 | T021 | CONTRACT-DEFERRED | PG-058-C003 authorized metadata minimization                                  |
| E022 | T022 | PASS              | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| E023 | T023 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |

The retained API parent exited 1. Its T004 overview nested check passed without changing the original parent or sibling outcomes. PG-028 remains OPEN. PG-059 and Phase 3 have not started.
