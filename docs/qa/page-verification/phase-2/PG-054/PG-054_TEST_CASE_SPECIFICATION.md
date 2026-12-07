# PG-054 Test Case Specification

Phase 2.1 static design. Every future runtime operation in this report is **PLANNED — NOT EXECUTED**. IDs are local to PG-054. Routes and methods are literal unless a placeholder is shown.

33 unique cases, 32 implementable, 28 new declarations and selections, 4 retained declarations and selections, zero additive groups and zero multi-selection primary cases. Primary selections by layer are 2 Unit, 16 Express/PGlite, 10 mocked Chromium, 1 actual rewrite and 3 native PostgreSQL. There are 282 atomic predicates (199 primary, 82 supporting, zero supplemental and 1 deferred), 205 required variants, zero trace aliases, 330 coverage rows, 33 edge rows and 33 hypotheses.

| Case | Behavior                           | Primary layer     | Disposition                     | Required variant IDs                                                         |
| ---- | ---------------------------------- | ----------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| T001 | Typed identity                     | Unit              | NEW TEST REQUIRED               | V001, V002, V003, V004, V005, V006                                           |
| T002 | Plan validation                    | Unit              | NEW TEST REQUIRED               | V007, V008, V009, V010, V011, V012, V013, V184, V185                         |
| T003 | Session and role admission         | Express/PGlite    | NEW TEST REQUIRED               | V014, V015, V016, V017, V018, V019, V020, V021, V022                         |
| T004 | Typed lookup and collision         | Express/PGlite    | NEW TEST REQUIRED               | V023, V024, V025, V026, V027, V028, V029                                     |
| T005 | Relationship scope                 | Express/PGlite    | NEW TEST REQUIRED               | V030, V031, V032, V033, V034, V035, V036                                     |
| T006 | Detailed projection and order      | Express/PGlite    | NEW TEST REQUIRED               | V037, V038, V039, V040, V041, V042, V043, V044, V045, V046, V186, V187, V188 |
| T007 | Plan save and stale version        | Express/PGlite    | NEW TEST REQUIRED               | V047, V048, V049, V050, V051, V052, V053, V054, V189                         |
| T008 | Task creation                      | Express/PGlite    | NEW TEST REQUIRED               | V055, V056, V057, V058, V059                                                 |
| T009 | Task moves and parent binding      | Express/PGlite    | NEW TEST REQUIRED               | V060, V061, V062, V063, V064, V065, V066                                     |
| T010 | Columns                            | Express/PGlite    | NEW TEST REQUIRED               | V067, V068, V069, V070, V071, V072, V073                                     |
| T011 | Team lead                          | Express/PGlite    | NEW TEST REQUIRED               | V074, V075, V076, V077, V078                                                 |
| T012 | Lifecycle                          | Express/PGlite    | NEW TEST REQUIRED               | V079, V080, V081, V082, V083, V084, V085, V086                               |
| T013 | Change request review              | Express/PGlite    | NEW TEST REQUIRED               | V087, V088, V089, V090, V091, V190, V191                                     |
| T014 | Cancellation request review        | Express/PGlite    | NEW TEST REQUIRED               | V092, V093, V094, V095, V096, V192                                           |
| T015 | Note creation and revision         | Express/PGlite    | NEW TEST REQUIRED               | V097, V098, V099, V100, V101, V102                                           |
| T016 | Note decisions                     | Express/PGlite    | NEW TEST REQUIRED               | V103, V104, V105, V106, V107, V108, V193, V194, V195, V196, V197             |
| T017 | Deliverable metadata and review    | Express/PGlite    | NEW TEST REQUIRED               | V109, V110, V111, V112, V113, V114, V115                                     |
| T018 | Attachment lifecycle               | Express/PGlite    | NEW TEST REQUIRED               | V116, V117, V118, V119, V120, V121, V122, V198, V199, V200, V201             |
| T019 | Retained browser detail error      | Mocked Chromium   | EXISTING COVERAGE SUFFICIENT    | V123                                                                         |
| T020 | Retained browser USER denial       | Mocked Chromium   | EXISTING COVERAGE SUFFICIENT    | V124                                                                         |
| T021 | Portal roles and detail navigation | Mocked Chromium   | NEW TEST REQUIRED               | V125, V126, V127, V128, V129, V130, V131                                     |
| T022 | Detail abort and stale response    | Mocked Chromium   | NEW TEST REQUIRED               | V132, V133, V134, V135, V136, V137                                           |
| T023 | Retained plan edit                 | Mocked Chromium   | EXISTING COVERAGE SUFFICIENT    | V138                                                                         |
| T024 | Retained status interaction        | Mocked Chromium   | EXISTING COVERAGE SUFFICIENT    | V139                                                                         |
| T025 | Responsive interaction             | Mocked Chromium   | NEW TEST REQUIRED               | V140, V141, V142, V143, V144, V145, V146                                     |
| T026 | Board interaction                  | Mocked Chromium   | NEW TEST REQUIRED               | V147, V148, V149, V150, V151, V152                                           |
| T027 | Notes and requests interaction     | Mocked Chromium   | NEW TEST REQUIRED               | V153, V154, V155, V156, V157, V158                                           |
| T028 | Deliverable interaction            | Mocked Chromium   | NEW TEST REQUIRED               | V159, V160, V161, V162, V163, V164                                           |
| T029 | Actual detail rewrite              | Actual rewrite    | NEW TEST REQUIRED               | V165, V166, V167, V168, V169, V170, V202                                     |
| T030 | Native detail snapshot             | Native PostgreSQL | NEW TEST REQUIRED               | V171, V172, V173, V174, V175, V203, V204                                     |
| T031 | Native plan contention             | Native PostgreSQL | NEW TEST REQUIRED               | V176, V177, V178, V179, V205                                                 |
| T032 | Native note revision contention    | Native PostgreSQL | NEW TEST REQUIRED               | V180, V181, V182, V183                                                       |
| T033 | Acknowledgement contract           | Contract          | CONTRACT CLARIFICATION REQUIRED | Deferred                                                                     |

