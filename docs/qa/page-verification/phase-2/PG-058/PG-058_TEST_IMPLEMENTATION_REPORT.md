# PG-058 Test Implementation Report

Entry HEAD f84ccde996769a1de3395b1bd7c335fe53e37915. Staged listing digest 33cf519a2d9fe5203dca82f10c82600d91230514. Inherited changes are eight design documents and the Phase 2.1 ledger append.

## Approved case-to-runner manifest

| Cases                  | Primary runner                                                | Declaration and selection accounting            |
| ---------------------- | ------------------------------------------------------------- | ----------------------------------------------- |
| T001, T011, T012, T015 | Mocked Chromium PG-058 spec                                   | Four new case selections                        |
| T002, T003, T005–T008  | Node test via API runner                                      | Six new declarations                            |
| T004                   | Existing request-inbox API parent                             | One retained nested read selection              |
| T009                   | Existing module-scoped-navigation spec                        | One retained selection                          |
| T010, T013, T014       | Existing request-inbox browser spec                           | Three additive groups, four retained selections |
| T016                   | Isolated Chromium so Next actually rewrites to Express/PGlite | One new                                         |
| T017–T018              | PostgreSQL test-only observer and isolated runner             | Two new                                         |
| T019–T021              | PG-058-C001 through C003                                      | Deferred; no primary execution slots            |
| T022                   | route-policy.test.mjs and workspace-modules.test.mjs          | Six retained selections                         |
| T023                   | Existing request-inbox browser spec                           | One retained empty selection                    |

The following approved variant-to-assertion table applies to each case and runner above. The approved case-completion cards hold the exact predicates and fixtures. Planned scope is separate from actual execution in the final register.

## Variant crosswalk

