# PG-058 Adversarial Execution Addendum

The approved assessment and Q1–Q6 design remain unchanged. This execution crosswalk reports the mapped case outcome and evidence. A deferred row carries its owner decision forward.

| Hypothesis       | Q mapping      | Case | Outcome           | Evidence                                                                      |
| ---------------- | -------------- | ---- | ----------------- | ----------------------------------------------------------------------------- |
| PG-058-ABUSE-001 | Q2, Q6         | T001 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| PG-058-ABUSE-002 | Q2, Q3         | T002 | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| PG-058-ABUSE-003 | Q2, Q6         | T003 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| PG-058-ABUSE-004 | Q3, Q6         | T004 | PASS              | [api-retained-attempt-01.txt](evidence/api-retained-attempt-01.txt)           |
| PG-058-ABUSE-005 | Q1, Q3, Q4, Q6 | T005 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| PG-058-ABUSE-006 | Q3, Q4         | T006 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| PG-058-ABUSE-007 | Q3             | T007 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| PG-058-ABUSE-008 | Q1, Q4         | T008 | PASS              | [api-attempt-02.txt](evidence/api-attempt-02.txt)                             |
| PG-058-ABUSE-009 | Q6             | T009 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| PG-058-ABUSE-010 | Q1, Q3         | T010 | PASS              | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| PG-058-ABUSE-011 | Q3, Q5         | T011 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| PG-058-ABUSE-012 | Q2, Q6         | T012 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| PG-058-ABUSE-013 | Q1             | T013 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| PG-058-ABUSE-014 | Q5             | T014 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| PG-058-ABUSE-015 | Q3, Q5         | T015 | PASS              | [mock-attempt-08.txt](evidence/mock-attempt-08.txt)                           |
| PG-058-ABUSE-016 | Q2, Q3, Q6     | T016 | PASS              | [rewrite-receipts-attempt-04.json](evidence/rewrite-receipts-attempt-04.json) |
| PG-058-ABUSE-017 | Q4, Q5         | T017 | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| PG-058-ABUSE-018 | Q3, Q6         | T018 | PASS              | [native-attempt-05.txt](evidence/native-attempt-05.txt)                       |
| PG-058-ABUSE-019 | Q4, Q5         | T019 | CONTRACT-DEFERRED | PG-058-C001 single snapshot policy                                            |
| PG-058-ABUSE-020 | Q3, Q5         | T020 | CONTRACT-DEFERRED | PG-058-C002 previous department label                                         |
| PG-058-ABUSE-021 | Q3             | T021 | CONTRACT-DEFERRED | PG-058-C003 authorized metadata minimization                                  |
| PG-058-ABUSE-022 | Q2, Q6         | T022 | PASS              | [unit-attempt-02.txt](evidence/unit-attempt-02.txt)                           |
| PG-058-ABUSE-023 | Q3             | T023 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |

Native observations establish the actual Read Committed mixed-response behavior and the separately verified domain invariants. They do not decide PG-058-C001. Browser error recovery and account transitions preserve their observed results without deciding PG-058-C002. The authorized DTO projection is recorded without deciding PG-058-C003.
