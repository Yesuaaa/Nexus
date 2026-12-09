# PG-061 Atomic Feature Inventory

21 unique cases, 19 implementable (5 API, 12 mocked Chromium, 1 genuine rewrite and 1 native), 16 new, two additive, one existing-sufficient and two contract-deferred. 20 planned selections (16 new and four retained). 114 scored entries (104 mandatory primary, 6 mandatory supporting and four deferred), 78 runtime variant entries and two deferred. 106 coverage mappings, 80 edge entries and 21 hypotheses.

| Family alias | Layer    | Behavior                                      | Assertion entries                                                         | Variant entries                                      |
| ------------ | -------- | --------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| F001         | Browser  | Portal admission                              | A001.01, A001.02, A001.03, A002.01, A002.02                               | V001, V002, V003, V004, V005, V006                   |
| F002         | API      | Independent session and grant                 | A003, A004, A005                                                          | V007, V008, V009, V010, V011, V012, V013, V014, V015 |
| F003         | API      | Global catalog scope                          | A006, A007, A008                                                          | V016, V017, V018                                     |
| F004         | API      | Wire projection                               | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | V019, V020, V021, V022, V023                         |
| F005         | API      | Server ordering                               | A012, A013.01, A013.02                                                    | V024, V025, V026, V027                               |
| F006         | API      | Read-only protected state                     | A014, A015, A016                                                          | V028, V029, V030                                     |
| F007         | Browser  | Retained global metrics and filters           | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | V031, V032, V033, V034                               |
| F008         | Browser  | Retained empty catalog                        | A020.01, A020.02, A020.03                                                 | V035                                                 |
| F009         | Browser  | Retained initial failure and retry            | A021.01, A021.02, A022.01, A022.02, A022.03                               | V036, V037                                           |
| F010         | Browser  | Numerical mixed catalog                       | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | V038, V039, V040, V041                               |
| F011         | Browser  | Distribution and labels                       | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | V042, V043, V044, V045, V046, V047                   |
| F012         | Browser  | Department and search contract                | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | V048, V049, V050, V051, V052, V053, V054             |
| F013         | Browser  | Local ordering and pagination                 | A030, A031.01, A031.02, A032, A033, A034                                  | V055, V056, V057, V058, V059                         |
| F014         | Browser  | Requirement marks and responsive table        | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | V060, V061, V062, V063                               |
| F015         | Browser  | Keyboard filters and handoff                  | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | V064, V065                                           |
| F016         | Browser  | Transport cancellation and stale data         | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | V066, V067, V068, V069                               |
| F017         | Browser  | Retained-data refresh                         | A046, A047, A048.01, A048.02, A049                                        | V070, V071, V072                                     |
| F018         | Rewrite  | Genuine rewrite                               | A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053                   | V073, V074, V075, V076                               |
| F019         | Native   | Catalog relation consistency characterization | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | V077, V078                                           |
| F020         | Contract | Normative mixed snapshot                      | A056, A057                                                                | V079                                                 |
| F021         | Contract | Malformed success                             | A058, A059                                                                | V080                                                 |

Feature aliases are unscored. Predicate and variant interpretation is in the case specification. Site mutation and monetary execution are inapplicable because the overview only reads and links.

Final decomposition retains 21 family aliases and 29 unscored compound-parent IDs. Each of the 78 planned runtime variants is one named iteration. V034's retained default checks share one runner lifecycle. There are two policy variants and no extra primary declarations.
