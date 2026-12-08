# PG-061 Test Case Specification

All future runtime invocations are **PLANNED — NOT EXECUTED**. Source inspection provides design evidence.

21 unique cases, 19 implementable (5 API, 12 mocked Chromium, 1 genuine rewrite and 1 native), 16 new, two additive, one existing-sufficient and two contract-deferred. 20 planned selections (16 new and four retained). 114 scored entries (104 mandatory primary, 6 mandatory supporting and four deferred), 78 runtime variant entries and two deferred. 106 coverage mappings, 80 edge entries and 21 hypotheses.

## Fixtures and expected values

Fixture N uses six distinct ASCII service names A–F. A has four packages including inactive and private; B has two, C has three; D has a private reusable template only; E and F have neither. A/C inactive. A/C require consultation; A/B/D require agreement; B/C/D/E require payment; D alone requires quote. Requirements footer 2/3/4/1. Full cards six total, two inactive, nine packages, four priced, readiness 67%, two remaining. Chart ordered A4,C3,B2. Provide unique names and valid relation IDs; A's four-package imported population is legal storage and mock data, while management HTTP validation caps the package payload at three. For native SQL and integration select legal two-service fixtures, never reuse the cast-only retained DTOs. Server dates use explicit UTC instants; browser ignores dates for sorting. Prices are configuration labels only. Empty 0/0 produces 0%, meter max one; a filtered-empty view against nonempty N keeps global cards and footer. Multiply or round expected figures independently.

## Assertion register

