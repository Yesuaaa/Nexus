# PG-063 test case specification

All runtime commands are **PLANNED — NOT EXECUTED**. T, F, A, V, E, CV and H IDs carry the PG-063 prefix. OLD source conditions retain their original semantics. Proceed when the variant's own prerequisites are met, record primary and supporting results independently, and continue independent variants after failures. Use root /api/workload unless the operation explicitly names a related gate. Every state-changing operation must be followed by the matching independent observer. PG-044 results do not verify this page.

| Case | Feature                                         | Disposition                     | Primary layer | Registration or planned location                       |
| ---- | ----------------------------------------------- | ------------------------------- | ------------- | ------------------------------------------------------ |
| T001 | Portal admission                                | ADDITIONAL ASSERTION REQUIRED   | Browser       | portal-regression.spec.ts                              |
| T002 | Independent head authorization                  | ADDITIONAL ASSERTION REQUIRED   | API           | api-system-regression.test.ts and availability.test.ts |
| T003 | Scoped roster and projection                    | NEW TEST REQUIRED               | API           | apps/api/tests/features/workload/pg063.test.ts         |
| T004 | UTC Monday validator                            | NEW TEST REQUIRED               | Unit          | apps/api/tests/features/workload/pg063-week.test.ts    |
| T005 | Weekly metric precedence                        | NEW TEST REQUIRED               | Unit          | apps/web/test/workload.pg063.test.mjs                  |
| T006 | Department-wide KPI                             | NEW TEST REQUIRED               | Browser       | apps/web/e2e/staff-workload/pg063.spec.ts              |
| T007 | Assignment overlap and picker scope             | NEW TEST REQUIRED               | API           | apps/api/tests/features/workload/pg063.test.ts         |
| T008 | Attendance policy requirements                  | ADDITIONAL ASSERTION REQUIRED   | API           | availability.test.ts                                   |
| T009 | Known calendar commitments                      | ADDITIONAL ASSERTION REQUIRED   | API           | availability.test.ts                                   |
| T010 | Approved leave context                          | NEW TEST REQUIRED               | API           | apps/api/tests/features/workload/pg063.test.ts         |
| T011 | Capacity write and replay                       | ADDITIONAL ASSERTION REQUIRED   | API           | api-system-regression.test.ts capacity child           |
| T012 | Capacity input boundary                         | NEW TEST REQUIRED               | API           | apps/api/tests/features/workload/pg063.test.ts         |
| T013 | Assignment eligibility and ownership            | ADDITIONAL ASSERTION REQUIRED   | API           | request-inbox.test.ts workload child                   |
| T014 | Allocation duration and allowed overcapacity    | NEW TEST REQUIRED               | API           | apps/api/tests/features/workload/pg063.test.ts         |
| T015 | Staffing effects and allowed replacements       | ADDITIONAL ASSERTION REQUIRED   | API           | request-inbox.test.ts workload child                   |
| T016 | Initial load failure recovery                   | EXISTING COVERAGE SUFFICIENT    | Browser       | page-16-regression.spec.ts                             |
| T017 | Capacity failure recovery                       | EXISTING COVERAGE SUFFICIENT    | Browser       | page-16-regression.spec.ts                             |
| T018 | Local search, pagination and filters            | EXISTING COVERAGE SUFFICIENT    | Browser       | page-16-regression.spec.ts                             |
| T019 | Original head workflow and former allocation UI | ADDITIONAL ASSERTION REQUIRED   | Browser       | staff-workload.spec.ts                                 |
| T020 | Keyboard and responsive geometry                | NEW TEST REQUIRED               | Browser       | apps/web/e2e/staff-workload/pg063.spec.ts              |
| T021 | Week lifecycle and obsolete delivery            | NEW TEST REQUIRED               | Browser       | apps/web/e2e/staff-workload/pg063.spec.ts              |
| T022 | Capacity and assignment validation focus        | NEW TEST REQUIRED               | Browser       | apps/web/e2e/staff-workload/pg063.spec.ts              |
| T023 | Operational rewrite boundary                    | NEW TEST REQUIRED               | Rewrite       | apps/web/e2e-integrated/staff-workload.pg063.spec.ts   |
| T024 | Repeatable Read roster and planning snapshot    | NEW TEST REQUIRED               | Native        | apps/api/tests/support/pg063-workload-native.ts        |
| T025 | Capacity write contention and rollback          | NEW TEST REQUIRED               | Native        | apps/api/tests/support/pg063-workload-native.ts        |
| T026 | Assignment, removal, scope transition           | NEW TEST REQUIRED               | Native        | apps/api/tests/support/pg063-workload-native.ts        |
| T027 | Acknowledgement and concurrent attribution      | CONTRACT CLARIFICATION REQUIRED | Contract      | Decision register                                      |
| T028 | Scope freshness and cross-department projection | CONTRACT CLARIFICATION REQUIRED | Contract      | Decision register                                      |
| T029 | Confirmed slots and manual time-off policy      | CONTRACT CLARIFICATION REQUIRED | Contract      | Decision register                                      |
| T030 | Malformed success recovery                      | CONTRACT CLARIFICATION REQUIRED | Contract      | Decision register                                      |

## Case completion checklists

Arrange the legal lane using the fixture register and capture expected versus observed predicate, actor alias, provider and command identity. Check each case against its exact mapped assertion IDs. A runner pass is only runner evidence. Archived path is PG-063/attempt/case/variant with independently named children for visual widths, role iterations, and native commit/rollback. No runtime fact is claimed from this design.

### T001 Portal admission

Trace: workload-page.tsx and its workload components. Runner: portal-regression.spec.ts. Threat H001 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                          |
| --------- | ----------------- | --------------------------------------------- |
| A001      | Mandatory primary | Exact destination or admitted heading         |
| A002      | Mandatory primary | Workload GET present only for admitted lane   |
| A003      | Mandatory primary | Navigation entry follows policy independently |

| Variant | Actor, fixture or operation lane                        | Applicable assertions |
| ------- | ------------------------------------------------------- | --------------------- |
| V001    | anonymous → /login                                      | A001, A002, A003      |
| V002    | USER → /dashboard                                       | A001, A002, A003      |
| V003    | ordinary STAFF → /module                                | A001, A002, A003      |
| V004    | former head → /module                                   | A001, A002, A003      |
| V005    | ADMIN → /module                                         | A001, A002, A003      |
| V006    | SUPERADMIN → /module                                    | A001, A002, A003      |
| V007    | current STAFF head → Settings-independent workload body | A001, A002, A003      |

