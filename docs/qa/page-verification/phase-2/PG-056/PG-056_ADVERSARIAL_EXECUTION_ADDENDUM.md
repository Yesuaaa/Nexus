# PG-056 Adversarial and Coverage Execution Addendum

The 23 approved hypotheses remain intact in the [design assessment](PG-056_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md). Observed defenses are limited to the cited actors, endpoint variants, browser sessions and disposable persistence. T012 retains a failure in its required original heading. PG-056-C001 and C002 remain deferred.

| Hypothesis | Edge | Mapped case | Observed status   | Evidence or disposition                                                                                                                   |
| ---------- | ---- | ----------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| H001       | E001 | T001        | PASS              | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                                           |
| H002       | E002 | T002        | PASS              | [api-attempt-03](evidence/api-attempt-03.txt)                                                                                             |
| H003       | E003 | T003        | PASS              | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                                           |
| H004       | E004 | T004        | PASS              | [T004-attempt-05](evidence/T004-attempt-05.txt)                                                                                           |
| H005       | E005 | T005        | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                             |
| H006       | E006 | T006        | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                             |
| H007       | E007 | T007        | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                             |
| H008       | E008 | T008        | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                             |
| H009       | E009 | T009        | PASS              | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt)                                                                 |
| H010       | E010 | T010        | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                             |
| H011       | E011 | T011        | PASS              | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt)                                                                 |
| H012       | E012 | T012        | FAIL              | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt) and [retained heading failure](evidence/mock-failure-details.txt) |
| H013       | E013 | T013        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                                     |
| H014       | E014 | T014        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                                     |
| H015       | E015 | T015        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                                     |
| H016       | E016 | T016        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                                     |
| H017       | E017 | T017        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                                     |
| H018       | E018 | T018        | PASS              | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                                   |
| H019       | E019 | T019        | PASS              | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)                                                                         |
| H020       | E020 | T020        | PASS              | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)                                                                   |
| H021       | E021 | T021        | PASS              | [native-attempt-04](evidence/native-attempt-04.txt)                                                                                       |
| H022       | E022 | T022        | CONTRACT-DEFERRED | PG-056-C001                                                                                                                               |
| H023       | E023 | T023        | CONTRACT-DEFERRED | PG-056-C002                                                                                                                               |

## Ten-category coverage reconciliation