| Case | ID      | Classification       | Predicate                                                                                                                                     |
| ---- | ------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| T001 | A001.01 | Mandatory primary    | No token redirects to /login with service overview absent.                                                                                    |
| T001 | A001.02 | Mandatory primary    | Signed-in USER redirects to /dashboard with overview absent.                                                                                  |
| T001 | A001.03 | Mandatory primary    | Denied STAFF or ADMIN redirects to /module with overview absent.                                                                              |
| T001 | A002.01 | Mandatory primary    | Authorized ADMIN exposes the Service overview main.                                                                                           |
| T001 | A002.02 | Mandatory primary    | SUPERADMIN exposes the Service overview main.                                                                                                 |
| T002 | A003    | Mandatory primary    | GET /api/services returns 401 for missing, expired, disabled and deleted session actor                                                        |
| T002 | A004    | Mandatory primary    | 403 for USER, STAFF and ADMIN without read                                                                                                    |
| T002 | A005    | Mandatory primary    | 200 for ADMIN explicit services:read and SUPERADMIN                                                                                           |
| T003 | A006    | Mandatory primary    | Eligible management actors receive exact global active and inactive service IDs including unrelated department and no-head service            |
| T003 | A007    | Mandatory primary    | query parameters do not narrow this list                                                                                                      |
| T003 | A008    | Mandatory primary    | no headship or client ownership required                                                                                                      |
| T004 | A009.01 | Mandatory primary    | Raw imagePath key is absent.                                                                                                                  |
| T004 | A009.02 | Mandatory primary    | imageUrl equals the local fixture URL or null as seeded.                                                                                      |
| T004 | A009.03 | Mandatory primary    | Department object keys are exactly code,color,id,name.                                                                                        |
| T004 | A010.01 | Mandatory primary    | Admitted reader receives the exact private template fields and values.                                                                        |
| T004 | A010.02 | Mandatory primary    | Admitted reader receives the inactive private package and stored price.                                                                       |
| T004 | A011    | Mandatory primary    | no member/session data in payload                                                                                                             |
| T005 | A012    | Mandatory primary    | First compare exact rows ordered createdAt DESC and name ASC on shared timestamp                                                              |
| T005 | A013.01 | Mandatory primary    | Package array is ordered by displayOrder then name.                                                                                           |
| T005 | A013.02 | Mandatory primary    | Department array is ordered by name.                                                                                                          |
| T006 | A014    | Mandatory supporting | Snapshot complete owned table populations before request and independently after                                                              |
| T006 | A015    | Mandatory primary    | all domain rows equal                                                                                                                         |
| T006 | A016    | Mandatory primary    | allow known Session.lastActiveAt-only touch on stale session                                                                                  |
| T007 | A017    | Mandatory primary    | Preserve original role selections and guarded screenshots                                                                                     |
| T007 | A018.01 | Mandatory primary    | Total Services card equals 12.                                                                                                                |
| T007 | A018.02 | Mandatory primary    | Service Packages card equals 18.                                                                                                              |
| T007 | A018.03 | Mandatory primary    | Priced Services card displays 10 / 12.                                                                                                        |
| T007 | A018.04 | Mandatory primary    | Readiness displays 83 percent.                                                                                                                |
| T007 | A019.01 | Mandatory primary    | Scoped card figures remain 12, 18, 10 / 12 after filtering.                                                                                   |
| T007 | A019.02 | Mandatory primary    | Full-catalog footer remains 6, 12, 0, 0 with 18 packages and 10 of 12 priced.                                                                 |
| T008 | A020.01 | Mandatory primary    | Readiness displays 0%.                                                                                                                        |
| T008 | A020.02 | Mandatory primary    | Package Distribution displays No packages configured yet.                                                                                     |
| T008 | A020.03 | Mandatory primary    | Requirements displays No services yet.                                                                                                        |
| T009 | A021.01 | Mandatory primary    | Initial HTTP 503 shows Data unavailable in Service figures.                                                                                   |
| T009 | A021.02 | Mandatory primary    | Successful Try again shows 10 / 12.                                                                                                           |
| T009 | A022.01 | Mandatory primary    | Initial error shows Pricing data unavailable.                                                                                                 |
| T009 | A022.02 | Mandatory primary    | Initial error shows Package data unavailable.                                                                                                 |
| T009 | A022.03 | Mandatory primary    | Initial error shows Service data unavailable and no table totals or pagination.                                                               |
| T010 | A023.01 | Mandatory primary    | Total Services is 6.                                                                                                                          |
| T010 | A023.02 | Mandatory primary    | Inactive count is 2.                                                                                                                          |
| T010 | A023.03 | Mandatory primary    | Service Packages is 9.                                                                                                                        |
| T010 | A023.04 | Mandatory primary    | Priced Services is 4 / 6.                                                                                                                     |
| T010 | A023.05 | Mandatory primary    | Readiness displays 67%.                                                                                                                       |
| T010 | A023.06 | Mandatory primary    | Remaining count is 2.                                                                                                                         |
| T010 | A023.07 | Mandatory primary    | Catalog total requirement cells equal 2, 3, 4, 1 independently.                                                                               |
| T010 | A024    | Mandatory primary    | price eligibility is presence of template or any package                                                                                      |
| T011 | A025    | Mandatory primary    | Using fixture N compare ordered bars A,C,B with 4,3,2 packages                                                                                |
| T011 | A026.01 | Mandatory primary    | A tie resolves by name ascending within equal package counts.                                                                                 |
| T011 | A026.02 | Mandatory primary    | Exactly five eligible bars are shown.                                                                                                         |
| T011 | A027.01 | Mandatory primary    | Two distinct package models render Multiple pricing models.                                                                                   |
| T011 | A027.02 | Mandatory primary    | One package model renders the package label, even with an alternate template.                                                                 |
| T011 | A027.03 | Mandatory primary    | Template-only renders the template label.                                                                                                     |
| T011 | A027.04 | Mandatory primary    | Unconfigured renders Not configured.                                                                                                          |
| T012 | A028.01 | Mandatory primary    | Option with repeated department ID renders once.                                                                                              |
| T012 | A028.02 | Mandatory primary    | Department options are in name then ID order.                                                                                                 |
| T012 | A029.01 | Mandatory primary    | Trim and case-fold matching search.                                                                                                           |
| T012 | A029.02 | Mandatory primary    | Description-only token has no table match.                                                                                                    |
| T012 | A029.03 | Mandatory primary    | Configured filter matches template or package presence.                                                                                       |
| T012 | A029.04 | Mandatory primary    | Unconfigured filter matches neither template nor packages.                                                                                    |
| T012 | A029.05 | Mandatory primary    | Empty intersection displays No matching services.                                                                                             |
| T013 | A030    | Mandatory primary    | Check active first then name on unsorted fixture                                                                                              |
| T013 | A031.01 | Mandatory primary    | Page one exact visible service IDs and range 1–10 of 11.                                                                                      |
| T013 | A031.02 | Mandatory primary    | Page two exact visible service ID and range 11–11 of 11.                                                                                      |
| T013 | A032    | Mandatory primary    | filtering resets page                                                                                                                         |
| T013 | A033    | Mandatory primary    | reset clears filters                                                                                                                          |
| T013 | A034    | Mandatory primary    | verify no additional catalog request caused by local controls                                                                                 |
| T014 | A035.01 | Mandatory primary    | Viewport width equals the assigned iteration.                                                                                                 |
| T014 | A035.02 | Mandatory primary    | Document scrollWidth does not exceed clientWidth.                                                                                             |
| T014 | A036.01 | Mandatory primary    | Condensed package, pricing and department text is visible; independent wide cells are hidden.                                                 |
| T014 | A036.02 | Mandatory primary    | Abbreviations are visible.                                                                                                                    |
| T014 | A036.03 | Mandatory primary    | Accessible header names remain Consultation, Agreement, Payment and Quotation.                                                                |
| T014 | A037.01 | Mandatory primary    | Packages, Pricing and Department columns are visible separately.                                                                              |
| T014 | A037.02 | Mandatory primary    | Compact combined line is hidden.                                                                                                              |
| T014 | A038    | Mandatory primary    | flags give Required/Not required text                                                                                                         |
| T015 | A039.01 | Mandatory primary    | Natural Tab reaches both named combobox triggers.                                                                                             |
| T015 | A039.02 | Mandatory primary    | Keyboard opening exposes visible options.                                                                                                     |
| T015 | A039.03 | Mandatory primary    | Escape closes the listbox.                                                                                                                    |
| T015 | A039.04 | Mandatory primary    | Escape restores focus to the exact trigger.                                                                                                   |
| T015 | A039.05 | Mandatory primary    | Keyboard selection changes only the expected table rows.                                                                                      |
| T015 | A040    | Mandatory primary    | reset is conditional                                                                                                                          |
| T015 | A041.01 | Mandatory primary    | Keyboard activates Manage services and reaches /services.                                                                                     |
| T015 | A041.02 | Mandatory primary    | Overview unmounts after navigation.                                                                                                           |
| T015 | A042    | Mandatory primary    | no descendant mutation controls                                                                                                               |
| T016 | A043.01 | Mandatory primary    | Original GET reaches the owned local transport before unmount.                                                                                |
| T016 | A043.02 | Mandatory primary    | Held browser request emits a transport failure after unmount.                                                                                 |
| T016 | A044.01 | Mandatory primary    | Browser consumes obsolete success JSON after the current response in a separate signal-ignoring lane.                                         |
| T016 | A044.02 | Mandatory primary    | Obsolete success does not replace the active rows or readiness.                                                                               |
| T016 | A044.03 | Mandatory primary    | Delivered obsolete error does not replace active rows or add an alert.                                                                        |
| T016 | A045.01 | Mandatory primary    | Account A's overview population clears on portal teardown.                                                                                    |
| T016 | A045.02 | Mandatory primary    | Replacement actor B mounts with exact B rows and no A labels.                                                                                 |
| T017 | A046    | Mandatory primary    | Emit actual supported data-change event after valid catalog                                                                                   |
| T017 | A047    | Mandatory primary    | hold new response and verify old scope while pending                                                                                          |
| T017 | A048.01 | Mandatory primary    | Failed refresh leaves prior exact rows and analytics.                                                                                         |
| T017 | A048.02 | Mandatory primary    | Failed refresh shows alert and visible Try again.                                                                                             |
| T017 | A049    | Mandatory primary    | Try again applies new fixture exactly                                                                                                         |
| T018 | A050    | Mandatory primary    | Use Chromium with synthetic admitted management session through Next rewrite to Express PGlite                                                |
| T018 | A051.01 | Mandatory primary    | Actual rewrite response contains the two independently seeded service IDs.                                                                    |
| T018 | A051.02 | Mandatory primary    | Independent database observer confirms no domain delta.                                                                                       |
| T018 | A052.01 | Mandatory primary    | USER portal route redirects with protected main absent.                                                                                       |
| T018 | A052.02 | Mandatory primary    | Direct USER GET returns 403.                                                                                                                  |
| T018 | A052.03 | Mandatory primary    | Direct anonymous GET returns 401.                                                                                                             |
| T018 | A053    | Mandatory supporting | save browser/Express correlated receipts                                                                                                      |
| T019 | A054.01 | Mandatory supporting | Record actual root and related SQL dispatch ordinals.                                                                                         |
| T019 | A054.02 | Mandatory supporting | Record actual root and related SQL completion ordinals.                                                                                       |
| T019 | A054.03 | Mandatory supporting | Verify query connection and any transaction lifecycle boundaries.                                                                             |
| T019 | A054.04 | Mandatory primary    | Verify independent writer commit or rollback before releasing the held related statement.                                                     |
| T019 | A054.05 | Mandatory primary    | Compare exact held response under measured production topology.                                                                               |
| T019 | A054.06 | Mandatory primary    | Compare exact fresh ordered response.                                                                                                         |
| T019 | A055.01 | Mandatory primary    | Independent observer confirms exact expected writer scope and protected-state equality.                                                       |
| T019 | A055.02 | Mandatory supporting | Record effective isolation and treat mixed-snapshot behavior as characterization.                                                             |
| T020 | A056    | Contract-deferred    | Current service catalog repository declares no explicit transaction/isolation contract                                                        |
| T020 | A057    | Contract-deferred    | product owner must decide whether a joined view must be coherent across related reads before a mandatory mixed-snapshot failure oracle is set |
| T021 | A058    | Contract-deferred    | Client currently forwards typed services without runtime schema validation                                                                    |
| T021 | A059    | Contract-deferred    | decide whether malformed success yields safe error, empty data or session handling                                                            |

