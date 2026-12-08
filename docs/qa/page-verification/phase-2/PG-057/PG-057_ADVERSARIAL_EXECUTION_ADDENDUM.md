# PG-057 Adversarial Execution Addendum

The approved design remains intact. A case-level failure is carried into its edge and hypothesis even if independently reachable subpredicates pass.

| Hypothesis | Edge | Case | Final case result | Evidence                                                                                                       |
| ---------- | ---- | ---- | ----------------- | -------------------------------------------------------------------------------------------------------------- |
| H001       | E001 | T001 | PASS              | [T001-attempt-01](evidence/T001-attempt-01.txt)                                                                |
| H002       | E002 | T002 | PASS              | [api-attempt-01](evidence/api-attempt-01.txt)                                                                  |
| H003       | E003 | T003 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H004       | E004 | T004 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H005       | E005 | T005 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H006       | E006 | T006 | FAIL              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H007       | E007 | T007 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H008       | E008 | T008 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H009       | E009 | T009 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H010       | E010 | T010 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H011       | E011 | T011 | PASS              | [api-retained-attempt-06](evidence/api-retained-attempt-06.txt)                                                |
| H012       | E012 | T012 | FAIL              | [mock-attempt-01-failures](evidence/mock-attempt-01-failures.txt)                                              |
| H013       | E013 | T013 | FAIL              | [mock-attempt-06](evidence/mock-attempt-06.txt) and [retained failures](evidence/mock-attempt-01-failures.txt) |
| H014       | E014 | T014 | FAIL              | [mock-attempt-06](evidence/mock-attempt-06.txt) and [retained failures](evidence/mock-attempt-01-failures.txt) |
| H015       | E015 | T015 | FAIL              | [mock-attempt-06](evidence/mock-attempt-06.txt) and [retained failures](evidence/mock-attempt-01-failures.txt) |
| H016       | E016 | T016 | PASS              | [mock-attempt-01](evidence/mock-attempt-01.txt)                                                                |
| H017       | E017 | T017 | PASS              | [mock-attempt-07](evidence/mock-attempt-07.txt)                                                                |
| H018       | E018 | T018 | PASS              | [rewrite-attempt-05](evidence/rewrite-attempt-05.txt)                                                          |
| H019       | E019 | T019 | PASS              | [native-attempt-04](evidence/native-attempt-04.txt)                                                            |
| H020       | E020 | T020 | PASS              | [native-attempt-04](evidence/native-attempt-04.txt)                                                            |
| H021       | E021 | T021 | FAIL              | [native-attempt-04](evidence/native-attempt-04.txt)                                                            |
| H022       | E022 | T022 | CONTRACT-BLOCKED  | PG-057-C001                                                                                                    |

## Coverage reconciliation

