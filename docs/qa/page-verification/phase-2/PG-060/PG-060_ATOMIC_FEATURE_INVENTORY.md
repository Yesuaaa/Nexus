# PG-060 Atomic Feature Inventory

Source anchors are relative to the repository root. Client and management page files live in `apps/web/src/features/services/pages/`. Public pages live in `apps/web/src/features/public-services/pages/`. The independently mounted APIs are in `apps/api/src/app.ts:97–110`, with business code in `apps/api/src/features/`. All runtime commands in this package are PLANNED — NOT EXECUTED.

33 unique cases, 30 implementable, 199 scored assertions (188 mandatory primary, eight mandatory supporting, three deferred), 160 runtime variants and three deferred entries. Layer totals Unit 3, API 12, Browser 11, Rewrite 1, Native 3, Deferred 3. Dispositions NEW 24, ADD 4, KEEP 2, DEFER 3.

| Family | Layer    | Operation                              | Assertion IDs                                                                                     | Variants                                             |
| ------ | -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| F001   | Unit     | Context parser                         | A001, A002, A003                                                                                  | V001, V002, V003, V004, V005, V006, V007             |
| F002   | Unit     | Guest validation                       | A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03                   | V008, V009, V010, V011, V012, V013, V014             |
| F003   | Unit     | Pricing labels                         | A007.01, A007.02, A008.01, A008.02, A008.03                                                       | V015, V016, V017, V018, V019                         |
| F004   | API      | Public directory exact population      | A009, A010, A011, A012.01, A012.02, A127                                                          | V020, V021, V022, V023, V024, V025, V026             |
| F005   | API      | Public projection and detail           | A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110                            | V027, V028, V029, V030, V031, V032, V033, V034       |
| F006   | API      | Public input boundaries                | A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130                            | V035, V036, V037, V038, V039, V040, V041, V042       |
| F007   | API      | Independent client authorization       | A023.01, A023.02, A024, A025, A026                                                                | V043, V044, V045, V046, V047, V048, V049             |
| F008   | API      | Client eligibility and safe projection | A027, A028, A029, A030, A031, A111, A131                                                          | V050, V051, V052, V053, V054                         |
| F009   | API      | Signed-in binding and snapshots        | A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136 | V055, V056, V057, V058, V059                         |
| F010   | API      | Signed-in malformed and stale targets  | A037, A038                                                                                        | V060, V061, V062, V063, V064, V065                   |
| F011   | API      | Signed-in replay and rollback          | A039, A040, A041, A042.01, A042.02                                                                | V066, V067, V068, V069                               |
| F012   | API      | Guest Terms and persistence            | A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135                                        | V070, V071, V072, V073, V074, V075                   |
| F013   | API      | Guest replay and budgets               | A048, A049, A050, A051, A052, A128                                                                | V076, V077, V078, V079, V080, V081                   |
| F014   | API      | Management permissions                 | A053, A054, A055                                                                                  | V082, V083, V084, V085, V086, V087                   |
| F015   | API      | Management persistence                 | A056, A057, A058, A112, A113, A114                                                                | V088, V089, V089-1, V089-2, V089-3, V089-4, V089-5   |
| F016   | Browser  | Client browse and retry                | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115                                        | V090, V091, V092, V093, V094, V095                   |
| F017   | Browser  | Client package journey                 | A060.01, A060.02, A060.03, A061.01, A061.02                                                       | V096, V097, V098                                     |
| F018   | Browser  | Draft and handoff                      | A062, A063, A064, A065, A066                                                                      | V099, V100, V101, V102, V103, V104, V105             |
| F019   | Browser  | Obsolete detail and teardown           | A067, A068, A069, A070, A071                                                                      | V106, V107, V108                                     |
| F020   | Browser  | Client receipt and cold feedback       | A073, A074.01, A075, A116, A117, A118, A119, A129                                                 | V109, V110, V111, V112                               |
| F021   | Browser  | Public detail and guest form           | A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120                         | V113, V114, V115, V116                               |
| F022   | Browser  | Public catalog async                   | A079, A081.01, A081.02, A121, A122, A132                                                          | V117, V118, V119, V120, V121                         |
| F023   | Browser  | Existing package layout                | A082.01, A082.02                                                                                  | V122, V123, V124, V125, V126, V127, V128, V129, V130 |
| F024   | Browser  | Existing disabled bookings             | A083.01, A083.02                                                                                  | V131                                                 |
| F025   | Browser  | Portal admission                       | A084, A085, A086, A087, A088                                                                      | V132, V133, V134, V135, V136, V137, V138, V139       |
| F026   | Browser  | Management directory and controls      | A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03                                        | V140, V141, V142, V143                               |
| F027   | Rewrite  | Real service journey                   | A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123                | V144, V145, V146, V147, V148                         |
| F028   | Native   | Guest transaction                      | A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124                            | V149, V150, V151                                     |
| F029   | Native   | Signed-in Repeatable Read              | A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133                               | V152, V153                                           |
| F030   | Native   | Public list snapshot characterization  | A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134       | V154, V155                                           |
| F031   | Deferred | ID/slug ambiguity                      | A106                                                                                              | V156                                                 |
| F032   | Deferred | Equal client names                     | A107                                                                                              | V157                                                 |
| F033   | Deferred | Booking freshness                      | A108                                                                                              | V158                                                 |

The scored register is in the case specification. The family identifier is an unscored alias for the corresponding case. Derived source scope: public quote visibility, sender replay, linked consent, authenticated snapshot and management mutation are separate families and use separate persistence oracles.

## Targeted closure cross-references

F021/A077.05 identifies the application-managed first invalid focus target for V113–V116. F026/A090.01–A091.03 maps four widths to independent geometry, keyboard, filter, activation, deletion and permission evidence. F030/A103.01–A105.03, A126 and A134 maps V154–V155 to explicit transaction observer and count gate. The case specification and execution plan contain the exact designs. No scored or unscored IDs were added or removed.