### T002 Independent head authorization

Trace: workload.controller.ts and workload-read.service.ts. Runner: api-system-regression.test.ts and availability.test.ts. Threat H002 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                |
| --------- | ----------------- | ----------------------------------- |
| A004      | Mandatory primary | Correct 200/401/403                 |
| A005      | Mandatory primary | No unauthorized workload projection |
| A006      | Mandatory primary | No forbidden persistent change      |

| Variant | Actor, fixture or operation lane   | Applicable assertions |
| ------- | ---------------------------------- | --------------------- |
| V008    | GET head valid                     | A004                  |
| V009    | GET no bearer                      | A004, A005, A006      |
| V010    | GET expired access                 | A004, A005, A006      |
| V011    | GET revoked session                | A004, A005, A006      |
| V012    | GET USER                           | A004, A005, A006      |
| V013    | GET STAFF non-head                 | A004, A005, A006      |
| V014    | GET ADMIN                          | A004, A005, A006      |
| V015    | GET SUPERADMIN                     | A004, A005, A006      |
| V016    | GET former head                    | A004, A005, A006      |
| V017    | PUT capacity, no bearer            | A004, A005, A006      |
| V018    | PUT capacity, expired session      | A004, A005, A006      |
| V019    | PUT capacity, USER                 | A004, A005, A006      |
| V020    | PUT capacity, ordinary STAFF       | A004, A005, A006      |
| V021    | PUT capacity, ADMIN                | A004, A005, A006      |
| V022    | PUT capacity, SUPERADMIN           | A004, A005, A006      |
| V023    | PUT capacity, former head          | A004, A005, A006      |
| V024    | PUT assignment, no bearer          | A004, A005, A006      |
| V025    | PUT assignment, expired session    | A004, A005, A006      |
| V026    | PUT assignment, USER               | A004, A005, A006      |
| V027    | PUT assignment, ordinary STAFF     | A004, A005, A006      |
| V028    | PUT assignment, ADMIN              | A004, A005, A006      |
| V029    | PUT assignment, SUPERADMIN         | A004, A005, A006      |
| V030    | PUT assignment, former head        | A004, A005, A006      |
| V031    | DELETE assignment, no bearer       | A004, A005, A006      |
| V032    | DELETE assignment, expired session | A004, A005, A006      |
| V033    | DELETE assignment, USER            | A004, A005, A006      |
| V034    | DELETE assignment, ordinary STAFF  | A004, A005, A006      |
| V035    | DELETE assignment, ADMIN           | A004, A005, A006      |
| V036    | DELETE assignment, SUPERADMIN      | A004, A005, A006      |
| V037    | DELETE assignment, former head     | A004, A005, A006      |

### T003 Scoped roster and projection

Trace: workload.controller.ts and workload-read.service.ts. Runner: apps/api/tests/features/workload/pg063.test.ts. Threat H003 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                               |
| --------- | ----------------- | -------------------------------------------------- |
| A007      | Mandatory primary | Exact ordered eligible employee IDs                |
| A008      | Mandatory primary | Exact selected roster fields                       |
| A009      | Mandatory primary | Eligible account state independent of HR status    |
| A010      | Mandatory primary | Omit projected userId and raw employee relation    |
| A011      | Mandatory primary | Foreign values do not affect rows/aggregate inputs |

| Variant | Actor, fixture or operation lane                        | Applicable assertions        |
| ------- | ------------------------------------------------------- | ---------------------------- |
| V038    | own active/on-leave/inactive Employee with active STAFF | A007, A008, A009, A010, A011 |
| V039    | no account                                              | A007, A008, A009, A010, A011 |
| V040    | disabled/deleted login                                  | A007, A008, A009, A010, A011 |
| V041    | wrong role                                              | A007, A008, A009, A010, A011 |
| V042    | local/foreign team and department                       | A007, A008, A009, A010, A011 |

### T004 UTC Monday validator

Trace: workload.ts / workload.schema.ts. Runner: apps/web/test/workload.pg063.test.mjs. Threat H004 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                 |
| --------- | ----------------- | ---------------------------------------------------- |
| A012      | Mandatory primary | Exact accepted value                                 |
| A013      | Mandatory primary | Appropriate 400 and matching shape or Monday message |

| Variant | Actor, fixture or operation lane | Applicable assertions |
| ------- | -------------------------------- | --------------------- |
| V043    | 2026-11-02                       | A012, A013            |
| V044    | 2026-12-28                       | A012, A013            |
| V045    | 2026-11-03                       | A012, A013            |
| V046    | 2026-02-30                       | A012, A013            |
| V047    | 2026-11-2                        | A012, A013            |
| V048    | undefined                        | A012, A013            |
| V049    | duplicated query values          | A012, A013            |

### T005 Weekly metric precedence

Trace: workload.ts / workload.schema.ts. Runner: apps/web/test/workload.pg063.test.mjs. Threat H005 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                            |
| --------- | ----------------- | ----------------------------------------------- |
| A014      | Mandatory primary | Exact capacity and known hours                  |
| A015      | Mandatory primary | Exact null or independently rounded utilization |
| A016      | Mandatory primary | Exact status priority                           |

| Variant | Actor, fixture or operation lane | Applicable assertions |
| ------- | -------------------------------- | --------------------- |
| V050    | 40/8 and 10 assigned             | A014, A015, A016      |
| V051    | missing capacity                 | A014, A015, A016      |
| V052    | null hours                       | A014, A015, A016      |
| V053    | ON_LEAVE                         | A014, A015, A016      |
| V054    | INACTIVE                         | A014, A015, A016      |
| V055    | 0 capacity/0 load                | A014, A015, A016      |
| V056    | 0 capacity/1 load                | A014, A015, A016      |
| V057    | 89.49%                           | A014, A015, A016      |
| V058    | 89.5%                            | A014, A015, A016      |
| V059    | 100%                             | A014, A015, A016      |
| V060    | above 100%                       | A014, A015, A016      |
| V061    | negative historical net          | A014, A015, A016      |

### T006 Department-wide KPI

Trace: workload-page.tsx and its workload components. Runner: apps/web/e2e/staff-workload/pg063.spec.ts. Threat H006 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                  |
| --------- | ----------------- | ------------------------------------- |
| A017      | Mandatory primary | Exact per-card text                   |
| A018      | Mandatory primary | Weighted utilization and capped meter |
| A019      | Mandatory primary | Correct recorded population           |
| A020      | Mandatory primary | Filters do not alter KPI values       |

