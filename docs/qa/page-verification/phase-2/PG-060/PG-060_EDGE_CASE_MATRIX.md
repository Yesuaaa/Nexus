# PG-060 Edge Cases and Comprehensive Coverage

Source anchors are relative to the repository root. Client and management page files live in `apps/web/src/features/services/pages/`. Public pages live in `apps/web/src/features/public-services/pages/`. The independently mounted APIs are in `apps/api/src/app.ts:97–110`, with business code in `apps/api/src/features/`. All runtime commands in this package are PLANNED — NOT EXECUTED.

173 case-category mappings across the ten required categories, including deferred coverage. 163 edge/variant rows. Eligibility is jointly governed by role, current service state, relationships and operation; error precedence is only asserted where established.

| Coverage | Category       | Case | Predicates                                                                                        | Layer    |
| -------- | -------------- | ---- | ------------------------------------------------------------------------------------------------- | -------- |
| CV001    | Functional     | T001 | A001, A002, A003                                                                                  | Unit     |
| CV002    | Negative       | T001 | A001, A002, A003                                                                                  | Unit     |
| CV003    | Edge-case      | T001 | A001, A002, A003                                                                                  | Unit     |
| CV004    | Data-integrity | T001 | A001, A002, A003                                                                                  | Unit     |
| CV005    | Functional     | T002 | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03                   | Unit     |
| CV006    | Negative       | T002 | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03                   | Unit     |
| CV007    | Edge-case      | T002 | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03                   | Unit     |
| CV008    | Data-integrity | T002 | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03                   | Unit     |
| CV009    | Functional     | T003 | A007.01, A007.02, A008.01, A008.02, A008.03                                                       | Unit     |
| CV010    | Negative       | T003 | A007.01, A007.02, A008.01, A008.02, A008.03                                                       | Unit     |
| CV011    | Edge-case      | T003 | A007.01, A007.02, A008.01, A008.02, A008.03                                                       | Unit     |
| CV012    | Data-integrity | T003 | A007.01, A007.02, A008.01, A008.02, A008.03                                                       | Unit     |
| CV013    | Functional     | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV014    | Negative       | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV015    | Edge-case      | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV016    | Security       | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV017    | Abuse-case     | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV018    | Data-integrity | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV019    | Integration    | T004 | A009, A010, A011, A012.01, A012.02, A127                                                          | API      |
| CV020    | Functional     | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV021    | Negative       | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV022    | Edge-case      | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV023    | Security       | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV024    | Abuse-case     | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV025    | Data-integrity | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV026    | Integration    | T005 | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | API      |
| CV027    | Functional     | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV028    | Negative       | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV029    | Edge-case      | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV030    | Security       | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV031    | Abuse-case     | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV032    | Data-integrity | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV033    | Integration    | T006 | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | API      |
| CV034    | Functional     | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV035    | Negative       | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV036    | Edge-case      | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV037    | Security       | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV038    | Abuse-case     | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV039    | Data-integrity | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV040    | Integration    | T007 | A023.01, A023.02, A024, A025, A026                                                                | API      |
| CV041    | Functional     | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV042    | Negative       | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV043    | Edge-case      | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV044    | Security       | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV045    | Abuse-case     | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV046    | Data-integrity | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV047    | Integration    | T008 | A027, A028, A029, A030, A031, A111, A131                                                          | API      |
| CV048    | Functional     | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV049    | Negative       | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV050    | Edge-case      | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV051    | Security       | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV052    | Abuse-case     | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV053    | Data-integrity | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV054    | Integration    | T009 | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | API      |
| CV055    | Functional     | T010 | A037, A038                                                                                        | API      |
| CV056    | Negative       | T010 | A037, A038                                                                                        | API      |
| CV057    | Edge-case      | T010 | A037, A038                                                                                        | API      |
| CV058    | Security       | T010 | A037, A038                                                                                        | API      |
| CV059    | Abuse-case     | T010 | A037, A038                                                                                        | API      |
| CV060    | Data-integrity | T010 | A037, A038                                                                                        | API      |
| CV061    | Integration    | T010 | A037, A038                                                                                        | API      |
| CV062    | Functional     | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV063    | Negative       | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV064    | Edge-case      | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV065    | Security       | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV066    | Abuse-case     | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV067    | Data-integrity | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV068    | Integration    | T011 | A039, A040, A041, A042.01, A042.02                                                                | API      |
| CV069    | Functional     | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV070    | Negative       | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV071    | Edge-case      | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV072    | Security       | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV073    | Abuse-case     | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV074    | Data-integrity | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV075    | Integration    | T012 | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | API      |
| CV076    | Functional     | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV077    | Negative       | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV078    | Edge-case      | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV079    | Security       | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV080    | Abuse-case     | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV081    | Data-integrity | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV082    | Integration    | T013 | A048, A049, A050, A051, A052, A128                                                                | API      |
| CV083    | Functional     | T014 | A053, A054, A055                                                                                  | API      |
| CV084    | Negative       | T014 | A053, A054, A055                                                                                  | API      |
| CV085    | Edge-case      | T014 | A053, A054, A055                                                                                  | API      |
| CV086    | Security       | T014 | A053, A054, A055                                                                                  | API      |
| CV087    | Abuse-case     | T014 | A053, A054, A055                                                                                  | API      |
| CV088    | Data-integrity | T014 | A053, A054, A055                                                                                  | API      |
| CV089    | Integration    | T014 | A053, A054, A055                                                                                  | API      |
| CV090    | Functional     | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV091    | Negative       | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV092    | Edge-case      | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV093    | Security       | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV094    | Abuse-case     | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV095    | Data-integrity | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV096    | Integration    | T015 | A056, A057, A058, A112, A113, A114                                                                | API      |
| CV097    | Functional     | T016 | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | Browser  |
| CV098    | Negative       | T016 | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | Browser  |
| CV099    | Edge-case      | T016 | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | Browser  |
| CV100    | Recovery       | T016 | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | Browser  |
| CV101    | Accessibility  | T016 | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | Browser  |
| CV102    | Functional     | T017 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | Browser  |
| CV103    | Negative       | T017 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | Browser  |
| CV104    | Edge-case      | T017 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | Browser  |
| CV105    | Recovery       | T017 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | Browser  |
| CV106    | Accessibility  | T017 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | Browser  |
| CV107    | Functional     | T018 | A062, A063, A064, A065, A066                                                                      | Browser  |
| CV108    | Negative       | T018 | A062, A063, A064, A065, A066                                                                      | Browser  |
| CV109    | Edge-case      | T018 | A062, A063, A064, A065, A066                                                                      | Browser  |
| CV110    | Recovery       | T018 | A062, A063, A064, A065, A066                                                                      | Browser  |
| CV111    | Accessibility  | T018 | A062, A063, A064, A065, A066                                                                      | Browser  |
| CV112    | Functional     | T019 | A067, A068, A069, A070, A071                                                                      | Browser  |
| CV113    | Negative       | T019 | A067, A068, A069, A070, A071                                                                      | Browser  |
| CV114    | Edge-case      | T019 | A067, A068, A069, A070, A071                                                                      | Browser  |
| CV115    | Recovery       | T019 | A067, A068, A069, A070, A071                                                                      | Browser  |
| CV116    | Accessibility  | T019 | A067, A068, A069, A070, A071                                                                      | Browser  |
| CV117    | Functional     | T020 | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | Browser  |
| CV118    | Negative       | T020 | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | Browser  |
| CV119    | Edge-case      | T020 | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | Browser  |
| CV120    | Recovery       | T020 | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | Browser  |
| CV121    | Accessibility  | T020 | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | Browser  |
| CV122    | Functional     | T021 | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | Browser  |
| CV123    | Negative       | T021 | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | Browser  |
| CV124    | Edge-case      | T021 | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | Browser  |
| CV125    | Recovery       | T021 | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | Browser  |
| CV126    | Accessibility  | T021 | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | Browser  |
| CV127    | Functional     | T022 | A079, A081.01, A081.02, A121, A122, A132                                                          | Browser  |
| CV128    | Negative       | T022 | A079, A081.01, A081.02, A121, A122, A132                                                          | Browser  |
| CV129    | Edge-case      | T022 | A079, A081.01, A081.02, A121, A122, A132                                                          | Browser  |
| CV130    | Recovery       | T022 | A079, A081.01, A081.02, A121, A122, A132                                                          | Browser  |
| CV131    | Accessibility  | T022 | A079, A081.01, A081.02, A121, A122, A132                                                          | Browser  |
| CV132    | Functional     | T023 | A082.01, A082.02                                                                                  | Browser  |
| CV133    | Negative       | T023 | A082.01, A082.02                                                                                  | Browser  |
| CV134    | Edge-case      | T023 | A082.01, A082.02                                                                                  | Browser  |
| CV135    | Recovery       | T023 | A082.01, A082.02                                                                                  | Browser  |
| CV136    | Accessibility  | T023 | A082.01, A082.02                                                                                  | Browser  |
| CV137    | Functional     | T024 | A083.01, A083.02                                                                                  | Browser  |
| CV138    | Negative       | T024 | A083.01, A083.02                                                                                  | Browser  |
| CV139    | Edge-case      | T024 | A083.01, A083.02                                                                                  | Browser  |
| CV140    | Recovery       | T024 | A083.01, A083.02                                                                                  | Browser  |
| CV141    | Accessibility  | T024 | A083.01, A083.02                                                                                  | Browser  |
| CV142    | Functional     | T025 | A084, A085, A086, A087, A088                                                                      | Browser  |
| CV143    | Negative       | T025 | A084, A085, A086, A087, A088                                                                      | Browser  |
| CV144    | Edge-case      | T025 | A084, A085, A086, A087, A088                                                                      | Browser  |
| CV145    | Recovery       | T025 | A084, A085, A086, A087, A088                                                                      | Browser  |
| CV146    | Accessibility  | T025 | A084, A085, A086, A087, A088                                                                      | Browser  |
| CV147    | Functional     | T026 | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | Browser  |
| CV148    | Negative       | T026 | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | Browser  |
| CV149    | Edge-case      | T026 | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | Browser  |
| CV150    | Recovery       | T026 | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | Browser  |
| CV151    | Accessibility  | T026 | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | Browser  |
| CV152    | Functional     | T027 | A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123                | Rewrite  |
| CV153    | Security       | T027 | A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123                | Rewrite  |
| CV154    | Data-integrity | T027 | A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123                | Rewrite  |
| CV155    | Integration    | T027 | A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123                | Rewrite  |
| CV156    | Functional     | T028 | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | Native   |
| CV157    | Data-integrity | T028 | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | Native   |
| CV158    | Concurrency    | T028 | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | Native   |
| CV159    | Recovery       | T028 | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | Native   |
| CV160    | Integration    | T028 | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | Native   |
| CV161    | Functional     | T029 | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | Native   |
| CV162    | Data-integrity | T029 | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | Native   |
| CV163    | Concurrency    | T029 | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | Native   |
| CV164    | Recovery       | T029 | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | Native   |
| CV165    | Integration    | T029 | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | Native   |
| CV166    | Functional     | T030 | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | Native   |
| CV167    | Data-integrity | T030 | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | Native   |
| CV168    | Concurrency    | T030 | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | Native   |
| CV169    | Recovery       | T030 | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | Native   |
| CV170    | Integration    | T030 | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | Native   |
| CV171    | Edge-case      | T031 | A106                                                                                              | Deferred |
| CV172    | Edge-case      | T032 | A107                                                                                              | Deferred |
| CV173    | Edge-case      | T033 | A108                                                                                              | Deferred |