## Cases and variants

### T001 Portal admission

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T001/<variant>`.

- [ ] V001 anonymous. A001.01.
- [ ] V002 USER. A001.02.
- [ ] V003 STAFF. A001.03.
- [ ] V004 ADMIN without read. A001.03.
- [ ] V005 ADMIN with read. A002.01.
- [ ] V006 SUPERADMIN. A002.02.

### T002 Independent session and grant

NEW TEST REQUIRED. API. Use the API command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T002/<variant>`.

- [ ] V007 missing token. A003.
- [ ] V008 expired. A003.
- [ ] V009 disabled. A003.
- [ ] V010 deleted. A003.
- [ ] V011 USER. A004.
- [ ] V012 STAFF. A004.
- [ ] V013 ADMIN without grant. A004.
- [ ] V014 ADMIN read. A005.
- [ ] V015 SUPERADMIN. A005.

### T003 Global catalog scope

NEW TEST REQUIRED. API. Use the API command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T003/<variant>`.

- [ ] V016 ADMIN read. A006, A008.
- [ ] V017 SUPERADMIN. A006, A008.
- [ ] V018 query parameter. A006, A007.

### T004 Wire projection

NEW TEST REQUIRED. API. Use the API command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T004/<variant>`.

- [ ] V019 local image. A009.01, A009.02, A011.
- [ ] V020 null image. A009.01, A009.02.
- [ ] V021 private price. A010.01.
- [ ] V022 inactive package. A010.02.
- [ ] V023 unrelated department. A009.03, A011.

