# PG-059 Final Verification

28 PASS and one FAIL across 29 implementable cases. Three cases remain contract-deferred. 31 primary selections pass and one fails. 138 mandatory assertions verified and two failed. 84 required families verified and two failed across 203 verified and three failed concrete iterations. The three deferred assertions and variant families remain outside the runtime denominator.

T023 preserves clipboard feedback failure separately from the successful accepted-row navigation, disabled waiting action, workspace links and exact reference/ID clipboard values. The test verified absence of the expected feedback in a cold portal and found no mounted toast viewport. The production table calls Sileo directly; the portal mounts its lazy viewport through the shared toast wrapper. The result remains unremediated.

| Case | Scope                                     | Outcome           | Evidence                                                                      |
| ---- | ----------------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| T001 | Lifecycle labels                          | PASS              | [unit-retained-attempt-01.txt](evidence/unit-retained-attempt-01.txt)         |
| T002 | Filter parser boundaries                  | PASS              | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| T003 | Portal admission                          | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| T004 | Backend vertical admission                | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T005 | Client ownership baseline                 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T006 | All persisted statuses                    | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T007 | Filtered paging and literal search        | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T008 | Exact projection and empty owner          | PASS              | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| T009 | Owner history read immutability           | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T010 | Eligible cancellations                    | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T011 | Ineligible cancellation                   | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T012 | Payment and audit rollback                | PASS              | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| T013 | Conversation boundary                     | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| T014 | Submission boundary and replay            | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| T015 | Creation text limits                      | PASS              | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| T016 | History controls baseline                 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T017 | Status presentation                       | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T018 | Initial failure and first request empty   | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T019 | Refresh and panel state alignment         | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T020 | Deep link identity and remount            | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T021 | Cancellation interaction and recovery     | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| T022 | Keyboard and measured layout              | PASS              | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| T023 | Copy and destination actions              | FAIL              | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| T024 | Debounce and async isolation              | PASS              | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| T025 | Creation confirmation handoff             | PASS              | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| T026 | Genuine rewrite and cancellation          | PASS              | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| T027 | Native list snapshot                      | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| T028 | Native cancellation races                 | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| T029 | Native same-key submission                | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| T030 | Accepted cancellation affordance contract | CONTRACT-DEFERRED | PG-059-C001                                                                   |
| T031 | Off-page confirmation deep link contract  | CONTRACT-DEFERRED | PG-059-C002                                                                   |
| T032 | History stale information contract        | CONTRACT-DEFERRED | PG-059-C003                                                                   |

## Scored assertion register