| Category       | Case | Assertion outcomes                                                                                                     | Case result      |
| -------------- | ---- | ---------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Functional     | T001 | A001 VERIFIED, A002 VERIFIED                                                                                           | PASS             |
| Functional     | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                            | PASS             |
| Functional     | T004 | A010 VERIFIED, A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A088 VERIFIED, A089 VERIFIED                | PASS             |
| Functional     | T005 | A015 VERIFIED, A016 VERIFIED, A017 VERIFIED, A018 VERIFIED                                                             | PASS             |
| Functional     | T006 | A019 VERIFIED, A020 VERIFIED, A021 FAIL, A022 VERIFIED, A023 VERIFIED, A090 FAIL                                       | FAIL             |
| Functional     | T007 | A024 VERIFIED, A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED | PASS             |
| Functional     | T008 | A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED, A033 VERIFIED, A094 VERIFIED                               | PASS             |
| Functional     | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Functional     | T013 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                              | FAIL             |
| Functional     | T014 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 VERIFIED, A058 VERIFIED, A100 VERIFIED                               | FAIL             |
| Functional     | T016 | A064 VERIFIED, A065 VERIFIED                                                                                           | PASS             |
| Negative       | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                            | PASS             |
| Negative       | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A087 VERIFIED                                              | PASS             |
| Negative       | T004 | A010 VERIFIED, A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A088 VERIFIED, A089 VERIFIED                | PASS             |
| Negative       | T005 | A015 VERIFIED, A016 VERIFIED, A017 VERIFIED, A018 VERIFIED                                                             | PASS             |
| Negative       | T008 | A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED, A033 VERIFIED, A094 VERIFIED                               | PASS             |
| Negative       | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Negative       | T012 | A047 FAIL, A048 VERIFIED, A099 FAIL                                                                                    | FAIL             |
| Negative       | T015 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                              | FAIL             |
| Edge-case      | T002 | A003 VERIFIED, A004 VERIFIED, A005 VERIFIED                                                                            | PASS             |
| Edge-case      | T005 | A015 VERIFIED, A016 VERIFIED, A017 VERIFIED, A018 VERIFIED                                                             | PASS             |
| Edge-case      | T006 | A019 VERIFIED, A020 VERIFIED, A021 FAIL, A022 VERIFIED, A023 VERIFIED, A090 FAIL                                       | FAIL             |
| Edge-case      | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Edge-case      | T014 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 VERIFIED, A058 VERIFIED, A100 VERIFIED                               | FAIL             |
| Edge-case      | T017 | A066 VERIFIED, A067 VERIFIED, A068 VERIFIED, A101 VERIFIED                                                             | PASS             |
| Edge-case      | T019 | A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A103 VERIFIED                                              | PASS             |
| Security       | T001 | A001 VERIFIED, A002 VERIFIED                                                                                           | PASS             |
| Security       | T003 | A006 VERIFIED, A007 VERIFIED, A008 VERIFIED, A009 VERIFIED, A087 VERIFIED                                              | PASS             |
| Security       | T004 | A010 VERIFIED, A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A088 VERIFIED, A089 VERIFIED                | PASS             |
| Security       | T007 | A024 VERIFIED, A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED | PASS             |
| Security       | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Security       | T011 | A043 VERIFIED, A044 VERIFIED, A045 VERIFIED, A046 VERIFIED, A097 VERIFIED, A098 VERIFIED                               | PASS             |
| Security       | T012 | A047 FAIL, A048 VERIFIED, A099 FAIL                                                                                    | FAIL             |
| Security       | T018 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED, A072 VERIFIED, A073 VERIFIED, A102 VERIFIED                               | PASS             |
| Security       | T021 | A082 VERIFIED, A083 FAIL, A084 FAIL, A085 VERIFIED, A105 VERIFIED                                                      | FAIL             |
| Abuse-case     | T004 | A010 VERIFIED, A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A088 VERIFIED, A089 VERIFIED                | PASS             |
| Abuse-case     | T007 | A024 VERIFIED, A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED | PASS             |
| Abuse-case     | T008 | A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED, A033 VERIFIED, A094 VERIFIED                               | PASS             |
| Abuse-case     | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Abuse-case     | T015 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                              | FAIL             |
| Abuse-case     | T020 | A078 VERIFIED, A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A104 VERIFIED                                              | PASS             |
| Abuse-case     | T021 | A082 VERIFIED, A083 FAIL, A084 FAIL, A085 VERIFIED, A105 VERIFIED                                                      | FAIL             |
| Data-integrity | T004 | A010 VERIFIED, A011 VERIFIED, A012 VERIFIED, A013 VERIFIED, A014 VERIFIED, A088 VERIFIED, A089 VERIFIED                | PASS             |
| Data-integrity | T006 | A019 VERIFIED, A020 VERIFIED, A021 FAIL, A022 VERIFIED, A023 VERIFIED, A090 FAIL                                       | FAIL             |
| Data-integrity | T007 | A024 VERIFIED, A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED | PASS             |
| Data-integrity | T008 | A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED, A033 VERIFIED, A094 VERIFIED                               | PASS             |
| Data-integrity | T009 | A034 VERIFIED, A035 VERIFIED, A036 VERIFIED, A037 VERIFIED, A038 VERIFIED, A095 VERIFIED                               | PASS             |
| Data-integrity | T010 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A096 VERIFIED                                              | PASS             |
| Data-integrity | T018 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED, A072 VERIFIED, A073 VERIFIED, A102 VERIFIED                               | PASS             |
| Data-integrity | T019 | A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A103 VERIFIED                                              | PASS             |
| Data-integrity | T020 | A078 VERIFIED, A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A104 VERIFIED                                              | PASS             |
| Data-integrity | T021 | A082 VERIFIED, A083 FAIL, A084 FAIL, A085 VERIFIED, A105 VERIFIED                                                      | FAIL             |
| Concurrency    | T017 | A066 VERIFIED, A067 VERIFIED, A068 VERIFIED, A101 VERIFIED                                                             | PASS             |
| Concurrency    | T019 | A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A103 VERIFIED                                              | PASS             |
| Concurrency    | T020 | A078 VERIFIED, A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A104 VERIFIED                                              | PASS             |
| Concurrency    | T021 | A082 VERIFIED, A083 FAIL, A084 FAIL, A085 VERIFIED, A105 VERIFIED                                                      | FAIL             |
| Recovery       | T008 | A029 VERIFIED, A030 VERIFIED, A031 VERIFIED, A032 VERIFIED, A033 VERIFIED, A094 VERIFIED                               | PASS             |
| Recovery       | T010 | A039 VERIFIED, A040 VERIFIED, A041 VERIFIED, A042 VERIFIED, A096 VERIFIED                                              | PASS             |
| Recovery       | T013 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                              | FAIL             |
| Recovery       | T015 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                              | FAIL             |
| Recovery       | T017 | A066 VERIFIED, A067 VERIFIED, A068 VERIFIED, A101 VERIFIED                                                             | PASS             |
| Recovery       | T022 | A086 DEFERRED                                                                                                          | CONTRACT-BLOCKED |
| Accessibility  | T013 | A049 VERIFIED, A050 VERIFIED, A051 VERIFIED, A052 VERIFIED, A053 VERIFIED                                              | FAIL             |
| Accessibility  | T014 | A054 VERIFIED, A055 VERIFIED, A056 VERIFIED, A057 VERIFIED, A058 VERIFIED, A100 VERIFIED                               | FAIL             |
| Accessibility  | T015 | A059 VERIFIED, A060 VERIFIED, A061 VERIFIED, A062 VERIFIED, A063 VERIFIED                                              | FAIL             |
| Accessibility  | T016 | A064 VERIFIED, A065 VERIFIED                                                                                           | PASS             |
| Integration    | T007 | A024 VERIFIED, A025 VERIFIED, A026 VERIFIED, A027 VERIFIED, A028 VERIFIED, A091 VERIFIED, A092 VERIFIED, A093 VERIFIED | PASS             |
| Integration    | T011 | A043 VERIFIED, A044 VERIFIED, A045 VERIFIED, A046 VERIFIED, A097 VERIFIED, A098 VERIFIED                               | PASS             |
| Integration    | T016 | A064 VERIFIED, A065 VERIFIED                                                                                           | PASS             |
| Integration    | T018 | A069 VERIFIED, A070 VERIFIED, A071 VERIFIED, A072 VERIFIED, A073 VERIFIED, A102 VERIFIED                               | PASS             |
| Integration    | T019 | A074 VERIFIED, A075 VERIFIED, A076 VERIFIED, A077 VERIFIED, A103 VERIFIED                                              | PASS             |
| Integration    | T020 | A078 VERIFIED, A079 VERIFIED, A080 VERIFIED, A081 VERIFIED, A104 VERIFIED                                              | PASS             |

## Q1–Q6

- Q1 · Ordinary, foreign and other-role denials were independently verified. Native V097 confirmed a protected-dependent deletion failure in the controlled interleave.
- Q2 · Actor/headship and filters were verified through direct API and independent frontend visits. Retained ADMIN mock redirect failed. Genuine ADMIN access was separately redirected and denied at Express.
- Q3 · Scoped lists and totals, exact projections, literal search and same-conversation selector boundaries passed. Native V097 affected persisted message linkage. It did not produce a demonstrated disclosure.
- Q4 · Native shared-row contenders waited on production blockers and resolved through guard/rollback. Physical enum order differed from the approved schema-order oracle. Protected snapshots and the exact returned arrays were compared independently.
- Q5 · Injected acceptance failure rolled back workflow, event, notification and success-log state. Browser verified obsolete result delivery/rejection and logout teardown. Decline 5xx and the original unreached browser assertions remain separate. PG-057-C001 is deferred.
- Q6 · Acceptance denied changed routing/headship before UPDATE. Already-admitted deletes committed after an in-flight change, while new reads denied. Preserve transaction boundary and enforcement scope.
