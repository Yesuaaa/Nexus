# Edge-case matrix

PG-064 About Us, /about. Source 0e97522d60481266ee8dfb5c1b7a150b227e7b01. Runtime work PLANNED ? NOT EXECUTED.

| Edge | Variant | Case | Boundary                                   | Assertions                              | Status   |
| ---- | ------- | ---- | ------------------------------------------ | --------------------------------------- | -------- |
| E001 | V001    | T001 | 390x844 anonymous                          | A001 A002 A003 A004 A005 A006           | Planned  |
| E002 | V002    | T001 | 1440x900 anonymous                         | A001 A002 A003 A004 A005 A006           | Planned  |
| E003 | V003    | T001 | 390x844 sentinel                           | A001 A002 A003 A004 A005 A006 A007      | Planned  |
| E004 | V004    | T001 | 1440x900 sentinel                          | A001 A002 A003 A004 A005 A006 A007      | Planned  |
| E005 | V005    | T002 | 390x844                                    | A008 A009 A010                          | Planned  |
| E006 | V006    | T002 | 1440x900                                   | A008 A009 A010                          | Planned  |
| E007 | V007    | T003 | 390x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| E008 | V008    | T003 | 760x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| E009 | V009    | T003 | 762x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| E010 | V010    | T003 | 1440x900                                   | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| E011 | V011    | T004 | 390x900 Creative direction Enter           | A019 A020 A021 A022                     | Planned  |
| E012 | V012    | T004 | 390x900 Creative direction Space           | A019 A020 A021 A022                     | Planned  |
| E013 | V013    | T004 | 390x900 Brand storytelling Enter           | A019 A020 A021 A022                     | Planned  |
| E014 | V014    | T004 | 390x900 Brand storytelling Space           | A019 A020 A021 A022                     | Planned  |
| E015 | V015    | T004 | 390x900 Visual content Enter               | A019 A020 A021 A022                     | Planned  |
| E016 | V016    | T004 | 390x900 Visual content Space               | A019 A020 A021 A022                     | Planned  |
| E017 | V017    | T004 | 1440x900 Creative direction Enter          | A019 A020 A021 A022                     | Planned  |
| E018 | V018    | T004 | 1440x900 Creative direction Space          | A019 A020 A021 A022                     | Planned  |
| E019 | V019    | T004 | 1440x900 Brand storytelling Enter          | A019 A020 A021 A022                     | Planned  |
| E020 | V020    | T004 | 1440x900 Brand storytelling Space          | A019 A020 A021 A022                     | Planned  |
| E021 | V021    | T004 | 1440x900 Visual content Enter              | A019 A020 A021 A022                     | Planned  |
| E022 | V022    | T004 | 1440x900 Visual content Space              | A019 A020 A021 A022                     | Planned  |
| E023 | V023    | T005 | 1440x900 visible                           | A023 A024 A025 A026                     | Planned  |
| E024 | V024    | T006 | 1440x900 intersection false then true      | A027 A028                               | Planned  |
| E025 | V025    | T006 | 1440x900 reduced motion then no preference | A027 A028                               | Planned  |
| E026 | V026    | T006 | 1440x900 document hidden then visible      | A027 A028                               | Planned  |
| E027 | V027    | T006 | 1440x900 hover then leave                  | A027 A028                               | Planned  |
| E028 | V028    | T006 | 1440x900 focus then blur                   | A027 A028                               | Planned  |
| E029 | V029    | T006 | 1440x900 no IntersectionObserver           | A029                                    | Planned  |
| E030 | V030    | T007 | 380x900                                    | A030 A031 A032 A035                     | Planned  |
| E031 | V031    | T007 | 381x900                                    | A030 A031 A032 A035                     | Planned  |
| E032 | V032    | T007 | 760x900                                    | A030 A031 A032 A033 A034 A035           | Planned  |
| E033 | V033    | T007 | 761x900                                    | A030 A031 A032 A035                     | Planned  |
| E034 | V034    | T007 | 762x900                                    | A030 A031 A032 A034 A035                | Planned  |
| E035 | V035    | T007 | 767x900                                    | A030 A031 A032 A035                     | Planned  |
| E036 | V036    | T007 | 768x900                                    | A030 A031 A032 A035                     | Planned  |
| E037 | V037    | T007 | 850x900                                    | A030 A031 A032 A035                     | Planned  |
| E038 | V038    | T007 | 851x900                                    | A030 A031 A032 A035                     | Planned  |
| E039 | V039    | T007 | 1100x900                                   | A030 A031 A032 A035                     | Planned  |
| E040 | V040    | T007 | 1101x900                                   | A030 A031 A032 A035                     | Planned  |
| E041 | V041    | T007 | 1440x900                                   | A030 A031 A032 A035                     | Planned  |
| E042 | V042    | T008 | 390x900 Escape                             | A036 A037 A038 A039 A041                | Planned  |
| E043 | V043    | T008 | 390x900 toggle close                       | A036 A037 A038 A040 A041                | Planned  |
| E044 | V044    | T008 | 760x900 Escape                             | A036 A037 A038 A039 A041                | Planned  |
| E045 | V045    | T008 | 760x900 toggle close                       | A036 A037 A038 A040 A041                | Planned  |
| E046 | V046    | T009 | 390x900 Converyn home /                    | A042 A043                               | Planned  |
| E047 | V047    | T009 | 390x900 Services /explore/services         | A042 A043 A044                          | Planned  |
| E048 | V048    | T009 | 390x900 Projects /explore/projects         | A042 A043 A044                          | Planned  |
| E049 | V049    | T009 | 390x900 Log in /login                      | A042 A043 A044                          | Planned  |
| E050 | V050    | T009 | 390x900 Sign up /register                  | A042 A043                               | Planned  |
| E051 | V051    | T009 | 390x900 footer About Converyn /            | A042 A043                               | Planned  |
| E052 | V052    | T009 | 390x900 footer Services /explore/services  | A042 A043                               | Planned  |
| E053 | V053    | T009 | 390x900 footer Flow /#approach             | A042 A043                               | Planned  |
| E054 | V054    | T009 | 390x900 footer Contact /#contact           | A042 A043                               | Planned  |
| E055 | V055    | T009 | 1440x900 Converyn home /                   | A042 A043                               | Planned  |
| E056 | V056    | T009 | 1440x900 Services /explore/services        | A042 A043                               | Planned  |
| E057 | V057    | T009 | 1440x900 Projects /explore/projects        | A042 A043                               | Planned  |
| E058 | V058    | T009 | 1440x900 Log in /login                     | A042 A043                               | Planned  |
| E059 | V059    | T009 | 1440x900 Sign up /register                 | A042 A043                               | Planned  |
| E060 | V060    | T009 | 1440x900 footer About Converyn /           | A042 A043                               | Planned  |
| E061 | V061    | T009 | 1440x900 footer Services /explore/services | A042 A043                               | Planned  |
| E062 | V062    | T009 | 1440x900 footer Flow /#approach            | A042 A043                               | Planned  |
| E063 | V063    | T009 | 1440x900 footer Contact /#contact          | A042 A043                               | Planned  |
| E064 | V064    | T010 | 390x844                                    | A045 A046 A047 A048                     | Planned  |
| E065 | V065    | T010 | 1440x900                                   | A045 A046 A047 A048                     | Planned  |
| E066 | V066    | T011 | 1440x900 client navigation                 | A049 A050 A051 A052 A053                | Planned  |
| E067 | V067    | T012 | 390x844 abort then refresh                 | A054 A055 A056 A057                     | Planned  |
| E068 | V068    | T013 | Deferred                                   | A058                                    | Deferred |
| E069 | V069    | T014 | Deferred                                   | A059                                    | Deferred |

Each row inherits its exact fixture and observer from the case and browser plans.