| Assertion | Case | Role                 | Outcome  | Evidence                                                                      |
| --------- | ---- | -------------------- | -------- | ----------------------------------------------------------------------------- |
| A001      | T001 | mandatory primary    | VERIFIED | [unit-retained-attempt-01.txt](evidence/unit-retained-attempt-01.txt)         |
| A002      | T001 | mandatory primary    | VERIFIED | [unit-retained-attempt-01.txt](evidence/unit-retained-attempt-01.txt)         |
| A003      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A004      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A005      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A006      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A007      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A008      | T002 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A009      | T003 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A010      | T003 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A011      | T003 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A012      | T003 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A013      | T003 | mandatory primary    | VERIFIED | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| A014      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A015      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A016      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A017      | T004 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A018      | T004 | mandatory supporting | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A019      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A020      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A021      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A022      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A023      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A024      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A025      | T005 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A026      | T006 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A027      | T006 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A028      | T006 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A029      | T006 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A030      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A031      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A032      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A033      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A034      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A035      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A036      | T007 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A037      | T008 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A038      | T008 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A039      | T008 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A040      | T008 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A041      | T009 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A042      | T009 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A043      | T009 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A044      | T009 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A045      | T010 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A046      | T010 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A047      | T010 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A048      | T010 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A049      | T010 | mandatory supporting | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A050      | T011 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A051      | T011 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A052      | T011 | mandatory supporting | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A053      | T012 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A054      | T012 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A055      | T012 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A056      | T012 | mandatory supporting | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A057      | T012 | mandatory primary    | VERIFIED | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| A058      | T013 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A059      | T013 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A060      | T013 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A061      | T013 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A062      | T013 | mandatory primary    | VERIFIED | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| A063      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A064      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A065      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A066      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A067      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A068      | T014 | mandatory primary    | VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| A069      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A070      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A071      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A072      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A073      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A074      | T015 | mandatory primary    | VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| A075      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A076      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A077      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A078      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A079      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A080      | T016 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A081      | T017 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A082      | T017 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A083      | T018 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A084      | T018 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A085      | T019 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A086      | T019 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A087      | T019 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A088      | T019 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A089      | T019 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A090      | T020 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A091      | T020 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A092      | T020 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A093      | T020 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A094      | T020 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A095      | T021 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A096      | T021 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A097      | T021 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A098      | T021 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A099      | T021 | mandatory primary    | VERIFIED | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| A100      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A101      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A102      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A103      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A104      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A105      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A106      | T022 | mandatory primary    | VERIFIED | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| A107      | T023 | mandatory primary    | VERIFIED | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| A108      | T023 | mandatory primary    | VERIFIED | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| A109      | T023 | mandatory primary    | VERIFIED | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| A110      | T023 | mandatory primary    | FAIL     | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| A111      | T023 | mandatory primary    | FAIL     | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| A112      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A113      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A114      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A115      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A116      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A117      | T024 | mandatory primary    | VERIFIED | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| A118      | T025 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A119      | T025 | mandatory primary    | VERIFIED | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| A120      | T026 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A121      | T026 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A122      | T026 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A123      | T026 | mandatory supporting | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A124      | T026 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A125      | T026 | mandatory primary    | VERIFIED | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| A126      | T027 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A127      | T027 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A128      | T027 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A129      | T027 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A130      | T027 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A131      | T028 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A132      | T028 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A133      | T028 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A134      | T028 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A135      | T028 | mandatory supporting | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A136      | T029 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A137      | T029 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A138      | T029 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A139      | T029 | mandatory primary    | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A140      | T029 | mandatory supporting | VERIFIED | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| A141      | T030 | deferred             | DEFERRED | PG-059-C001                                                                   |
| A142      | T031 | deferred             | DEFERRED | PG-059-C002                                                                   |
| A143      | T032 | deferred             | DEFERRED | PG-059-C003                                                                   |

## Required variant and concrete iteration register

Each iteration number follows the order of named sublanes in the approved case card and concrete-iteration expansion. Sequential multi-stage assertions within one approved iteration retain one identity. Per-iteration evidence is provided by named nested output, fixed loop registration and successful selection, or captured fixture observations; evidence artifacts are shared where a runner executes several assertions.

