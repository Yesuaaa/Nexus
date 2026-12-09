# Case and iteration specification

PG-064 About Us, /about. Source 0e97522d60481266ee8dfb5c1b7a150b227e7b01. Runtime work PLANNED ? NOT EXECUTED.

14 unique cases, 12 implementable and two deferred; 12 new Chromium declarations and selections; 57 mandatory primary and two deferred assertions; 67 concrete runtime variants/iterations and two deferred variants. Zero retained, additive, supporting, nested, alternate-layer selections or unscored aliases. 69 edge rows, ten coverage rows and six adversarial hypotheses.

| Case | Title               | Disposition                     | Planned declaration             | Assertions                              |
| ---- | ------------------- | ------------------------------- | ------------------------------- | --------------------------------------- |
| T001 | Public document     | NEW TEST REQUIRED               | PG-064 T001 Public document     | A001 A002 A003 A004 A005 A006 A007      |
| T002 | Images              | NEW TEST REQUIRED               | PG-064 T002 Images              | A008 A009 A010                          |
| T003 | Keyboard rotation   | NEW TEST REQUIRED               | PG-064 T003 Keyboard rotation   | A011 A012 A013 A014 A015 A016 A017 A018 |
| T004 | Direct selection    | NEW TEST REQUIRED               | PG-064 T004 Direct selection    | A019 A020 A021 A022                     |
| T005 | Timer               | NEW TEST REQUIRED               | PG-064 T005 Timer               | A023 A024 A025 A026                     |
| T006 | Pause gates         | NEW TEST REQUIRED               | PG-064 T006 Pause gates         | A027 A028 A029                          |
| T007 | Responsive geometry | NEW TEST REQUIRED               | PG-064 T007 Responsive geometry | A030 A031 A032 A033 A034 A035           |
| T008 | Mobile menu         | NEW TEST REQUIRED               | PG-064 T008 Mobile menu         | A036 A037 A038 A039 A040 A041           |
| T009 | Public navigation   | NEW TEST REQUIRED               | PG-064 T009 Public navigation   | A042 A043 A044                          |
| T010 | Skip link           | NEW TEST REQUIRED               | PG-064 T010 Skip link           | A045 A046 A047 A048                     |
| T011 | Unmount and revisit | NEW TEST REQUIRED               | PG-064 T011 Unmount and revisit | A049 A050 A051 A052 A053                |
| T012 | Image failure       | NEW TEST REQUIRED               | PG-064 T012 Image failure       | A054 A055 A056 A057                     |
| T013 | Explicit pause      | CONTRACT CLARIFICATION REQUIRED | None                            | A058                                    |
| T014 | About link          | CONTRACT CLARIFICATION REQUIRED | None                            | A059                                    |

## Concrete iterations

