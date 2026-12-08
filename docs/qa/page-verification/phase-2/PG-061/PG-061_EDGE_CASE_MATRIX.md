# PG-061 Edge Case Matrix

All future runtime invocations are **PLANNED — NOT EXECUTED**. Source inspection provides design evidence.

| Edge | Variant | Case | Fixture condition        | Assertions                                                                |
| ---- | ------- | ---- | ------------------------ | ------------------------------------------------------------------------- |
| E001 | V001    | T001 | anonymous                | A001.01                                                                   |
| E002 | V002    | T001 | USER                     | A001.02                                                                   |
| E003 | V003    | T001 | STAFF                    | A001.03                                                                   |
| E004 | V004    | T001 | ADMIN without read       | A001.03                                                                   |
| E005 | V005    | T001 | ADMIN with read          | A002.01                                                                   |
| E006 | V006    | T001 | SUPERADMIN               | A002.02                                                                   |
| E007 | V007    | T002 | missing token            | A003                                                                      |
| E008 | V008    | T002 | expired                  | A003                                                                      |
| E009 | V009    | T002 | disabled                 | A003                                                                      |
| E010 | V010    | T002 | deleted                  | A003                                                                      |
| E011 | V011    | T002 | USER                     | A004                                                                      |
| E012 | V012    | T002 | STAFF                    | A004                                                                      |
| E013 | V013    | T002 | ADMIN without grant      | A004                                                                      |
| E014 | V014    | T002 | ADMIN read               | A005                                                                      |
| E015 | V015    | T002 | SUPERADMIN               | A005                                                                      |
| E016 | V016    | T003 | ADMIN read               | A006, A008                                                                |
| E017 | V017    | T003 | SUPERADMIN               | A006, A008                                                                |
| E018 | V018    | T003 | query parameter          | A006, A007                                                                |
| E019 | V019    | T004 | local image              | A009.01, A009.02, A011                                                    |
| E020 | V020    | T004 | null image               | A009.01, A009.02                                                          |
| E021 | V021    | T004 | private price            | A010.01                                                                   |
| E022 | V022    | T004 | inactive package         | A010.02                                                                   |
| E023 | V023    | T004 | unrelated department     | A009.03, A011                                                             |
| E024 | V024    | T005 | distinct dates           | A012                                                                      |
| E025 | V025    | T005 | shared date              | A012                                                                      |
| E026 | V026    | T005 | package order            | A013.01                                                                   |
| E027 | V027    | T005 | department order         | A013.02                                                                   |
| E028 | V028    | T006 | authorized stale session | A014, A015, A016                                                          |
| E029 | V029    | T006 | authorized fresh session | A014, A015                                                                |
| E030 | V030    | T006 | denied role              | A014, A015                                                                |
| E031 | V031    | T007 | ADMIN desktop            | A017, A018.01, A018.02, A018.03, A018.04                                  |
| E032 | V032    | T007 | ADMIN 390                | A017                                                                      |
| E033 | V033    | T007 | ADMIN 1280 restored      | A017, A019.01, A019.02                                                    |
| E034 | V034    | T007 | SUPERADMIN desktop       | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                |
| E035 | V035    | T008 | ADMIN empty              | A020.01, A020.02, A020.03                                                 |
| E036 | V036    | T009 | 503                      | A021.01, A022.01, A022.02, A022.03                                        |
| E037 | V037    | T009 | successful retry         | A021.02                                                                   |
| E038 | V038    | T010 | mixed catalog            | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       |
| E039 | V039    | T010 | inactive package         | A024                                                                      |
| E040 | V040    | T010 | private template         | A024                                                                      |
| E041 | V041    | T010 | template plus packages   | A024                                                                      |
| E042 | V042    | T011 | three bars               | A025                                                                      |
| E043 | V043    | T011 | six eligible             | A026.01, A026.02                                                          |
| E044 | V044    | T011 | multiple models          | A027.01                                                                   |
| E045 | V045    | T011 | one model                | A027.02                                                                   |
| E046 | V046    | T011 | template only            | A027.03                                                                   |
| E047 | V047    | T011 | no configuration         | A027.04                                                                   |
| E048 | V048    | T012 | same ID reused           | A028.01                                                                   |
| E049 | V049    | T012 | different departments    | A028.02                                                                   |
| E050 | V050    | T012 | case and trim            | A029.01                                                                   |
| E051 | V051    | T012 | description-only token   | A029.02                                                                   |
| E052 | V052    | T012 | configured               | A029.03                                                                   |
| E053 | V053    | T012 | unconfigured             | A029.04                                                                   |
| E054 | V054    | T012 | no match                 | A029.05                                                                   |
| E055 | V055    | T013 | 11 rows                  | A030, A031.01, A034                                                       |
| E056 | V056    | T013 | page 2                   | A031.02, A034                                                             |
| E057 | V057    | T013 | filter reset             | A032, A034                                                                |
| E058 | V058    | T013 | clear                    | A033, A034                                                                |
| E059 | V059    | T013 | single page              | A034                                                                      |
| E060 | V060    | T014 | 390                      | A035.01, A035.02, A036.01, A036.02, A036.03, A038                         |
| E061 | V061    | T014 | 639                      | A035.01, A035.02, A036.01, A036.02, A036.03, A038                         |
| E062 | V062    | T014 | 640                      | A035.01, A035.02, A037.01, A037.02, A038                                  |
| E063 | V063    | T014 | 1440                     | A035.01, A035.02, A037.01, A037.02, A038                                  |
| E064 | V064    | T015 | 390                      | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 |
| E065 | V065    | T015 | 1440                     | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 |
| E066 | V066    | T016 | transport abort          | A043.01, A043.02                                                          |
| E067 | V067    | T016 | obsolete success         | A044.01, A044.02                                                          |
| E068 | V068    | T016 | obsolete failure         | A044.03                                                                   |
| E069 | V069    | T016 | actor replacement        | A045.01, A045.02                                                          |
| E070 | V070    | T017 | pending                  | A046, A047                                                                |
| E071 | V071    | T017 | failed refresh           | A046, A048.01, A048.02                                                    |
| E072 | V072    | T017 | recovered refresh        | A046, A049                                                                |
| E073 | V073    | T018 | ADMIN read               | A050, A051.01, A051.02, A053                                              |
| E074 | V074    | T018 | USER redirect            | A052.01                                                                   |
| E075 | V075    | T018 | USER direct API          | A052.02, A053                                                             |
| E076 | V076    | T018 | anonymous direct API     | A052.03, A053                                                             |
| E077 | V077    | T019 | commit                   | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    |
| E078 | V078    | T019 | rollback                 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    |
| E079 | V079    | T020 | policy                   | A056, A057                                                                |
| E080 | V080    | T021 | policy                   | A058, A059                                                                |

Inspect 0/1/10/11 visible services independently, all filters and empty states, and cap at five distribution rows. The schema enforces globally unique Service.name. Do not seed identical names into the native fixture. Legal distinct names can exercise sorting; an equal-label secondary ID comparator is a synthetic browser fixture or a collation-specific test only. Integer displayOrder ties are legal with distinct package names.
