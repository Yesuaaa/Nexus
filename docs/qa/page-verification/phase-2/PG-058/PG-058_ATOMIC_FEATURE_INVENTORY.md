# PG-058 Atomic Feature Inventory

PG-058-F001 is the unscored Phase 1 umbrella alias. Source keys are in Functional Discovery. Each new feature ID below traces its independently scored child predicates.

| Feature | Behavior                                    | Case | Source     | Assertions                               | Categories                                       | Q mapping   |
| ------- | ------------------------------------------- | ---- | ---------- | ---------------------------------------- | ------------------------------------------------ | ----------- |
| F002    | Portal admission                            | T001 | S1, S2, S5 | A001, A002, A003, A004, A005             | Security, Integration                            | Q2,Q6       |
| F003    | Overview authentication                     | T002 | S3, S4     | A006, A007, A008, A009, A010             | Negative, Security                               | Q2,Q3       |
| F004    | Live Head authorization                     | T003 | S3, S4     | A011, A012, A013, A014                   | Security, Abuse-case                             | Q2,Q6       |
| F005    | Retained department overview baseline       | T004 | S3, S4     | A015, A016, A017, A018, A019             | Functional, Integration                          | Q3,Q6       |
| F006    | Scoped aggregation and ordered top five     | T005 | S3, S4     | A020, A021, A022, A023, A024, A025       | Functional, Security, Data-integrity, Abuse-case | Q1,Q3,Q4,Q6 |
| F007    | Sparse, empty and limits                    | T006 | S3, S4     | A026, A027, A028, A029, A030             | Edge-case, Data-integrity                        | Q3,Q4       |
| F008    | Authorized response projection              | T007 | S3, S4     | A031, A032, A033, A034                   | Security, Data-integrity                         | Q3          |
| F009    | Scoped read immutability                    | T008 | S3, S4     | A035, A036, A037, A038                   | Data-integrity, Abuse-case                       | Q1,Q4       |
| F010    | Module and sidebar routing                  | T009 | S1, S2, S5 | A039, A040, A041, A042                   | Functional, Integration                          | Q6          |
| F011    | Metrics and distribution rendering          | T010 | S1, S2, S5 | A043, A044, A045, A046, A047             | Functional, Edge-case, Accessibility             | Q1,Q3       |
| F012    | Recent rows and dates                       | T011 | S1, S2, S5 | A048, A049, A050, A051, A052, A053, A054 | Functional, Edge-case, Accessibility             | Q3,Q5       |
| F013    | Navigation and keyboard                     | T012 | S1, S2, S5 | A055, A056, A057, A058                   | Accessibility, Integration                       | Q2,Q6       |
| F014    | Responsive usability                        | T013 | S1, S2, S5 | A059, A060, A061, A062                   | Accessibility, Edge-case                         | Q1          |
| F015    | Loading, failures and retry                 | T014 | S1, S2, S5 | A063, A064, A065, A066, A067             | Recovery, Negative                               | Q5          |
| F016    | Transport abort and stale settlement        | T015 | S1, S2, S5 | A068, A069, A070, A071, A072             | Concurrency, Recovery, Security                  | Q3,Q5       |
| F017    | Genuine rewrite and handoff                 | T016 | S1–S6      | A073, A074, A075, A076, A077, A078, A079 | Integration, Security, Data-integrity            | Q2,Q3,Q6    |
| F018    | Native overview interleave                  | T017 | S4, S6     | A080, A081, A082, A083, A084             | Concurrency, Data-integrity                      | Q4,Q5       |
| F019    | Native headship and routing freshness       | T018 | S4, S6     | A085, A086, A087, A088, A089             | Concurrency, Security, Data-integrity            | Q3,Q6       |
| F020    | Snapshot product policy                     | T019 | S4, S6     | A090                                     | Concurrency, Data-integrity                      | Q4,Q5       |
| F021    | Stale department label after denied refresh | T020 | S1, S2, S5 | A091                                     | Recovery, Security                               | Q3,Q5       |
| F022    | Authorized DTO minimization                 | T021 | S3, S4     | A092                                     | Security                                         | Q3          |
| F023    | Static route policy matrix                  | T022 | S1         | A093, A094                               | Security, Functional                             | Q2,Q6       |
| F024    | Empty overview UI                           | T023 | S1, S2, S5 | A095, A096, A097                         | Edge-case, Functional                            | Q3          |

23 atomic behavior families and 97 scored assertion entries. The parent alias does not add to the assertion denominator. Variants are independently identified in the specification.