| Variant | Case | Fixture/action                             | Applicable assertions                   | Status   |
| ------- | ---- | ------------------------------------------ | --------------------------------------- | -------- |
| V001    | T001 | 390x844 anonymous                          | A001 A002 A003 A004 A005 A006           | Planned  |
| V002    | T001 | 1440x900 anonymous                         | A001 A002 A003 A004 A005 A006           | Planned  |
| V003    | T001 | 390x844 sentinel                           | A001 A002 A003 A004 A005 A006 A007      | Planned  |
| V004    | T001 | 1440x900 sentinel                          | A001 A002 A003 A004 A005 A006 A007      | Planned  |
| V005    | T002 | 390x844                                    | A008 A009 A010                          | Planned  |
| V006    | T002 | 1440x900                                   | A008 A009 A010                          | Planned  |
| V007    | T003 | 390x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| V008    | T003 | 760x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| V009    | T003 | 762x900                                    | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| V010    | T003 | 1440x900                                   | A011 A012 A013 A014 A015 A016 A017 A018 | Planned  |
| V011    | T004 | 390x900 Creative direction Enter           | A019 A020 A021 A022                     | Planned  |
| V012    | T004 | 390x900 Creative direction Space           | A019 A020 A021 A022                     | Planned  |
| V013    | T004 | 390x900 Brand storytelling Enter           | A019 A020 A021 A022                     | Planned  |
| V014    | T004 | 390x900 Brand storytelling Space           | A019 A020 A021 A022                     | Planned  |
| V015    | T004 | 390x900 Visual content Enter               | A019 A020 A021 A022                     | Planned  |
| V016    | T004 | 390x900 Visual content Space               | A019 A020 A021 A022                     | Planned  |
| V017    | T004 | 1440x900 Creative direction Enter          | A019 A020 A021 A022                     | Planned  |
| V018    | T004 | 1440x900 Creative direction Space          | A019 A020 A021 A022                     | Planned  |
| V019    | T004 | 1440x900 Brand storytelling Enter          | A019 A020 A021 A022                     | Planned  |
| V020    | T004 | 1440x900 Brand storytelling Space          | A019 A020 A021 A022                     | Planned  |
| V021    | T004 | 1440x900 Visual content Enter              | A019 A020 A021 A022                     | Planned  |
| V022    | T004 | 1440x900 Visual content Space              | A019 A020 A021 A022                     | Planned  |
| V023    | T005 | 1440x900 visible                           | A023 A024 A025 A026                     | Planned  |
| V024    | T006 | 1440x900 intersection false then true      | A027 A028                               | Planned  |
| V025    | T006 | 1440x900 reduced motion then no preference | A027 A028                               | Planned  |
| V026    | T006 | 1440x900 document hidden then visible      | A027 A028                               | Planned  |
| V027    | T006 | 1440x900 hover then leave                  | A027 A028                               | Planned  |
| V028    | T006 | 1440x900 focus then blur                   | A027 A028                               | Planned  |
| V029    | T006 | 1440x900 no IntersectionObserver           | A029                                    | Planned  |
| V030    | T007 | 380x900                                    | A030 A031 A032 A035                     | Planned  |
| V031    | T007 | 381x900                                    | A030 A031 A032 A035                     | Planned  |
| V032    | T007 | 760x900                                    | A030 A031 A032 A033 A034 A035           | Planned  |
| V033    | T007 | 761x900                                    | A030 A031 A032 A035                     | Planned  |
| V034    | T007 | 762x900                                    | A030 A031 A032 A034 A035                | Planned  |
| V035    | T007 | 767x900                                    | A030 A031 A032 A035                     | Planned  |
| V036    | T007 | 768x900                                    | A030 A031 A032 A035                     | Planned  |
| V037    | T007 | 850x900                                    | A030 A031 A032 A035                     | Planned  |
| V038    | T007 | 851x900                                    | A030 A031 A032 A035                     | Planned  |
| V039    | T007 | 1100x900                                   | A030 A031 A032 A035                     | Planned  |
| V040    | T007 | 1101x900                                   | A030 A031 A032 A035                     | Planned  |
| V041    | T007 | 1440x900                                   | A030 A031 A032 A035                     | Planned  |
| V042    | T008 | 390x900 Escape                             | A036 A037 A038 A039 A041                | Planned  |
| V043    | T008 | 390x900 toggle close                       | A036 A037 A038 A040 A041                | Planned  |
| V044    | T008 | 760x900 Escape                             | A036 A037 A038 A039 A041                | Planned  |
| V045    | T008 | 760x900 toggle close                       | A036 A037 A038 A040 A041                | Planned  |
| V046    | T009 | 390x900 Converyn home /                    | A042 A043                               | Planned  |
| V047    | T009 | 390x900 Services /explore/services         | A042 A043 A044                          | Planned  |
| V048    | T009 | 390x900 Projects /explore/projects         | A042 A043 A044                          | Planned  |
| V049    | T009 | 390x900 Log in /login                      | A042 A043 A044                          | Planned  |
| V050    | T009 | 390x900 Sign up /register                  | A042 A043                               | Planned  |
| V051    | T009 | 390x900 footer About Converyn /            | A042 A043                               | Planned  |
| V052    | T009 | 390x900 footer Services /explore/services  | A042 A043                               | Planned  |
| V053    | T009 | 390x900 footer Flow /#approach             | A042 A043                               | Planned  |
| V054    | T009 | 390x900 footer Contact /#contact           | A042 A043                               | Planned  |
| V055    | T009 | 1440x900 Converyn home /                   | A042 A043                               | Planned  |
| V056    | T009 | 1440x900 Services /explore/services        | A042 A043                               | Planned  |
| V057    | T009 | 1440x900 Projects /explore/projects        | A042 A043                               | Planned  |
| V058    | T009 | 1440x900 Log in /login                     | A042 A043                               | Planned  |
| V059    | T009 | 1440x900 Sign up /register                 | A042 A043                               | Planned  |
| V060    | T009 | 1440x900 footer About Converyn /           | A042 A043                               | Planned  |
| V061    | T009 | 1440x900 footer Services /explore/services | A042 A043                               | Planned  |
| V062    | T009 | 1440x900 footer Flow /#approach            | A042 A043                               | Planned  |
| V063    | T009 | 1440x900 footer Contact /#contact          | A042 A043                               | Planned  |
| V064    | T010 | 390x844                                    | A045 A046 A047 A048                     | Planned  |
| V065    | T010 | 1440x900                                   | A045 A046 A047 A048                     | Planned  |
| V066    | T011 | 1440x900 client navigation                 | A049 A050 A051 A052 A053                | Planned  |
| V067    | T012 | 390x844 abort then refresh                 | A054 A055 A056 A057                     | Planned  |
| V068    | T013 | Deferred                                   | A058                                    | Deferred |
| V069    | T014 | Deferred                                   | A059                                    | Deferred |

Fresh isolated anonymous context per iteration unless a sentinel is stated. Install a synthetic sentinel into the actual application sessionStorage slot before hydration, independently capture byte equality and check request headers/bodies for transmission. Use reduced motion by default except clock and gate lanes. Fail-fast boundaries stop only dependent checks in that iteration. No nested scope is optional.