| Variant | Case | Assertions                               | Family outcome | Concrete outcomes                                                                                                                                                                  | Evidence                                                                      |
| ------- | ---- | ---------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| V001    | T001 | A001, A002                               | VERIFIED       | V001/01 VERIFIED, V001/02 VERIFIED, V001/03 VERIFIED, V001/04 VERIFIED, V001/05 VERIFIED                                                                                           | [unit-retained-attempt-01.txt](evidence/unit-retained-attempt-01.txt)         |
| V002    | T002 | A003                                     | VERIFIED       | V002/01 VERIFIED                                                                                                                                                                   | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V003    | T002 | A004                                     | VERIFIED       | V003/01 VERIFIED, V003/02 VERIFIED                                                                                                                                                 | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V004    | T002 | A005                                     | VERIFIED       | V004/01 VERIFIED, V004/02 VERIFIED, V004/03 VERIFIED, V004/04 VERIFIED, V004/05 VERIFIED, V004/06 VERIFIED                                                                         | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V005    | T002 | A006                                     | VERIFIED       | V005/01 VERIFIED, V005/02 VERIFIED, V005/03 VERIFIED                                                                                                                               | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V006    | T002 | A007                                     | VERIFIED       | V006/01 VERIFIED, V006/02 VERIFIED, V006/03 VERIFIED, V006/04 VERIFIED, V006/05 VERIFIED, V006/06 VERIFIED, V006/07 VERIFIED, V006/08 VERIFIED, V006/09 VERIFIED, V006/10 VERIFIED | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V007    | T002 | A008                                     | VERIFIED       | V007/01 VERIFIED, V007/02 VERIFIED, V007/03 VERIFIED, V007/04 VERIFIED                                                                                                             | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V008    | T003 | A009, A010                               | VERIFIED       | V008/01 VERIFIED, V008/02 VERIFIED, V008/03 VERIFIED                                                                                                                               | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V009    | T003 | A011                                     | VERIFIED       | V009/01 VERIFIED                                                                                                                                                                   | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V010    | T003 | A012                                     | VERIFIED       | V010/01 VERIFIED                                                                                                                                                                   | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V011    | T003 | A009, A010, A013                         | VERIFIED       | V011/01 VERIFIED, V011/02 VERIFIED                                                                                                                                                 | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| V012    | T004 | A014, A017, A018                         | VERIFIED       | V012/01 VERIFIED, V012/02 VERIFIED, V012/03 VERIFIED, V012/04 VERIFIED, V012/05 VERIFIED, V012/06 VERIFIED, V012/07 VERIFIED, V012/08 VERIFIED, V012/09 VERIFIED, V012/10 VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V013    | T004 | A015, A017, A018                         | VERIFIED       | V013/01 VERIFIED, V013/02 VERIFIED, V013/03 VERIFIED, V013/04 VERIFIED                                                                                                             | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V014    | T004 | A016, A017, A018                         | VERIFIED       | V014/01 VERIFIED, V014/02 VERIFIED, V014/03 VERIFIED, V014/04 VERIFIED, V014/05 VERIFIED, V014/06 VERIFIED, V014/07 VERIFIED, V014/08 VERIFIED, V014/09 VERIFIED, V014/10 VERIFIED | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V015    | T005 | A019, A020, A021, A022, A023, A024, A025 | VERIFIED       | V015/01 VERIFIED, V015/02 VERIFIED                                                                                                                                                 | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V016    | T006 | A026, A027, A028, A029                   | VERIFIED       | V016/01 VERIFIED, V016/02 VERIFIED, V016/03 VERIFIED, V016/04 VERIFIED, V016/05 VERIFIED, V016/06 VERIFIED, V016/07 VERIFIED, V016/08 VERIFIED                                     | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V017    | T007 | A030, A032                               | VERIFIED       | V017/01 VERIFIED, V017/02 VERIFIED                                                                                                                                                 | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V018    | T007 | A031, A032                               | VERIFIED       | V018/01 VERIFIED, V018/02 VERIFIED                                                                                                                                                 | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V019    | T007 | A032, A033                               | VERIFIED       | V019/01 VERIFIED, V019/02 VERIFIED, V019/03 VERIFIED                                                                                                                               | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V020    | T007 | A032, A034                               | VERIFIED       | V020/01 VERIFIED, V020/02 VERIFIED, V020/03 VERIFIED, V020/04 VERIFIED, V020/05 VERIFIED                                                                                           | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V021    | T007 | A032, A035                               | VERIFIED       | V021/01 VERIFIED, V021/02 VERIFIED                                                                                                                                                 | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V022    | T007 | A036                                     | VERIFIED       | V022/01 VERIFIED                                                                                                                                                                   | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V023    | T008 | A037, A038, A039                         | VERIFIED       | V023/01 VERIFIED                                                                                                                                                                   | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| V024    | T008 | A037, A040                               | VERIFIED       | V024/01 VERIFIED                                                                                                                                                                   | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| V025    | T009 | A041, A042                               | VERIFIED       | V025/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V026    | T009 | A041, A043                               | VERIFIED       | V026/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V027    | T009 | A041, A044                               | VERIFIED       | V027/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V028    | T010 | A045, A046, A047, A049                   | VERIFIED       | V028/01 VERIFIED, V028/02 VERIFIED, V028/03 VERIFIED, V028/04 VERIFIED                                                                                                             | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V029    | T010 | A048, A049                               | VERIFIED       | V029/01 VERIFIED                                                                                                                                                                   | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V030    | T011 | A050, A051, A052                         | VERIFIED       | V030/01 VERIFIED, V030/02 VERIFIED, V030/03 VERIFIED, V030/04 VERIFIED, V030/05 VERIFIED, V030/06 VERIFIED, V030/07 VERIFIED                                                       | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V031    | T012 | A053, A055, A056                         | VERIFIED       | V031/01 VERIFIED, V031/02 VERIFIED, V031/03 VERIFIED, V031/04 VERIFIED                                                                                                             | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| V032    | T012 | A054, A055, A056                         | VERIFIED       | V032/01 VERIFIED                                                                                                                                                                   | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| V033    | T012 | A057                                     | VERIFIED       | V033/01 VERIFIED                                                                                                                                                                   | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| V034    | T013 | A058                                     | VERIFIED       | V034/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V035    | T013 | A059                                     | VERIFIED       | V035/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V036    | T013 | A060, A062                               | VERIFIED       | V036/01 VERIFIED, V036/02 VERIFIED                                                                                                                                                 | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V037    | T013 | A061, A062                               | VERIFIED       | V037/01 VERIFIED                                                                                                                                                                   | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| V038    | T014 | A063, A066, A067                         | VERIFIED       | V038/01 VERIFIED                                                                                                                                                                   | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V039    | T014 | A064, A067                               | VERIFIED       | V039/01 VERIFIED                                                                                                                                                                   | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V040    | T014 | A065, A067                               | VERIFIED       | V040/01 VERIFIED, V040/02 VERIFIED                                                                                                                                                 | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V041    | T014 | A066, A067                               | VERIFIED       | V041/01 VERIFIED                                                                                                                                                                   | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V042    | T014 | A068                                     | VERIFIED       | V042/01 VERIFIED, V042/02 VERIFIED, V042/03 VERIFIED, V042/04 VERIFIED, V042/05 VERIFIED, V042/06 VERIFIED, V042/07 VERIFIED, V042/08 VERIFIED                                     | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| V043    | T015 | A069                                     | VERIFIED       | V043/01 VERIFIED                                                                                                                                                                   | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V044    | T015 | A070                                     | VERIFIED       | V044/01 VERIFIED, V044/02 VERIFIED                                                                                                                                                 | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V045    | T015 | A071                                     | VERIFIED       | V045/01 VERIFIED, V045/02 VERIFIED, V045/03 VERIFIED, V045/04 VERIFIED, V045/05 VERIFIED, V045/06 VERIFIED                                                                         | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V046    | T015 | A072                                     | VERIFIED       | V046/01 VERIFIED, V046/02 VERIFIED, V046/03 VERIFIED                                                                                                                               | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V047    | T015 | A073                                     | VERIFIED       | V047/01 VERIFIED, V047/02 VERIFIED, V047/03 VERIFIED, V047/04 VERIFIED, V047/05 VERIFIED, V047/06 VERIFIED, V047/07 VERIFIED, V047/08 VERIFIED                                     | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V048    | T015 | A074                                     | VERIFIED       | V048/01 VERIFIED                                                                                                                                                                   | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| V049    | T016 | A075, A076, A077, A078, A079, A080       | VERIFIED       | V049/01 VERIFIED, V049/02 VERIFIED                                                                                                                                                 | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V050    | T017 | A081, A082                               | VERIFIED       | V050/01 VERIFIED, V050/02 VERIFIED, V050/03 VERIFIED, V050/04 VERIFIED, V050/05 VERIFIED                                                                                           | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V051    | T018 | A083, A084                               | VERIFIED       | V051/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V052    | T019 | A085, A089                               | VERIFIED       | V052/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V053    | T019 | A086                                     | VERIFIED       | V053/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V054    | T019 | A087                                     | VERIFIED       | V054/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V055    | T019 | A088                                     | VERIFIED       | V055/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V056    | T020 | A090, A094                               | VERIFIED       | V056/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V057    | T020 | A091                                     | VERIFIED       | V057/01 VERIFIED, V057/02 VERIFIED                                                                                                                                                 | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V058    | T020 | A092                                     | VERIFIED       | V058/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V059    | T020 | A093                                     | VERIFIED       | V059/01 VERIFIED, V059/02 VERIFIED                                                                                                                                                 | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V060    | T021 | A097, A098                               | VERIFIED       | V060/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V061    | T021 | A095                                     | VERIFIED       | V061/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V062    | T021 | A096, A097, A098                         | VERIFIED       | V062/01 VERIFIED                                                                                                                                                                   | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V063    | T021 | A099                                     | VERIFIED       | V063/01 VERIFIED, V063/02 VERIFIED                                                                                                                                                 | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| V064    | T022 | A100, A101, A102, A103                   | VERIFIED       | V064/01 VERIFIED, V064/02 VERIFIED, V064/03 VERIFIED, V064/04 VERIFIED, V064/05 VERIFIED, V064/06 VERIFIED, V064/07 VERIFIED                                                       | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| V065    | T022 | A103, A104, A105, A106                   | VERIFIED       | V065/01 VERIFIED, V065/02 VERIFIED                                                                                                                                                 | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| V066    | T023 | A107, A108                               | VERIFIED       | V066/01 VERIFIED, V066/02 VERIFIED                                                                                                                                                 | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| V067    | T023 | A109                                     | VERIFIED       | V067/01 VERIFIED, V067/02 VERIFIED                                                                                                                                                 | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| V068    | T023 | A110                                     | FAIL           | V068/01 FAIL, V068/02 FAIL                                                                                                                                                         | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| V069    | T023 | A111                                     | FAIL           | V069/01 FAIL                                                                                                                                                                       | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| V070    | T024 | A112, A113                               | VERIFIED       | V070/01 VERIFIED                                                                                                                                                                   | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| V071    | T024 | A114                                     | VERIFIED       | V071/01 VERIFIED                                                                                                                                                                   | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| V072    | T024 | A115, A116                               | VERIFIED       | V072/01 VERIFIED                                                                                                                                                                   | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| V073    | T024 | A117                                     | VERIFIED       | V073/01 VERIFIED                                                                                                                                                                   | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| V074    | T025 | A118, A119                               | VERIFIED       | V074/01 VERIFIED                                                                                                                                                                   | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| V075    | T026 | A120, A121, A122, A123                   | VERIFIED       | V075/01 VERIFIED                                                                                                                                                                   | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| V076    | T026 | A120, A124                               | VERIFIED       | V076/01 VERIFIED, V076/02 VERIFIED                                                                                                                                                 | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| V077    | T026 | A125                                     | VERIFIED       | V077/01 VERIFIED                                                                                                                                                                   | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| V078    | T027 | A126, A127, A128, A130                   | VERIFIED       | V078/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V079    | T027 | A126, A127, A129, A130                   | VERIFIED       | V079/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V080    | T028 | A131, A132, A135                         | VERIFIED       | V080/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V081    | T028 | A131, A133, A135                         | VERIFIED       | V081/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V082    | T028 | A131, A134, A135                         | VERIFIED       | V082/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V083    | T028 | A131, A133, A135                         | VERIFIED       | V083/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V084    | T029 | A136, A137, A140                         | VERIFIED       | V084/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V085    | T029 | A136, A138, A140                         | VERIFIED       | V085/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V086    | T029 | A136, A139, A140                         | VERIFIED       | V086/01 VERIFIED                                                                                                                                                                   | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| V087    | T030 | A141                                     | DEFERRED       | Policy decision pending                                                                                                                                                            | PG-059-C001                                                                   |
| V088    | T031 | A142                                     | DEFERRED       | Policy decision pending                                                                                                                                                            | PG-059-C002                                                                   |
| V089    | T032 | A143                                     | DEFERRED       | Policy decision pending                                                                                                                                                            | PG-059-C003                                                                   |