## Edge and variant rows

| Edge   | Variant | Case | Target lane                        | Assertions                                                                                  |
| ------ | ------- | ---- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
| E001   | V001    | T001 | 1                                  | A001, A003                                                                                  |
| E002   | V002    | T001 | 80                                 | A001, A003                                                                                  |
| E003   | V003    | T001 | 81                                 | A002                                                                                        |
| E004   | V004    | T001 | empty                              | A002                                                                                        |
| E005   | V005    | T001 | array                              | A002                                                                                        |
| E006   | V006    | T001 | slash                              | A002                                                                                        |
| E007   | V007    | T001 | percent                            | A002                                                                                        |
| E008   | V008    | T002 | valid                              | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03             |
| E009   | V009    | T002 | missing                            | A004.01                                                                                     |
| E010   | V010    | T002 | false                              | A004.02                                                                                     |
| E011   | V011    | T002 | string                             | A004.03                                                                                     |
| E012   | V012    | T002 | stale                              | A004.04                                                                                     |
| E013   | V013    | T002 | bot                                | A005.02                                                                                     |
| E014   | V014    | T002 | no acknowledgement                 | A005.01                                                                                     |
| E015   | V015    | T003 | fixed                              | A007.01                                                                                     |
| E016   | V016    | T003 | recurring                          | A007.02                                                                                     |
| E017   | V017    | T003 | private                            | A008.01                                                                                     |
| E018   | V018    | T003 | quote                              | A008.02                                                                                     |
| E019   | V019    | T003 | missing                            | A008.03                                                                                     |
| E020   | V020    | T004 | 1                                  | A009, A011                                                                                  |
| E021   | V021    | T004 | 2                                  | A010, A011                                                                                  |
| E022   | V022    | T004 | 3                                  | A012.01, A012.02                                                                            |
| E023   | V023    | T004 | name                               | A127                                                                                        |
| E024   | V024    | T004 | description                        | A127                                                                                        |
| E025   | V025    | T004 | no match                           | A127                                                                                        |
| E026   | V026    | T004 | category                           | A127                                                                                        |
| E027   | V027    | T005 | ID                                 | A013, A018.01, A018.02                                                                      |
| E028   | V028    | T005 | slug                               | A013, A018.01, A018.02                                                                      |
| E029   | V029    | T005 | inactive                           | A014                                                                                        |
| E030   | V030    | T005 | unknown                            | A014                                                                                        |
| E031   | V031    | T005 | private                            | A015                                                                                        |
| E032   | V032    | T005 | public                             | A015                                                                                        |
| E033   | V033    | T005 | 31 packages                        | A016, A017.01, A109                                                                         |
| E034   | V034    | T005 | 31 benefits                        | A017.02, A110                                                                               |
| E035   | V035    | T006 | 1                                  | A019.01, A022                                                                               |
| E036   | V036    | T006 | 99999                              | A019.02, A022                                                                               |
| E037   | V037    | T006 | 0                                  | A019.03, A022                                                                               |
| E038   | V038    | T006 | 100000                             | A019.04, A022                                                                               |
| E039   | V039    | T006 | 120                                | A020.01, A022                                                                               |
| E040   | V040    | T006 | 121                                | A020.02, A022                                                                               |
| E041   | V041    | T006 | array                              | A022, A130                                                                                  |
| E042   | V042    | T006 | unknown category                   | A021, A022                                                                                  |
| E043   | V043    | T007 | USER                               | A023.01, A023.02                                                                            |
| E044   | V044    | T007 | STAFF                              | A025, A026                                                                                  |
| E045   | V045    | T007 | ADMIN                              | A025, A026                                                                                  |
| E046   | V046    | T007 | SUPERADMIN                         | A025, A026                                                                                  |
| E047   | V047    | T007 | anonymous                          | A024, A026                                                                                  |
| E048   | V048    | T007 | expired                            | A024, A026                                                                                  |
| E049   | V049    | T007 | disabled                           | A024, A026                                                                                  |
| E050   | V050    | T008 | active with head                   | A027, A028, A031, A131                                                                      |
| E051   | V051    | T008 | active without head                | A027, A028                                                                                  |
| E052   | V052    | T008 | inactive                           | A029                                                                                        |
| E053   | V053    | T008 | foreign specialist                 | A030                                                                                        |
| E054   | V054    | T008 | disabled head                      | A028, A111                                                                                  |
| E055   | V055    | T009 | public package                     | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A036.01, A036.02, A036.03, A136 |
| E056   | V056    | T009 | private package                    | A032.01, A032.02, A032.03, A033, A035, A036.01, A036.02, A036.03, A136                      |
| E057   | V057    | T009 | standard service                   | A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136                            |
| E058   | V058    | T009 | specialist                         | A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136                            |
| E059   | V059    | T009 | automatic assignment               | A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136                            |
| E060   | V060    | T010 | foreign package                    | A037, A038                                                                                  |
| E061   | V061    | T010 | inactive package                   | A037, A038                                                                                  |
| E062   | V062    | T010 | foreign specialist                 | A037, A038                                                                                  |
| E063   | V063    | T010 | inactive service                   | A037, A038                                                                                  |
| E064   | V064    | T010 | no head                            | A037, A038                                                                                  |
| E065   | V065    | T010 | invalid fields                     | A037, A038                                                                                  |
| E066   | V066    | T011 | equal                              | A039                                                                                        |
| E067   | V067    | T011 | changed                            | A040                                                                                        |
| E068   | V068    | T011 | other client                       | A041                                                                                        |
| E069   | V069    | T011 | audit failure                      | A042.01, A042.02                                                                            |
| E070   | V070    | T012 | valid                              | A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        |
| E071   | V071    | T012 | missing                            | A043, A047.01, A047.02, A047.03                                                             |
| E072   | V072    | T012 | false                              | A043, A047.01, A047.02, A047.03                                                             |
| E073   | V073    | T012 | stale                              | A043, A047.01, A047.02, A047.03                                                             |
| E074   | V074    | T012 | inactive                           | A047.01, A047.02, A047.03                                                                   |
| E075   | V075    | T012 | unknown                            | A047.01, A047.02, A047.03                                                                   |
| E076   | V076    | T013 | replay                             | A048                                                                                        |
| E077   | V077    | T013 | changed                            | A049                                                                                        |
| E078   | V078    | T013 | inside duplicate                   | A050                                                                                        |
| E079   | V079    | T013 | outside duplicate                  | A128                                                                                        |
| E080   | V080    | T013 | inside hour                        | A051                                                                                        |
| E081   | V081    | T013 | outside hour                       | A052                                                                                        |
| E082   | V082    | T014 | ADMIN read-only                    | A053, A054                                                                                  |
| E083   | V083    | T014 | missing action grant               | A053, A054                                                                                  |
| E084   | V084    | T014 | missing API permission             | A053, A054                                                                                  |
| E085   | V085    | T014 | USER                               | A055, A054                                                                                  |
| E086   | V086    | T014 | STAFF                              | A055, A054                                                                                  |
| E087   | V087    | T014 | SUPERADMIN                         | A053                                                                                        |
| E088   | V088    | T015 | create                             | A056                                                                                        |
| E089   | V089    | T015 | update                             | A056                                                                                        |
| E089-1 | V089-1  | T015 | deactivate                         | A056                                                                                        |
| E089-2 | V089-2  | T015 | reactivate                         | A056                                                                                        |
| E089-3 | V089-3  | T015 | active delete                      | A057, A112                                                                                  |
| E089-4 | V089-4  | T015 | inactive delete                    | A056, A113                                                                                  |
| E089-5 | V089-5  | T015 | referenced delete                  | A058, A114                                                                                  |
| E090   | V090    | T016 | loading                            | A059.01                                                                                     |
| E091   | V091    | T016 | 503                                | A059.02                                                                                     |
| E092   | V092    | T016 | retry                              | A059.03                                                                                     |
| E093   | V093    | T016 | page 2                             | A059.04, A115                                                                               |
| E094   | V094    | T016 | filtered                           | A059.05, A115                                                                               |
| E095   | V095    | T016 | empty                              | A059.06, A115                                                                               |
| E096   | V096    | T017 | 390                                | A060.01, A060.02, A060.03, A061.01, A061.02                                                 |
| E097   | V097    | T017 | 1280                               | A060.01, A060.02, A060.03, A061.01, A061.02                                                 |
| E098   | V098    | T017 | headless evidence shared with V131 | A083.01, A083.02                                                                            |
| E099   | V099    | T018 | deep link                          | A062                                                                                        |
| E100   | V100    | T018 | valid draft                        | A063                                                                                        |
| E101   | V101    | T018 | stale package                      | A064                                                                                        |
| E102   | V102    | T018 | removed service                    | A065                                                                                        |
| E103   | V103    | T018 | foreign account                    | A063                                                                                        |
| E104   | V104    | T018 | discard                            | A066                                                                                        |
| E105   | V105    | T018 | cancel                             | A066                                                                                        |
| E106   | V106    | T019 | old success                        | A067, A068, A069, A070                                                                      |
| E107   | V107    | T019 | old error                          | A067, A070                                                                                  |
| E108   | V108    | T019 | teardown                           | A071                                                                                        |
| E109   | V109    | T020 | cold error                         | A116, A129                                                                                  |
| E110   | V110    | T020 | cold success                       | A074.01, A117, A118, A119                                                                   |
| E111   | V111    | T020 | retry                              | A073                                                                                        |
| E112   | V112    | T020 | rapid click                        | A075                                                                                        |
| E113   | V113    | T021 | 390                                | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                   |
| E114   | V114    | T021 | 767                                | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                   |
| E115   | V115    | T021 | 768                                | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                   |
| E116   | V116    | T021 | 1440                               | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                   |
| E117   | V117    | T022 | abort                              | A079, A121                                                                                  |
| E118   | V118    | T022 | obsolete success                   | A079, A122, A132                                                                            |
| E119   | V119    | T022 | obsolete error                     | A079                                                                                        |
| E120   | V120    | T022 | retry                              | A081.01                                                                                     |
| E121   | V121    | T022 | back                               | A081.02                                                                                     |
| E122   | V122    | T023 | 390/0                              | A082.01, A082.02                                                                            |
| E123   | V123    | T023 | 390/1                              | A082.01, A082.02                                                                            |
| E124   | V124    | T023 | 390/2                              | A082.01, A082.02                                                                            |
| E125   | V125    | T023 | 1280/0                             | A082.01, A082.02                                                                            |
| E126   | V126    | T023 | 1280/1                             | A082.01, A082.02                                                                            |
| E127   | V127    | T023 | 1280/2                             | A082.01, A082.02                                                                            |
| E128   | V128    | T023 | 1920/0                             | A082.01, A082.02                                                                            |
| E129   | V129    | T023 | 1920/1                             | A082.01, A082.02                                                                            |
| E130   | V130    | T023 | 1920/2                             | A082.01, A082.02                                                                            |
| E131   | V131    | T024 | headless service                   | A083.01, A083.02                                                                            |
| E132   | V132    | T025 | anonymous                          | A084                                                                                        |
| E133   | V133    | T025 | USER                               | A085                                                                                        |
| E134   | V134    | T025 | STAFF                              | A086                                                                                        |
| E135   | V135    | T025 | ADMIN without read                 | A086                                                                                        |
| E136   | V136    | T025 | ADMIN with read                    | A087                                                                                        |
| E137   | V137    | T025 | SUPERADMIN                         | A087                                                                                        |
| E138   | V138    | T025 | expired                            | A088                                                                                        |
| E139   | V139    | T025 | disabled                           | A088                                                                                        |
| E140   | V140    | T026 | 390                                | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                  |
| E141   | V141    | T026 | 767                                | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                  |
| E142   | V142    | T026 | 768                                | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                  |
| E143   | V143    | T026 | 1440                               | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                  |
| E144   | V144    | T027 | public catalog                     | A092.01, A094.04, A123                                                                      |
| E145   | V145    | T027 | guest                              | A092.02, A094.01, A094.04, A123                                                             |
| E146   | V146    | T027 | USER                               | A092.03, A092.04, A094.02, A094.03, A094.04, A123                                           |
| E147   | V147    | T027 | ADMIN                              | A093, A094.04, A123                                                                         |
| E148   | V148    | T027 | anonymous                          | A093, A094.04, A123                                                                         |
| E149   | V149    | T028 | commit                             | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A124                                     |
| E150   | V150    | T028 | rollback                           | A095.01, A095.02, A095.03, A095.04, A096, A097.02, A124                                     |
| E151   | V151    | T028 | service lock                       | A098                                                                                        |
| E152   | V152    | T029 | commit                             | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A125, A133                               |
| E153   | V153    | T029 | rollback                           | A099.01, A099.02, A099.03, A100, A102, A125, A133                                           |
| E154   | V154    | T030 | commit                             | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A126, A134                            |
| E155   | V155    | T030 | rollback                           | A103.01, A103.02, A103.03, A105.01, A105.02, A105.03, A126, A134                            |
| E156   | V156    | T031 | policy                             | A106                                                                                        |
| E157   | V157    | T032 | policy                             | A107                                                                                        |
| E158   | V158    | T033 | policy                             | A108                                                                                        |