| Variant | Actor, fixture or operation lane                      | Applicable assertions  |
| ------- | ----------------------------------------------------- | ---------------------- |
| V062    | Independent weighted cohort                           | A017, A018, A019, A020 |
| V063    | all empty                                             | A017, A018, A019, A020 |
| V064    | all zero capacity                                     | A017, A018, A019, A020 |
| V065    | exclude missing and unknown                           | A017, A018, A019, A020 |
| V066    | filter and paginate while totals stay department-wide | A017, A018, A019, A020 |

### T007 Assignment overlap and picker scope

Trace: workload.controller.ts and workload-read.service.ts. Runner: apps/api/tests/features/workload/pg063.test.ts. Threat H007 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                                        |
| --------- | ----------------- | --------------------------------------------------------------------------- |
| A021      | Mandatory primary | Exact live weekly assignment IDs and hours                                  |
| A022      | Mandatory primary | Exact picker membership                                                     |
| A023      | Mandatory primary | Raw foreign roster attributes only within actually authorized project scope |

| Variant | Actor, fixture or operation lane    | Applicable assertions |
| ------- | ----------------------------------- | --------------------- |
| V067    | Sunday midnight                     | A021, A022, A023      |
| V068    | Sunday noon native date persistence | A021, A022, A023      |
| V069    | Monday equality                     | A021, A022, A023      |
| V070    | earlier end                         | A021, A022, A023      |
| V071    | null bounds                         | A021, A022, A023      |
| V072    | independent project status lanes    | A021, A022, A023      |
| V073    | owned project picker vs foreign     | A021, A022, A023      |

### T008 Attendance policy requirements

Trace: workload.controller.ts and workload-read.service.ts. Runner: availability.test.ts. Threat H008 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate              |
| --------- | ----------------- | --------------------------------- |
| A024      | Mandatory primary | Exact seven labels                |
| A025      | Mandatory primary | Exact daily durations/status/zone |
| A026      | Mandatory primary | Correct known and total values    |
| A027      | Mandatory primary | Availability slots remain null    |

| Variant | Actor, fixture or operation lane | Applicable assertions  |
| ------- | -------------------------------- | ---------------------- |
| V074    | retained midweek switch          | A024, A025, A026, A027 |
| V075    | cancelled policy                 | A024, A025, A026, A027 |
| V076    | missing coverage                 | A024, A025, A026, A027 |
| V077    | explicit rest                    | A024, A025, A026, A027 |
| V078    | separate time zones              | A024, A025, A026, A027 |

### T009 Known calendar commitments

Trace: workload.controller.ts and workload-read.service.ts. Runner: availability.test.ts. Threat H009 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                         |
| --------- | -------------------- | -------------------------------------------- |
| A028      | Mandatory primary    | Exact commitment IDs and original timestamps |
| A029      | Mandatory primary    | Exact overlap pairs                          |
| A030      | Mandatory primary    | No other staff commitment leakage            |
| A031      | Mandatory supporting | Unchanged attendance/policy data             |

| Variant | Actor, fixture or operation lane                                          | Applicable assertions  |
| ------- | ------------------------------------------------------------------------- | ---------------------- |
| V079    | retained UTC window, cancelled/complete/pending and touching/intersecting | A028, A029, A030, A031 |
| V080    | ordinary staff profile                                                    | A028, A029, A030, A031 |
| V081    | head has no Employee linkage                                              | A028, A029, A030, A031 |

### T010 Approved leave context

Trace: workload.controller.ts and workload-read.service.ts. Runner: apps/api/tests/features/workload/pg063.test.ts. Threat H010 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                         |
| --------- | ----------------- | -------------------------------------------- |
| A032      | Mandatory primary | Exact ordered leave labels/minutes and total |
| A033      | Mandatory primary | Correct head conflict boolean                |
| A034      | Mandatory primary | No change to manually stored capacity        |

| Variant | Actor, fixture or operation lane                 | Applicable assertions |
| ------- | ------------------------------------------------ | --------------------- |
| V082    | approved 180+60 minutes                          | A032, A033, A034      |
| V083    | pending and cancelled                            | A032, A033, A034      |
| V084    | foreign and zero-minute                          | A032, A033, A034      |
| V085    | overlapping head meeting at Manila date boundary | A032, A033, A034      |
| V086    | ordinary employee                                | A032, A033, A034      |

### T011 Capacity write and replay

Trace: workload.controller.ts and workload-read.service.ts. Runner: api-system-regression.test.ts capacity child. Threat H011 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                  |
| --------- | -------------------- | ------------------------------------- |
| A035      | Mandatory primary    | Exact response                        |
| A036      | Mandatory primary    | Exact capacity compound key and actor |
| A037      | Mandatory primary    | Exact Employee updatedAt change       |
| A038      | Mandatory primary    | Audit action/row attribution          |
| A039      | Mandatory supporting | Independent protected table equality  |

| Variant | Actor, fixture or operation lane | Applicable assertions        |
| ------- | -------------------------------- | ---------------------------- |
| V087    | retained owner/role/FK group     | A035, A036, A037, A038, A039 |
| V088    | create 40/8                      | A035, A036, A037, A038, A039 |
| V089    | repeat 40/8                      | A035, A036, A037, A038, A039 |
| V090    | change 42.5/0                    | A035, A036, A037, A038, A039 |
| V091    | same Employee next Monday        | A035, A036, A037, A038, A039 |
| V092    | local ON_LEAVE and INACTIVE      | A035, A036, A037, A038, A039 |

### T012 Capacity input boundary

Trace: workload.controller.ts and workload-read.service.ts. Runner: apps/api/tests/features/workload/pg063.test.ts. Threat H012 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                         |
| --------- | ----------------- | -------------------------------------------- |
| A040      | Mandatory primary | Exact status and payload                     |
| A041      | Mandatory primary | No state change after rejected input         |
| A042      | Mandatory primary | Exact legal capacity and allowed audit delta |

| Variant | Actor, fixture or operation lane | Applicable assertions |
| ------- | -------------------------------- | --------------------- |
| V093    | 0/0                              | A040, A041, A042      |
| V094    | 168/168                          | A040, A041, A042      |
| V095    | decimal 37.1/0                   | A040, A041, A042      |
| V096    | -1                               | A040, A041, A042      |
| V097    | 168.01                           | A040, A041, A042      |
| V098    | string                           | A040, A041, A042      |
| V099    | null                             | A040, A041, A042      |
| V100    | time-off excess                  | A040, A041, A042      |
| V101    | malformed week                   | A040, A041, A042      |
| V102    | foreign or missing employee      | A040, A041, A042      |