### T005 Server ordering

NEW TEST REQUIRED. API. Use the API command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T005/<variant>`.

- [ ] V024 distinct dates. A012.
- [ ] V025 shared date. A012.
- [ ] V026 package order. A013.01.
- [ ] V027 department order. A013.02.

### T006 Read-only protected state

NEW TEST REQUIRED. API. Use the API command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T006/<variant>`.

- [ ] V028 authorized stale session. A014, A015, A016.
- [ ] V029 authorized fresh session. A014, A015.
- [ ] V030 denied role. A014, A015.

### T007 Retained global metrics and filters

ADDITIONAL ASSERTION REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T007/<variant>`.

- [ ] V031 ADMIN desktop. A017, A018.01, A018.02, A018.03, A018.04.
- [ ] V032 ADMIN 390. A017.
- [ ] V033 ADMIN 1280 restored. A017, A019.01, A019.02.
- [ ] V034 SUPERADMIN desktop. A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02.

### T008 Retained empty catalog

EXISTING COVERAGE SUFFICIENT. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T008/<variant>`.

- [ ] V035 ADMIN empty. A020.01, A020.02, A020.03.

### T009 Retained initial failure and retry

ADDITIONAL ASSERTION REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T009/<variant>`.

- [ ] V036 503. A021.01, A022.01, A022.02, A022.03.
- [ ] V037 successful retry. A021.02.

### T010 Numerical mixed catalog

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T010/<variant>`.

- [ ] V038 mixed catalog. A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024.
- [ ] V039 inactive package. A024.
- [ ] V040 private template. A024.
- [ ] V041 template plus packages. A024.

### T011 Distribution and labels

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T011/<variant>`.

- [ ] V042 three bars. A025.
- [ ] V043 six eligible. A026.01, A026.02.
- [ ] V044 multiple models. A027.01.
- [ ] V045 one model. A027.02.
- [ ] V046 template only. A027.03.
- [ ] V047 no configuration. A027.04.

### T012 Department and search contract

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T012/<variant>`.

- [ ] V048 same ID reused. A028.01.
- [ ] V049 different departments. A028.02.
- [ ] V050 case and trim. A029.01.
- [ ] V051 description-only token. A029.02.
- [ ] V052 configured. A029.03.
- [ ] V053 unconfigured. A029.04.
- [ ] V054 no match. A029.05.

### T013 Local ordering and pagination

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T013/<variant>`.

- [ ] V055 11 rows. A030, A031.01, A034.
- [ ] V056 page 2. A031.02, A034.
- [ ] V057 filter reset. A032, A034.
- [ ] V058 clear. A033, A034.
- [ ] V059 single page. A034.

### T014 Requirement marks and responsive table

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T014/<variant>`.

- [ ] V060 390. A035.01, A035.02, A036.01, A036.02, A036.03, A038.
- [ ] V061 639. A035.01, A035.02, A036.01, A036.02, A036.03, A038.
- [ ] V062 640. A035.01, A035.02, A037.01, A037.02, A038.
- [ ] V063 1440. A035.01, A035.02, A037.01, A037.02, A038.

### T015 Keyboard filters and handoff

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T015/<variant>`.

- [ ] V064 390. A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042.
- [ ] V065 1440. A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042.

### T016 Transport cancellation and stale data

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T016/<variant>`.

- [ ] V066 transport abort. A043.01, A043.02.
- [ ] V067 obsolete success. A044.01, A044.02.
- [ ] V068 obsolete failure. A044.03.
- [ ] V069 actor replacement. A045.01, A045.02.

### T017 Retained-data refresh

NEW TEST REQUIRED. Browser. Use the Browser command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T017/<variant>`.

- [ ] V070 pending. A046, A047.
- [ ] V071 failed refresh. A046, A048.01, A048.02.
- [ ] V072 recovered refresh. A046, A049.

### T018 Genuine rewrite

NEW TEST REQUIRED. Rewrite. Use the Rewrite command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T018/<variant>`.