## Execution and completion checklist

### T001 Typed identity

- Source — workspace-identity.ts parseWorkspaceIdentity.
- Fixture — Call actual freshly transpiled module through apps/web test loader or API Vitest-independent Node runner; synthetic IDs g and p.
- Planned selection — apps/api/tests/pg054-workspace-detail.unit.test.ts, exact PG-054-T001 marker.
- Observer — Invoke the real imported helper on fixture data and assert returned shape or the typed HTTP error status.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T001 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                | Assert exact applicable subset          | Evidence            |
| ------- | ------------------------------ | --------------------------------------- | ------------------- |
| V001    | group:pg054-shared             | A001 kind group and id pg054-shared     | `T001/lane-01.json` |
| V002    | ungrouped-project:pg054-shared | A002 kind ungrouped-project and same id | `T001/lane-02.json` |
| V003    | pg054-shared                   | A003 null kind                          | `T001/lane-03.json` |
| V004    | bad:pg054-shared               | A004 400                                | `T001/lane-04.json` |
| V005    | group:                         | A005 400                                | `T001/lane-05.json` |
| V006    | group:a:b                      | A006 400                                | `T001/lane-06.json` |

### T002 Plan validation

- Source — project-plan.validation.ts validateEditablePlan.
- Fixture — Call actual API module via compiled Node runner; valid plan with phase p1 and task t1.
- Planned selection — apps/api/tests/pg054-workspace-detail.unit.test.ts, exact PG-054-T002 marker.
- Observer — Invoke the real imported helper on fixture data and assert returned shape or the typed HTTP error status.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T002 attempt and evidence before changing its case outcome.

| Variant | Perform or vary         | Assert exact applicable subset | Evidence            |
| ------- | ----------------------- | ------------------------------ | ------------------- |
| V007    | one named phase         | A007 exact parsed plan         | `T002/lane-01.json` |
| V008    | zero phases             | A008 400                       | `T002/lane-02.json` |
| V009    | 21 phases               | A009 400                       | `T002/lane-03.json` |
| V010    | 51 tasks in one phase   | A010 400                       | `T002/lane-04.json` |
| V011    | duplicate phase/task ID | A011 400                       | `T002/lane-05.json` |
| V012    | blank phase title       | A012 400                       | `T002/lane-06.json` |
| V013    | blank task title        | A013 400                       | `T002/lane-07.json` |

### T003 Session and role admission

- Source — project-workspace.controller.ts GET /:id; auth.middleware.ts; workspace-access.ts getStaffContext.
- Fixture — Issue real synthetic sessions for S,H,USER,ADMIN,SUPERADMIN; real group G; before/after domain and separate Session delta.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T003 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T003 attempt and evidence before changing its case outcome.

| Variant | Perform or vary      | Assert exact applicable subset     | Evidence            |
| ------- | -------------------- | ---------------------------------- | ------------------- |
| V014    | missing bearer       | A014 401                           | `T003/lane-01.json` |
| V015    | malformed bearer     | A015 401                           | `T003/lane-02.json` |
| V016    | expired session      | A016 401                           | `T003/lane-03.json` |
| V017    | disabled account     | A017 401                           | `T003/lane-04.json` |
| V018    | soft-deleted account | A018 401                           | `T003/lane-05.json` |
| V019    | USER                 | A019 403                           | `T003/lane-06.json` |
| V020    | ADMIN                | A020 403                           | `T003/lane-07.json` |
| V021    | SUPERADMIN           | A021 403                           | `T003/lane-08.json` |
| V022    | current H            | A022 200 with session-only changes | `T003/lane-09.json` |

### T004 Typed lookup and collision

- Source — workspace-details.service.ts getProjectWorkspace.
- Fixture — Create group and ungrouped project with same raw ID in distinct tables and both visible to H; seed visible member with distinct label.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T004 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T004 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                       | Assert exact applicable subset      | Evidence            |
| ------- | ------------------------------------- | ----------------------------------- | ------------------- |
| V023    | typed group                           | A023 only group member p1           | `T004/lane-01.json` |
| V024    | typed ungrouped                       | A024 only collision project         | `T004/lane-02.json` |
| V025    | bare collision                        | A025 visible group takes precedence | `T004/lane-03.json` |
| V026    | unknown group                         | A026 bounded 404                    | `T004/lane-04.json` |
| V027    | foreign typed project                 | A027 bounded 404                    | `T004/lane-05.json` |
| V028    | malformed ID                          | A028 400                            | `T004/lane-06.json` |
| V029    | grouped member under ungrouped prefix | A029 404                            | `T004/lane-07.json` |

### T005 Relationship scope

- Source — workspace-access.ts workspaceReadWhere; workspace-details.service.ts.
- Fixture — H heads A but belongs to B; S assigned p1 and foreign p3; S2 only department A; independent actor and project readbacks.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T005 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T005 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                       | Assert exact applicable subset                                 | Evidence            |
| ------- | ------------------------------------- | -------------------------------------------------------------- | ------------------- |
| V030    | ordinary S                            | A030 only assigned p1 and p3 over separate authorized requests | `T005/lane-01.json` |
| V031    | S2 membership without assignment      | A031 404                                                       | `T005/lane-02.json` |
| V032    | current H                             | A032 only A members                                            | `T005/lane-03.json` |
| V033    | former H without assignments          | A033 404                                                       | `T005/lane-04.json` |
| V034    | retained inactive employee assignment | A034 read remains visible under current predicate              | `T005/lane-05.json` |
| V035    | removed assignment                    | A035 fresh 404                                                 | `T005/lane-06.json` |
| V036    | requestless assigned project          | A036 200 with null requestId                                   | `T005/lane-07.json` |