### T013 Assignment eligibility and ownership

Trace: workload.controller.ts and workload-read.service.ts. Runner: request-inbox.test.ts workload child. Threat H013 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                    |
| --------- | ----------------- | --------------------------------------- |
| A043      | Mandatory primary | Exact 200/404/409                       |
| A044      | Mandatory primary | Exact project/employee write boundaries |
| A045      | Mandatory primary | Exact state/audit after rejection       |
| A046      | Mandatory primary | Scope follows accepted request          |

| Variant | Actor, fixture or operation lane | Applicable assertions  |
| ------- | -------------------------------- | ---------------------- |
| V103    | retained authorized workflow     | A043, A044, A045, A046 |
| V104    | pending workflow                 | A043, A044, A045, A046 |
| V105    | foreign accepted department      | A043, A044, A045, A046 |
| V106    | ON_HOLD/terminal project         | A043, A044, A045, A046 |
| V107    | invalid employee                 | A043, A044, A045, A046 |
| V108    | no previous row                  | A043, A044, A045, A046 |
| V109    | same employee editing            | A043, A044, A045, A046 |
| V110    | unrelated extra payload key      | A043, A044, A045, A046 |

### T014 Allocation duration and allowed overcapacity

Trace: workload.controller.ts and workload-read.service.ts. Runner: apps/api/tests/features/workload/pg063.test.ts. Threat H014 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                 |
| --------- | -------------------- | ------------------------------------ |
| A047      | Mandatory primary    | Exact status                         |
| A048      | Mandatory primary    | Exact persisted dates and full hours |
| A049      | Mandatory primary    | No hidden overcapacity rejection     |
| A050      | Mandatory supporting | Unchanged state on error             |

| Variant | Actor, fixture or operation lane | Applicable assertions  |
| ------- | -------------------------------- | ---------------------- |
| V111    | minimum positive decimal         | A047, A048, A049, A050 |
| V112    | 168                              | A047, A048, A049, A050 |
| V113    | zero                             | A047, A048, A049, A050 |
| V114    | negative                         | A047, A048, A049, A050 |
| V115    | above 168                        | A047, A048, A049, A050 |
| V116    | invalid date shape               | A047, A048, A049, A050 |
| V117    | impossible date                  | A047, A048, A049, A050 |
| V118    | previous Sunday                  | A047, A048, A049, A050 |
| V119    | same Monday                      | A047, A048, A049, A050 |
| V120    | future weeks                     | A047, A048, A049, A050 |

### T015 Staffing effects and allowed replacements

Trace: workload.controller.ts and workload-read.service.ts. Runner: request-inbox.test.ts workload child. Threat H015 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                              |
| --------- | ----------------- | ------------------------------------------------- |
| A051      | Mandatory primary | Exact compound-key membership change              |
| A052      | Mandatory primary | Exact audit/action actor                          |
| A053      | Mandatory primary | Exact allocation event and eligible notice IDs    |
| A054      | Mandatory primary | No project activation or unrelated workflow write |
| A055      | Mandatory primary | Remove emits service log without allocation event |
| A056      | Mandatory primary | Exact access change at shared project gate        |

| Variant | Actor, fixture or operation lane            | Applicable assertions              |
| ------- | ------------------------------------------- | ---------------------------------- |
| V121    | own active allocation                       | A051, A052, A053, A054, A055, A056 |
| V122    | same employee edit                          | A051, A052, A053, A054, A055, A056 |
| V123    | replace former employee with eligible local | A051, A052, A053, A054, A055, A056 |
| V124    | existing destination row                    | A051, A052, A053, A054, A055, A056 |
| V125    | notification actor recipient excluded       | A051, A052, A053, A054, A055, A056 |
| V126    | removal repeat                              | A051, A052, A053, A054, A055, A056 |

### T016 Initial load failure recovery

Trace: workload-page.tsx and its workload components. Runner: page-16-regression.spec.ts. Threat H016 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                    |
| --------- | ----------------- | --------------------------------------- |
| A057      | Mandatory primary | Exact retained alert and Retry behavior |
| A058      | Mandatory primary | Recovery reaches active rows            |

| Variant | Actor, fixture or operation lane                             | Applicable assertions |
| ------- | ------------------------------------------------------------ | --------------------- |
| V127    | original P16-WEB-001 initial 503 then configured GET success | A057, A058            |

### T017 Capacity failure recovery

Trace: workload-page.tsx and its workload components. Runner: page-16-regression.spec.ts. Threat H017 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                |
| --------- | ----------------- | --------------------------------------------------- |
| A059      | Mandatory primary | Exact retained payload, draft and dialog visibility |
| A060      | Mandatory primary | Valid retry closes and refreshes                    |

| Variant | Actor, fixture or operation lane                       | Applicable assertions |
| ------- | ------------------------------------------------------ | --------------------- |
| V128    | original P16-WEB-002 rejected capacity write and retry | A059, A060            |

### T018 Local search, pagination and filters

Trace: workload-page.tsx and its workload components. Runner: page-16-regression.spec.ts. Threat H018 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                                   |
| --------- | ----------------- | ---------------------------------------------------------------------- |
| A061      | Mandatory primary | All original selections, rows and pagination reset predicates retained |

| Variant | Actor, fixture or operation lane                        | Applicable assertions |
| ------- | ------------------------------------------------------- | --------------------- |
| V129    | original P16-WEB-003 name, position, skill, clear       | A061                  |
| V130    | original P16-WEB-004 team and availability intersection | A061                  |

### T019 Original head workflow and former allocation UI

Trace: workload-page.tsx and its workload components. Runner: staff-workload.spec.ts. Threat H019 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                                         |
| --------- | ----------------- | ---------------------------------------------------------------------------- |
| A062      | Mandatory primary | Retained original field values, overlays, geometry and screenshot predicates |
| A063      | Mandatory primary | Actual project label source and no administrative actions                    |

| Variant | Actor, fixture or operation lane           | Applicable assertions |
| ------- | ------------------------------------------ | --------------------- |
| V131    | retained head workflow desktop and 390×844 | A062, A063            |
| V132    | former replacement and removal             | A062, A063            |

### T020 Keyboard and responsive geometry