- [ ] V073 ADMIN read. A050, A051.01, A051.02, A053.
- [ ] V074 USER redirect. A052.01.
- [ ] V075 USER direct API. A052.02, A053.
- [ ] V076 anonymous direct API. A052.03, A053.

### T019 Catalog relation consistency characterization

NEW TEST REQUIRED. Native. Use the Native command and observer in the execution plan. Runtime artifact `PG-061/<attempt>/T019/<variant>`.

- [ ] V077 commit. A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02.
- [ ] V078 rollback. A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02.

### T020 Normative mixed snapshot

CONTRACT CLARIFICATION REQUIRED. Contract. Await its contract decision.

- [ ] V079 policy. A056, A057.

### T021 Malformed success

CONTRACT CLARIFICATION REQUIRED. Contract. Await its contract decision.

- [ ] V080 policy. A058, A059.

## Comprehensive Testing Coverage Matrix

| Coverage | Category       | Case | Assertions                                                                | Observer layer |
| -------- | -------------- | ---- | ------------------------------------------------------------------------- | -------------- |
| CV001    | Functional     | T001 | A001.01, A001.02, A001.03, A002.01, A002.02                               | Browser        |
| CV002    | Negative       | T001 | A001.01, A001.02, A001.03, A002.01, A002.02                               | Browser        |
| CV003    | Edge case      | T001 | A001.01, A001.02, A001.03, A002.01, A002.02                               | Browser        |
| CV004    | Recovery       | T001 | A001.01, A001.02, A001.03, A002.01, A002.02                               | Browser        |
| CV005    | Accessibility  | T001 | A001.01, A001.02, A001.03, A002.01, A002.02                               | Browser        |
| CV006    | Functional     | T002 | A003, A004, A005                                                          | API            |
| CV007    | Negative       | T002 | A003, A004, A005                                                          | API            |
| CV008    | Edge case      | T002 | A003, A004, A005                                                          | API            |
| CV009    | Security       | T002 | A003, A004, A005                                                          | API            |
| CV010    | Abuse case     | T002 | A003, A004, A005                                                          | API            |
| CV011    | Data integrity | T002 | A003, A004, A005                                                          | API            |
| CV012    | Integration    | T002 | A003, A004, A005                                                          | API            |
| CV013    | Functional     | T003 | A006, A007, A008                                                          | API            |
| CV014    | Negative       | T003 | A006, A007, A008                                                          | API            |
| CV015    | Edge case      | T003 | A006, A007, A008                                                          | API            |
| CV016    | Security       | T003 | A006, A007, A008                                                          | API            |
| CV017    | Abuse case     | T003 | A006, A007, A008                                                          | API            |
| CV018    | Data integrity | T003 | A006, A007, A008                                                          | API            |
| CV019    | Integration    | T003 | A006, A007, A008                                                          | API            |
| CV020    | Functional     | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV021    | Negative       | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV022    | Edge case      | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV023    | Security       | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV024    | Abuse case     | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV025    | Data integrity | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV026    | Integration    | T004 | A009.01, A009.02, A009.03, A010.01, A010.02, A011                         | API            |
| CV027    | Functional     | T005 | A012, A013.01, A013.02                                                    | API            |
| CV028    | Negative       | T005 | A012, A013.01, A013.02                                                    | API            |
| CV029    | Edge case      | T005 | A012, A013.01, A013.02                                                    | API            |
| CV030    | Security       | T005 | A012, A013.01, A013.02                                                    | API            |
| CV031    | Abuse case     | T005 | A012, A013.01, A013.02                                                    | API            |
| CV032    | Data integrity | T005 | A012, A013.01, A013.02                                                    | API            |
| CV033    | Integration    | T005 | A012, A013.01, A013.02                                                    | API            |
| CV034    | Functional     | T006 | A014, A015, A016                                                          | API            |
| CV035    | Negative       | T006 | A014, A015, A016                                                          | API            |
| CV036    | Edge case      | T006 | A014, A015, A016                                                          | API            |
| CV037    | Security       | T006 | A014, A015, A016                                                          | API            |
| CV038    | Abuse case     | T006 | A014, A015, A016                                                          | API            |
| CV039    | Data integrity | T006 | A014, A015, A016                                                          | API            |
| CV040    | Integration    | T006 | A014, A015, A016                                                          | API            |
| CV041    | Functional     | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | Browser        |
| CV042    | Negative       | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | Browser        |
| CV043    | Edge case      | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | Browser        |
| CV044    | Recovery       | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | Browser        |
| CV045    | Accessibility  | T007 | A017, A018.01, A018.02, A018.03, A018.04, A019.01, A019.02                | Browser        |
| CV046    | Functional     | T008 | A020.01, A020.02, A020.03                                                 | Browser        |
| CV047    | Negative       | T008 | A020.01, A020.02, A020.03                                                 | Browser        |
| CV048    | Edge case      | T008 | A020.01, A020.02, A020.03                                                 | Browser        |
| CV049    | Recovery       | T008 | A020.01, A020.02, A020.03                                                 | Browser        |
| CV050    | Accessibility  | T008 | A020.01, A020.02, A020.03                                                 | Browser        |
| CV051    | Functional     | T009 | A021.01, A021.02, A022.01, A022.02, A022.03                               | Browser        |
| CV052    | Negative       | T009 | A021.01, A021.02, A022.01, A022.02, A022.03                               | Browser        |
| CV053    | Edge case      | T009 | A021.01, A021.02, A022.01, A022.02, A022.03                               | Browser        |
| CV054    | Recovery       | T009 | A021.01, A021.02, A022.01, A022.02, A022.03                               | Browser        |
| CV055    | Accessibility  | T009 | A021.01, A021.02, A022.01, A022.02, A022.03                               | Browser        |
| CV056    | Functional     | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | Browser        |
| CV057    | Negative       | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | Browser        |
| CV058    | Edge case      | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | Browser        |
| CV059    | Recovery       | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | Browser        |
| CV060    | Accessibility  | T010 | A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07, A024       | Browser        |
| CV061    | Functional     | T011 | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | Browser        |
| CV062    | Negative       | T011 | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | Browser        |
| CV063    | Edge case      | T011 | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | Browser        |
| CV064    | Recovery       | T011 | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | Browser        |
| CV065    | Accessibility  | T011 | A025, A026.01, A026.02, A027.01, A027.02, A027.03, A027.04                | Browser        |
| CV066    | Functional     | T012 | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | Browser        |
| CV067    | Negative       | T012 | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | Browser        |
| CV068    | Edge case      | T012 | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | Browser        |
| CV069    | Recovery       | T012 | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | Browser        |
| CV070    | Accessibility  | T012 | A028.01, A028.02, A029.01, A029.02, A029.03, A029.04, A029.05             | Browser        |
| CV071    | Functional     | T013 | A030, A031.01, A031.02, A032, A033, A034                                  | Browser        |
| CV072    | Negative       | T013 | A030, A031.01, A031.02, A032, A033, A034                                  | Browser        |
| CV073    | Edge case      | T013 | A030, A031.01, A031.02, A032, A033, A034                                  | Browser        |
| CV074    | Recovery       | T013 | A030, A031.01, A031.02, A032, A033, A034                                  | Browser        |
| CV075    | Accessibility  | T013 | A030, A031.01, A031.02, A032, A033, A034                                  | Browser        |
| CV076    | Functional     | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | Browser        |
| CV077    | Negative       | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | Browser        |
| CV078    | Edge case      | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | Browser        |
| CV079    | Recovery       | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | Browser        |
| CV080    | Accessibility  | T014 | A035.01, A035.02, A036.01, A036.02, A036.03, A037.01, A037.02, A038       | Browser        |
| CV081    | Functional     | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | Browser        |
| CV082    | Negative       | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | Browser        |
| CV083    | Edge case      | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | Browser        |
| CV084    | Recovery       | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | Browser        |
| CV085    | Accessibility  | T015 | A039.01, A039.02, A039.03, A039.04, A039.05, A040, A041.01, A041.02, A042 | Browser        |
| CV086    | Functional     | T016 | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | Browser        |
| CV087    | Negative       | T016 | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | Browser        |
| CV088    | Edge case      | T016 | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | Browser        |
| CV089    | Recovery       | T016 | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | Browser        |
| CV090    | Accessibility  | T016 | A043.01, A043.02, A044.01, A044.02, A044.03, A045.01, A045.02             | Browser        |
| CV091    | Functional     | T017 | A046, A047, A048.01, A048.02, A049                                        | Browser        |
| CV092    | Negative       | T017 | A046, A047, A048.01, A048.02, A049                                        | Browser        |
| CV093    | Edge case      | T017 | A046, A047, A048.01, A048.02, A049                                        | Browser        |
| CV094    | Recovery       | T017 | A046, A047, A048.01, A048.02, A049                                        | Browser        |
| CV095    | Accessibility  | T017 | A046, A047, A048.01, A048.02, A049                                        | Browser        |
| CV096    | Functional     | T018 | A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053                   | Rewrite        |
| CV097    | Security       | T018 | A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053                   | Rewrite        |
| CV098    | Data integrity | T018 | A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053                   | Rewrite        |
| CV099    | Integration    | T018 | A050, A051.01, A051.02, A052.01, A052.02, A052.03, A053                   | Rewrite        |
| CV100    | Functional     | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | Native         |
| CV101    | Data integrity | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | Native         |
| CV102    | Concurrency    | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | Native         |
| CV103    | Recovery       | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | Native         |
| CV104    | Integration    | T019 | A054.01, A054.02, A054.03, A054.04, A054.05, A054.06, A055.01, A055.02    | Native         |
| CV105    | Edge case      | T020 | A056, A057                                                                | Contract       |
| CV106    | Edge case      | T021 | A058, A059                                                                | Contract       |