### T006 Detailed projection and order

- Source — workspace-details.service.ts getProjectWorkspace; workspace-rows.ts.
- Fixture — Group G with p1 and p2 local at same createdAt and foreign p3; 101 eligible events plus one excluded event; own and foreign notes/requests/files.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T006 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T006 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                    | Assert exact applicable subset                                                                                 | Evidence            |
| ------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------- |
| V037    | members tied by timestamp          | A037 p1 then p2 by id                                                                                          | `T006/lane-01.json` |
| V038    | applicable activity                | A038 latest 100 by createdAt DESC id DESC                                                                      | `T006/lane-02.json` |
| V039    | excluded history                   | A039 not returned or counted                                                                                   | `T006/lane-03.json` |
| V040    | notes and revisions                | A040 updatedAt DESC/id DESC and revision ASC/id ASC                                                            | `T006/lane-04.json` |
| V041    | requests                           | A041 createdAt DESC/id DESC                                                                                    | `T006/lane-05.json` |
| V042    | submissions                        | A042 version DESC/id DESC                                                                                      | `T006/lane-06.json` |
| V043    | foreign JSON sentinels             | A043 absent in all sections                                                                                    | `T006/lane-07.json` |
| V044    | file metadata                      | A044 exact id name mimeType size createdAt and no storage identifier                                           | `T006/lane-08.json` |
| V045    | columns                            | A045 position order and matching workspace plus scoped assignment membership without invented assignment order | `T006/lane-09.json` |
| V046    | plan with three tasks and two DONE | A046 3 total and 2 complete                                                                                    | `T006/lane-10.json` |

### T007 Plan save and stale version

- Source — PUT /:id/projects/:projectId/plan; project-plan.service.ts saveProjectPlan.
- Fixture — H owns p1; read updatedAt from actual GET; independently compare protected rows and audit/event deltas.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T007 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T007 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                                  | Assert exact applicable subset                                                                                                                                                                                           | Evidence            |
| ------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| V047    | current version and valid plan                   | A047 200 and exact plan persisted / A055 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                | `T007/lane-01.json` |
| V048    | stale prior version                              | A048 409 with current plan unchanged / A056 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.     | `T007/lane-02.json` |
| V049    | wrong workspace with H authorized to both        | A049 404 / A057 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                 | `T007/lane-03.json` |
| V050    | unapproved employee                              | A050 rejected with unchanged plan / A058 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.        | `T007/lane-04.json` |
| V051    | assigned Staff edit without changing assignments | A051 accepted / A059 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                    | `T007/lane-05.json` |
| V052    | assigned Staff changes task assignment           | A052 403 / A060 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                 | `T007/lane-06.json` |
| V053    | terminal project                                 | A053 409 / A061 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                 | `T007/lane-07.json` |
| V054    | injected audit insert failure                    | A054 rollback and separately correlated incident / A062 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T007/lane-08.json` |

### T008 Task creation

- Source — POST /:id/projects/:projectId/tasks; project-plan.service.ts addProjectTask.
- Fixture — Owned plan phase p1-phase; unique title with edges; independent JSON plan and event/key observer.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T008 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T008 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                        | Assert exact applicable subset                                                                                                                                                                                          | Evidence            |
| ------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V055    | valid head action                      | A063 one new NOT_STARTED task in exact phase / A068 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.    | `T008/lane-01.json` |
| V056    | phase belonging only to second project | A064 404 / A069 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                | `T008/lane-02.json` |
| V057    | 50 existing tasks                      | A065 reject request that would add 51st / A070 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident. | `T008/lane-03.json` |
| V058    | blank title                            | A066 400 / A071 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                | `T008/lane-04.json` |
| V059    | unassigned STAFF direct request        | A067 404 without persisted effect / A072 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.       | `T008/lane-05.json` |

### T009 Task moves and parent binding

- Source — PATCH /:id/projects/:projectId/tasks/:taskId; project-plan.service.ts updateProjectTask.
- Fixture — Duplicate legal task IDs in distinct project JSON allowed; sentinel task only in p2; custom column c2 under workspace G2.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T009 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T009 attempt and evidence before changing its case outcome.

| Variant | Perform or vary           | Assert exact applicable subset                                                                                                                                                                                                                                                  | Evidence            |
| ------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V060    | DONE                      | A073 only selected project task changes / A080 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                                                 | `T009/lane-01.json` |
| V061    | foreign task under p1     | A074 404 / A081 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                                                        | `T009/lane-02.json` |
| V062    | foreign column under G    | A075 404 / A082 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                                                        | `T009/lane-03.json` |
| V063    | custom column with DONE   | A076 400 / A083 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                                                        | `T009/lane-04.json` |
| V064    | valid custom column       | A077 one assignment and IN_PROGRESS / A084 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                                                     | `T009/lane-05.json` |
| V065    | default column            | A078 custom assignment removed / A085 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                                                          | `T009/lane-06.json` |
| V066    | repeated same-status move | A079 successful same-status call appends WORKSPACE_TASK_UPDATED and does not append TASK_STATUS_CHANGED / A086 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T009/lane-07.json` |

### T010 Columns

- Source — POST /:id/columns; PATCH/DELETE /:id/columns/:columnId; mutateKanbanColumn.
- Fixture — G and G2 both managed by H; seed columns and a legal assignment to c1.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T010 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T010 attempt and evidence before changing its case outcome.