Trace: workload-page.tsx and its workload components. Runner: apps/web/e2e/staff-workload/pg063.spec.ts. Threat H020 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                                    |
| --------- | ----------------- | ----------------------------------------------------------------------- |
| A064      | Mandatory primary | No document overflow                                                    |
| A065      | Mandatory primary | Inner table viewport can scroll                                         |
| A066      | Mandatory primary | Keyboard row menu becomes visibly actionable                            |
| A067      | Mandatory primary | Escape restores exact surviving opener                                  |
| A068      | Mandatory primary | Confirm dialog focus stays contained                                    |
| A069      | Mandatory primary | Cancel restores surviving trigger                                       |
| A070      | Mandatory primary | Success when trigger disappeared supports continued keyboard navigation |

| Variant | Actor, fixture or operation lane     | Applicable assertions        |
| ------- | ------------------------------------ | ---------------------------- |
| V133    | 390×844, menu and details            | A064, A065, A066, A067       |
| V134    | 390×844, capacity Cancel             | A064, A067, A068, A069       |
| V135    | 390×844, allocation Cancel           | A064, A067, A068, A069       |
| V136    | 390×844, removal Cancel and success  | A064, A067, A068, A069, A070 |
| V137    | 559×900, menu and details            | A064, A065, A066, A067       |
| V138    | 559×900, capacity Cancel             | A064, A067, A068, A069       |
| V139    | 559×900, allocation Cancel           | A064, A067, A068, A069       |
| V140    | 559×900, removal Cancel and success  | A064, A067, A068, A069, A070 |
| V141    | 560×900, menu and details            | A064, A065, A066, A067       |
| V142    | 560×900, capacity Cancel             | A064, A067, A068, A069       |
| V143    | 560×900, allocation Cancel           | A064, A067, A068, A069       |
| V144    | 560×900, removal Cancel and success  | A064, A067, A068, A069, A070 |
| V145    | 767×900, menu and details            | A064, A065, A066, A067       |
| V146    | 767×900, capacity Cancel             | A064, A067, A068, A069       |
| V147    | 767×900, allocation Cancel           | A064, A067, A068, A069       |
| V148    | 767×900, removal Cancel and success  | A064, A067, A068, A069, A070 |
| V149    | 768×900, menu and details            | A064, A065, A066, A067       |
| V150    | 768×900, capacity Cancel             | A064, A067, A068, A069       |
| V151    | 768×900, allocation Cancel           | A064, A067, A068, A069       |
| V152    | 768×900, removal Cancel and success  | A064, A067, A068, A069, A070 |
| V153    | 1440×900, menu and details           | A064, A065, A066, A067       |
| V154    | 1440×900, capacity Cancel            | A064, A067, A068, A069       |
| V155    | 1440×900, allocation Cancel          | A064, A067, A068, A069       |
| V156    | 1440×900, removal Cancel and success | A064, A067, A068, A069, A070 |

### T021 Week lifecycle and obsolete delivery

Trace: workload-page.tsx and its workload components. Runner: apps/web/e2e/staff-workload/pg063.spec.ts. Threat H021 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                              |
| --------- | ----------------- | ------------------------------------------------- |
| A071      | Mandatory primary | Exact current week and drawer teardown            |
| A072      | Mandatory primary | Real transport failure                            |
| A073      | Mandatory primary | Positive obsolete delivery before stale rejection |
| A074      | Mandatory primary | Current data and error unaffected                 |
| A075      | Mandatory primary | Replacement has only own scope                    |

| Variant | Actor, fixture or operation lane      | Applicable assertions |
| ------- | ------------------------------------- | --------------------- |
| V157    | Owned upstream transport cancellation | A071, A072            |
| V158    | Positive obsolete 200 delivery        | A071, A073, A074      |
| V159    | Positive obsolete 503 delivery        | A071, A073, A074      |
| V160    | Actor A teardown → actor B remount    | A075                  |

### T022 Capacity and assignment validation focus

Trace: workload-page.tsx and its workload components. Runner: apps/web/e2e/staff-workload/pg063.spec.ts. Threat H022 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                            |
| --------- | ----------------- | ----------------------------------------------- |
| A076      | Mandatory primary | Exact invalid focus for native constraints      |
| A077      | Mandatory primary | No invalid mutation dispatch                    |
| A078      | Mandatory primary | Actual inline status/alert and preserved inputs |
| A079      | Mandatory primary | One pending request                             |
| A080      | Mandatory primary | Exact retry payload                             |

| Variant | Actor, fixture or operation lane | Applicable assertions |
| ------- | -------------------------------- | --------------------- |
| V161    | blank scheduled                  | A076, A077            |
| V162    | scheduled 169                    | A076, A077            |
| V163    | timeoff above scheduled          | A076, A077            |
| V164    | missing project                  | A076, A077            |
| V165    | missing staff                    | A076, A077            |
| V166    | zero allocation                  | A076, A077            |
| V167    | invalid date                     | A076, A077            |
| V168    | pending rejection then retry     | A078, A079, A080      |

### T023 Operational rewrite boundary

Trace: next.config.ts → app.ts:183. Runner: apps/web/e2e-integrated/staff-workload.pg063.spec.ts. Threat H023 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                                       |
| --------- | -------------------- | ---------------------------------------------------------- |
| A081      | Mandatory primary    | Browser/request receipts match independent Express records |
| A082      | Mandatory primary    | Exact browser read and result                              |
| A083      | Mandatory primary    | Persisted capacity and audit observed via SQL              |
| A084      | Mandatory primary    | Independent denied scope                                   |
| A085      | Mandatory supporting | Protected tables unchanged                                 |

| Variant | Actor, fixture or operation lane                  | Applicable assertions        |
| ------- | ------------------------------------------------- | ---------------------------- |
| V169    | current head real read, capacity save and remount | A081, A082, A083, A084, A085 |
| V170    | foreign/ordinary direct API denial                | A081, A082, A083, A084, A085 |

### T024 Repeatable Read roster and planning snapshot

Trace: workload.controller.ts, db.ts and installed adapter-pg. Runner: apps/api/tests/support/pg063-workload-native.ts. Threat H024 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                                |
| --------- | -------------------- | --------------------------------------------------- |
| A086      | Mandatory primary    | Same actual transaction and PID through all queries |
| A087      | Mandatory primary    | Measured Repeatable Read and established snapshot   |
| A088      | Mandatory primary    | Exact held pre-state and fresh commit/rollback      |
| A089      | Mandatory primary    | Wait does not serialize away intended interleave    |
| A090      | Mandatory supporting | Verified protected-state scope                      |