No DB mutation is applicable to pure overview interactions. Record permitted auth touches separately. No DOM in API tests, no real persistence claim from mocked browser, no native isolation credit from PGlite. Preserve failure and continue independent variants.

## Unscored compound parents

- A001 → A001.01, A001.02, A001.03
- A002 → A002.01, A002.02
- A009 → A009.01, A009.02, A009.03
- A010 → A010.01, A010.02
- A013 → A013.01, A013.02
- A018 → A018.01, A018.02, A018.03, A018.04
- A019 → A019.01, A019.02
- A020 → A020.01, A020.02, A020.03
- A021 → A021.01, A021.02
- A022 → A022.01, A022.02, A022.03
- A023 → A023.01, A023.02, A023.03, A023.04, A023.05, A023.06, A023.07
- A026 → A026.01, A026.02
- A027 → A027.01, A027.02, A027.03, A027.04
- A028 → A028.01, A028.02
- A029 → A029.01, A029.02, A029.03, A029.04, A029.05
- A031 → A031.01, A031.02
- A035 → A035.01, A035.02
- A036 → A036.01, A036.02, A036.03
- A037 → A037.01, A037.02
- A039 → A039.01, A039.02, A039.03, A039.04, A039.05
- A041 → A041.01, A041.02
- A043 → A043.01, A043.02
- A044 → A044.01, A044.02, A044.03
- A045 → A045.01, A045.02
- A048 → A048.01, A048.02
- A051 → A051.01, A051.02
- A052 → A052.01, A052.02, A052.03
- A054 → A054.01, A054.02, A054.03, A054.04, A054.05, A054.06
- A055 → A055.01, A055.02

