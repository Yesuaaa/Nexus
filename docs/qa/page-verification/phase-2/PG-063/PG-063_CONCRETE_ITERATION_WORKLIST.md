# PG-063 concrete iteration worklist

This worklist expands separately described operations. Each row inherits the actor, fixture, declaration, expected predicate and independent observer from its identified case in the approved Test Case Specification, Existing Test Baseline and Unit API E2E Plan. Runtime evidence must independently identify any separately executed child. Sequential checkpoints of one interaction share its iteration unless the approved design describes distinct lanes.

214 distinct concrete runtime iterations cover the 178 approved runtime variant rows. The original 200-row expansion is adjusted by eight explicit role, validation and relationship iterations under V087 and six employee eligibility iterations under V107. V092 retains its two original HR-state iterations. Native V173 expands into writer commit and rollback. V175 is verified in those same executions and is mapped without counting a duplicate run. The seven deferred variant rows remain outside the denominator.

| Iteration | Case | Approved assertions                | Primary layer | Actor or operation lane                                                               |
| --------- | ---- | ---------------------------------- | ------------- | ------------------------------------------------------------------------------------- |
| V001.1    | T001 | A001, A002, A003                   | Browser       | anonymous → /login                                                                    |
| V002.1    | T001 | A001, A002, A003                   | Browser       | USER → /dashboard                                                                     |
| V003.1    | T001 | A001, A002, A003                   | Browser       | ordinary STAFF → /module                                                              |
| V004.1    | T001 | A001, A002, A003                   | Browser       | former head → /module                                                                 |
| V005.1    | T001 | A001, A002, A003                   | Browser       | ADMIN → /module                                                                       |
| V006.1    | T001 | A001, A002, A003                   | Browser       | SUPERADMIN → /module                                                                  |
| V007.1    | T001 | A001, A002, A003                   | Browser       | current STAFF head → Settings-independent workload body                               |
| V008.1    | T002 | A004                               | API           | GET head valid                                                                        |
| V009.1    | T002 | A004, A005, A006                   | API           | GET no bearer                                                                         |
| V010.1    | T002 | A004, A005, A006                   | API           | GET expired access                                                                    |
| V011.1    | T002 | A004, A005, A006                   | API           | GET revoked session                                                                   |
| V012.1    | T002 | A004, A005, A006                   | API           | GET USER                                                                              |
| V013.1    | T002 | A004, A005, A006                   | API           | GET STAFF non-head                                                                    |
| V014.1    | T002 | A004, A005, A006                   | API           | GET ADMIN                                                                             |
| V015.1    | T002 | A004, A005, A006                   | API           | GET SUPERADMIN                                                                        |
| V016.1    | T002 | A004, A005, A006                   | API           | GET former head                                                                       |
| V017.1    | T002 | A004, A005, A006                   | API           | PUT capacity, no bearer                                                               |
| V018.1    | T002 | A004, A005, A006                   | API           | PUT capacity, expired session                                                         |
| V019.1    | T002 | A004, A005, A006                   | API           | PUT capacity, USER                                                                    |
| V020.1    | T002 | A004, A005, A006                   | API           | PUT capacity, ordinary STAFF                                                          |
| V021.1    | T002 | A004, A005, A006                   | API           | PUT capacity, ADMIN                                                                   |
| V022.1    | T002 | A004, A005, A006                   | API           | PUT capacity, SUPERADMIN                                                              |
| V023.1    | T002 | A004, A005, A006                   | API           | PUT capacity, former head                                                             |
| V024.1    | T002 | A004, A005, A006                   | API           | PUT assignment, no bearer                                                             |
| V025.1    | T002 | A004, A005, A006                   | API           | PUT assignment, expired session                                                       |
| V026.1    | T002 | A004, A005, A006                   | API           | PUT assignment, USER                                                                  |
| V027.1    | T002 | A004, A005, A006                   | API           | PUT assignment, ordinary STAFF                                                        |
| V028.1    | T002 | A004, A005, A006                   | API           | PUT assignment, ADMIN                                                                 |
| V029.1    | T002 | A004, A005, A006                   | API           | PUT assignment, SUPERADMIN                                                            |
| V030.1    | T002 | A004, A005, A006                   | API           | PUT assignment, former head                                                           |
| V031.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, no bearer                                                          |
| V032.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, expired session                                                    |
| V033.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, USER                                                               |
| V034.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, ordinary STAFF                                                     |
| V035.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, ADMIN                                                              |
| V036.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, SUPERADMIN                                                         |
| V037.1    | T002 | A004, A005, A006                   | API           | DELETE assignment, former head                                                        |
| V038.1    | T003 | A007, A008, A009, A010, A011       | API           | own active/on-leave/inactive Employee with active STAFF                               |
| V039.1    | T003 | A007, A008, A009, A010, A011       | API           | no account                                                                            |
| V040.1    | T003 | A007, A008, A009, A010, A011       | API           | disabled account                                                                      |
| V040.2    | T003 | A007, A008, A009, A010, A011       | API           | deleted account                                                                       |
| V041.1    | T003 | A007, A008, A009, A010, A011       | API           | wrong role                                                                            |
| V042.1    | T003 | A007, A008, A009, A010, A011       | API           | local/foreign team and department                                                     |
| V043.1    | T004 | A012, A013                         | Unit          | 2026-11-02                                                                            |
| V044.1    | T004 | A012, A013                         | Unit          | 2026-12-28                                                                            |
| V045.1    | T004 | A012, A013                         | Unit          | 2026-11-03                                                                            |
| V046.1    | T004 | A012, A013                         | Unit          | 2026-02-30                                                                            |
| V047.1    | T004 | A012, A013                         | Unit          | 2026-11-2                                                                             |
| V048.1    | T004 | A012, A013                         | Unit          | undefined                                                                             |
| V049.1    | T004 | A012, A013                         | Unit          | duplicated query values                                                               |
| V050.1    | T005 | A014, A015, A016                   | Unit          | 40/8 and 10 assigned                                                                  |
| V051.1    | T005 | A014, A015, A016                   | Unit          | missing capacity                                                                      |
| V052.1    | T005 | A014, A015, A016                   | Unit          | null hours                                                                            |
| V053.1    | T005 | A014, A015, A016                   | Unit          | ON_LEAVE                                                                              |
| V054.1    | T005 | A014, A015, A016                   | Unit          | INACTIVE                                                                              |
| V055.1    | T005 | A014, A015, A016                   | Unit          | 0 capacity/0 load                                                                     |
| V056.1    | T005 | A014, A015, A016                   | Unit          | 0 capacity/1 load                                                                     |
| V057.1    | T005 | A014, A015, A016                   | Unit          | 89.49%                                                                                |
| V058.1    | T005 | A014, A015, A016                   | Unit          | 89.5%                                                                                 |
| V059.1    | T005 | A014, A015, A016                   | Unit          | 100%                                                                                  |
| V060.1    | T005 | A014, A015, A016                   | Unit          | above 100%                                                                            |
| V061.1    | T005 | A014, A015, A016                   | Unit          | negative historical net                                                               |
| V062.1    | T006 | A017, A018, A019, A020             | Browser       | Independent weighted cohort                                                           |
| V063.1    | T006 | A017, A018, A019, A020             | Browser       | all empty                                                                             |
| V064.1    | T006 | A017, A018, A019, A020             | Browser       | all zero capacity                                                                     |
| V065.1    | T006 | A017, A018, A019, A020             | Browser       | exclude missing and unknown                                                           |
| V066.1    | T006 | A017, A018, A019, A020             | Browser       | filter and paginate while totals stay department-wide                                 |
| V067.1    | T007 | A021, A022, A023                   | API           | Sunday midnight                                                                       |
| V068.1    | T007 | A021, A022, A023                   | API           | Sunday noon native date persistence                                                   |
| V069.1    | T007 | A021, A022, A023                   | API           | Monday equality                                                                       |
| V070.1    | T007 | A021, A022, A023                   | API           | earlier end                                                                           |
| V071.1    | T007 | A021, A022, A023                   | API           | null bounds                                                                           |
| V072.1    | T007 | A021, A022, A023                   | API           | independent project status lanes                                                      |
| V073.1    | T007 | A021, A022, A023                   | API           | owned project picker vs foreign                                                       |
| V074.1    | T008 | A024, A025, A026, A027             | API           | retained midweek switch                                                               |
| V075.1    | T008 | A024, A025, A026, A027             | API           | cancelled policy                                                                      |
| V076.1    | T008 | A024, A025, A026, A027             | API           | missing coverage                                                                      |
| V077.1    | T008 | A024, A025, A026, A027             | API           | explicit rest                                                                         |
| V078.1    | T008 | A024, A025, A026, A027             | API           | separate time zones                                                                   |
| V079.1    | T009 | A028, A029, A030, A031             | API           | retained UTC window, cancelled/complete/pending and touching/intersecting             |
| V080.1    | T009 | A028, A029, A030, A031             | API           | ordinary staff profile                                                                |
| V081.1    | T009 | A028, A029, A030, A031             | API           | head has no Employee linkage                                                          |
| V082.1    | T010 | A032, A033, A034                   | API           | approved 180+60 minutes                                                               |
| V083.1    | T010 | A032, A033, A034                   | API           | pending request                                                                       |
| V083.2    | T010 | A032, A033, A034                   | API           | cancelled request                                                                     |
| V084.1    | T010 | A032, A033, A034                   | API           | foreign employee with approved minutes                                                |
| V084.2    | T010 | A032, A033, A034                   | API           | local approved day with zero minutes                                                  |
| V085.1    | T010 | A032, A033, A034                   | API           | overlapping head meeting at Manila date boundary                                      |
| V086.1    | T010 | A032, A033, A034                   | API           | ordinary employee                                                                     |
| V087.1    | T011 | A035, A036, A037, A038, A039       | API           | USER denied                                                                           |
| V087.2    | T011 | A035, A036, A037, A038, A039       | API           | ADMIN denied                                                                          |
| V087.3    | T011 | A035, A036, A037, A038, A039       | API           | SUPERADMIN denied                                                                     |
| V087.4    | T011 | A035, A036, A037, A038, A039       | API           | non-Monday                                                                            |
| V087.5    | T011 | A035, A036, A037, A038, A039       | API           | impossible date                                                                       |
| V087.6    | T011 | A035, A036, A037, A038, A039       | API           | scheduled hours negative                                                              |
| V087.7    | T011 | A035, A036, A037, A038, A039       | API           | scheduled hours above 168                                                             |
| V087.8    | T011 | A035, A036, A037, A038, A039       | API           | scheduled hours wrong type                                                            |
| V087.9    | T011 | A035, A036, A037, A038, A039       | API           | time off exceeds scheduled                                                            |
| V087.10   | T011 | A035, A036, A037, A038, A039       | API           | foreign employee                                                                      |
| V087.11   | T011 | A035, A036, A037, A038, A039       | API           | employee without linked account                                                       |
| V088.1    | T011 | A035, A036, A037, A038, A039       | API           | create 40/8                                                                           |
| V089.1    | T011 | A035, A036, A037, A038, A039       | API           | repeat 40/8                                                                           |
| V090.1    | T011 | A035, A036, A037, A038, A039       | API           | change 42.5/0                                                                         |
| V091.1    | T011 | A035, A036, A037, A038, A039       | API           | same Employee next Monday                                                             |
| V092.1    | T011 | A035, A036, A037, A038, A039       | API           | same-department ON_LEAVE with active login                                            |
| V092.2    | T011 | A035, A036, A037, A038, A039       | API           | same-department INACTIVE with active login                                            |
| V093.1    | T012 | A040, A041, A042                   | API           | 0/0                                                                                   |
| V094.1    | T012 | A040, A041, A042                   | API           | 168/168                                                                               |
| V095.1    | T012 | A040, A041, A042                   | API           | decimal 37.1/0                                                                        |
| V096.1    | T012 | A040, A041, A042                   | API           | -1                                                                                    |
| V097.1    | T012 | A040, A041, A042                   | API           | 168.01                                                                                |
| V098.1    | T012 | A040, A041, A042                   | API           | string                                                                                |
| V099.1    | T012 | A040, A041, A042                   | API           | null                                                                                  |
| V100.1    | T012 | A040, A041, A042                   | API           | time-off excess                                                                       |
| V101.1    | T012 | A040, A041, A042                   | API           | malformed week                                                                        |
| V102.1    | T012 | A040, A041, A042                   | API           | foreign employee                                                                      |
| V102.2    | T012 | A040, A041, A042                   | API           | missing employee                                                                      |
| V103.1    | T013 | A043, A044, A045, A046             | API           | retained authorized workflow                                                          |
| V104.1    | T013 | A043, A044, A045, A046             | API           | pending workflow                                                                      |
| V105.1    | T013 | A043, A044, A045, A046             | API           | foreign accepted department                                                           |
| V106.1    | T013 | A043, A044, A045, A046             | API           | ON_HOLD project                                                                       |
| V106.2    | T013 | A043, A044, A045, A046             | API           | terminal project                                                                      |
| V107.1    | T013 | A043, A044, A045, A046             | API           | ON_LEAVE employee                                                                     |
| V107.2    | T013 | A043, A044, A045, A046             | API           | INACTIVE employee                                                                     |
| V107.3    | T013 | A043, A044, A045, A046             | API           | foreign-department employee                                                           |
| V107.4    | T013 | A043, A044, A045, A046             | API           | employee without login                                                                |
| V107.5    | T013 | A043, A044, A045, A046             | API           | employee linked to USER                                                               |
| V107.6    | T013 | A043, A044, A045, A046             | API           | employee with deleted login                                                           |
| V107.7    | T013 | A043, A044, A045, A046             | API           | employee with disabled login                                                          |
| V108.1    | T013 | A043, A044, A045, A046             | API           | no previous row                                                                       |
| V109.1    | T013 | A043, A044, A045, A046             | API           | same employee editing                                                                 |
| V110.1    | T013 | A043, A044, A045, A046             | API           | unrelated extra payload key                                                           |
| V111.1    | T014 | A047, A048, A049, A050             | API           | minimum positive decimal                                                              |
| V112.1    | T014 | A047, A048, A049, A050             | API           | 168                                                                                   |
| V113.1    | T014 | A047, A048, A049, A050             | API           | zero                                                                                  |
| V114.1    | T014 | A047, A048, A049, A050             | API           | negative                                                                              |
| V115.1    | T014 | A047, A048, A049, A050             | API           | above 168                                                                             |
| V116.1    | T014 | A047, A048, A049, A050             | API           | invalid date shape                                                                    |
| V117.1    | T014 | A047, A048, A049, A050             | API           | impossible date                                                                       |
| V118.1    | T014 | A047, A048, A049, A050             | API           | previous Sunday                                                                       |
| V119.1    | T014 | A047, A048, A049, A050             | API           | same Monday                                                                           |
| V120.1    | T014 | A047, A048, A049, A050             | API           | future weeks                                                                          |
| V121.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | own active allocation                                                                 |
| V122.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | same employee edit                                                                    |
| V123.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | replace former employee with eligible local                                           |
| V124.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | existing destination row                                                              |
| V125.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | notification actor recipient excluded                                                 |
| V126.1    | T015 | A051, A052, A053, A054, A055, A056 | API           | removal repeat                                                                        |
| V127.1    | T016 | A057, A058                         | Browser       | original P16-WEB-001 initial 503 then configured GET success                          |
| V128.1    | T017 | A059, A060                         | Browser       | original P16-WEB-002 rejected capacity write and retry                                |
| V129.1    | T018 | A061                               | Browser       | name search                                                                           |
| V129.2    | T018 | A061                               | Browser       | position search                                                                       |
| V129.3    | T018 | A061                               | Browser       | specialty search                                                                      |
| V129.4    | T018 | A061                               | Browser       | clear and return to page one                                                          |
| V130.1    | T018 | A061                               | Browser       | original P16-WEB-004 team and availability intersection                               |
| V131.1    | T019 | A062, A063                         | Browser       | baseline viewport before line 371                                                     |
| V131.2    | T019 | A062, A063                         | Browser       | 390×844 from line 371                                                                 |
| V131.3    | T019 | A062, A063                         | Browser       | restored baseline viewport from line 387                                              |
| V131.4    | T019 | A062, A063                         | Browser       | 390×844 from line 461                                                                 |
| V132.1    | T019 | A062, A063                         | Browser       | former-assignee replacement                                                           |
| V132.2    | T019 | A062, A063                         | Browser       | former-assignee removal                                                               |
| V133.1    | T020 | A064, A065, A066, A067             | Browser       | 390×844, menu and details                                                             |
| V134.1    | T020 | A064, A067, A068, A069             | Browser       | 390×844, capacity Cancel                                                              |
| V135.1    | T020 | A064, A067, A068, A069             | Browser       | 390×844, allocation Cancel                                                            |
| V136.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V136.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V137.1    | T020 | A064, A065, A066, A067             | Browser       | 559×900, menu and details                                                             |
| V138.1    | T020 | A064, A067, A068, A069             | Browser       | 559×900, capacity Cancel                                                              |
| V139.1    | T020 | A064, A067, A068, A069             | Browser       | 559×900, allocation Cancel                                                            |
| V140.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V140.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V141.1    | T020 | A064, A065, A066, A067             | Browser       | 560×900, menu and details                                                             |
| V142.1    | T020 | A064, A067, A068, A069             | Browser       | 560×900, capacity Cancel                                                              |
| V143.1    | T020 | A064, A067, A068, A069             | Browser       | 560×900, allocation Cancel                                                            |
| V144.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V144.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V145.1    | T020 | A064, A065, A066, A067             | Browser       | 767×900, menu and details                                                             |
| V146.1    | T020 | A064, A067, A068, A069             | Browser       | 767×900, capacity Cancel                                                              |
| V147.1    | T020 | A064, A067, A068, A069             | Browser       | 767×900, allocation Cancel                                                            |
| V148.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V148.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V149.1    | T020 | A064, A065, A066, A067             | Browser       | 768×900, menu and details                                                             |
| V150.1    | T020 | A064, A067, A068, A069             | Browser       | 768×900, capacity Cancel                                                              |
| V151.1    | T020 | A064, A067, A068, A069             | Browser       | 768×900, allocation Cancel                                                            |
| V152.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V152.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V153.1    | T020 | A064, A065, A066, A067             | Browser       | 1440×900, menu and details                                                            |
| V154.1    | T020 | A064, A067, A068, A069             | Browser       | 1440×900, capacity Cancel                                                             |
| V155.1    | T020 | A064, A067, A068, A069             | Browser       | 1440×900, allocation Cancel                                                           |
| V156.1    | T020 | A064, A067, A068, A069, A070       | Browser       | Cancel restores surviving opener                                                      |
| V156.2    | T020 | A064, A067, A068, A069, A070       | Browser       | Confirmed removal checks surviving controls                                           |
| V157.1    | T021 | A071, A072                         | Browser       | Owned upstream transport cancellation                                                 |
| V158.1    | T021 | A071, A073, A074                   | Browser       | Positive obsolete 200 delivery                                                        |
| V159.1    | T021 | A071, A073, A074                   | Browser       | Positive obsolete 503 delivery                                                        |
| V160.1    | T021 | A075                               | Browser       | Actor A teardown → actor B remount                                                    |
| V161.1    | T022 | A076, A077                         | Browser       | blank scheduled                                                                       |
| V162.1    | T022 | A076, A077                         | Browser       | scheduled 169                                                                         |
| V163.1    | T022 | A076, A077                         | Browser       | timeoff above scheduled                                                               |
| V164.1    | T022 | A076, A077                         | Browser       | missing project                                                                       |
| V165.1    | T022 | A076, A077                         | Browser       | missing staff                                                                         |
| V166.1    | T022 | A076, A077                         | Browser       | zero allocation                                                                       |
| V167.1    | T022 | A076, A077                         | Browser       | invalid date                                                                          |
| V168.1    | T022 | A078, A079, A080                   | Browser       | pending rejection then retry                                                          |
| V169.1    | T023 | A081, A082, A083, A084, A085       | Rewrite       | current head real read, capacity save and remount                                     |
| V170.1    | T023 | A081, A082, A083, A084, A085       | Rewrite       | foreign head target denial                                                            |
| V170.2    | T023 | A081, A082, A083, A084, A085       | Rewrite       | ordinary STAFF denial                                                                 |
| V171.1    | T024 | A086, A087, A088, A089, A090       | Native        | independent writer commit of own capacity, assignment and leave after reader snapshot |
| V172.1    | T024 | A086, A087, A088, A089, A090       | Native        | equally shaped writer rollback                                                        |
| V173.1    | T025 | A091, A092, A093, A094             | Native        | independent writer commits while Employee guard holds                                 |
| V173.2    | T025 | A091, A092, A093, A094             | Native        | independent writer rolls back while Employee guard holds                              |
| V174.1    | T025 | A091, A092, A093, A094             | Native        | failure after upsert before CAPACITY_UPDATED                                          |
| V176.1    | T026 | A095, A096, A097, A098             | Native        | held Project guard and competing update                                               |
| V177.1    | T026 | A095, A096, A097, A098             | Native        | after upsert/event inject before notification                                         |
| V178.1    | T026 | A095, A096, A097, A098             | Native        | independent supported revocation around authorization gate                            |