| Variant | Actor, fixture or operation lane                                                      | Applicable assertions        |
| ------- | ------------------------------------------------------------------------------------- | ---------------------------- |
| V171    | independent writer commit of own capacity, assignment and leave after reader snapshot | A086, A087, A088, A089, A090 |
| V172    | equally shaped writer rollback                                                        | A086, A087, A088, A089, A090 |

### T025 Capacity write contention and rollback

Trace: workload.controller.ts, db.ts and installed adapter-pg. Runner: apps/api/tests/support/pg063-workload-native.ts. Threat H025 and edge rows use the exact IDs below.

| Assertion | Class             | Acceptance predicate                                    |
| --------- | ----------------- | ------------------------------------------------------- |
| A091      | Mandatory primary | Actual Employee guard lock and unique capacity key      |
| A092      | Mandatory primary | Deterministic ordering and exact final saved value      |
| A093      | Mandatory primary | Failure rolls back upsert, Employee timestamp and audit |
| A094      | Mandatory primary | Raw dispatch and completion identities                  |

| Variant | Actor, fixture or operation lane             | Applicable assertions  |
| ------- | -------------------------------------------- | ---------------------- |
| V173    | two same-key writers                         | A091, A092, A093, A094 |
| V174    | failure after upsert before CAPACITY_UPDATED | A091, A092, A093, A094 |
| V175    | independently observed observer and lock     | A091, A092, A093, A094 |

### T026 Assignment, removal, scope transition

Trace: workload.controller.ts, db.ts and installed adapter-pg. Runner: apps/api/tests/support/pg063-workload-native.ts. Threat H026 and edge rows use the exact IDs below.

| Assertion | Class                | Acceptance predicate                                                       |
| --------- | -------------------- | -------------------------------------------------------------------------- |
| A095      | Mandatory primary    | Actual Project/Employee guard order and held lock                          |
| A096      | Mandatory primary    | Exact commit lane allocation/audit/event/notification changes              |
| A097      | Mandatory supporting | Rollback restores protected states                                         |
| A098      | Mandatory primary    | In-flight authorized request distinguished from newly unauthorized request |

| Variant | Actor, fixture or operation lane                           | Applicable assertions  |
| ------- | ---------------------------------------------------------- | ---------------------- |
| V176    | held Project guard and competing update                    | A095, A096, A097, A098 |
| V177    | after upsert/event inject before notification              | A095, A096, A097, A098 |
| V178    | independent supported revocation around authorization gate | A095, A096, A097, A098 |

### T027 Acknowledgement and concurrent attribution

Trace: Functional Discovery and contract register. Runner: Decision register. Threat H027 and edge rows use the exact IDs below.

| Assertion | Class    | Acceptance predicate                                                                         |
| --------- | -------- | -------------------------------------------------------------------------------------------- |
| A099      | Deferred | Decide replay and audit-before semantics without inventing exactly-once or version conflicts |

| Variant | Actor, fixture or operation lane      | Applicable assertions |
| ------- | ------------------------------------- | --------------------- |
| V179    | commit then lost response             | A099                  |
| V180    | simultaneous same-key capacity writes | A099                  |

### T028 Scope freshness and cross-department projection

Trace: Functional Discovery and contract register. Runner: Decision register. Threat H028 and edge rows use the exact IDs below.

| Assertion | Class    | Acceptance predicate                                                                                           |
| --------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| A100      | Deferred | Decide post-auth revocation timing and whether returned former-assignee metadata requires tighter minimization |

| Variant | Actor, fixture or operation lane                    | Applicable assertions |
| ------- | --------------------------------------------------- | --------------------- |
| V181    | headship changes after authorized read              | A100                  |
| V182    | authorized project with previously foreign assignee | A100                  |

### T029 Confirmed slots and manual time-off policy

Trace: Functional Discovery and contract register. Runner: Decision register. Threat H029 and edge rows use the exact IDs below.

| Assertion | Class    | Acceptance predicate                                                                        |
| --------- | -------- | ------------------------------------------------------------------------------------------- |
| A101      | Deferred | Decide future schedule source and whether any approved leave should affect manual capacity. |

| Variant | Actor, fixture or operation lane        | Applicable assertions |
| ------- | --------------------------------------- | --------------------- |
| V183    | Approved leave beside manual time off   | A101                  |
| V184    | No authoritative confirmed roster slots | A101                  |

### T030 Malformed success recovery

Trace: Functional Discovery and contract register. Runner: Decision register. Threat H030 and edge rows use the exact IDs below.

| Assertion | Class    | Acceptance predicate                                     |
| --------- | -------- | -------------------------------------------------------- |
| A102      | Deferred | Decide validated fallback, retention and retry semantics |
| A103      | Deferred | Preserve ordinary network errors                         |

| Variant | Actor, fixture or operation lane   | Applicable assertions |
| ------- | ---------------------------------- | --------------------- |
| V185    | ill-shaped successful workload DTO | A102, A103            |

## Comprehensive Testing Coverage Matrix

Each source-backed applicability row joins its case, controlled variants and full assertion applicability. The plan distinguishes mock frontend checks, real Express mediation and native obligations. Unit metrics need no provider, transaction, UI focus, or database. Source-only and contract rows receive no runtime credit. No browser-only exercise can prove backend authorization. Mutation-free metric cases do not acquire a state-write oracle. Historical provenance and gaps use the existing-test and gaps reports.