## Comprehensive coverage

| Category       | Case | Assertions and variant references                                            | Outcome           |
| -------------- | ---- | ---------------------------------------------------------------------------- | ----------------- |
| Functional     | T001 | A001, A002; V001                                                             | PASS              |
| Integration    | T001 | A001, A002; V001                                                             | PASS              |
| Negative       | T002 | A003, A004, A005, A006, A007, A008; V002, V003, V004, V005, V006, V007       | PASS              |
| Edge-case      | T002 | A003, A004, A005, A006, A007, A008; V002, V003, V004, V005, V006, V007       | PASS              |
| Security       | T003 | A009, A010, A011, A012, A013; V008, V009, V010, V011                         | PASS              |
| Integration    | T003 | A009, A010, A011, A012, A013; V008, V009, V010, V011                         | PASS              |
| Security       | T004 | A014, A015, A016, A017, A018; V012, V013, V014                               | PASS              |
| Negative       | T004 | A014, A015, A016, A017, A018; V012, V013, V014                               | PASS              |
| Data-integrity | T004 | A014, A015, A016, A017, A018; V012, V013, V014                               | PASS              |
| Security       | T005 | A019, A020, A021, A022, A023, A024, A025; V015                               | PASS              |
| Functional     | T005 | A019, A020, A021, A022, A023, A024, A025; V015                               | PASS              |
| Functional     | T006 | A026, A027, A028, A029; V016                                                 | PASS              |
| Data-integrity | T006 | A026, A027, A028, A029; V016                                                 | PASS              |
| Functional     | T007 | A030, A031, A032, A033, A034, A035, A036; V017, V018, V019, V020, V021, V022 | PASS              |
| Edge-case      | T007 | A030, A031, A032, A033, A034, A035, A036; V017, V018, V019, V020, V021, V022 | PASS              |
| Data-integrity | T007 | A030, A031, A032, A033, A034, A035, A036; V017, V018, V019, V020, V021, V022 | PASS              |
| Abuse-case     | T007 | A030, A031, A032, A033, A034, A035, A036; V017, V018, V019, V020, V021, V022 | PASS              |
| Security       | T008 | A037, A038, A039, A040; V023, V024                                           | PASS              |
| Edge-case      | T008 | A037, A038, A039, A040; V023, V024                                           | PASS              |
| Data-integrity | T009 | A041, A042, A043, A044; V025, V026, V027                                     | PASS              |
| Abuse-case     | T009 | A041, A042, A043, A044; V025, V026, V027                                     | PASS              |
| Functional     | T010 | A045, A046, A047, A048, A049; V028, V029                                     | PASS              |
| Data-integrity | T010 | A045, A046, A047, A048, A049; V028, V029                                     | PASS              |
| Abuse-case     | T010 | A045, A046, A047, A048, A049; V028, V029                                     | PASS              |
| Negative       | T011 | A050, A051, A052; V030                                                       | PASS              |
| Security       | T011 | A050, A051, A052; V030                                                       | PASS              |
| Data-integrity | T011 | A050, A051, A052; V030                                                       | PASS              |
| Recovery       | T012 | A053, A054, A055, A056, A057; V031, V032, V033                               | PASS              |
| Concurrency    | T012 | A053, A054, A055, A056, A057; V031, V032, V033                               | PASS              |
| Data-integrity | T012 | A053, A054, A055, A056, A057; V031, V032, V033                               | PASS              |
| Security       | T013 | A058, A059, A060, A061, A062; V034, V035, V036, V037                         | PASS              |
| Integration    | T013 | A058, A059, A060, A061, A062; V034, V035, V036, V037                         | PASS              |
| Integration    | T014 | A063, A064, A065, A066, A067, A068; V038, V039, V040, V041, V042             | PASS              |
| Data-integrity | T014 | A063, A064, A065, A066, A067, A068; V038, V039, V040, V041, V042             | PASS              |
| Negative       | T014 | A063, A064, A065, A066, A067, A068; V038, V039, V040, V041, V042             | PASS              |
| Edge-case      | T015 | A069, A070, A071, A072, A073, A074; V043, V044, V045, V046, V047, V048       | PASS              |
| Negative       | T015 | A069, A070, A071, A072, A073, A074; V043, V044, V045, V046, V047, V048       | PASS              |
| Functional     | T016 | A075, A076, A077, A078, A079, A080; V049                                     | PASS              |
| Accessibility  | T016 | A075, A076, A077, A078, A079, A080; V049                                     | PASS              |
| Functional     | T017 | A081, A082; V050                                                             | PASS              |
| Edge-case      | T017 | A081, A082; V050                                                             | PASS              |
| Recovery       | T018 | A083, A084; V051                                                             | PASS              |
| Negative       | T018 | A083, A084; V051                                                             | PASS              |
| Recovery       | T019 | A085, A086, A087, A088, A089; V052, V053, V054, V055                         | PASS              |
| Data-integrity | T019 | A085, A086, A087, A088, A089; V052, V053, V054, V055                         | PASS              |
| Security       | T020 | A090, A091, A092, A093, A094; V056, V057, V058, V059                         | PASS              |
| Integration    | T020 | A090, A091, A092, A093, A094; V056, V057, V058, V059                         | PASS              |
| Recovery       | T021 | A095, A096, A097, A098, A099; V060, V061, V062, V063                         | PASS              |
| Accessibility  | T021 | A095, A096, A097, A098, A099; V060, V061, V062, V063                         | PASS              |
| Negative       | T021 | A095, A096, A097, A098, A099; V060, V061, V062, V063                         | PASS              |
| Accessibility  | T022 | A100, A101, A102, A103, A104, A105, A106; V064, V065                         | PASS              |
| Edge-case      | T022 | A100, A101, A102, A103, A104, A105, A106; V064, V065                         | PASS              |
| Functional     | T023 | A107, A108, A109, A110, A111; V066, V067, V068, V069                         | FAIL              |
| Integration    | T023 | A107, A108, A109, A110, A111; V066, V067, V068, V069                         | FAIL              |
| Recovery       | T023 | A107, A108, A109, A110, A111; V066, V067, V068, V069                         | FAIL              |
| Concurrency    | T024 | A112, A113, A114, A115, A116, A117; V070, V071, V072, V073                   | PASS              |
| Recovery       | T024 | A112, A113, A114, A115, A116, A117; V070, V071, V072, V073                   | PASS              |
| Security       | T024 | A112, A113, A114, A115, A116, A117; V070, V071, V072, V073                   | PASS              |
| Integration    | T025 | A118, A119; V074                                                             | PASS              |
| Functional     | T025 | A118, A119; V074                                                             | PASS              |
| Integration    | T026 | A120, A121, A122, A123, A124, A125; V075, V076, V077                         | PASS              |
| Security       | T026 | A120, A121, A122, A123, A124, A125; V075, V076, V077                         | PASS              |
| Data-integrity | T026 | A120, A121, A122, A123, A124, A125; V075, V076, V077                         | PASS              |
| Concurrency    | T027 | A126, A127, A128, A129, A130; V078, V079                                     | PASS              |
| Data-integrity | T027 | A126, A127, A128, A129, A130; V078, V079                                     | PASS              |
| Concurrency    | T028 | A131, A132, A133, A134, A135; V080, V081, V082, V083                         | PASS              |
| Data-integrity | T028 | A131, A132, A133, A134, A135; V080, V081, V082, V083                         | PASS              |
| Concurrency    | T029 | A136, A137, A138, A139, A140; V084, V085, V086                               | PASS              |
| Data-integrity | T029 | A136, A137, A138, A139, A140; V084, V085, V086                               | PASS              |
| Integration    | T029 | A136, A137, A138, A139, A140; V084, V085, V086                               | PASS              |
| Negative       | T030 | A141; V087                                                                   | CONTRACT-DEFERRED |
| Accessibility  | T030 | A141; V087                                                                   | CONTRACT-DEFERRED |
| Recovery       | T031 | A142; V088                                                                   | CONTRACT-DEFERRED |
| Integration    | T031 | A142; V088                                                                   | CONTRACT-DEFERRED |
| Security       | T032 | A143; V089                                                                   | CONTRACT-DEFERRED |
| Recovery       | T032 | A143; V089                                                                   | CONTRACT-DEFERRED |