V175 maps to V173.1 and V173.2. The independent observation of the actual guard lock is scored under V175 and executed within those two already-counted iterations.

## Case fixture, runner and observer bindings

Resolve each iteration's exact oracle via its A IDs in the approved specification. For original browser source expressions and screenshot multiplicity, use the Existing Test Baseline line and concrete lane boundaries. Denials require both the exact response and protected persistence where mapped. Browser checks require actual DOM, computed visibility, focus, request or response observations, and the saved per-attempt receipts. A blocked prerequisite leaves its dependent observations unreached.

| Cases                        | Actual declared selection                                                     | Fixture and independent observer                                                                                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T001                         | portal-regression.spec.ts, five original selections with additive lane steps  | Synthetic portal role, current/former head and anonymous browser contexts. Observe location, DOM navigation in relevant shell and workload request stream.                                                         |
| T002, T008, T009             | availability.test.ts, one retained parent with named additive children        | Owned Express/PGlite with authorization, attendance and calendar fixtures. Exact response and raw persisted snapshots. T002 also maps original negatives in API-system parent.                                     |
| T003, T007, T010, T012, T014 | pg063.test.ts, five named top-level API selections                            | Owned per-case Express/PGlite fixtures. Seeded actor, employee, project, calendar and policy sets listed in case and plan. Ordered response, persisted JSON/SQL, allowed deltas or whole-table protected equality. |
| T004, T005                   | pg063-week.test.ts and workload.pg063.test.mjs                                | Fixed dates, direct validator errors and pure workload fixtures with literal independent numeric expectations.                                                                                                     |
| T006, T020, T021, T022       | pg063.spec.ts, four mocked Chromium selections                                | Named cohort, responsive fixture, hold-capable local stub, obsolete response controls and native validation forms. Observe request events, positive body delivery, visible rows and exact keyboard focus.          |
| T011                         | api-system-regression.test.ts, existing parent with named capacity child      | Original roles and scoped rejected inputs, six added success iterations, exact audit/delta/raw protected-state comparison.                                                                                         |
| T013, T015                   | request-inbox.test.ts, retained workload child and its two PG-063 descendants | Current head, local/foreign actors, mixed workflow and project status fixtures. Exact API responses, raw snapshots, notifications, allocation history and independent Projects GET.                                |
| T016–T018                    | page-16-regression.spec.ts, four original browser selections                  | Retained load failure, draft retry, search variants, page reset and team/availability fixture. Original Mocked Chromium assertions retained.                                                                       |
| T019                         | staff-workload.spec.ts, original head and former-fixture selections           | Original desktop and 390px journeys, screenshots, former replacement/removal, plus project label and absent administrative filters.                                                                                |
| T023                         | staff-workload.pg063.spec.ts and pg063-rewrite.ts                             | Real browser, Next rewrite, Express then owned PGlite. Browser and backend receipts matched to raw data observation, independent direct denials and protected tables.                                              |
| T024–T026                    | pg063-workload-native.ts by explicit Read, Capacity, Assignment selection     | Fresh native catalog per selection. Independent reader, writer and observer, original Prisma statement trace and lock/snapshot oracles, raw persisted comparisons.                                                 |