## T014–T016 concrete interaction and recovery crosswalk

## Execution fixture crosswalk

| Case      | Actor and fixture                                                                                                                                                                                                          | Independent observer and fail-fast boundary                                                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T001      | Mock one portal session per named role. ADMIN read has services:read and services:read page action only. Denied grant is omitted entirely.                                                                                 | Capture final path, exact main visibility and absence before any authorized catalog content. No exposed overview after denied role.                                                                                                                                                                |
| T002      | Issue actual disposable sessions for each role. Disable or mark deleted after issuing the token, or backdate only expiresAt. Anonymous has no Authorization header.                                                        | Call Express directly once per variant, assert status and that denial contains no services envelope.                                                                                                                                                                                               |
| T003      | Authorized ADMIN read or SUPERADMIN. Seed A active Design, B inactive Operations, and C active with no departments. Use distinct dates newest A, then B, then C.                                                           | GET exact IDs A,B,C. V018 compares the same ordered API response after literal q=absent, page=999 and departmentId=unrelated; query is not consumed.                                                                                                                                               |
| T004      | Use local controlled image metadata, null-image B, private fixed template 1250.50, inactive non-public fixed package 250.25, and unrelated Operations.                                                                     | Assert raw result keys and values on selected record; compare numeric Decimal strings as independently fixed wire values. No external image lookup.                                                                                                                                                |
| T005      | Seed A and B at same UTC instant and C one day older. For A use package names P1/P2 tied at displayOrder 1 and P3 at 0; connect Design and Operations in reverse insertion order.                                          | Exact API arrays A,B,C; P3,P1,P2; Design,Operations. Report each ordering observation separately.                                                                                                                                                                                                  |
| T006      | Shared authorized catalog fixture, one stale and one fresh session, separate denied USER.                                                                                                                                  | Snapshot ordered full disposable tables before/after GET. Check Session equality except allowed lastActiveAt for authenticated stale actor. Observe any touch separately from domain state despite operation denial.                                                                               |
| T007–T009 | Reuse the exact retained mocks and roles in the baseline, extending only the named existing cases.                                                                                                                         | Keep original literal assertions and screenshots as anchors. Scope additive readiness, footer and absence checks to the corresponding regions. Initial 503 must finish before retry.                                                                                                               |
| T010      | ADMIN read, fixture N. In dedicated variants isolate configuration with inactive package, private template, and both on one service.                                                                                       | Check one total contribution per service even when both sources qualify. Full-catalog metrics derive from independent fixture counts above.                                                                                                                                                        |
| T011      | ADMIN read. N for 4/3/2; for cap fixture use A through F with exactly one package each. For the label lanes use two FIXED and RECURRING packages, one FIXED package plus HOURLY template, template-only FIXED, or neither. | Expect A–E and no F in cap case, and exact label per fixture. Check actual accessible progressbar names and count.                                                                                                                                                                                 |
| T012      | ADMIN read. N connects Design to A,B,C and Operations to D,F, with E unassigned. All IDs distinct and order stable.                                                                                                        | Repeated Design option appears once before Operations. Search “ a ” yields A; search for text present in description only yields none. Configured exact table B,D,A,C, unconfigured E,F; Design plus unconfigured yields none. Capture empty state and verify no change to full-catalog analytics. |
| T013      | ADMIN read. Seed S01–S11 in reverse input order with S01 inactive, remaining active; only S04 in Operations.                                                                                                               | First page exact S02–S11; second S01. Selecting Operations from page two gives S04 and 1–1 of 1, clearing restores first page. Assert no extra request due to local controls independently of initial hydration.                                                                                   |
| T017      | ADMIN read on a settled A catalog, then inject a distinct B catalog.                                                                                                                                                       | V070 holds B while A remains; V071 fails B and expects existing A and alert; V072 clicks Try again after V071 and receives B. Assert actual catalog revision receipts and exact visible rows.                                                                                                      |
| T018      | Synthetic ADMIN read with two services A active and B inactive; separate USER and anonymous sessions.                                                                                                                      | Compare exact response and scoped read-only state. Request correlation attaches to actual Next-origin browser GET, not a fixture route or direct SSR operation. USER overview redirect and direct API denial are independent.                                                                      |
| T019      | ADMIN read on shared native-owned fixture; independent writer and observer.                                                                                                                                                | Both V077 and V078 use the original query order and branch-specific exact arrays from the execution plan. Do not release if the actual parent-read checkpoint has not been observed.                                                                                                               |