| Category       | Case | Mandatory assertion outcomes                            | Runtime variant or contract disposition                                          |
| -------------- | ---- | ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Functional     | T001 | A001, A002, A003 verified                               | PASS · [T001-attempt-02](evidence/T001-attempt-02.txt)                           |
| Functional     | T002 | A004, A005, A006 verified                               | PASS · [api-attempt-03](evidence/api-attempt-03.txt)                             |
| Functional     | T005 | A015, A016, A017, A018, A019 verified                   | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Functional     | T006 | A020, A021, A022 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Functional     | T007 | A023, A024, A025 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Functional     | T009 | A028, A029, A030, A031, A032, A033, A034, A035 verified | PASS · [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| Functional     | T012 | A045, A046, A047, A048 verified                         | FAIL · [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| Functional     | T014 | A052, A053, A054, A055, A056 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Functional     | T017 | A063, A064, A065, A066, A067 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Functional     | T020 | A077, A078, A079, A080, A081, A082 verified             | PASS · [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| Negative       | T003 | A007, A008, A009, A010, A011 verified                   | PASS · [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| Negative       | T004 | A012, A013, A014, A090, A091 verified                   | PASS · [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| Negative       | T006 | A020, A021, A022 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Negative       | T007 | A023, A024, A025 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Negative       | T008 | A026, A027 verified                                     | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Negative       | T011 | A040, A041, A042, A043, A044 verified                   | PASS · [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| Negative       | T013 | A049, A050, A051 verified                               | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Negative       | T015 | A057, A058, A059, A060 verified                         | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Negative       | T016 | A061, A062 verified                                     | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Edge-case      | T003 | A007, A008, A009, A010, A011 verified                   | PASS · [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| Edge-case      | T006 | A020, A021, A022 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Edge-case      | T007 | A023, A024, A025 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Edge-case      | T008 | A026, A027 verified                                     | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Edge-case      | T014 | A052, A053, A054, A055, A056 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Edge-case      | T018 | A068, A069, A070, A071, A072 verified                   | PASS · [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| Edge-case      | T019 | A073, A074, A075, A076 verified                         | PASS · [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| Security       | T003 | A007, A008, A009, A010, A011 verified                   | PASS · [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| Security       | T004 | A012, A013, A014, A090, A091 verified                   | PASS · [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| Security       | T005 | A015, A016, A017, A018, A019 verified                   | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Security       | T008 | A026, A027 verified                                     | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Security       | T009 | A028, A029, A030, A031, A032, A033, A034, A035 verified | PASS · [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| Security       | T010 | A036, A037, A038, A039 verified                         | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Security       | T017 | A063, A064, A065, A066, A067 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Security       | T020 | A077, A078, A079, A080, A081, A082 verified             | PASS · [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| Abuse-case     | T005 | A015, A016, A017, A018, A019 verified                   | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Abuse-case     | T008 | A026, A027 verified                                     | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Abuse-case     | T010 | A036, A037, A038, A039 verified                         | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Abuse-case     | T015 | A057, A058, A059, A060 verified                         | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Abuse-case     | T021 | A083, A084, A085, A086, A087 verified                   | PASS · [native-attempt-04](evidence/native-attempt-04.txt)                       |
| Abuse-case     | T022 | A088 deferred                                           | CONTRACT-DEFERRED · PG-056-C001                                                  |
| Data-integrity | T005 | A015, A016, A017, A018, A019 verified                   | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Data-integrity | T006 | A020, A021, A022 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Data-integrity | T007 | A023, A024, A025 verified                               | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Data-integrity | T008 | A026, A027 verified                                     | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Data-integrity | T009 | A028, A029, A030, A031, A032, A033, A034, A035 verified | PASS · [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| Data-integrity | T011 | A040, A041, A042, A043, A044 verified                   | PASS · [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| Data-integrity | T020 | A077, A078, A079, A080, A081, A082 verified             | PASS · [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| Data-integrity | T021 | A083, A084, A085, A086, A087 verified                   | PASS · [native-attempt-04](evidence/native-attempt-04.txt)                       |
| Concurrency    | T010 | A036, A037, A038, A039 verified                         | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Concurrency    | T015 | A057, A058, A059, A060 verified                         | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Concurrency    | T019 | A073, A074, A075, A076 verified                         | PASS · [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| Concurrency    | T021 | A083, A084, A085, A086, A087 verified                   | PASS · [native-attempt-04](evidence/native-attempt-04.txt)                       |
| Recovery       | T011 | A040, A041, A042, A043, A044 verified                   | PASS · [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| Recovery       | T015 | A057, A058, A059, A060 verified                         | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Recovery       | T016 | A061, A062 verified                                     | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Recovery       | T017 | A063, A064, A065, A066, A067 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Recovery       | T019 | A073, A074, A075, A076 verified                         | PASS · [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| Recovery       | T023 | A089 deferred                                           | CONTRACT-DEFERRED · PG-056-C002                                                  |
| Accessibility  | T012 | A045, A046, A047, A048 verified                         | FAIL · [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| Accessibility  | T013 | A049, A050, A051 verified                               | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Accessibility  | T018 | A068, A069, A070, A071, A072 verified                   | PASS · [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| Integration    | T005 | A015, A016, A017, A018, A019 verified                   | PASS · [api-registration-final](evidence/api-registration-final.txt)             |
| Integration    | T009 | A028, A029, A030, A031, A032, A033, A034, A035 verified | PASS · [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| Integration    | T017 | A063, A064, A065, A066, A067 verified                   | PASS · [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| Integration    | T020 | A077, A078, A079, A080, A081, A082 verified             | PASS · [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| Integration    | T021 | A083, A084, A085, A086, A087 verified                   | PASS · [native-attempt-04](evidence/native-attempt-04.txt)                       |

## Q1–Q6 execution conclusions

- Q1 · T010 and T015 verify bounded IP-window enforcement and duplicate-submit prevention in the controlled lane. A distributed rate-limit guarantee remains outside the tested process-local policy.
- Q2 · T003–T007 verify direct validation, role isolation and protected relationship restrictions with independent persistence. Browser-specific validation remains independently verified in T013/T014.
- Q3 · T008 and T009 verify stored uniqueness and credential exclusions from response and application error logs. PG-056-C001 retains intended duplicate disclosure policy. Synthetic observations do not expose reusable credentials.
- Q4 · T010, T015 and T021 verify separate repeat behavior and real native unique-index contention. Both native lanes verify exact independently observed state and transaction provenance.
- Q5 · T011, T019 and T020 verify the committed-account/nested-rollback distinction, obsolete delivery and rejection, and duplicate preservation through the real proxy. PG-056-C002 retains acknowledgement and recovery policy.
- Q6 · T005, T017 and T020 verify public USER creation, protected role and department exclusions, frontend current-session admission and actual current-account identity. Verification and notification providers were inapplicable to this production flow.
