# Atomic assertion register

PG-064 About Us, /about. Source 0e97522d60481266ee8dfb5c1b7a150b227e7b01. Runtime work PLANNED ? NOT EXECUTED.

14 unique cases, 12 implementable and two deferred; 12 new Chromium declarations and selections; 57 mandatory primary and two deferred assertions; 67 concrete runtime variants/iterations and two deferred variants. Zero retained, additive, supporting, nested, alternate-layer selections or unscored aliases. 69 edge rows, ten coverage rows and six adversarial hypotheses.

| ID   | Case | Class             | Independent predicate                                                      |
| ---- | ---- | ----------------- | -------------------------------------------------------------------------- |
| A001 | T001 | Mandatory primary | 200 document                                                               |
| A002 | T001 | Mandatory primary | Exact title About us \| Converyn                                           |
| A003 | T001 | Mandatory primary | One H1 About us                                                            |
| A004 | T001 | Mandatory primary | Exact metadata description                                                 |
| A005 | T001 | Mandatory primary | Exact introduction                                                         |
| A006 | T001 | Mandatory primary | Zero About-owned business requests through hydration and local interaction |
| A007 | T001 | Mandatory primary | Synthetic auth sentinel byte-identical and absent in captured requests     |
| A008 | T002 | Mandatory primary | Exact alt/source association for all three images                          |
| A009 | T002 | Mandatory primary | Positive naturalWidth for each                                             |
| A010 | T002 | Mandatory primary | Exact ordered labels and captions                                          |
| A011 | T003 | Mandatory primary | Sequential Tab focuses region                                              |
| A012 | T003 | Mandatory primary | Visible focus outline                                                      |
| A013 | T003 | Mandatory primary | Initial Creative direction pressed                                         |
| A014 | T003 | Mandatory primary | Right sequence Visual content ? Brand storytelling ? Creative direction    |
| A015 | T003 | Mandatory primary | Left sequence Brand storytelling ? Visual content ? Creative direction     |
| A016 | T003 | Mandatory primary | Exactly one pressed at each stop                                           |
| A017 | T003 | Mandatory primary | Exactly one center equals pressed                                          |
| A018 | T003 | Mandatory primary | Focus remains on region                                                    |
| A019 | T004 | Mandatory primary | Target dot reachable sequentially                                          |
| A020 | T004 | Mandatory primary | Key selects target                                                         |
| A021 | T004 | Mandatory primary | Target becomes center                                                      |
| A022 | T004 | Mandatory primary | Focus remains on target                                                    |
| A023 | T005 | Mandatory primary | Creative direction at 2799 ms                                              |
| A024 | T005 | Mandatory primary | Visual content at 2800 ms                                                  |
| A025 | T005 | Mandatory primary | Brand storytelling at 5600 ms                                              |
| A026 | T005 | Mandatory primary | Creative direction at 8400 ms                                              |
| A027 | T006 | Mandatory primary | Delivered suppressed tick keeps initial selection                          |
| A028 | T006 | Mandatory primary | Cleared gate advances once on next tick                                    |
| A029 | T006 | Mandatory primary | Missing observer permits first eligible tick                               |
| A030 | T007 | Mandatory primary | Carousel positive width and contained by main                              |
| A031 | T007 | Mandatory primary | No horizontal overflow                                                     |
| A032 | T007 | Mandatory primary | Stack below 768 and two columns at/above 768                               |
| A033 | T007 | Mandatory primary | At 760 width no greater than 560 CSS px                                    |
| A034 | T007 | Mandatory primary | 760 mobile nav and 762 desktop nav                                         |
| A035 | T007 | Mandatory primary | All dots visible with positive bounding boxes                              |
| A036 | T008 | Mandatory primary | Initial toggle closed and controls landing-mobile-nav                      |
| A037 | T008 | Mandatory primary | Keyboard opens visibly named nav                                           |
| A038 | T008 | Mandatory primary | Expanded true                                                              |
| A039 | T008 | Mandatory primary | Escape removes menu and focuses exact toggle                               |
| A040 | T008 | Mandatory primary | Toggle close removes menu and preserves exact focus                        |
| A041 | T008 | Mandatory primary | Closed name and expanded reset                                             |
| A042 | T009 | Mandatory primary | Exact name and href                                                        |
| A043 | T009 | Mandatory primary | Keyboard reaches exact owned same-origin pathname/hash                     |
| A044 | T009 | Mandatory primary | Mobile selection closes menu                                               |
| A045 | T010 | Mandatory primary | First Tab focuses Skip to content                                          |
| A046 | T010 | Mandatory primary | Enter sets #public-main                                                    |
| A047 | T010 | Mandatory primary | Main is in viewport                                                        |
| A048 | T010 | Mandatory primary | Next Tab reaches carousel                                                  |
| A049 | T011 | Mandatory primary | Exact observer disconnects                                                 |
| A050 | T011 | Mandatory primary | Exact interval is cleared                                                  |
| A051 | T011 | Mandatory primary | No old callback after unmount                                              |
| A052 | T011 | Mandatory primary | Revisit starts Creative direction                                          |
| A053 | T011 | Mandatory primary | One new carousel interval                                                  |
| A054 | T012 | Mandatory primary | Exact abort receipt for strategy optimizer URL                             |
| A055 | T012 | Mandatory primary | Heading stays visible                                                      |
| A056 | T012 | Mandatory primary | Remaining carousel controls work                                           |
| A057 | T012 | Mandatory primary | Refresh restores strategy image decode                                     |
| A058 | T013 | Deferred          | Decide whether persistent pause is required                                |
| A059 | T014 | Deferred          | Decide required About route discoverability                                |

Sources: AboutPage/root layout/proxy (T001); AboutStoryCards and shell styles (T002?T007); LandingHeader, LandingFooter and shell (T008?T010); card effect cleanup (T011); Next image (T012); navigation and motion policy (T013?T014).
