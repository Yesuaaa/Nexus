# PG-059 Atomic Feature Inventory

PG-059-F001 is the unscored Phase 1 umbrella.

| Feature     | Behavior                                  | Case | Source    | Assertions                               | Categories                                        | Q           |
| ----------- | ----------------------------------------- | ---- | --------- | ---------------------------------------- | ------------------------------------------------- | ----------- |
| PG-059-F002 | Lifecycle labels                          | T001 | S3–S5, S7 | A001, A002                               | Functional, Integration                           | Q3          |
| PG-059-F003 | Filter parser boundaries                  | T002 | S3–S5, S7 | A003, A004, A005, A006, A007, A008       | Negative, Edge-case                               | Q4          |
| PG-059-F004 | Portal admission                          | T003 | S1–S3, S8 | A009, A010, A011, A012, A013             | Security, Integration                             | Q2,Q6       |
| PG-059-F005 | Backend vertical admission                | T004 | S4–S7     | A014, A015, A016, A017, A018             | Security, Negative, Data-integrity                | Q2,Q3,Q6    |
| PG-059-F006 | Client ownership baseline                 | T005 | S4–S7     | A019, A020, A021, A022, A023, A024, A025 | Security, Functional                              | Q2,Q3       |
| PG-059-F007 | All persisted statuses                    | T006 | S4–S7     | A026, A027, A028, A029                   | Functional, Data-integrity                        | Q3,Q4       |
| PG-059-F008 | Filtered paging and literal search        | T007 | S4–S7     | A030, A031, A032, A033, A034, A035, A036 | Functional, Edge-case, Data-integrity, Abuse-case | Q1,Q3,Q4    |
| PG-059-F009 | Exact projection and empty owner          | T008 | S4–S7     | A037, A038, A039, A040                   | Security, Edge-case                               | Q3          |
| PG-059-F010 | Owner history read immutability           | T009 | S4–S7     | A041, A042, A043, A044                   | Data-integrity, Abuse-case                        | Q1,Q4       |
| PG-059-F011 | Eligible cancellations                    | T010 | S4–S7     | A045, A046, A047, A048, A049             | Functional, Data-integrity, Abuse-case            | Q1,Q4,Q6    |
| PG-059-F012 | Ineligible cancellation                   | T011 | S4–S7     | A050, A051, A052                         | Negative, Security, Data-integrity                | Q2,Q3,Q6    |
| PG-059-F013 | Payment and audit rollback                | T012 | S4–S7     | A053, A054, A055, A056, A057             | Recovery, Concurrency, Data-integrity             | Q4,Q5,Q6    |
| PG-059-F014 | Conversation boundary                     | T013 | S4–S7     | A058, A059, A060, A061, A062             | Security, Integration                             | Q2,Q3,Q6    |
| PG-059-F015 | Submission boundary and replay            | T014 | S4–S7     | A063, A064, A065, A066, A067, A068       | Integration, Data-integrity, Negative             | Q1,Q4,Q6    |
| PG-059-F016 | Creation text limits                      | T015 | S3–S5, S7 | A069, A070, A071, A072, A073, A074       | Edge-case, Negative                               | Q4,Q6       |
| PG-059-F017 | History controls baseline                 | T016 | S1–S3, S8 | A075, A076, A077, A078, A079, A080       | Functional, Accessibility                         | Q1,Q5       |
| PG-059-F018 | Status presentation                       | T017 | S1–S3, S8 | A081, A082                               | Functional, Edge-case                             | Q3          |
| PG-059-F019 | Initial failure and first request empty   | T018 | S1–S3, S8 | A083, A084                               | Recovery, Negative                                | Q5          |
| PG-059-F020 | Refresh and panel state alignment         | T019 | S1–S3, S8 | A085, A086, A087, A088, A089             | Recovery, Data-integrity                          | Q4,Q5       |
| PG-059-F021 | Deep link identity and remount            | T020 | S1–S3, S8 | A090, A091, A092, A093, A094             | Security, Integration                             | Q2,Q3,Q5    |
| PG-059-F022 | Cancellation interaction and recovery     | T021 | S1–S3, S8 | A095, A096, A097, A098, A099             | Recovery, Accessibility, Negative                 | Q1,Q4,Q5,Q6 |
| PG-059-F023 | Keyboard and measured layout              | T022 | S1–S3, S8 | A100, A101, A102, A103, A104, A105, A106 | Accessibility, Edge-case                          | Q1,Q5       |
| PG-059-F024 | Copy and destination actions              | T023 | S1–S3, S8 | A107, A108, A109, A110, A111             | Functional, Integration, Recovery                 | Q1,Q3,Q6    |
| PG-059-F025 | Debounce and async isolation              | T024 | S1–S3, S8 | A112, A113, A114, A115, A116, A117       | Concurrency, Recovery, Security                   | Q3,Q5       |
| PG-059-F026 | Creation confirmation handoff             | T025 | S1–S3, S8 | A118, A119                               | Integration, Functional                           | Q6          |
| PG-059-F027 | Genuine rewrite and cancellation          | T026 | S4–S7     | A120, A121, A122, A123, A124, A125       | Integration, Security, Data-integrity             | Q2,Q3,Q6    |
| PG-059-F028 | Native list snapshot                      | T027 | S4–S7     | A126, A127, A128, A129, A130             | Concurrency, Data-integrity                       | Q4,Q5       |
| PG-059-F029 | Native cancellation races                 | T028 | S4–S7     | A131, A132, A133, A134, A135             | Concurrency, Data-integrity                       | Q4,Q6       |
| PG-059-F030 | Native same-key submission                | T029 | S4–S7     | A136, A137, A138, A139, A140             | Concurrency, Data-integrity, Integration          | Q4,Q5       |
| PG-059-F031 | Accepted cancellation affordance contract | T030 | S1–S3, S8 | A141                                     | Negative, Accessibility                           | Q6          |
| PG-059-F032 | Off-page confirmation deep link contract  | T031 | S1–S3, S8 | A142                                     | Recovery, Integration                             | Q5          |
| PG-059-F033 | History stale information contract        | T032 | S1–S3, S8 | A143                                     | Security, Recovery                                | Q3,Q5       |