| Variant | Perform or vary          | Assert exact applicable subset                                                                                                                                                                                                            | Evidence            |
| ------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V067    | create valid name        | A087 one column in G / A094 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                              | `T010/lane-01.json` |
| V068    | rename c1                | A088 only name changes / A095 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                            | `T010/lane-02.json` |
| V069    | delete c1                | A089 associated assignments removed and plan task status retained / A096 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T010/lane-03.json` |
| V070    | G2 column under G        | A090 404 and no mutation / A097 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                  | `T010/lane-04.json` |
| V071    | nonmanager               | A091 403 / A098 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                  | `T010/lane-05.json` |
| V072    | terminal workspace       | A092 409 / A099 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                  | `T010/lane-06.json` |
| V073    | invalid placement target | A093 400 / A100 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                  | `T010/lane-07.json` |

### T011 Team lead

- Source — PUT /:id/projects/:projectId/team-lead; workspace-lifecycle.service.ts.
- Fixture — Own group two projects; approved active staff E1 and E2; former lead and foreign active employee.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T011 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T011 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                 | Assert exact applicable subset                                                                                                                                                                                                                             | Evidence            |
| ------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V074    | valid replacement               | A101 exactly selected employee leads intended project and prior group lead cleared / A106 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T011/lane-01.json` |
| V075    | wrong project under group       | A102 denied / A107 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                                | `T011/lane-02.json` |
| V076    | inactive or unassigned employee | A103 409 and prior lead restored / A108 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                           | `T011/lane-03.json` |
| V077    | mixed group                     | A104 403 / A109 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                                   | `T011/lane-04.json` |
| V078    | changed lead audit              | A105 actor and affected employee/project match / A110 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                     | `T011/lane-05.json` |

### T012 Lifecycle

- Source — POST /:id/status; workspace-lifecycle.service.ts updateProjectWorkspaceStatus.
- Fixture — Own workspace p1 IN_PROGRESS p2 COMPLETED and separate variants with one incomplete prerequisite; independent request/workflow/project observers.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T012 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T012 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                 | Assert exact applicable subset                                                                                                                                                                                                 | Evidence            |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| V079    | ON_HOLD                         | A111 eligible member on hold, completed member stays / A119 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.   | `T012/lane-01.json` |
| V080    | RESUME                          | A112 eligible on-hold member in progress / A120 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.               | `T012/lane-02.json` |
| V081    | COMPLETE with all preconditions | A113 eligible statuses complete with workflow and logs / A121 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T012/lane-03.json` |
| V082    | unfinished task                 | A114 rejected / A122 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                  | `T012/lane-04.json` |
| V083    | unsent deliverable              | A115 rejected / A123 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                  | `T012/lane-05.json` |
| V084    | planned or cancelled member     | A116 rejected / A124 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                  | `T012/lane-06.json` |
| V085    | invalid enum                    | A117 400 / A125 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                       | `T012/lane-07.json` |
| V086    | foreign or ordinary actor       | A118 denied and no write / A126 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                       | `T012/lane-08.json` |

### T013 Change request review

- Source — PATCH /api/projects/:id/change-requests/:changeRequestId; projects.service.ts reviewProjectChangeRequest.
- Fixture — Pending owned request cr1 and foreign cr2; actor with management for both projects; record exact baseline by PK.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T013 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T013 attempt and evidence before changing its case outcome.

| Variant | Perform or vary          | Assert exact applicable subset                                                                                                                                                                                                              | Evidence            |
| ------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V087    | approve eligible request | A127 exact status and attributed persisted review / A132 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                   | `T013/lane-01.json` |
| V088    | reject eligible request  | A128 exact status and response note / A133 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                 | `T013/lane-02.json` |
| V089    | cr2 under p1             | A129 409 with This change request has already been reviewed / A134 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident. | `T013/lane-03.json` |
| V090    | ordinary or client owner | A130 denied / A135 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                 | `T013/lane-04.json` |
| V091    | already reviewed         | A131 no second transition / A136 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                           | `T013/lane-05.json` |

### T014 Cancellation request review

- Source — PATCH /api/projects/:id/cancellation-requests/:cancellationRequestId; projects.service.ts reviewProjectCancellationRequest.
- Fixture — Pending client cancellation; separate terminal project negative and a settled synthetic payment observation, with provider IDs absent. This review path contains no separate payment gate.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T014 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T014 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                                                                | Assert exact applicable subset                                                                                                                                                                                                                                            | Evidence            |
| ------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V092    | own approval                                                                   | A137 expected request and project cancellation effects / A142 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                            | `T014/lane-01.json` |
| V093    | own rejection                                                                  | A138 review state only / A143 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                                                            | `T014/lane-02.json` |
| V094    | foreign cancellation ID under owned project                                    | A139 409 with This cancellation request has already been reviewed / A144 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                         | `T014/lane-03.json` |
| V095    | settled synthetic payment observation, exact same project cancellation effects | A140 ACCEPTED while existing synthetic payment records stay unchanged and no payment provider is invoked / A145 Compare the accepted target, workflow and request changes against the specified approval lane and show exact unchanged payment and unrelated populations. | `T014/lane-04.json` |
| V096    | repeat terminal decision                                                       | A141 no second success effect / A146 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                                                     | `T014/lane-05.json` |

### T015 Note creation and revision

- Source — POST notes; POST notes/:noteId/revisions; project-notes.service.ts.
- Fixture — Active assigned author, unrelated assigned user, owned and foreign notes with distinct content; record independent revisions by version.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T015 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T015 attempt and evidence before changing its case outcome.

| Variant | Perform or vary             | Assert exact applicable subset                                                                                                                                                                               | Evidence            |
| ------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| V097    | valid note                  | A147 201 and one attributed revision / A153 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T015/lane-01.json` |
| V098    | valid author revision       | A148 201 with next number / A154 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.            | `T015/lane-02.json` |
| V099    | foreign note ID under p1    | A149 bounded denial / A155 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.          | `T015/lane-03.json` |
| V100    | unauthorized author         | A150 denied / A156 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                  | `T015/lane-04.json` |
| V101    | invalid content             | A151 400 / A157 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                     | `T015/lane-05.json` |
| V102    | baseline projects and files | A152 unchanged / A158 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                       | `T015/lane-06.json` |