Every reachable mapped predicate gets its own result and evidence pointer under the named variant. For independent sibling cases, use fresh fixture instances so a timeout, missing locator or missing receipt in one lane only blocks its dependencies.

### Priority lanes

T014 V060–V063 use ADMIN with services:read and fixture N, desktop navigation preference fixed expanded, viewport 390×900, 639×900, 640×900 and 1440×900 respectively. Start on freshly loaded overview with empty filters and active element at body; no interaction needed for initial measurements. Scope to main Service overview, region Service Requirements and table Service requirements. Record DOMRect of main, filter region, table and row A, viewport and scrollWidth/clientWidth. Measure actual container width from its content box, including any shell sidebar and padding; breakpoint is viewport `width < 640px`, not table width. At 390, 639 require visible condensed row A text (4 packages · Multiple pricing models · Design) using N with fixed and recurring A packages and department Design. Verify the hidden wide-cell rects independently of DOM presence. At 640, 1440 require visible separate packages, pricing and department cells. The flag cells in A show Required for consultation and agreement and Not required for payment and quotation. Compare full accessible names and actual layout; viewport changes and measurements add zero business GETs.

T015 V064 and V065 independently mount the same ADMIN and fixture at 390×900 and 1440×900. Tab from document entry to both exact named comboboxes without forcing focus. Activate Filter by department with Enter, verify the visible listbox and Design option, Escape and verify the exact original trigger focused. Reopen, move to Design with Home then ArrowDown with All departments first and Design second, assert Design focused, and Enter. Exact table rows are B,A,C if fixture Design includes only those, with active B before inactive A,C. The selected trigger receives focus and Reset filters appears. Verify pricing list via Tab, Enter, visible options, Escape, exact pricing trigger focus. Use Reset filters via keyboard to show the full catalog and remove reset. Record post-removal active element and Tab reachability of a surviving control rather than requiring focus on removed button. For navigation start in a clean mount, Tab to Manage services, Enter, observe /services and absent overview main. Record destination active element and require the management heading visible and its first actionable control keyboard-reachable. The Link source assigns no explicit destination focus. Do not force replacement focus. Search, filters and reset produce zero additional GET /api/services requests; destination may issue its own catalog GET after the URL changes and is tagged separately. No mutation control is reachable in the overview.

T016 V066 starts with ADMIN and an owned HTTP upstream whose first GET is held before response. Activate navigation away or logout only after independent upstream receipt. Require the Chromium requestfailed cancellation event and independently observe upstream closed/aborted socket when exposed. Ignore Next route prefetch and the destination's own GET by request identity. V067 and V068 start mounted with the same account. Hold the first catalog request; dispatch `new Event("nexus:data-changed")` after mount and allow the second current request to settle. In a separate browser-only signal-ignoring fixture bind the override to /api/services and the first request only. Release the old HTTP 200 in V067 and 503 in V068, await actual response/body completion in Chromium, then allow animation-frame settlement. New rows and analytics remain exact; the old error cannot show an alert. V069 signs out A, verifies the overview is absent and A's session token cleared, then signs in a synthetic admitted actor B with disjoint fixture names in a clean portal mount. Confirm B's exact current rows and no A labels even when A's held response is released. Refresh produces exactly one new catalog request per emitted revision after initial de-duplicated baseline; count and tag actual attempts individually. T017/V070–V072 uses that same event on a settled mount to test pending old values, failed refresh retaining old rows and alert, and Retry applying new rows. Filter values remain local; no route unmount is used for in-place recovery.

Per prior source, `service-overview-page.tsx:59–69,232–440`, `filter-select.tsx:49–59,142–167`, `page-header-link.tsx:34–58`, `use-async-resource.ts:40–76`, and `data-change.ts:5–30` define the interaction. For each width archive DOMRect, accessible matches, active-element IDs, exact displayed arrays and raw network receipt or lifecycle events. Stop descendants only when their own prerequisite fails.
