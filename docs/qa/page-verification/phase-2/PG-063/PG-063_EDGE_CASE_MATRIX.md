# PG-063 edge-case matrix

One row per named decision or executable lane. Control state, provider, actor and protected-state scopes are specified in the test plan and case specification. Mapped assertions are scored once even when exercised in multiple iterations. Independent predicates continue after an unrelated failed prerequisite.

| Edge | Variant | Case | Controlled input or state                                                             | Linked predicates                  |
| ---- | ------- | ---- | ------------------------------------------------------------------------------------- | ---------------------------------- |
| E001 | V001    | T001 | anonymous → /login                                                                    | A001, A002, A003                   |
| E002 | V002    | T001 | USER → /dashboard                                                                     | A001, A002, A003                   |
| E003 | V003    | T001 | ordinary STAFF → /module                                                              | A001, A002, A003                   |
| E004 | V004    | T001 | former head → /module                                                                 | A001, A002, A003                   |
| E005 | V005    | T001 | ADMIN → /module                                                                       | A001, A002, A003                   |
| E006 | V006    | T001 | SUPERADMIN → /module                                                                  | A001, A002, A003                   |
| E007 | V007    | T001 | current STAFF head → Settings-independent workload body                               | A001, A002, A003                   |
| E008 | V008    | T002 | GET head valid                                                                        | A004                               |
| E009 | V009    | T002 | GET no bearer                                                                         | A004, A005, A006                   |
| E010 | V010    | T002 | GET expired access                                                                    | A004, A005, A006                   |
| E011 | V011    | T002 | GET revoked session                                                                   | A004, A005, A006                   |
| E012 | V012    | T002 | GET USER                                                                              | A004, A005, A006                   |
| E013 | V013    | T002 | GET STAFF non-head                                                                    | A004, A005, A006                   |
| E014 | V014    | T002 | GET ADMIN                                                                             | A004, A005, A006                   |
| E015 | V015    | T002 | GET SUPERADMIN                                                                        | A004, A005, A006                   |
| E016 | V016    | T002 | GET former head                                                                       | A004, A005, A006                   |
| E017 | V017    | T002 | PUT capacity, no bearer                                                               | A004, A005, A006                   |
| E018 | V018    | T002 | PUT capacity, expired session                                                         | A004, A005, A006                   |
| E019 | V019    | T002 | PUT capacity, USER                                                                    | A004, A005, A006                   |
| E020 | V020    | T002 | PUT capacity, ordinary STAFF                                                          | A004, A005, A006                   |
| E021 | V021    | T002 | PUT capacity, ADMIN                                                                   | A004, A005, A006                   |
| E022 | V022    | T002 | PUT capacity, SUPERADMIN                                                              | A004, A005, A006                   |
| E023 | V023    | T002 | PUT capacity, former head                                                             | A004, A005, A006                   |
| E024 | V024    | T002 | PUT assignment, no bearer                                                             | A004, A005, A006                   |
| E025 | V025    | T002 | PUT assignment, expired session                                                       | A004, A005, A006                   |
| E026 | V026    | T002 | PUT assignment, USER                                                                  | A004, A005, A006                   |
| E027 | V027    | T002 | PUT assignment, ordinary STAFF                                                        | A004, A005, A006                   |
| E028 | V028    | T002 | PUT assignment, ADMIN                                                                 | A004, A005, A006                   |
| E029 | V029    | T002 | PUT assignment, SUPERADMIN                                                            | A004, A005, A006                   |
| E030 | V030    | T002 | PUT assignment, former head                                                           | A004, A005, A006                   |
| E031 | V031    | T002 | DELETE assignment, no bearer                                                          | A004, A005, A006                   |
| E032 | V032    | T002 | DELETE assignment, expired session                                                    | A004, A005, A006                   |
| E033 | V033    | T002 | DELETE assignment, USER                                                               | A004, A005, A006                   |
| E034 | V034    | T002 | DELETE assignment, ordinary STAFF                                                     | A004, A005, A006                   |
| E035 | V035    | T002 | DELETE assignment, ADMIN                                                              | A004, A005, A006                   |
| E036 | V036    | T002 | DELETE assignment, SUPERADMIN                                                         | A004, A005, A006                   |
| E037 | V037    | T002 | DELETE assignment, former head                                                        | A004, A005, A006                   |
| E038 | V038    | T003 | own active/on-leave/inactive Employee with active STAFF                               | A007, A008, A009, A010, A011       |
| E039 | V039    | T003 | no account                                                                            | A007, A008, A009, A010, A011       |
| E040 | V040    | T003 | disabled/deleted login                                                                | A007, A008, A009, A010, A011       |
| E041 | V041    | T003 | wrong role                                                                            | A007, A008, A009, A010, A011       |
| E042 | V042    | T003 | local/foreign team and department                                                     | A007, A008, A009, A010, A011       |
| E043 | V043    | T004 | 2026-11-02                                                                            | A012, A013                         |
| E044 | V044    | T004 | 2026-12-28                                                                            | A012, A013                         |
| E045 | V045    | T004 | 2026-11-03                                                                            | A012, A013                         |
| E046 | V046    | T004 | 2026-02-30                                                                            | A012, A013                         |
| E047 | V047    | T004 | 2026-11-2                                                                             | A012, A013                         |
| E048 | V048    | T004 | undefined                                                                             | A012, A013                         |
| E049 | V049    | T004 | duplicated query values                                                               | A012, A013                         |
| E050 | V050    | T005 | 40/8 and 10 assigned                                                                  | A014, A015, A016                   |
| E051 | V051    | T005 | missing capacity                                                                      | A014, A015, A016                   |
| E052 | V052    | T005 | null hours                                                                            | A014, A015, A016                   |
| E053 | V053    | T005 | ON_LEAVE                                                                              | A014, A015, A016                   |
| E054 | V054    | T005 | INACTIVE                                                                              | A014, A015, A016                   |
| E055 | V055    | T005 | 0 capacity/0 load                                                                     | A014, A015, A016                   |
| E056 | V056    | T005 | 0 capacity/1 load                                                                     | A014, A015, A016                   |
| E057 | V057    | T005 | 89.49%                                                                                | A014, A015, A016                   |
| E058 | V058    | T005 | 89.5%                                                                                 | A014, A015, A016                   |
| E059 | V059    | T005 | 100%                                                                                  | A014, A015, A016                   |
| E060 | V060    | T005 | above 100%                                                                            | A014, A015, A016                   |
| E061 | V061    | T005 | negative historical net                                                               | A014, A015, A016                   |
| E062 | V062    | T006 | Independent weighted cohort                                                           | A017, A018, A019, A020             |
| E063 | V063    | T006 | all empty                                                                             | A017, A018, A019, A020             |
| E064 | V064    | T006 | all zero capacity                                                                     | A017, A018, A019, A020             |
| E065 | V065    | T006 | exclude missing and unknown                                                           | A017, A018, A019, A020             |
| E066 | V066    | T006 | filter and paginate while totals stay department-wide                                 | A017, A018, A019, A020             |
| E067 | V067    | T007 | Sunday midnight                                                                       | A021, A022, A023                   |
| E068 | V068    | T007 | Sunday noon native date persistence                                                   | A021, A022, A023                   |
| E069 | V069    | T007 | Monday equality                                                                       | A021, A022, A023                   |
| E070 | V070    | T007 | earlier end                                                                           | A021, A022, A023                   |
| E071 | V071    | T007 | null bounds                                                                           | A021, A022, A023                   |
| E072 | V072    | T007 | independent project status lanes                                                      | A021, A022, A023                   |
| E073 | V073    | T007 | owned project picker vs foreign                                                       | A021, A022, A023                   |
| E074 | V074    | T008 | retained midweek switch                                                               | A024, A025, A026, A027             |
| E075 | V075    | T008 | cancelled policy                                                                      | A024, A025, A026, A027             |
| E076 | V076    | T008 | missing coverage                                                                      | A024, A025, A026, A027             |
| E077 | V077    | T008 | explicit rest                                                                         | A024, A025, A026, A027             |
| E078 | V078    | T008 | separate time zones                                                                   | A024, A025, A026, A027             |
| E079 | V079    | T009 | retained UTC window, cancelled/complete/pending and touching/intersecting             | A028, A029, A030, A031             |
| E080 | V080    | T009 | ordinary staff profile                                                                | A028, A029, A030, A031             |
| E081 | V081    | T009 | head has no Employee linkage                                                          | A028, A029, A030, A031             |
| E082 | V082    | T010 | approved 180+60 minutes                                                               | A032, A033, A034                   |
| E083 | V083    | T010 | pending and cancelled                                                                 | A032, A033, A034                   |
| E084 | V084    | T010 | foreign and zero-minute                                                               | A032, A033, A034                   |
| E085 | V085    | T010 | overlapping head meeting at Manila date boundary                                      | A032, A033, A034                   |
| E086 | V086    | T010 | ordinary employee                                                                     | A032, A033, A034                   |
| E087 | V087    | T011 | retained owner/role/FK group                                                          | A035, A036, A037, A038, A039       |
| E088 | V088    | T011 | create 40/8                                                                           | A035, A036, A037, A038, A039       |
| E089 | V089    | T011 | repeat 40/8                                                                           | A035, A036, A037, A038, A039       |
| E090 | V090    | T011 | change 42.5/0                                                                         | A035, A036, A037, A038, A039       |
| E091 | V091    | T011 | same Employee next Monday                                                             | A035, A036, A037, A038, A039       |
| E092 | V092    | T011 | local ON_LEAVE and INACTIVE                                                           | A035, A036, A037, A038, A039       |
| E093 | V093    | T012 | 0/0                                                                                   | A040, A041, A042                   |
| E094 | V094    | T012 | 168/168                                                                               | A040, A041, A042                   |
| E095 | V095    | T012 | decimal 37.1/0                                                                        | A040, A041, A042                   |
| E096 | V096    | T012 | -1                                                                                    | A040, A041, A042                   |
| E097 | V097    | T012 | 168.01                                                                                | A040, A041, A042                   |
| E098 | V098    | T012 | string                                                                                | A040, A041, A042                   |
| E099 | V099    | T012 | null                                                                                  | A040, A041, A042                   |
| E100 | V100    | T012 | time-off excess                                                                       | A040, A041, A042                   |
| E101 | V101    | T012 | malformed week                                                                        | A040, A041, A042                   |
| E102 | V102    | T012 | foreign or missing employee                                                           | A040, A041, A042                   |
| E103 | V103    | T013 | retained authorized workflow                                                          | A043, A044, A045, A046             |
| E104 | V104    | T013 | pending workflow                                                                      | A043, A044, A045, A046             |
| E105 | V105    | T013 | foreign accepted department                                                           | A043, A044, A045, A046             |
| E106 | V106    | T013 | ON_HOLD/terminal project                                                              | A043, A044, A045, A046             |
| E107 | V107    | T013 | invalid employee                                                                      | A043, A044, A045, A046             |
| E108 | V108    | T013 | no previous row                                                                       | A043, A044, A045, A046             |
| E109 | V109    | T013 | same employee editing                                                                 | A043, A044, A045, A046             |
| E110 | V110    | T013 | unrelated extra payload key                                                           | A043, A044, A045, A046             |
| E111 | V111    | T014 | minimum positive decimal                                                              | A047, A048, A049, A050             |
| E112 | V112    | T014 | 168                                                                                   | A047, A048, A049, A050             |
| E113 | V113    | T014 | zero                                                                                  | A047, A048, A049, A050             |
| E114 | V114    | T014 | negative                                                                              | A047, A048, A049, A050             |
| E115 | V115    | T014 | above 168                                                                             | A047, A048, A049, A050             |
| E116 | V116    | T014 | invalid date shape                                                                    | A047, A048, A049, A050             |
| E117 | V117    | T014 | impossible date                                                                       | A047, A048, A049, A050             |
| E118 | V118    | T014 | previous Sunday                                                                       | A047, A048, A049, A050             |
| E119 | V119    | T014 | same Monday                                                                           | A047, A048, A049, A050             |
| E120 | V120    | T014 | future weeks                                                                          | A047, A048, A049, A050             |
| E121 | V121    | T015 | own active allocation                                                                 | A051, A052, A053, A054, A055, A056 |
| E122 | V122    | T015 | same employee edit                                                                    | A051, A052, A053, A054, A055, A056 |
| E123 | V123    | T015 | replace former employee with eligible local                                           | A051, A052, A053, A054, A055, A056 |
| E124 | V124    | T015 | existing destination row                                                              | A051, A052, A053, A054, A055, A056 |
| E125 | V125    | T015 | notification actor recipient excluded                                                 | A051, A052, A053, A054, A055, A056 |
| E126 | V126    | T015 | removal repeat                                                                        | A051, A052, A053, A054, A055, A056 |
| E127 | V127    | T016 | original P16-WEB-001 initial 503 then configured GET success                          | A057, A058                         |
| E128 | V128    | T017 | original P16-WEB-002 rejected capacity write and retry                                | A059, A060                         |
| E129 | V129    | T018 | original P16-WEB-003 name, position, skill, clear                                     | A061                               |
| E130 | V130    | T018 | original P16-WEB-004 team and availability intersection                               | A061                               |
| E131 | V131    | T019 | retained head workflow desktop and 390×844                                            | A062, A063                         |
| E132 | V132    | T019 | former replacement and removal                                                        | A062, A063                         |
| E133 | V133    | T020 | 390×844, menu and details                                                             | A064, A065, A066, A067             |
| E134 | V134    | T020 | 390×844, capacity Cancel                                                              | A064, A067, A068, A069             |
| E135 | V135    | T020 | 390×844, allocation Cancel                                                            | A064, A067, A068, A069             |
| E136 | V136    | T020 | 390×844, removal Cancel and success                                                   | A064, A067, A068, A069, A070       |
| E137 | V137    | T020 | 559×900, menu and details                                                             | A064, A065, A066, A067             |
| E138 | V138    | T020 | 559×900, capacity Cancel                                                              | A064, A067, A068, A069             |
| E139 | V139    | T020 | 559×900, allocation Cancel                                                            | A064, A067, A068, A069             |
| E140 | V140    | T020 | 559×900, removal Cancel and success                                                   | A064, A067, A068, A069, A070       |
| E141 | V141    | T020 | 560×900, menu and details                                                             | A064, A065, A066, A067             |
| E142 | V142    | T020 | 560×900, capacity Cancel                                                              | A064, A067, A068, A069             |
| E143 | V143    | T020 | 560×900, allocation Cancel                                                            | A064, A067, A068, A069             |
| E144 | V144    | T020 | 560×900, removal Cancel and success                                                   | A064, A067, A068, A069, A070       |
| E145 | V145    | T020 | 767×900, menu and details                                                             | A064, A065, A066, A067             |
| E146 | V146    | T020 | 767×900, capacity Cancel                                                              | A064, A067, A068, A069             |
| E147 | V147    | T020 | 767×900, allocation Cancel                                                            | A064, A067, A068, A069             |
| E148 | V148    | T020 | 767×900, removal Cancel and success                                                   | A064, A067, A068, A069, A070       |
| E149 | V149    | T020 | 768×900, menu and details                                                             | A064, A065, A066, A067             |
| E150 | V150    | T020 | 768×900, capacity Cancel                                                              | A064, A067, A068, A069             |
| E151 | V151    | T020 | 768×900, allocation Cancel                                                            | A064, A067, A068, A069             |
| E152 | V152    | T020 | 768×900, removal Cancel and success                                                   | A064, A067, A068, A069, A070       |
| E153 | V153    | T020 | 1440×900, menu and details                                                            | A064, A065, A066, A067             |
| E154 | V154    | T020 | 1440×900, capacity Cancel                                                             | A064, A067, A068, A069             |
| E155 | V155    | T020 | 1440×900, allocation Cancel                                                           | A064, A067, A068, A069             |
| E156 | V156    | T020 | 1440×900, removal Cancel and success                                                  | A064, A067, A068, A069, A070       |
| E157 | V157    | T021 | Owned upstream transport cancellation                                                 | A071, A072                         |
| E158 | V158    | T021 | Positive obsolete 200 delivery                                                        | A071, A073, A074                   |
| E159 | V159    | T021 | Positive obsolete 503 delivery                                                        | A071, A073, A074                   |
| E160 | V160    | T021 | Actor A teardown → actor B remount                                                    | A075                               |
| E161 | V161    | T022 | blank scheduled                                                                       | A076, A077                         |
| E162 | V162    | T022 | scheduled 169                                                                         | A076, A077                         |
| E163 | V163    | T022 | timeoff above scheduled                                                               | A076, A077                         |
| E164 | V164    | T022 | missing project                                                                       | A076, A077                         |
| E165 | V165    | T022 | missing staff                                                                         | A076, A077                         |
| E166 | V166    | T022 | zero allocation                                                                       | A076, A077                         |
| E167 | V167    | T022 | invalid date                                                                          | A076, A077                         |
| E168 | V168    | T022 | pending rejection then retry                                                          | A078, A079, A080                   |
| E169 | V169    | T023 | current head real read, capacity save and remount                                     | A081, A082, A083, A084, A085       |
| E170 | V170    | T023 | foreign/ordinary direct API denial                                                    | A081, A082, A083, A084, A085       |
| E171 | V171    | T024 | independent writer commit of own capacity, assignment and leave after reader snapshot | A086, A087, A088, A089, A090       |
| E172 | V172    | T024 | equally shaped writer rollback                                                        | A086, A087, A088, A089, A090       |
| E173 | V173    | T025 | two same-key writers                                                                  | A091, A092, A093, A094             |
| E174 | V174    | T025 | failure after upsert before CAPACITY_UPDATED                                          | A091, A092, A093, A094             |
| E175 | V175    | T025 | independently observed observer and lock                                              | A091, A092, A093, A094             |
| E176 | V176    | T026 | held Project guard and competing update                                               | A095, A096, A097, A098             |
| E177 | V177    | T026 | after upsert/event inject before notification                                         | A095, A096, A097, A098             |
| E178 | V178    | T026 | independent supported revocation around authorization gate                            | A095, A096, A097, A098             |
| E179 | V179    | T027 | commit then lost response                                                             | A099                               |
| E180 | V180    | T027 | simultaneous same-key capacity writes                                                 | A099                               |
| E181 | V181    | T028 | headship changes after authorized read                                                | A100                               |
| E182 | V182    | T028 | authorized project with previously foreign assignee                                   | A100                               |
| E183 | V183    | T029 | Approved leave beside manual time off                                                 | A101                               |
| E184 | V184    | T029 | No authoritative confirmed roster slots                                               | A101                               |
| E185 | V185    | T030 | ill-shaped successful workload DTO                                                    | A102, A103                         |