Read operations do not require an expected business mutation. Unit cases require no transport, database or keyboard observer. API cases have no DOM. Mock transport evidence cannot replace actual rewrite or persistence evidence. Only native lanes assert observed database contention, query dispatch/completion and effective isolation. Deferred rows retain decisions without runtime outcomes.

## Boundary subiteration crosswalk

The 163 base edge rows remain stable. These 24 child mappings expand existing edge rows; they do not add case-category coverage.

| Parent edge | Concrete iteration | Case | Assertions             |
| ----------- | ------------------ | ---- | ---------------------- |
| E065        | V065-1             | T010 | A032.01, A033, A036.01 |
| E065        | V065-2             | T010 | A032.01, A033, A036.01 |
| E065        | V065-3             | T010 | A037, A038             |
| E065        | V065-4             | T010 | A032.01, A033, A036.01 |
| E065        | V065-5             | T010 | A032.01, A033, A036.01 |
| E065        | V065-6             | T010 | A037, A038             |
| E065        | V065-7             | T010 | A032.01, A033, A036.01 |
| E065        | V065-8             | T010 | A032.01, A033, A036.01 |
| E065        | V065-9             | T010 | A037, A038             |
| E065        | V065-10            | T010 | A032.01, A033, A036.01 |
| E065        | V065-11            | T010 | A032.01, A033, A036.01 |
| E065        | V065-12            | T010 | A037, A038             |
| E078        | V078-1             | T013 | A050                   |
| E078        | V078-2             | T013 | A050                   |
| E079        | V079-1             | T013 | A128                   |
| E080        | V080-1             | T013 | A051                   |
| E080        | V080-2             | T013 | A051                   |
| E081        | V081-1             | T013 | A052                   |
| E116        | V116-R1            | T021 | A076                   |
| E116        | V116-R2            | T021 | A076                   |
| E116        | V116-R3            | T021 | A076                   |
| E116        | V116-R4            | T021 | A076                   |
| E116        | V116-R5            | T021 | A076                   |
| E116        | V116-R6            | T021 | A076                   |

## Targeted edge evidence

E113–E116 use the fresh guest form keyboard-submit matrix in the case specification, including email-before-subject and Terms-before-acknowledgement priority. E140–E143 use measured container geometry, independent keyboard lanes and exact connected-opener focus. E154–E155 use the transaction-scoped pre-dispatch count barrier and independent commit or rollback evidence. These refinements inherit the existing edge IDs and do not change the 163 base rows or 24 linked child mappings.