## Edge-case reconciliation

| Edge | Case | Outcome           | Evidence                                                                      |
| ---- | ---- | ----------------- | ----------------------------------------------------------------------------- |
| E001 | T001 | PASS              | [unit-retained-attempt-01.txt](evidence/unit-retained-attempt-01.txt)         |
| E002 | T002 | PASS              | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| E003 | T003 | PASS              | [mock-attempt-04.txt](evidence/mock-attempt-04.txt)                           |
| E004 | T004 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E005 | T005 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E006 | T006 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E007 | T007 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E008 | T008 | PASS              | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| E009 | T009 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E010 | T010 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E011 | T011 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E012 | T012 | PASS              | [api-targeted-attempt-02.txt](evidence/api-targeted-attempt-02.txt)           |
| E013 | T013 | PASS              | [api-attempt-01.txt](evidence/api-attempt-01.txt)                             |
| E014 | T014 | PASS              | [api-retained-attempt-02.txt](evidence/api-retained-attempt-02.txt)           |
| E015 | T015 | PASS              | [unit-attempt-01.txt](evidence/unit-attempt-01.txt)                           |
| E016 | T016 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E017 | T017 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E018 | T018 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E019 | T019 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E020 | T020 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E021 | T021 | PASS              | [mock-attempt-02.txt](evidence/mock-attempt-02.txt)                           |
| E022 | T022 | PASS              | [mock-attempt-06.txt](evidence/mock-attempt-06.txt)                           |
| E023 | T023 | FAIL              | [mock-attempt-05.txt](evidence/mock-attempt-05.txt)                           |
| E024 | T024 | PASS              | [transport-attempt-04.txt](evidence/transport-attempt-04.txt)                 |
| E025 | T025 | PASS              | [mock-attempt-03.txt](evidence/mock-attempt-03.txt)                           |
| E026 | T026 | PASS              | [rewrite-receipts-attempt-03.json](evidence/rewrite-receipts-attempt-03.json) |
| E027 | T027 | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| E028 | T028 | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| E029 | T029 | PASS              | [native-attempt-02.txt](evidence/native-attempt-02.txt)                       |
| E030 | T030 | CONTRACT-DEFERRED | PG-059-C001                                                                   |
| E031 | T031 | CONTRACT-DEFERRED | PG-059-C002                                                                   |
| E032 | T032 | CONTRACT-DEFERRED | PG-059-C003                                                                   |

PG-059-F001 is the approved unscored trace alias. The final report retains original parent and sibling failures, separate from the corrected retained parent result. PG-028 remains OPEN. PG-060 and Phase 3 have not started.