| Variant | Case | Iteration                                             | Applicable assertions        |
| ------- | ---- | ----------------------------------------------------- | ---------------------------- |
| V001    | T001 | head                                                  | A001                         |
| V002    | T001 | STAFF                                                 | A002, A003                   |
| V003    | T001 | USER                                                  | A002, A003                   |
| V004    | T001 | ADMIN                                                 | A002, A003                   |
| V005    | T001 | SUPERADMIN                                            | A002, A003                   |
| V006    | T001 | anonymous                                             | A003, A004                   |
| V007    | T002 | missing token                                         | A006, A010                   |
| V008    | T002 | invalid token                                         | A006, A010                   |
| V009    | T002 | expired JWT                                           | A007, A010                   |
| V010    | T002 | expired session                                       | A007, A010                   |
| V011    | T002 | revoked session                                       | A008, A010                   |
| V012    | T002 | wrong subject                                         | A008, A010                   |
| V013    | T002 | inactive                                              | A009, A010                   |
| V014    | T002 | trashed                                               | A009, A010                   |
| V015    | T003 | ordinary STAFF                                        | A011                         |
| V016    | T003 | USER                                                  | A011                         |
| V017    | T003 | ADMIN                                                 | A011                         |
| V018    | T003 | SUPERADMIN                                            | A011                         |
| V019    | T003 | no Employee                                           | A012                         |
| V020    | T003 | former and successor                                  | A013, A014                   |
| V021    | T004 | original Design fixture                               | A015, A016, A017, A018, A019 |
| V022    | T005 | M                                                     | A020, A021, A022, A023       |
| V023    | T005 | foreign insert                                        | A024                         |
| V024    | T005 | unused view/search/page/from                          | A025                         |
| V025    | T005 | HB complement                                         | A020, A021, A022, A023       |
| V026    | T006 | 0                                                     | A026, A027, A028, A029       |
| V027    | T006 | 1                                                     | A026, A027, A028, A029, A030 |
| V028    | T006 | 4                                                     | A026, A027, A028, A029       |
| V029    | T006 | 5                                                     | A026, A027, A028, A029       |
| V030    | T006 | 6                                                     | A026, A027, A028, A029       |
| V031    | T007 | eligible recent request                               | A031, A032, A033, A034       |
| V032    | T007 | denied actor with same fixture                        | A034                         |
| V033    | T008 | fresh                                                 | A035, A036                   |
| V034    | T008 | older head                                            | A035, A037                   |
| V035    | T008 | older nonhead                                         | A035, A037                   |
| V036    | T008 | invalid                                               | A035, A038                   |
| V037    | T009 | existing configured selection                         | A039, A040, A041, A042       |
| V038    | T010 | M                                                     | A043, A044, A045, A046, A047 |
| V039    | T010 | empty                                                 | A043, A044, A045, A046, A047 |
| V040    | T010 | all-pending                                           | A043, A044, A045, A046, A047 |
| V041    | T010 | 1/3 versus 2/3                                        | A043, A044, A045, A046, A047 |
| V042    | T011 | UTC                                                   | A048, A049, A052, A053, A054 |
| V043    | T011 | America/Los_Angeles                                   | A052, A053                   |
| V044    | T011 | null                                                  | A051                         |
| V045    | T011 | lengths 15/16                                         | A050                         |
| V046    | T012 | pending card                                          | A055, A056, A057, A058       |
| V047    | T012 | review card                                           | A055, A056, A057, A058       |
| V048    | T012 | active card                                           | A055, A056, A057, A058       |
| V049    | T012 | total card                                            | A055, A056, A057, A058       |
| V050    | T012 | header                                                | A055, A056, A057, A058       |
| V051    | T012 | pending-panel                                         | A055, A056, A057, A058       |
| V052    | T012 | footer                                                | A055, A056, A057, A058       |
| V053    | T012 | recent row                                            | A055, A056, A057, A058       |
| V054    | T013 | 390                                                   | A059, A060, A061, A062       |
| V055    | T013 | 559                                                   | A059, A060, A061, A062       |
| V056    | T013 | 560                                                   | A059, A060, A061, A062       |
| V057    | T013 | 561                                                   | A059, A060, A061, A062       |
| V058    | T013 | 1023                                                  | A059, A060, A061, A062       |
| V059    | T013 | 1024                                                  | A059, A060, A061, A062       |
| V060    | T013 | 1025                                                  | A059, A060, A061, A062       |
| V061    | T013 | 1049                                                  | A059, A060, A061, A062       |
| V062    | T013 | 1050                                                  | A059, A060, A061, A062       |
| V063    | T013 | 1051                                                  | A059, A060, A061, A062       |
| V064    | T013 | 1440                                                  | A059, A060, A061, A062       |
| V065    | T014 | initial hold                                          | A063                         |
| V066    | T014 | 503 then M                                            | A064, A065, A066             |
| V067    | T014 | 403 then empty                                        | A064, A065, A066, A067       |
| V068    | T014 | refresh 503 then recovery                             | A064, A065, A066             |
| V069    | T015 | mounted refresh                                       | A068                         |
| V070    | T015 | reordered settlement                                  | A069, A070                   |
| V071    | T015 | navigate away                                         | A068, A071                   |
| V072    | T015 | signout and new account                               | A071, A072                   |
| V073    | T016 | HA                                                    | A073, A074, A075, A079       |
| V074    | T016 | HB                                                    | A073, A076, A079             |
| V075    | T016 | ordinary STAFF frontend plus backend                  | A077, A078, A079             |
| V076    | T017 | insert commit                                         | A080, A081, A082, A083, A084 |
| V077    | T017 | insert rollback                                       | A080, A081, A082, A083, A084 |
| V078    | T017 | repeat with eligible status update                    | A080, A081, A082, A083, A084 |
| V079    | T018 | head replacement commit                               | A085, A086, A087, A088, A089 |
| V080    | T018 | replacement rollback                                  | A085, A088, A089             |
| V081    | T018 | service unlink commit                                 | A085, A088, A089             |
| V082    | T018 | accepting department reassignment commit              | A085, A088, A089             |
| V083    | T019 | held commit with mixed statement snapshots            | A090                         |
| V084    | T020 | 403 after success                                     | A091                         |
| V085    | T021 | authorized current head response                      | A092                         |
| V086    | T022 | retained matrix iterations                            | A093                         |
| V087    | T022 | current Head workspace declaration                    | A094                         |
| V088    | T023 | original empty fixture                                | A095, A096, A097             |
| V089    | T001 | Mounted head loses headOf via current-account refresh | A005, A002, A003             |

For V020 execute independently before writer commit, after former head denial and after successor admission. V022 uses base M; V023 compares entire pre/post analytical DTO after foreign additions; V024 supplies query values without changing fixture; V025 uses HB literal values. In V054–V064, evaluate each viewport and record exact page/container measurements. Use separate V065 initial hold, V066 initial 503/recovery, V067 403/recover to zero and V068 nonempty refresh failure/recovery. V073–V075 use separate credential contexts. V076–V082 preserve writer commit and rollback separately. V086 expands to five named node:test declarations, one per actual actor. Variant V089 measures zero additional overview calls after denied remount, not absence of legitimate earlier calls.

## Final implementation and selection accounting

Implemented 13 new test declarations, three scoped additive groups in the original browser spec, and 13 retained primary selections. The ordinary mock config selects nine slots and an isolated transport mode selects the tenth mocked-browser slot without adding a declaration. Genuine rewrite is one separate selection, native PostgreSQL contributes two, six new API declarations plus one retained nested API selection account for seven, and the existing Unit runner expands to six. The final register includes 94 mandatory assertions, 86 required runtime variant families, three deferred assertions and variants, and one unscored trace alias. Runtime evidence and failures are linked from the execution results.
