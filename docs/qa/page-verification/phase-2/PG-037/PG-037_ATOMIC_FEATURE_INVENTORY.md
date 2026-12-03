# PG-037 Atomic inventory

| Atomic ID        | Independent behavior                        | Categories                                                  | Question / hypothesis        | Case                  |
| ---------------- | ------------------------------------------- | ----------------------------------------------------------- | ---------------------------- | --------------------- |
| PG-037-F001-A001 | Portal admission                            | Functional, Negative, Security, Integration                 | Q2 Q3 Q6 PG-037-ABUSE-001    | PG-037-F001-A001-T001 |
| PG-037-F001-A002 | Run picker and deep link                    | Functional, Edge-case, Recovery, Integration                | Q1 Q5 Q6 PG-037-ABUSE-002    | PG-037-F001-A002-T002 |
| PG-037-F001-A003 | Decision and observation UI                 | Functional, Recovery, Negative, Data-integrity              | Q1 Q4 Q5 Q6 PG-037-ABUSE-003 | PG-037-F001-A003-T003 |
| PG-037-F001-A004 | Two table filters and paging                | Functional, Edge-case, Concurrency, Integration             | Q1 Q4 Q5 PG-037-ABUSE-004    | PG-037-F001-A004-T004 |
| PG-037-F001-A005 | Keyboard, layout and evidence               | Accessibility, Edge-case, Functional, Recovery              | Q1 Q3 Q5 PG-037-ABUSE-005    | PG-037-F001-A005-T005 |
| PG-037-F001-A006 | Readonly and safe reason display            | Security, Accessibility, Edge-case, Abuse-case              | Q2 Q3 Q6 PG-037-ABUSE-006    | PG-037-F001-A006-T006 |
| PG-037-F001-A007 | Obsolete reads                              | Concurrency, Recovery, Data-integrity, Integration          | Q1 Q4 Q5 PG-037-ABUSE-007    | PG-037-F001-A007-T007 |
| PG-037-F002-A008 | Decimal evaluator precision                 | Functional, Data-integrity, Edge-case                       | Q4 PG-037-ABUSE-008          | PG-037-F002-A008-T008 |
| PG-037-F002-A009 | Zero, missing, failed and overpayment       | Functional, Edge-case, Data-integrity                       | Q1 Q4 PG-037-ABUSE-009       | PG-037-F002-A009-T009 |
| PG-037-F002-A010 | Review recurrence predicate                 | Functional, Data-integrity, Edge-case                       | Q4 Q5 Q6 PG-037-ABUSE-010    | PG-037-F002-A010-T010 |
| PG-037-F003-A011 | All four authorization boundaries           | Negative, Security, Abuse-case, Data-integrity, Integration | Q2 Q3 Q5 Q6 PG-037-ABUSE-011 | PG-037-F003-A011-T011 |
| PG-037-F003-A012 | Approved revision prerequisites             | Negative, Security, Functional, Data-integrity              | Q2 Q3 Q6 PG-037-ABUSE-012    | PG-037-F003-A012-T012 |
| PG-037-F003-A013 | Dual projection windows and validation      | Functional, Edge-case, Negative, Security, Data-integrity   | Q2 Q3 Q4 PG-037-ABUSE-013    | PG-037-F003-A013-T013 |
| PG-037-F003-A014 | Scoped history fields                       | Security, Functional, Negative, Data-integrity              | Q2 Q3 Q4 PG-037-ABUSE-014    | PG-037-F003-A014-T014 |
| PG-037-F004-A015 | Observation persistence and lifecycle       | Functional, Data-integrity, Abuse-case, Recovery            | Q1 Q4 Q5 Q6 PG-037-ABUSE-015 | PG-037-F004-A015-T015 |
| PG-037-F004-A016 | Decision validation                         | Edge-case, Negative, Security, Data-integrity, Abuse-case   | Q2 Q3 Q4 Q6 PG-037-ABUSE-016 | PG-037-F004-A016-T016 |
| PG-037-F004-A017 | Transition graph and evidence freshness     | Functional, Negative, Data-integrity, Recovery, Abuse-case  | Q2 Q4 Q5 Q6 PG-037-ABUSE-017 | PG-037-F004-A017-T017 |
| PG-037-F004-A018 | Independent finalization                    | Negative, Security, Data-integrity, Abuse-case              | Q2 Q3 Q6 PG-037-ABUSE-018    | PG-037-F004-A018-T018 |
| PG-037-F004-A019 | Decision replay equality                    | Abuse-case, Data-integrity, Concurrency, Recovery           | Q1 Q4 Q5 Q6 PG-037-ABUSE-019 | PG-037-F004-A019-T019 |
| PG-037-F005-A020 | Native duplicate and conflicting decisions  | Concurrency, Data-integrity, Abuse-case, Recovery           | Q1 Q4 Q5 Q6 PG-037-ABUSE-020 | PG-037-F005-A020-T020 |
| PG-037-F005-A021 | Observation versus changing payout evidence | Concurrency, Data-integrity, Abuse-case, Recovery           | Q1 Q4 Q5 Q6 PG-037-ABUSE-021 | PG-037-F005-A021-T021 |
| PG-037-F005-A022 | Native audit failure rollback               | Data-integrity, Recovery, Concurrency, Integration          | Q4 Q5 PG-037-ABUSE-022       | PG-037-F005-A022-T022 |
| PG-037-F005-A023 | Native read snapshot around commit          | Concurrency, Data-integrity, Integration                    | Q3 Q4 Q5 PG-037-ABUSE-023    | PG-037-F005-A023-T023 |
| PG-037-F006-A024 | Actual Next rewrite                         | Integration, Security, Functional, Data-integrity, Recovery | Q2 Q3 Q5 Q6 PG-037-ABUSE-024 | PG-037-F006-A024-T024 |
| PG-037-F007-A025 | Malformed successful response               | Edge-case, Recovery                                         | Q3 Q5 PG-037-ABUSE-025       | PG-037-F007-A025-T025 |
| PG-037-F007-A026 | Bulk investigation limits                   | Edge-case, Abuse-case, Security                             | Q1 Q3 Q4 PG-037-ABUSE-026    | PG-037-F007-A026-T026 |
| PG-037-F007-A027 | Historical actor display attribution        | Security, Data-integrity                                    | Q3 Q4 PG-037-ABUSE-027       | PG-037-F007-A027-T027 |
| PG-037-F007-A028 | Observation acknowledgement loss            | Data-integrity, Recovery, Abuse-case                        | Q1 Q4 Q5 PG-037-ABUSE-028    | PG-037-F007-A028-T028 |