| Coverage | Category       | Case | Hypothesis | Scored assertion IDs                     | Variant range | Layer    |
| -------- | -------------- | ---- | ---------- | ---------------------------------------- | ------------- | -------- |
| CV001    | Functional     | T001 | H001       | A001, A002, A003                         | V001–V007     | Browser  |
| CV002    | Negative       | T001 | H001       | A001, A002, A003                         | V001–V007     | Browser  |
| CV003    | Security       | T001 | H001       | A001, A002, A003                         | V001–V007     | Browser  |
| CV004    | Accessibility  | T001 | H001       | A001, A002, A003                         | V001–V007     | Browser  |
| CV005    | Integration    | T001 | H001       | A001, A002, A003                         | V001–V007     | Browser  |
| CV006    | Negative       | T002 | H002       | A004, A005, A006                         | V008–V037     | API      |
| CV007    | Security       | T002 | H002       | A004, A005, A006                         | V008–V037     | API      |
| CV008    | Abuse case     | T002 | H002       | A004, A005, A006                         | V008–V037     | API      |
| CV009    | Data integrity | T002 | H002       | A004, A005, A006                         | V008–V037     | API      |
| CV010    | Integration    | T002 | H002       | A004, A005, A006                         | V008–V037     | API      |
| CV011    | Functional     | T003 | H003       | A007, A008, A009, A010, A011             | V038–V042     | API      |
| CV012    | Edge case      | T003 | H003       | A007, A008, A009, A010, A011             | V038–V042     | API      |
| CV013    | Security       | T003 | H003       | A007, A008, A009, A010, A011             | V038–V042     | API      |
| CV014    | Abuse case     | T003 | H003       | A007, A008, A009, A010, A011             | V038–V042     | API      |
| CV015    | Data integrity | T003 | H003       | A007, A008, A009, A010, A011             | V038–V042     | API      |
| CV016    | Functional     | T004 | H004       | A012, A013                               | V043–V049     | Unit     |
| CV017    | Negative       | T004 | H004       | A012, A013                               | V043–V049     | Unit     |
| CV018    | Edge case      | T004 | H004       | A012, A013                               | V043–V049     | Unit     |
| CV019    | Functional     | T005 | H005       | A014, A015, A016                         | V050–V061     | Unit     |
| CV020    | Edge case      | T005 | H005       | A014, A015, A016                         | V050–V061     | Unit     |
| CV021    | Data integrity | T005 | H005       | A014, A015, A016                         | V050–V061     | Unit     |
| CV022    | Functional     | T006 | H006       | A017, A018, A019, A020                   | V062–V066     | Browser  |
| CV023    | Edge case      | T006 | H006       | A017, A018, A019, A020                   | V062–V066     | Browser  |
| CV024    | Data integrity | T006 | H006       | A017, A018, A019, A020                   | V062–V066     | Browser  |
| CV025    | Accessibility  | T006 | H006       | A017, A018, A019, A020                   | V062–V066     | Browser  |
| CV026    | Integration    | T006 | H006       | A017, A018, A019, A020                   | V062–V066     | Browser  |
| CV027    | Functional     | T007 | H007       | A021, A022, A023                         | V067–V073     | API      |
| CV028    | Edge case      | T007 | H007       | A021, A022, A023                         | V067–V073     | API      |
| CV029    | Security       | T007 | H007       | A021, A022, A023                         | V067–V073     | API      |
| CV030    | Data integrity | T007 | H007       | A021, A022, A023                         | V067–V073     | API      |
| CV031    | Functional     | T008 | H008       | A024, A025, A026, A027                   | V074–V078     | API      |
| CV032    | Edge case      | T008 | H008       | A024, A025, A026, A027                   | V074–V078     | API      |
| CV033    | Data integrity | T008 | H008       | A024, A025, A026, A027                   | V074–V078     | API      |
| CV034    | Integration    | T008 | H008       | A024, A025, A026, A027                   | V074–V078     | API      |
| CV035    | Functional     | T009 | H009       | A028, A029, A030, A031                   | V079–V081     | API      |
| CV036    | Edge case      | T009 | H009       | A028, A029, A030, A031                   | V079–V081     | API      |
| CV037    | Security       | T009 | H009       | A028, A029, A030, A031                   | V079–V081     | API      |
| CV038    | Data integrity | T009 | H009       | A028, A029, A030, A031                   | V079–V081     | API      |
| CV039    | Integration    | T009 | H009       | A028, A029, A030, A031                   | V079–V081     | API      |
| CV040    | Functional     | T010 | H010       | A032, A033, A034                         | V082–V086     | API      |
| CV041    | Edge case      | T010 | H010       | A032, A033, A034                         | V082–V086     | API      |
| CV042    | Security       | T010 | H010       | A032, A033, A034                         | V082–V086     | API      |
| CV043    | Data integrity | T010 | H010       | A032, A033, A034                         | V082–V086     | API      |
| CV044    | Integration    | T010 | H010       | A032, A033, A034                         | V082–V086     | API      |
| CV045    | Functional     | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV046    | Edge case      | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV047    | Security       | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV048    | Data integrity | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV049    | Recovery       | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV050    | Integration    | T011 | H011       | A035, A036, A037, A038, A039             | V087–V092     | API      |
| CV051    | Functional     | T012 | H012       | A040, A041, A042                         | V093–V102     | API      |
| CV052    | Negative       | T012 | H012       | A040, A041, A042                         | V093–V102     | API      |
| CV053    | Edge case      | T012 | H012       | A040, A041, A042                         | V093–V102     | API      |
| CV054    | Abuse case     | T012 | H012       | A040, A041, A042                         | V093–V102     | API      |
| CV055    | Data integrity | T012 | H012       | A040, A041, A042                         | V093–V102     | API      |
| CV056    | Functional     | T013 | H013       | A043, A044, A045, A046                   | V103–V110     | API      |
| CV057    | Negative       | T013 | H013       | A043, A044, A045, A046                   | V103–V110     | API      |
| CV058    | Security       | T013 | H013       | A043, A044, A045, A046                   | V103–V110     | API      |
| CV059    | Abuse case     | T013 | H013       | A043, A044, A045, A046                   | V103–V110     | API      |
| CV060    | Data integrity | T013 | H013       | A043, A044, A045, A046                   | V103–V110     | API      |
| CV061    | Functional     | T014 | H014       | A047, A048, A049, A050                   | V111–V120     | API      |
| CV062    | Negative       | T014 | H014       | A047, A048, A049, A050                   | V111–V120     | API      |
| CV063    | Edge case      | T014 | H014       | A047, A048, A049, A050                   | V111–V120     | API      |
| CV064    | Data integrity | T014 | H014       | A047, A048, A049, A050                   | V111–V120     | API      |
| CV065    | Functional     | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV066    | Negative       | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV067    | Security       | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV068    | Abuse case     | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV069    | Data integrity | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV070    | Integration    | T015 | H015       | A051, A052, A053, A054, A055, A056       | V121–V126     | API      |
| CV071    | Functional     | T016 | H016       | A057, A058                               | V127–V127     | Browser  |
| CV072    | Negative       | T016 | H016       | A057, A058                               | V127–V127     | Browser  |
| CV073    | Recovery       | T016 | H016       | A057, A058                               | V127–V127     | Browser  |
| CV074    | Accessibility  | T016 | H016       | A057, A058                               | V127–V127     | Browser  |
| CV075    | Functional     | T017 | H017       | A059, A060                               | V128–V128     | Browser  |
| CV076    | Negative       | T017 | H017       | A059, A060                               | V128–V128     | Browser  |
| CV077    | Recovery       | T017 | H017       | A059, A060                               | V128–V128     | Browser  |
| CV078    | Accessibility  | T017 | H017       | A059, A060                               | V128–V128     | Browser  |
| CV079    | Functional     | T018 | H018       | A061                                     | V129–V130     | Browser  |
| CV080    | Edge case      | T018 | H018       | A061                                     | V129–V130     | Browser  |
| CV081    | Accessibility  | T018 | H018       | A061                                     | V129–V130     | Browser  |
| CV082    | Functional     | T019 | H019       | A062, A063                               | V131–V132     | Browser  |
| CV083    | Edge case      | T019 | H019       | A062, A063                               | V131–V132     | Browser  |
| CV084    | Recovery       | T019 | H019       | A062, A063                               | V131–V132     | Browser  |
| CV085    | Accessibility  | T019 | H019       | A062, A063                               | V131–V132     | Browser  |
| CV086    | Integration    | T019 | H019       | A062, A063                               | V131–V132     | Browser  |
| CV087    | Functional     | T020 | H020       | A064, A065, A066, A067, A068, A069, A070 | V133–V156     | Browser  |
| CV088    | Edge case      | T020 | H020       | A064, A065, A066, A067, A068, A069, A070 | V133–V156     | Browser  |
| CV089    | Recovery       | T020 | H020       | A064, A065, A066, A067, A068, A069, A070 | V133–V156     | Browser  |
| CV090    | Accessibility  | T020 | H020       | A064, A065, A066, A067, A068, A069, A070 | V133–V156     | Browser  |
| CV091    | Edge case      | T021 | H021       | A071, A072, A073, A074, A075             | V157–V160     | Browser  |
| CV092    | Security       | T021 | H021       | A071, A072, A073, A074, A075             | V157–V160     | Browser  |
| CV093    | Concurrency    | T021 | H021       | A071, A072, A073, A074, A075             | V157–V160     | Browser  |
| CV094    | Recovery       | T021 | H021       | A071, A072, A073, A074, A075             | V157–V160     | Browser  |
| CV095    | Integration    | T021 | H021       | A071, A072, A073, A074, A075             | V157–V160     | Browser  |
| CV096    | Negative       | T022 | H022       | A076, A077, A078, A079, A080             | V161–V168     | Browser  |
| CV097    | Edge case      | T022 | H022       | A076, A077, A078, A079, A080             | V161–V168     | Browser  |
| CV098    | Abuse case     | T022 | H022       | A076, A077, A078, A079, A080             | V161–V168     | Browser  |
| CV099    | Recovery       | T022 | H022       | A076, A077, A078, A079, A080             | V161–V168     | Browser  |
| CV100    | Accessibility  | T022 | H022       | A076, A077, A078, A079, A080             | V161–V168     | Browser  |
| CV101    | Functional     | T023 | H023       | A081, A082, A083, A084, A085             | V169–V170     | Rewrite  |
| CV102    | Security       | T023 | H023       | A081, A082, A083, A084, A085             | V169–V170     | Rewrite  |
| CV103    | Data integrity | T023 | H023       | A081, A082, A083, A084, A085             | V169–V170     | Rewrite  |
| CV104    | Integration    | T023 | H023       | A081, A082, A083, A084, A085             | V169–V170     | Rewrite  |
| CV105    | Security       | T024 | H024       | A086, A087, A088, A089, A090             | V171–V172     | Native   |
| CV106    | Data integrity | T024 | H024       | A086, A087, A088, A089, A090             | V171–V172     | Native   |
| CV107    | Concurrency    | T024 | H024       | A086, A087, A088, A089, A090             | V171–V172     | Native   |
| CV108    | Integration    | T024 | H024       | A086, A087, A088, A089, A090             | V171–V172     | Native   |
| CV109    | Abuse case     | T025 | H025       | A091, A092, A093, A094                   | V173–V175     | Native   |
| CV110    | Data integrity | T025 | H025       | A091, A092, A093, A094                   | V173–V175     | Native   |
| CV111    | Concurrency    | T025 | H025       | A091, A092, A093, A094                   | V173–V175     | Native   |
| CV112    | Recovery       | T025 | H025       | A091, A092, A093, A094                   | V173–V175     | Native   |
| CV113    | Security       | T026 | H026       | A095, A096, A097, A098                   | V176–V178     | Native   |
| CV114    | Abuse case     | T026 | H026       | A095, A096, A097, A098                   | V176–V178     | Native   |
| CV115    | Data integrity | T026 | H026       | A095, A096, A097, A098                   | V176–V178     | Native   |
| CV116    | Concurrency    | T026 | H026       | A095, A096, A097, A098                   | V176–V178     | Native   |
| CV117    | Recovery       | T026 | H026       | A095, A096, A097, A098                   | V176–V178     | Native   |
| CV118    | Data integrity | T027 | H027       | A099                                     | V179–V180     | Contract |
| CV119    | Concurrency    | T027 | H027       | A099                                     | V179–V180     | Contract |
| CV120    | Recovery       | T027 | H027       | A099                                     | V179–V180     | Contract |
| CV121    | Security       | T028 | H028       | A100                                     | V181–V182     | Contract |
| CV122    | Abuse case     | T028 | H028       | A100                                     | V181–V182     | Contract |
| CV123    | Concurrency    | T028 | H028       | A100                                     | V181–V182     | Contract |
| CV124    | Edge case      | T029 | H029       | A101                                     | V183–V184     | Contract |
| CV125    | Data integrity | T029 | H029       | A101                                     | V183–V184     | Contract |
| CV126    | Integration    | T029 | H029       | A101                                     | V183–V184     | Contract |
| CV127    | Negative       | T030 | H030       | A102, A103                               | V185–V185     | Contract |
| CV128    | Recovery       | T030 | H030       | A102, A103                               | V185–V185     | Contract |

## Manifest totals

Thirty unique cases, with 15 new, eight additive, three existing-sufficient and four contract-deferred. The 26 implementable cases use two Unit, eleven API, nine browser, one genuine rewrite and three native primary layers. The registration plan has 15 new and 14 retained parent/file selections. The 103 scored assertions comprise 92 mandatory primary, six mandatory supporting and five deferred. The 185 variant rows comprise 178 required runtime and seven deferred decision rows. Grouped fixture widths or input values in a row are separately evidenced in the applicable run, without counting each as a duplicate atomic assertion. The 30 F IDs are unscored feature crosswalks. The matrix covers 128 category mappings, 185 edge rows and 30 adversarial hypotheses.