The selection grouping above gives the expected reachability for every row via its case. Actual dependent gaps are listed in the final verification and execution results.

## Runtime outcome by concrete iteration

| Iteration | Case | Outcome  | Primary evidence                          | Observation or dependency                                                                                                 |
| --------- | ---- | -------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| V001.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V002.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V003.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V004.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V005.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V006.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V007.1    | T001 | VERIFIED | evidence-T001-mock-attempt-1.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V008.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V009.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V010.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V011.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V012.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V013.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V014.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V015.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V016.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V017.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V018.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V019.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V020.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V021.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V022.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V023.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V024.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V025.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V026.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V027.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V028.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V029.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V030.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V031.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V032.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V033.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V034.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V035.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V036.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V037.1    | T002 | VERIFIED | evidence-T002-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V038.1    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V039.1    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V040.1    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V040.2    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V041.1    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V042.1    | T003 | VERIFIED | evidence-T003-attempt-1.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V043.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V044.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V045.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V046.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V047.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V048.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V049.1    | T004 | VERIFIED | evidence-T004-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V050.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V051.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V052.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V053.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V054.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V055.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V056.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V057.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V058.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V059.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V060.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V061.1    | T005 | VERIFIED | evidence-T005-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V062.1    | T006 | VERIFIED | evidence-mock-runtime-attempt-5.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V063.1    | T006 | VERIFIED | evidence-mock-runtime-attempt-5.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V064.1    | T006 | VERIFIED | evidence-mock-runtime-attempt-5.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V065.1    | T006 | VERIFIED | evidence-mock-runtime-attempt-5.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V066.1    | T006 | VERIFIED | evidence-mock-runtime-attempt-5.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V067.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V068.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V069.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V070.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V071.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V072.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V073.1    | T007 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V074.1    | T008 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V075.1    | T008 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V076.1    | T008 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V077.1    | T008 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V078.1    | T008 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V079.1    | T009 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V080.1    | T009 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V081.1    | T009 | VERIFIED | evidence-T008-T009-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V082.1    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V083.1    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V083.2    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V084.1    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V084.2    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V085.1    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V086.1    | T010 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.2    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.3    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.4    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.5    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.6    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.7    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.8    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.9    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.10   | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V087.11   | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V088.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V089.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V090.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V091.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V092.1    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V092.2    | T011 | VERIFIED | evidence-T011-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V093.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V094.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V095.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V096.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V097.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V098.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V099.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V100.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V101.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V102.1    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V102.2    | T012 | VERIFIED | evidence-T012-attempt-2.txt               | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V103.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V104.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V105.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V106.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V106.2    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.2    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.3    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.4    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.5    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.6    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V107.7    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V108.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V109.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V110.1    | T013 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V111.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V112.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V113.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V114.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V115.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V116.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V117.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V118.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V119.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V120.1    | T014 | VERIFIED | evidence-T007-T010-T014-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V121.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V122.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V123.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V124.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V125.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V126.1    | T015 | VERIFIED | evidence-T013-T015-attempt-2.txt          | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V127.1    | T016 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V128.1    | T017 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V129.1    | T018 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V129.2    | T018 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V129.3    | T018 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V129.4    | T018 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V130.1    | T018 | VERIFIED | evidence-mock-runtime-attempt-3.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V131.1    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V131.2    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V131.3    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V131.4    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V132.1    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V132.2    | T019 | VERIFIED | evidence-mock-runtime-attempt-6.txt       | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V133.1    | T020 | VERIFIED | evidence-T020-T022-isolated-attempt-4.txt | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V134.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V135.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V136.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V136.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V137.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Expected keyboard destination did not become reachable. Dependent dialog checks were not reached.                         |
| V138.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V139.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V140.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V140.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V141.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Expected keyboard destination did not become reachable. Dependent dialog checks were not reached.                         |
| V142.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V143.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V144.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V144.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V145.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Expected keyboard destination did not become reachable. Dependent dialog checks were not reached.                         |
| V146.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V147.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V148.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V148.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V149.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Expected keyboard destination did not become reachable. Dependent dialog checks were not reached.                         |
| V150.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V151.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V152.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V152.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V153.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Expected keyboard destination did not become reachable. Dependent dialog checks were not reached.                         |
| V154.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V155.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V156.1    | T020 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Original keyboard activation failed. Independent containment and dismissal passed in evidence-T020-support-attempt-1.txt. |
| V156.2    | T020 | PARTIAL  | evidence-T020-removal-attempt-1.txt       | Keyboard confirmation and continued navigation passed after independent setup. The row opener survived.                   |
| V157.1    | T021 | VERIFIED | evidence-T020-T022-mock-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V158.1    | T021 | VERIFIED | evidence-T020-T022-mock-attempt-2.txt     | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V159.1    | T021 | PARTIAL  | evidence-T020-T022-mock-attempt-2.txt     | Independent response or replacement evidence passed. Initial keyboard details prerequisite failed.                        |
| V160.1    | T021 | VERIFIED | evidence-T021-support-attempt-2.txt       | Replacement actor and roster loaded, and previously open details and old roster row disappeared.                          |
| V161.1    | T022 | VERIFIED | evidence-T020-T022-isolated-attempt-4.txt | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V162.1    | T022 | VERIFIED | evidence-T022-support-attempt-2.txt       | Downstream keyboard predicates passed after independent pointer setup. Original keyboard opening failure retained.        |
| V163.1    | T022 | VERIFIED | evidence-T022-support-attempt-3.txt       | Downstream keyboard predicates passed after independent pointer setup. Original keyboard opening failure retained.        |
| V164.1    | T022 | FAIL     | evidence-T022-assignment-attempt-1.txt    | Zero writes; exact visible Project focus failed.                                                                          |
| V165.1    | T022 | FAIL     | evidence-T020-T022-isolated-attempt-4.txt | Visible Staff combobox did not receive exact focus.                                                                       |
| V166.1    | T022 | VERIFIED | evidence-T022-assignment-attempt-1.txt    | Downstream keyboard predicates passed after independent pointer setup. Original keyboard opening failure retained.        |
| V167.1    | T022 | VERIFIED | evidence-T022-assignment-attempt-1.txt    | Downstream keyboard predicates passed after independent pointer setup. Original keyboard opening failure retained.        |
| V168.1    | T022 | VERIFIED | evidence-T022-support-attempt-3.txt       | Downstream keyboard predicates passed after independent pointer setup. Original keyboard opening failure retained.        |
| V169.1    | T023 | VERIFIED | evidence-rewrite-attempt-4.txt            | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V170.1    | T023 | VERIFIED | evidence-rewrite-attempt-4.txt            | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V170.2    | T023 | VERIFIED | evidence-rewrite-attempt-4.txt            | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V171.1    | T024 | VERIFIED | evidence-native-Read-attempt-4.txt        | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V172.1    | T024 | VERIFIED | evidence-native-Read-attempt-4.txt        | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V173.1    | T025 | VERIFIED | evidence-native-T024-T025-attempt-2.txt   | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V173.2    | T025 | VERIFIED | evidence-native-T024-T025-attempt-2.txt   | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V174.1    | T025 | VERIFIED | evidence-native-T024-T025-attempt-2.txt   | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V176.1    | T026 | VERIFIED | evidence-native-Assignment-attempt-4.txt  | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V177.1    | T026 | VERIFIED | evidence-native-Assignment-attempt-4.txt  | Mapped runtime predicates passed in the indicated attempt.                                                                |
| V178.1    | T026 | VERIFIED | evidence-native-Assignment-attempt-4.txt  | Mapped runtime predicates passed in the indicated attempt.                                                                |