### T016 Note decisions

- Source — PATCH notes/:noteId/revisions/:revisionId/review; POST revision escalate/unpublish; project-notes.service.ts.
- Fixture — Assigned author, team lead and head; separate pending/approved/published/escalated fixtures with same group but distinct notes.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T016 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T016 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                   | Assert exact applicable subset                                                                                                                                                                                                                  | Evidence            |
| ------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V103    | eligible review                   | A159 exact decision, reviewer and publication effects matching decision / A165 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T016/lane-01.json` |
| V104    | wrong revision under correct note | A160 denied / A166 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                                     | `T016/lane-02.json` |
| V105    | eligible escalation               | A161 exact escalated revision and actor / A167 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                 | `T016/lane-03.json` |
| V106    | eligible unpublish                | A162 visibility false and recorded actor/time / A168 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                           | `T016/lane-04.json` |
| V107    | repeated terminal decision        | A163 no extra publication transition / A169 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                    | `T016/lane-05.json` |
| V108    | foreign actor                     | A164 denial and protected history / A170 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                               | `T016/lane-06.json` |

### T017 Deliverable metadata and review

- Source — PATCH deliverable; POST approve/reject/escalate/send; deliverables.service.ts.
- Fixture — Own active p1 with milestone m1, p2/m2, assigned uploader, lead, current H; seed legal submission states independently.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T017 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T017 attempt and evidence before changing its case outcome.

| Variant | Perform or vary             | Assert exact applicable subset                                                                                                                                                                                             | Evidence            |
| ------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V109    | valid metadata edit         | A171 only accepted fields change / A178 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                   | `T017/lane-01.json` |
| V110    | milestone m2 under p1       | A172 404 / A179 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.                                   | `T017/lane-02.json` |
| V111    | approve eligible submission | A173 approved exact milestone/submission and actor / A180 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot. | `T017/lane-03.json` |
| V112    | reject with bounded reason  | A174 required rejection state and feedback / A181 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident. | `T017/lane-04.json` |
| V113    | escalate allowed state      | A175 only applicable escalation fields / A182 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.             | `T017/lane-05.json` |
| V114    | send approved deliverable   | A176 SENT_TO_CLIENT and attribution / A183 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                | `T017/lane-06.json` |
| V115    | send before approval        | A177 denied and visibility unchanged / A184 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.       | `T017/lane-07.json` |

### T018 Attachment lifecycle

- Source — POST/DELETE/GET milestone attachment; GET submission attachment; deliverable-files.service.ts.
- Fixture — Disposable database-backed WorkflowFile fixture with deterministic ASCII bytes and a byte-query observer; known old and other submission with independently read hashes.
- Planned selection — apps/api/tests/pg054-workspace-detail.test.ts, exact PG-054-T018 marker.
- Observer — Read HTTP status/body plus separate Prisma connection/observer before teardown. Use the protected-state key matrix in the execution plan.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T018 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                                   | Assert exact applicable subset                                                                                                                                                                                                          | Evidence            |
| ------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| V116    | authorized upload                                 | A185 201 exact file metadata and bytes / A192 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                          | `T018/lane-01.json` |
| V117    | invalid file                                      | A186 rejected before a WorkflowFile insert or byte read / A193 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident. | `T018/lane-02.json` |
| V118    | authorized current download                       | A187 exact bytes/hash and defensive headers / A194 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                     | `T018/lane-03.json` |
| V119    | historical submission download                    | A188 matching version bytes / A195 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                                     | `T018/lane-04.json` |
| V120    | foreign submission under same/different milestone | A189 404 without a WorkflowFile byte read / A196 Independent complete protected-state comparison equals the pre-request projection, excluding only permitted Session.lastActiveAt and a separately asserted 5xx incident.               | `T018/lane-05.json` |
| V121    | authorized removal                                | A190 exact recorded detachment and preserved other bytes / A197 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.        | `T018/lane-06.json` |
| V122    | denied removal                                    | A191 zero file-byte reads or domain writes / A198 Independent readback compares exact target and affected history with the approved lane result and checks untouched populations against the pre-request snapshot.                      | `T018/lane-07.json` |

### T019 Retained browser detail error

- Source — workspace-details.spec.ts P15-001.
- Fixture — Keep existing 404 fixture and original locator intent.
- Planned selection — workspace-details.spec.ts, exact P15 marker in case source.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T019 attempt and evidence before changing its case outcome.

| Variant | Perform or vary     | Assert exact applicable subset                   | Evidence            |
| ------- | ------------------- | ------------------------------------------------ | ------------------- |
| V123    | retained failed GET | A199 loading disappears and scoped error renders | `T019/lane-01.json` |

### T020 Retained browser USER denial

- Source — workspace-details.spec.ts P15-002.
- Fixture — Keep existing USER account fixture and route counter.
- Planned selection — workspace-details.spec.ts, exact P15 marker in case source.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T020 attempt and evidence before changing its case outcome.

| Variant | Perform or vary            | Assert exact applicable subset                              | Evidence            |
| ------- | -------------------------- | ----------------------------------------------------------- | ------------------- |
| V124    | retained USER direct entry | A200 no detail data request and original redirect assertion | `T020/lane-01.json` |

### T021 Portal roles and detail navigation

- Source — WorkspaceDetailPage; route-policy.ts; breadcrumbs.tsx.
- Fixture — New mock explicit head/ordinary/USER/ADMIN/SUPERADMIN lookup, separate contexts, valid group and ungrouped same raw id.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T021 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T021 attempt and evidence before changing its case outcome.

| Variant | Perform or vary         | Assert exact applicable subset                                      | Evidence            |
| ------- | ----------------------- | ------------------------------------------------------------------- | ------------------- |
| V125    | head and ordinary staff | A201 exact typed GET and name                                       | `T021/lane-01.json` |
| V126    | anonymous               | A202 login without detail GET                                       | `T021/lane-02.json` |
| V127    | ADMIN and SUPERADMIN    | A203 module without detail GET                                      | `T021/lane-03.json` |
| V128    | tab change              | A204 same resource with supported tab in query                      | `T021/lane-04.json` |
| V129    | breadcrumb              | A205 approved canonical directory filters                           | `T021/lane-05.json` |
| V130    | chat                    | A206 encoded project destination only for started eligible uploader | `T021/lane-06.json` |
| V131    | unrelated tab/route     | A207 only topology-appropriate assertion                            | `T021/lane-07.json` |

### T022 Detail abort and stale response

- Source — WorkspaceDetailPage key; useAsyncResource; apiRequest.
- Fixture — Hold real browser request A, change route to B across client navigation; distinct positive delivery lane shim only A fetch signal.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T022 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T022 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                         | Assert exact applicable subset                            | Evidence            |
| ------- | --------------------------------------- | --------------------------------------------------------- | ------------------- |
| V132    | typed A to B                            | A208 actual ERR_ABORTED for pending old request           | `T022/lane-01.json` |
| V133    | positive old delivery                   | A209 200 and observed response JSON consumption           | `T022/lane-02.json` |
| V134    | stale A after B                         | A210 foreign sentinel never reappears                     | `T022/lane-03.json` |
| V135    | retry after 503                         | A211 real Try again recovers                              | `T022/lane-04.json` |
| V136    | account sign-out and second STAFF login | A212 prior content cleared and only new actor DTO appears | `T022/lane-05.json` |
| V137    | same-resource tab                       | A213 resource key unchanged and no teardown inference     | `T022/lane-06.json` |

### T023 Retained plan edit

- Source — workspace-details.spec.ts P15-003.
- Fixture — Retained mocked plan-save lane.
- Planned selection — workspace-details.spec.ts, exact P15 marker in case source.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T023 attempt and evidence before changing its case outcome.

| Variant | Perform or vary         | Assert exact applicable subset                   | Evidence            |
| ------- | ----------------------- | ------------------------------------------------ | ------------------- |
| V138    | phase and task addition | A214 original payload and resultant visible plan | `T023/lane-01.json` |

### T024 Retained status interaction

- Source — workspace-details.spec.ts P15-005.
- Fixture — Retained mounted status menu with mock hold and resume.
- Planned selection — workspace-details.spec.ts, exact P15 marker in case source.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T024 attempt and evidence before changing its case outcome.

| Variant | Perform or vary | Assert exact applicable subset                         | Evidence            |
| ------- | --------------- | ------------------------------------------------------ | ------------------- |
| V139    | hold and resume | A215 original typed POST and visible status assertions | `T024/lane-01.json` |

### T025 Responsive interaction

- Source — workspace-detail-page.tsx; workspace-overview.tsx; workspace-team.tsx; workspace-deliverables.tsx.
- Fixture — Seed manager with each tab visible. Measure actual CSS container width using clientWidth and nearest container rather than outer viewport.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T025 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T025 attempt and evidence before changing its case outcome.

| Variant | Perform or vary          | Assert exact applicable subset                                               | Evidence            |
| ------- | ------------------------ | ---------------------------------------------------------------------------- | ------------------- |
| V140    | overview 539/540/541     | A216 measured row/header geometry                                            | `T025/lane-01.json` |
| V141    | team 639/640/641         | A217 measured row/header geometry                                            | `T025/lane-02.json` |
| V142    | deliverables 729/730/731 | A218 measured row/header geometry                                            | `T025/lane-03.json` |
| V143    | header 559/560/561       | A219 compact label changes with accessible name preserved                    | `T025/lane-04.json` |
| V144    | keyboard menu            | A220 visible enabled actions open by keyboard, Escape and exact opener focus | `T025/lane-05.json` |
| V145    | modal focus              | A221 Tab and Shift+Tab stay within dialog                                    | `T025/lane-06.json` |
| V146    | pending row operation    | A222 busy controls and no duplicate dispatch                                 | `T025/lane-07.json` |

### T026 Board interaction

- Source — workspace-board.tsx; workspace-board.spec.ts.
- Fixture — Scoped board fixtures based on existing retained design; independent custom-column and failure lanes.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T026 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T026 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                | Assert exact applicable subset                                  | Evidence            |
| ------- | ------------------------------ | --------------------------------------------------------------- | ------------------- |
| V147    | List/Board                     | A223 actual mounted regions and correct selected service        | `T026/lane-01.json` |
| V148    | pointer/keyboard task movement | A224 only supported controls dispatch exact project/task/column | `T026/lane-02.json` |
| V149    | move error                     | A225 prior column retained and actionable recovery              | `T026/lane-03.json` |
| V150    | custom delete                  | A226 task returns to default progress lane                      | `T026/lane-04.json` |
| V151    | terminal scope                 | A227 no actionable write                                        | `T026/lane-05.json` |
| V152    | filter                         | A228 only matching loaded task rows                             | `T026/lane-06.json` |

### T027 Notes and requests interaction

- Source — workspace-notes.tsx; workspace-requests.tsx.
- Fixture — Mock notes/history and pending change/cancel selector; separate actor capability DTOs.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T027 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T027 attempt and evidence before changing its case outcome.

| Variant | Perform or vary                                     | Assert exact applicable subset                              | Evidence            |
| ------- | --------------------------------------------------- | ----------------------------------------------------------- | ------------------- |
| V153    | eligible reviewer opens inline note review controls | A229 visible labels and typed request                       | `T027/lane-01.json` |
| V154    | failed review                                       | A230 choices and error retained                             | `T027/lane-02.json` |
| V155    | success                                             | A231 updated selected row                                   | `T027/lane-03.json` |
| V156    | request review                                      | A232 PATCH projects mount with correct request kind and IDs | `T027/lane-04.json` |
| V157    | restricted DTO                                      | A233 write controls unavailable                             | `T027/lane-05.json` |
| V158    | tab change                                          | A234 inactive panel unmounted                               | `T027/lane-06.json` |

### T028 Deliverable interaction

- Source — workspace-deliverables.tsx; project-workspace-api.ts.
- Fixture — Mock browser owned synthetic bytes with versioned submissions; uploader, reviewer and no-grant DTO lanes.
- Planned selection — apps/web/e2e/projects/pg054-workspace-detail.spec.ts, exact PG-054-T028 marker.
- Observer — Use browser locators scoped to main/active tab and collect exact correlated request/response, DOM, geometry or download as the variant specifies.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T028 attempt and evidence before changing its case outcome.

| Variant | Perform or vary  | Assert exact applicable subset                             | Evidence            |
| ------- | ---------------- | ---------------------------------------------------------- | ------------------- |
| V159    | upload           | A235 typed attachment path and expected base64/name        | `T028/lane-01.json` |
| V160    | upload failure   | A236 selected file and bounded retry behavior              | `T028/lane-02.json` |
| V161    | version download | A237 download event and exact re-read bytes                | `T028/lane-03.json` |
| V162    | review/send      | A238 correct typed operation and updated eligible controls | `T028/lane-04.json` |
| V163    | unauthorized DTO | A239 no operable write                                     | `T028/lane-05.json` |
| V164    | pending          | A240 busy and action dedup observed under held response    | `T028/lane-06.json` |

### T029 Actual detail rewrite

- Source — apps/web/next.config.ts rewrite; Express projectWorkspaceRouter; WorkspaceDetailPage.
- Fixture — Real Chromium through separate owned Next and Express runners, PGlite seed G,p1,p2 with H,S and unauthorized USER/foreign H; H moves one eligible task through the Board.
- Planned selection — apps/web/e2e-integrated/pg054-workspace-detail.spec.ts, exact PG-054-T029 marker.
- Observer — Pair actual same-origin browser and Express receipt, then read persisted database state through a separate observer.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T029 attempt and evidence before changing its case outcome.

| Variant | Perform or vary             | Assert exact applicable subset                                  | Evidence            |
| ------- | --------------------------- | --------------------------------------------------------------- | ------------------- |
| V165    | authorized initial read     | A241 exact ordered workstreams and rendered group               | `T029/lane-01.json` |
| V166    | mutation                    | A242 real same-origin PATCH receipt and intended persisted task | `T029/lane-02.json` |
| V167    | actor correlation           | A243 paired browser and Express header/method/path/status       | `T029/lane-03.json` |
| V168    | independent persisted state | A244 exact plan and attribution, protected rows unchanged       | `T029/lane-04.json` |
| V169    | USER direct API             | A245 403 separate from redirect                                 | `T029/lane-05.json` |
| V170    | foreign H direct group      | A246 404                                                        | `T029/lane-06.json` |

### T030 Native detail snapshot

- Source — workspace-details.service.ts RepeatableRead; pg053 adapter observer pattern.
- Fixture — Hold after actual initial scoped group query completes, before activity/group/notes reads. Independent writer transfers p2 from A to B and changes its note. Repeat rollback then commit from seeded baseline.
- Planned selection — apps/api/tests/features/project-workspace/pg054-workspace-detail.postgres.integration.ts, exact PG-054-T030 marker.
- Observer — Use adapter trace and separate SQL writer/observer, preserving dispatch and completion independently.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T030 attempt and evidence before changing its case outcome.

| Variant | Perform or vary | Assert exact applicable subset                                                  | Evidence            |
| ------- | --------------- | ------------------------------------------------------------------------------- | ------------------- |
| V171    | held read       | A247 p1,p2 and original p2 note                                                 | `T030/lane-01.json` |
| V172    | writer rollback | A248 fresh original exact ordered response and DB                               | `T030/lane-02.json` |
| V173    | writer commit   | A249 fresh p1 only and new p2 note only via observer                            | `T030/lane-03.json` |
| V174    | trace           | A250 same transaction ordinal/PID/snapshot and Repeatable Read across hydration | `T030/lane-04.json` |
| V175    | protected rows  | A251 only declared writer deltas and permitted Session touch                    | `T030/lane-05.json` |

### T031 Native plan contention

- Source — project-plan.service.ts saveProjectPlan; workspace-access.ts lockScopedProjectForEdit.
- Fixture — Independent SQL writer holds Project lock, bump plan and updatedAt within transaction; API uses old expectedUpdatedAt; deterministic pg_blocking_pids waiter; separate rollback lane.
- Planned selection — apps/api/tests/features/project-workspace/pg054-workspace-detail.postgres.integration.ts, exact PG-054-T031 marker.
- Observer — Use adapter trace and separate SQL writer/observer, preserving dispatch and completion independently.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T031 attempt and evidence before changing its case outcome.

| Variant | Perform or vary       | Assert exact applicable subset                                                                    | Evidence            |
| ------- | --------------------- | ------------------------------------------------------------------------------------------------- | ------------------- |
| V176    | writer commit         | A252 waiting write returns conflict and writer plan persists                                      | `T031/lane-01.json` |
| V177    | writer rollback       | A253 waiting write succeeds and its plan persists                                                 | `T031/lane-02.json` |
| V178    | actual lock and order | A254 distinct writer and waiter connection with dispatch/completion and rollback or commit traced | `T031/lane-03.json` |
| V179    | protected effects     | A255 no rejected success audit, exact winner event/state                                          | `T031/lane-04.json` |

### T032 Native note revision contention

- Source — project-notes.service.ts createProjectNoteRevision; lockRows ProjectNote.
- Fixture — Independent database connection holds parent note lock. Start legal author revision, observe waiter, commit existing legal next version or rollback and read all versions.
- Planned selection — apps/api/tests/features/project-workspace/pg054-workspace-detail.postgres.integration.ts, exact PG-054-T032 marker.
- Observer — Use adapter trace and separate SQL writer/observer, preserving dispatch and completion independently.
- Completion — Verify every listed atomic subset in its own lane. Fresh fixture/reader for independent variants; continue sibling lanes after failure and record unreached dependents. Archive T032 attempt and evidence before changing its case outcome.

| Variant | Perform or vary         | Assert exact applicable subset                                                                        | Evidence            |
| ------- | ----------------------- | ----------------------------------------------------------------------------------------------------- | ------------------- |
| V180    | writer commit           | A256 writer commits legal next SUBMITTED revision, waiting author returns 409 and version occurs once | `T032/lane-01.json` |
| V181    | writer rollback         | A257 next revision appears once                                                                       | `T032/lane-02.json` |
| V182    | transaction observation | A258 parent note lock ordering and actual contention                                                  | `T032/lane-03.json` |
| V183    | protected effects       | A259 all prior versions preserved and only intended revisions/history appended                        | `T032/lane-04.json` |

### T033 Acknowledgement contract

- Source — project-plan.service.ts post-commit getProjectWorkspace; useAsyncResource.
- Fixture — Product owner decision on recovery when commit succeeded but response hydration or delivery failed.
- Planned selection — None.
- Observer — Product decision and subsequent verification only.
- Completion — Retain the contract blocker.

| Variant | Perform or vary                                                                                      | Assert exact applicable subset                                                                            | Evidence            |
| ------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------- |
| C001    | product must choose acknowledgement and replay behavior before any duplicate-write acceptance oracle | A260 product must choose acknowledgement and replay behavior before any duplicate-write acceptance oracle | `T033/lane-01.json` |

## Additional required lanes

These rows extend the completion checklist of the owning case. Reuse that case’s source, actor, fixture, runner and observer. Independent fresh fixtures are required for negative and positive variants that alter eligibility.

| Case | Variant | Perform or vary                                              | Exact assertion subset                                                                                                   | Artifact                |
| ---- | ------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| T002 | V184    | invalid leap-date dueDate                                    | A261 400 and exact date-specific error                                                                                   | `T002/lane-add-01.json` |
| T002 | V185    | invalid employeeId                                           | A262 400 and assigned-employee validation error                                                                          | `T002/lane-add-02.json` |
| T006 | V186    | activity count with 101 allowed and one excluded event       | A263 Independent count from 101 eligible fixtures is 101 despite capped activity list                                    | `T006/lane-add-03.json` |
| T006 | V187    | foreign field sentinel                                       | A264 Foreign client label absent independently of file and note sentinels                                                | `T006/lane-add-04.json` |
| T006 | V188    | file projection                                              | A265 Storage hash, data, uploader IDs outside the declared file projection, and paths absent from nested file metadata   | `T006/lane-add-05.json` |
| T007 | V189    | stale version after concurrent write                         | A266 Independent persisted pre-request winner remains exact; no success event or audit for stale attempt                 | `T007/lane-add-06.json` |
| T013 | V190    | valid decline with three-character reason                    | A267 Persist NOT_APPROVED and exact trimmed responseNote                                                                 | `T013/lane-add-07.json` |
| T013 | V191    | valid decision with wrong request kind                       | A268 409 and independent row remains PENDING                                                                             | `T013/lane-add-08.json` |
| T014 | V192    | wrong parent or kind with legal child ID                     | A269 409; no linked status change                                                                                        | `T014/lane-add-09.json` |
| T016 | V193    | lead or eligible Head publishing APPROVE                     | A270 New revision clientVisible true and exact publishedById                                                             | `T016/lane-add-10.json` |
| T016 | V194    | supersede older published revision                           | A271 Previous visibility false and supersededByRevisionId points to new revision                                         | `T016/lane-add-11.json` |
| T016 | V195    | assigned author tries REQUEST_REVISION on own submission     | A272 403; own lead/head approval exception does not apply to REQUEST_REVISION                                            | `T016/lane-add-12.json` |
| T016 | V196    | Head with active lead attempts non-escalated external review | A273 403; existing submitted revision unchanged                                                                          | `T016/lane-add-13.json` |
| T016 | V197    | nonapproval action specifies clientVisible                   | A274 400; no publish/history effect                                                                                      | `T016/lane-add-14.json` |
| T018 | V198    | same file and note under same uploadId                       | A275 201 response with exactly one file, submission and project message after repeated operation                         | `T018/lane-add-15.json` |
| T018 | V199    | changed bytes under same uploadId                            | A276 409 and original file/submission/message retained                                                                   | `T018/lane-add-16.json` |
| T018 | V200    | Head tries uploader action                                   | A277 403; zero inserted WorkflowFile, submission or project message rows                                                 | `T018/lane-add-17.json` |
| T018 | V201    | download defensive headers                                   | A278 Exact Content-Type and Content-Length; nosniff and CSP sandbox; attachment filename encoding                        | `T018/lane-add-18.json` |
| T029 | V202    | correlated real task write                                   | A279 Body actor cannot override authenticated actor; independent persisted task only in p1                               | `T029/lane-add-19.json` |
| T030 | V203    | transaction identity                                         | A280 Initial scope read and notes/requests/submissions/columns/assignment hydration use same transaction ordinal and PID | `T030/lane-add-20.json` |
| T030 | V204    | snapshot isolation                                           | A281 Repeatable Read and same observed snapshot across initial and later query completions                               | `T030/lane-add-21.json` |
| T031 | V205    | commit lane status and history                               | A282 HTTP 409 and no successful plan event/audit attributed to the waiter                                                | `T031/lane-add-22.json` |
