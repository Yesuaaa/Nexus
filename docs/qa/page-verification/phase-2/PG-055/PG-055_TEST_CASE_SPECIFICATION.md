# PG-055 test case specification

25 cases, 23 implementable, 128 scored assertions (112 primary, 14 supporting, 2 deferred), 115 required variants and zero unscored aliases.

All runtime commands and case operations below are PLANNED — NOT EXECUTED. Evidence paths are relative to the future PG-055 evidence root. Each variant has a fresh fixture or marked deterministic reset. If setup fails, record all blocked assertions and continue reachable sibling lanes; never credit an unreached predicate. A future PASS requires every assigned mandatory assertion and reachable variant.

## T001 — Auth session gate

Layer API. NEW TEST REQUIRED. Source auth.middleware.ts:34–63. Primary selection(s) PG-055-T001.

Fixture and operation. Missing bearer; malformed bearer; expired database session; disabled head; deleted head; revoked session. Independent oracle. Each direct GET gives 401; no analytics transaction starts; invalid sessions do not update activity. Observer. Record response and adapter transaction entry separately; SQL before/after all protected state.

| Assertion | Class                | Acceptance predicate                                              |
| --------- | -------------------- | ----------------------------------------------------------------- |
| A001      | Mandatory primary    | HTTP 401 for invalid session                                      |
| A002      | Mandatory primary    | No production overview transaction for 401                        |
| A003      | Mandatory supporting | No protected rows or session activity change for invalid sessions |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V001    | missing                                              | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V001.json |
| V002    | malformed                                            | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V002.json |
| V003    | expired                                              | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V003.json |
| V004    | disabled                                             | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V004.json |
| V005    | deleted                                              | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V005.json |
| V006    | revoked                                              | A001, A002, A003      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T001/V006.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T002 — Current head role and relationship

Layer API. ADDITIONAL ASSERTION REQUIRED. Source accounts.ts:22; request-inbox.service.ts:29; overview service. Primary selection(s) project-workspace-overview.test.ts:90.

Fixture and operation. Current A head; current B head; ordinary assigned STAFF; former A head; USER; ADMIN; SUPERADMIN; head with no employee; head employee marked inactive. Independent oracle. Current heads get 200 with their own populations; ordinary/former/non-STAFF get 403; employee linkage or employment status alone does not determine admission. Observer. Use valid independent sessions and independent department/employee fixture readback; retain ordinary 403 and head responses in existing declaration.

| Assertion | Class                | Acceptance predicate                                                         |
| --------- | -------------------- | ---------------------------------------------------------------------------- |
| A004      | Mandatory primary    | Current authorized head HTTP 200                                             |
| A005      | Mandatory primary    | A and B resolve their own accepted-department identity                       |
| A006      | Mandatory primary    | Ordinary, former or non-STAFF HTTP 403 with no metrics                       |
| A007      | Mandatory primary    | Staff employee absence or inactive employee does not remove current headship |
| A008      | Mandatory supporting | 403 does not write protected domain state                                    |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V007    | head A                                               | A004, A005            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V007.json |
| V008    | head B                                               | A004, A005            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V008.json |
| V009    | ordinary assigned STAFF                              | A006, A008            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V009.json |
| V010    | former head                                          | A006, A008            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V010.json |
| V011    | USER                                                 | A006, A008            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V011.json |
| V012    | ADMIN                                                | A006, A008            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V012.json |
| V013    | SUPERADMIN                                           | A006, A008            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V013.json |
| V014    | STAFF head without employee                          | A004, A007            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V014.json |
| V015    | STAFF head with inactive employee                    | A004, A007            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T002/V015.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T003 — Accepted-scope noninterference

Layer API. NEW TEST REQUIRED. Source overview service authorized_projects. Primary selection(s) PG-055-T003.

Fixture and operation. Foreign B candidate; unaccepted request on shared service; requestless project; foreign staff assigned to A; A staff assigned to B; same mixed group; perturb unrelated workload and milestones. Independent oracle. GET A exact response invariant under all unauthorized population changes; B response changes only for its own legal inputs; no foreign labels or foreign metric effects. Observer. Compare raw response structure plus independent scope join and writer deltas.

| Assertion | Class                | Acceptance predicate                                                    |
| --------- | -------------------- | ----------------------------------------------------------------------- |
| A009      | Mandatory primary    | Authorized accepted-request join yields exact project IDs               |
| A010      | Mandatory primary    | A response remains deep-equal after each foreign or non-eligible change |
| A011      | Mandatory primary    | No foreign sentinels in serialized DTO                                  |
| A012      | Mandatory supporting | Intentional B writer changes are independently confirmed                |
| A013      | Mandatory primary    | Only declared writer rows change                                        |

| Variant | Independent lane to execute after verified preflight | Applicable assertions        | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------- |
| V016    | foreign B project                                    | A009, A010, A011, A012, A013 | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V016.json |
| V017    | unaccepted shared service                            | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V017.json |
| V018    | requestless project                                  | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V018.json |
| V019    | foreign employee assigned to A                       | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V019.json |
| V020    | A employee assigned to B                             | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V020.json |
| V021    | mixed group                                          | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V021.json |
| V022    | unrelated milestone/workload change                  | A009, A010, A011, A013       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T003/V022.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T004 — Status totals and DTO shape

Layer API. ADDITIONAL ASSERTION REQUIRED. Source overview service statusRows and return. Primary selection(s) project-workspace-overview.test.ts:90.

Fixture and operation. Seven-project fixture; empty head; all statuses present; unknown query keys. Independent oracle. Exact totals and ordered five buckets; status zeros retained; response keys and nested fields match allowlists; unknown query does not select another scope. Observer. Read full response; independently enumerate accepted paths; preserve existing seven-project totals and sum.

| Assertion | Class             | Acceptance predicate                                                 |
| --------- | ----------------- | -------------------------------------------------------------------- |
| A014      | Mandatory primary | Exact totals object                                                  |
| A015      | Mandatory primary | Status array has five exact ordered keys and counts                  |
| A016      | Mandatory primary | Nested DTO has exact safe field names                                |
| A017      | Mandatory primary | Query extras leave selected department unchanged                     |
| A018      | Mandatory primary | Empty scope returns five zero statuses and empty distributions/lists |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V023    | base populated                                       | A014, A015, A016      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T004/V023.json |
| V024    | empty                                                | A015, A016, A018      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T004/V024.json |
| V025    | query departmentId=B plus status/page extras         | A014, A017            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T004/V025.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T005 — Client ranking and remainder

Layer API. NEW TEST REQUIRED. Source overview service ranked_clients. Primary selection(s) PG-055-T005.

Fixture and operation. Nine clients with counts 10,9,8,7,6,5,4,3,2; same name and equal count at cut; blank fullName; shared identified client. Independent oracle. Seven selected identities by count/name/id; Other clients equals 5; total 54 and final count/name ordering; blank name displays Unassigned client; merging only same client identity. Observer. Record raw ordered rows; separate final exact-tie contract; verify rank membership by selected IDs.

| Assertion | Class             | Acceptance predicate                                       |
| --------- | ----------------- | ---------------------------------------------------------- |
| A019      | Mandatory primary | Client rows count projects by client identity              |
| A020      | Mandatory primary | Ranked membership includes exactly seven client identities |
| A021      | Mandatory primary | Remainder receives exact project count                     |
| A022      | Mandatory primary | Final array respects count descending/name ascending       |
| A023      | Mandatory primary | Blank client name gets fallback                            |

| Variant | Independent lane to execute after verified preflight | Applicable assertions  | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------- |
| V026    | nine ranked clients                                  | A019, A020, A021, A022 | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T005/V026.json |
| V027    | same name/count at membership cut                    | A019, A020, A021       | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T005/V027.json |
| V028    | blank name                                           | A019, A023             | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T005/V028.json |
| V029    | repeat same client                                   | A019                   | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T005/V029.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T006 — Stored work-plan admission

Layer API. ADDITIONAL ASSERTION REQUIRED. Source overview-query.ts valid_plans. Primary selection(s) project-workspace-overview.test.ts:90.

Fixture and operation. Null; empty phases; object and array shape; invalid phase/task fields; disallowed status; duplicates within a phase and across phases; collision between phase and task ID; same ID in distinct projects. Independent oracle. Invalid plan contributes zero tasks in its entirety; otherwise valid phases contribute every occurrence; same task ID across projects counts independently; project totals remain unchanged. Observer. Independent SQL stored JSON readback and explicit per-project expected eligibility; retain parser-related inherited assertions.

| Assertion | Class             | Acceptance predicate                                                                               |
| --------- | ----------------- | -------------------------------------------------------------------------------------------------- |
| A024      | Mandatory primary | Invalid plan contributes no tasks                                                                  |
| A025      | Mandatory primary | Valid empty plans count as projects without tasks                                                  |
| A026      | Mandatory primary | Duplicate ID invalidates only its owning plan                                                      |
| A027      | Mandatory primary | Same task ID across two valid projects contributes two occurrences                                 |
| A028      | Mandatory primary | Missing required property cannot silently inflate valid task totals under the plan-shape invariant |

| Variant | Independent lane to execute after verified preflight            | Applicable assertions | Observer and evidence                                                                              |
| ------- | --------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V030    | null or malformed shape                                         | A024                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V030.json |
| V031    | empty phases or no tasks                                        | A025                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V031.json |
| V032    | illegal task/phase fields and status                            | A024                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V032.json |
| V033    | duplicate task and phase IDs within one plan                    | A024, A026            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V033.json |
| V034    | same task ID across valid projects                              | A027                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V034.json |
| V035    | missing required role or name distinct from explicit wrong type | A028                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T006/V035.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T007 — Task-weighted totals and workspace caps

Layer API. ADDITIONAL ASSERTION REQUIRED. Source overview service task_metrics/workspace_progress. Primary selection(s) project-workspace-overview.test.ts:90, project-workspace-scale.test.ts:7.

Fixture and operation. Base mixed group and typed collision; nine task-bearing rows; zero-task rows; repeated equal ratios with unique names and typed identities. Independent oracle. Base totals 7/3/4 and project coverage 3/4; grouped tuple (2 projects,2/6 tasks) and ungrouped collision (1,1/1); capped low-progress order priority, ratio, name, identity; no foreign members. Observer. Compare complete ordered arrays directly, including names and typed identities; preserve large fixture and existing exact lookup assertions.

| Assertion | Class             | Acceptance predicate                                      |
| --------- | ----------------- | --------------------------------------------------------- |
| A029      | Mandatory primary | Global total/completed/outstanding equal 7/3/4            |
| A030      | Mandatory primary | Projects with/without tasks equal 3/4                     |
| A031      | Mandatory primary | Group contains only two authorized projects and 2/6 tasks |
| A032      | Mandatory primary | Collision remains a separate ungrouped row with 1/1 task  |
| A033      | Mandatory primary | Top eight ordered by priority, fraction, name, identity   |

| Variant | Independent lane to execute after verified preflight | Applicable assertions  | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------- |
| V036    | base mixed group and raw collision                   | A029, A030, A031, A032 | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T007/V036.json |
| V037    | nine task-bearing rows and zero-task rows            | A033                   | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T007/V037.json |
| V038    | equal fractions and duplicate labels                 | A033                   | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T007/V038.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T008 — Date windows and timezones

Layer API. ADDITIONAL ASSERTION REQUIRED. Source overview service dateKeyInTimeZone/addDays/tasks. Primary selection(s) project-workspace-overview.test.ts:90.

Fixture and operation. Today; past; +14; +15; DONE; null; invalid leap/calendar input; valid leap day; same instant in Honolulu and Kiritimati; user preference fallback. Independent oracle. Unfinished dates before today overdue; inclusive today through +14 upcoming; malformed calendar dates contribute no deadlines; DONE excluded; local day follows stored preference and documented fallback. Observer. Use fixed JS clock per future test and restore, independent fixture UTC instant and hand-written date pairs; preserve the existing split-zone lane.

| Assertion | Class             | Acceptance predicate                                                        |
| --------- | ----------------- | --------------------------------------------------------------------------- |
| A034      | Mandatory primary | Only open due dates D through D+14 enter upcoming                           |
| A035      | Mandatory primary | Only open dates earlier than D enter overdue                                |
| A036      | Mandatory primary | Invalid or absent date is absent from deadline counts without removing task |
| A037      | Mandatory primary | Valid leap-day fixture remains eligible                                     |
| A038      | Mandatory primary | Same instant uses each head's local calendar day                            |
| A039      | Mandatory primary | Missing valid timezone setting uses resolved application preference default |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V039    | today and +14                                        | A034                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V039.json |
| V040    | +15 and DONE examples                                | A034, A035            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V040.json |
| V041    | past unfinished                                      | A035                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V041.json |
| V042    | null/bad leap/day/month/format                       | A036                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V042.json |
| V043    | valid leap-day                                       | A037                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V043.json |
| V044    | fixed UTC across Honolulu and Kiritimati             | A034, A035, A038      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V044.json |
| V045    | unset/invalid preferences in separate lanes          | A039                  | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T008/V045.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T009 — Deadline cap and ordering

Layer API. NEW TEST REQUIRED. Source overview service deadline JSON aggregations. Primary selection(s) PG-055-T009.

Fixture and operation. Ten upcoming and ten overdue; same date distinct names; unique ties resolved by date/title/project name; blank title projection; reused IDs across different projects. Independent oracle. Counter is uncapped; arrays limited to eight; upcoming ascending and overdue descending date, then task title and project name; missing required projected strings omitted after SQL limit; exact ties reserved. Observer. Compare arrays unsorted and assert exact keys and total-to-array difference separately.

| Assertion | Class             | Acceptance predicate                                                       |
| --------- | ----------------- | -------------------------------------------------------------------------- |
| A040      | Mandatory primary | Each counter includes all qualifying tasks                                 |
| A041      | Mandatory primary | Each list is at most eight with exact selected membership                  |
| A042      | Mandatory primary | Upcoming array ordered by date ascending then title and project name       |
| A043      | Mandatory primary | Overdue array ordered by date descending then title and project name       |
| A044      | Mandatory primary | Decoder drops blank required projected string without adjusting SQL totals |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V046    | ten upcoming                                         | A040, A041, A042      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T009/V046.json |
| V047    | ten overdue                                          | A040, A041, A043      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T009/V047.json |
| V048    | same day distinct title/name in each list            | A042, A043            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T009/V048.json |
| V049    | blank title in cap                                   | A040, A041, A044      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T009/V049.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T010 — Read integrity and server error

Layer API. NEW TEST REQUIRED. Source overview service transaction; auth middleware touch. Primary selection(s) PG-055-T010.

Fixture and operation. Successful head read; authenticated denial; repeated read; injected task-query error. Independent oracle. Domain/workflow/payment/history unchanged; only selected throttled Session.lastActiveAt may change; error yields 500 and no partial analytics body. Observer. Query all applicable public tables independently; inject deterministic adapter error before execution; separately observe actual incident behavior if present, no assumed business audit.

| Assertion | Class                | Acceptance predicate                                                         |
| --------- | -------------------- | ---------------------------------------------------------------------------- |
| A045      | Mandatory supporting | Successful and denied reads independently preserve protected domain/history  |
| A046      | Mandatory supporting | Eligible session touch limited to selected Session.lastActiveAt              |
| A047      | Mandatory primary    | Injected final query returns 500                                             |
| A048      | Mandatory primary    | Failure response omits any partial DTO                                       |
| A049      | Mandatory supporting | Before/after protected comparison and separately scoped incident observation |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V050    | authorized read with lastActiveAt aged               | A045, A046            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T010/V050.json |
| V051    | authorized rapid repeat                              | A045, A046            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T010/V051.json |
| V052    | authenticated ordinary denial                        | A045, A046            | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T010/V052.json |
| V053    | fault on final query                                 | A047, A048, A049      | Raw Express HTTP receipt and independent PGlite SQL observer; attempts/<attempt-id>/T010/V053.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T011 — Portal entry and shell

Layer Mock. ADDITIONAL ASSERTION REQUIRED. Source route-policy.ts; portal-layout.tsx. Primary selection(s) project-workspace.spec.ts:1130, project-workspace.spec.ts:2555.

Fixture and operation. Head; ordinary STAFF; USER; ADMIN; SUPERADMIN; anonymous. Independent oracle. Head sees Project Overview and current nav/breadcrumb; ordinary/administrative redirects /module; USER /dashboard; anonymous auth routing; disallowed contexts dispatch no overview GET. Observer. Independent contexts plus request events and URL, retain head navigation and ordinary original selections.

| Assertion | Class             | Acceptance predicate                                   |
| --------- | ----------------- | ------------------------------------------------------ |
| A050      | Mandatory primary | Head mounted heading and current navigation/breadcrumb |
| A051      | Mandatory primary | Ordinary/ADMIN/SUPERADMIN redirected to /module        |
| A052      | Mandatory primary | USER redirected to /dashboard                          |
| A053      | Mandatory primary | Anonymous portal entry redirects to /login             |
| A054      | Mandatory primary | Denied browser lanes issue no overview GET             |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V054    | head with expanded/collapsed shell                   | A050                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V054.json |
| V055    | ordinary STAFF                                       | A051, A054            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V055.json |
| V056    | ADMIN                                                | A051, A054            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V056.json |
| V057    | SUPERADMIN                                           | A051, A054            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V057.json |
| V058    | USER                                                 | A052, A054            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V058.json |
| V059    | anonymous                                            | A053, A054            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T011/V059.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T012 — Loading and figures

Layer Mock. ADDITIONAL ASSERTION REQUIRED. Source project-workspace-overview-page.tsx; stat-strip.tsx. Primary selection(s) project-workspace.spec.ts:1215.

Fixture and operation. Preferences pending; held report; base loaded; 0 denominator; 1/6 and 2/3 rounding; API fields with 1000 count. Independent oracle. No data read before preferences settle; aria-busy and no prior confidential text while pending; base displays 3 / 7 tasks and 43%; 17%/67% rounding; separators and zero states. Observer. Main Project overview, named regions and raw aria counts; retain original 60% analytics selection and its +1 scoped event assertion.

| Assertion | Class             | Acceptance predicate                                    |
| --------- | ----------------- | ------------------------------------------------------- |
| A055      | Mandatory primary | Preferences-pending prevents overview GET               |
| A056      | Mandatory primary | Held GET shows aria-busy                                |
| A057      | Mandatory primary | Old confidential content absent once new load begins    |
| A058      | Mandatory primary | Global displayed task percentage rounds from raw totals |
| A059      | Mandatory primary | Thousands formatted en-US                               |
| A060      | Mandatory primary | Zero denominator renders 0% when progress exists        |
| A061      | Mandatory primary | Original Manage projects handoff works                  |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V060    | hold settings/preferences                            | A055                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V060.json |
| V061    | hold overview                                        | A056                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V061.json |
| V062    | populated refresh                                    | A056, A057            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V062.json |
| V063    | base DTO, 1/6 and 2/3 separately                     | A058                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V063.json |
| V064    | 1000-count synthetic DTO                             | A059                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V064.json |
| V065    | zero-task progress DTO                               | A060                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V065.json |
| V066    | Manage projects click                                | A061                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T012/V066.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T013 — Accessible charts and deadline presentation

Layer Mock. ADDITIONAL ASSERTION REQUIRED. Source overview page DeadlineList; kpi-donut-chart.tsx. Primary selection(s) project-workspace.spec.ts:1215.

Fixture and operation. Base distribution; zero count; due today; overdue; long title; ten-row mock. Independent oracle. Named noninteractive donut; exact five counts and capped table rows; th scope col and task/project/status/date labels; Due today and Overdue markers; +2 more only when DTO exceeds eight. Observer. Check accessibility roles and raw progress max/now, table headers and exact ordered texts; preserve historical chart predicates.

| Assertion | Class             | Acceptance predicate                                  |
| --------- | ----------------- | ----------------------------------------------------- |
| A062      | Mandatory primary | Named donut is non-tabbable with exact five counts    |
| A063      | Mandatory primary | Raw progress aria values match modeled counts         |
| A064      | Mandatory primary | Task table header cells are semantic column headers   |
| A065      | Mandatory primary | Task rows match exact title, project, date and status |
| A066      | Mandatory primary | Today/Overdue markers match fixture                   |
| A067      | Mandatory primary | Browser cap and +N use actual DTO length              |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V067    | base DTO/donut                                       | A062, A063            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T013/V067.json |
| V068    | due today and overdue                                | A064, A065, A066      | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T013/V068.json |
| V069    | long task title and project label                    | A064, A065            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T013/V069.json |
| V070    | ten-row synthetic DTO                                | A064, A067            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T013/V070.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T014 — Directory handoff

Layer Mock. EXISTING COVERAGE SUFFICIENT. Source workspace-directory-state.ts; overview stat links. Primary selection(s) project-workspace.spec.ts:1984.

Fixture and operation. All four nonzero KPI links plus Management route. Independent oracle. Total /project-workspace?view=all; Completed ?status=COMPLETED&view=all; In progress ?status=IN_PROGRESS; On Hold ?status=ON_HOLD; directory receiver parses matched filter in each existing lane. Observer. Retain exact assertions in original supported overview KPIs selection; page-specific handoff ends at parsed scope.

| Assertion | Class             | Acceptance predicate                                     |
| --------- | ----------------- | -------------------------------------------------------- |
| A068      | Mandatory primary | Total link reaches view=all and receiver matches         |
| A069      | Mandatory primary | Completed link reaches COMPLETED and view=all            |
| A070      | Mandatory primary | In Progress link reaches IN_PROGRESS and active receiver |
| A071      | Mandatory primary | On Hold link reaches ON_HOLD receiver                    |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V071    | existing Total click                                 | A068                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T014/V071.json |
| V072    | existing Completed click                             | A069                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T014/V072.json |
| V073    | existing In Progress click                           | A070                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T014/V073.json |
| V074    | existing On Hold click                               | A071                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T014/V074.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T015 — Typed drill-down and inert controls

Layer Mock. NEW TEST REQUIRED. Source overview page workspace href and DeadlineList. Primary selection(s) PG-055-T015.

Fixture and operation. Group and ungrouped with identical raw ID; zero status count; zero-task row; task table row. Independent oracle. Keyboard activation targets /project-workspace/group%3Acollision or /project-workspace/ungrouped-project%3Acollision; destination request uses exact encoded identifier; zero KPI has no link; zero-task rows excluded from clickable progress; deadline rows are inert. Observer. Use exact link names and next request receipt; no destination-page assertion for inert variants.

| Assertion | Class             | Acceptance predicate                                   |
| --------- | ----------------- | ------------------------------------------------------ |
| A072      | Mandatory primary | Typed group keyboard href and detail request exact     |
| A073      | Mandatory primary | Typed ungrouped keyboard href and detail request exact |
| A074      | Mandatory primary | Zero KPI has no operable link                          |
| A075      | Mandatory primary | Zero-task group has no progress link                   |
| A076      | Mandatory primary | Deadline rows have no operable drill-down              |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V075    | typed group                                          | A072                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T015/V075.json |
| V076    | typed ungrouped                                      | A073                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T015/V076.json |
| V077    | zero KPI                                             | A074                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T015/V077.json |
| V078    | zero-task row                                        | A075                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T015/V078.json |
| V079    | deadline row                                         | A076                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T015/V079.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T016 — Error, empty and retry

Layer Mock. ADDITIONAL ASSERTION REQUIRED. Source overview page Alert and empty panels. Primary selection(s) project-workspace.spec.ts:1411.

Fixture and operation. Initial 503; populated→503 on refresh; successful retry; legal empty response. Independent oracle. Scoped alert plus Try again; no stale chart/labels or success-empty wording on error; successful retry clears error; authorized empty shows independent zero/empty labels and no zero-value KPI links. Observer. Record 503 and successful request separately, hold failure through actual button attempt; retain existing error→empty runner.

| Assertion | Class             | Acceptance predicate                                                  |
| --------- | ----------------- | --------------------------------------------------------------------- |
| A077      | Mandatory primary | Initial 503 visible in scoped alert                                   |
| A078      | Mandatory primary | Failed replacement never renders prior DTO or new empty-success state |
| A079      | Mandatory primary | Try again leads to successful new response and clears alert           |
| A080      | Mandatory primary | Empty legitimate response shows specific zero/empty labels            |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V080    | initial 503                                          | A077                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T016/V080.json |
| V081    | populated→503 replacement                            | A078                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T016/V081.json |
| V082    | retry successful                                     | A079                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T016/V082.json |
| V083    | authorized empty                                     | A080                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T016/V083.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T017 — Asynchronous replacement and abort

Layer Mock. NEW TEST REQUIRED. Source use-async-resource.ts; workspace change event subscriptions. Primary selection(s) PG-055-T017.

Fixture and operation. Same-tab workspace event; real cross-tab storage; unrelated storage key; timezone change; navigation teardown; positive old delivery. Independent oracle. Actual pending transport emits browser abort independently; older 200 JSON is consumed in separate signal-only lane and cannot reappear; unrelated key does not renew this resource; final latest DTO matches active revision. Observer. Use owned HTTP mock for real cancellation or Chromium requestfailed and server close; token-free event journal, before-render MutationObserver, response and JSON-consumption receipts.

| Assertion | Class             | Acceptance predicate                                              |
| --------- | ----------------- | ----------------------------------------------------------------- |
| A081      | Mandatory primary | Same-tab notification leads to current response                   |
| A082      | Mandatory primary | Matching cross-tab storage notification leads to current response |
| A083      | Mandatory primary | Unrelated storage event does not trigger a read in isolated lane  |
| A084      | Mandatory primary | Pending real browser transport aborts at supported transition     |
| A085      | Mandatory primary | Separate old 200 is positively delivered and its JSON consumed    |
| A086      | Mandatory primary | Obsolete sentinel never mounts and current DTO stays visible      |
| A087      | Mandatory primary | Mounted timezone changes request key and correct data settles     |
| A088      | Mandatory primary | Mounted generic data-change event refreshes to current DTO        |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V084    | same-tab workspace notification                      | A081                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V084.json |
| V085    | second tab genuine storage mutation                  | A082                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V085.json |
| V086    | unrelated storage                                    | A083                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V086.json |
| V087    | held HTTP response on route exit                     | A084                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V087.json |
| V088    | signal-only old response delivery after B settled    | A085, A086            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V088.json |
| V089    | timezone preference change while mounted             | A086, A087            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V089.json |
| V090    | nexus:data-changed separate context                  | A088                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T017/V090.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T018 — Account teardown and reauthentication

Layer Mock. NEW TEST REQUIRED. Source portal-layout.tsx; account context; overview resource key. Primary selection(s) PG-055-T018.

Fixture and operation. Head A logs out and head B logs in; current head becomes ordinary and route guard receives refreshed account. Independent oracle. No A data after teardown; independent B response shows only B; denied page renders no business DTO after actual account transition; browser auth state cleared on sign out. Observer. Actual UI sign out/login on synthetic auth mocks; inspect sessionStorage presence only; revalidate through actual account hook and capture route topology.

| Assertion | Class             | Acceptance predicate                                                    |
| --------- | ----------------- | ----------------------------------------------------------------------- |
| A089      | Mandatory primary | Logout removes current session token                                    |
| A090      | Mandatory primary | Prior A DTO absent after real portal teardown                           |
| A091      | Mandatory primary | B login creates different synthetic session                             |
| A092      | Mandatory primary | Current B DTO appears without A sentinel                                |
| A093      | Mandatory primary | Ordinary status on refreshed account redirects and removes business DTO |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V091    | real login A then logout                             | A089, A090            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T018/V091.json |
| V092    | real login B                                         | A091, A092            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T018/V092.json |
| V093    | refreshed ordinary account                           | A093                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T018/V093.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T019 — Measured responsive and keyboard

Layer Mock. ADDITIONAL ASSERTION REQUIRED. Source overview page; stat-strip.tsx; PageHeader. Primary selection(s) project-workspace.spec.ts:1215.

Fixture and operation. 390; 559/560/561; 639/640/641; 767/768; 1023/1024/1025; 1049/1050/1051; 1440. Independent oracle. Record actual CSS breakpoint behavior and grid column counts; no horizontal page overflow; keyboard reaches visible KPI/workspace links; Enter handoff; collapsed navigation Escape returns exact opener where mounted. Observer. Measure viewport, scroll and named region grid; independent keyboard and collapsed-menu lanes; retain original 390/768 checks.

| Assertion | Class             | Acceptance predicate                                                    |
| --------- | ----------------- | ----------------------------------------------------------------------- |
| A094      | Mandatory primary | Document width never exceeds viewport on approved measurements          |
| A095      | Mandatory primary | Stat strip grid follows measured breakpoint                             |
| A096      | Mandatory primary | Donut/legend layout follows measured viewport                           |
| A097      | Mandatory primary | Panels follow measured one/two-column breakpoint                        |
| A098      | Mandatory primary | Tab and Enter reach and activate actual link                            |
| A099      | Mandatory primary | Mounted collapsed navigation Escape dismisses and restores exact opener |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                              |
| ------- | ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------- |
| V094    | 390 and 1440                                         | A094, A096, A098      | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V094.json |
| V095    | 559/560/561                                          | A094, A095, A098      | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V095.json |
| V096    | 639/640/641                                          | A094, A096            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V096.json |
| V097    | 767/768                                              | A094                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V097.json |
| V098    | 1023/1024/1025                                       | A094, A097            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V098.json |
| V099    | 1049/1050/1051                                       | A094, A095            | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V099.json |
| V100    | mounted collapsed sidebar                            | A099                  | Chromium DOM, lifecycle/network observer and scoped geometry; attempts/<attempt-id>/T019/V100.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T020 — Real departmental analytics

Layer Rewrite. NEW TEST REQUIRED. Source Next rewrite; controller GET /overview. Primary selection(s) PG-055-T020.

Fixture and operation. Current head A; current head B; assigned ordinary; USER; ADMIN; SUPERADMIN; anonymous; empty department. Independent oracle. Actual same-origin Chromium→Next→Express receipt for A/B and empty; independent expected metrics and protected state; browser denials separate from direct API 403/401. Observer. Durable paired raw correlation journal, detached SQL observer, unmodified forwarding, no mock API handlers.

| Assertion | Class                | Acceptance predicate                                                    |
| --------- | -------------------- | ----------------------------------------------------------------------- |
| A100      | Mandatory primary    | Unintercepted same-origin browser GET matches Express receipt           |
| A101      | Mandatory supporting | Authorized A/B/empty bodies agree with independent expected populations |
| A102      | Mandatory supporting | Authorized UI matches independently calculated values                   |
| A103      | Mandatory primary    | Direct authenticated denials return 403 and anonymous 401               |
| A104      | Mandatory primary    | Browser denials perform their own route outcomes                        |
| A105      | Mandatory supporting | No protected rows changed except permitted session activity             |

| Variant | Independent lane to execute after verified preflight                                     | Applicable assertions  | Observer and evidence                                                                            |
| ------- | ---------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------ |
| V101    | head A through real browser                                                              | A100, A101, A102, A105 | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V101.json |
| V102    | head B real browser                                                                      | A100, A101, A102, A105 | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V102.json |
| V103    | empty head real browser                                                                  | A100, A101, A102, A105 | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V103.json |
| V104    | assigned STAFF/USER/ADMIN/SUPERADMIN direct authenticated requests, independent contexts | A103, A105             | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V104.json |
| V105    | anonymous direct API                                                                     | A103, A105             | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V105.json |
| V106    | ordinary/user/admin/superadmin/anonymous browser variants                                | A104, A105             | Durable Chromium and Express receipts plus independent SQL; attempts/<attempt-id>/T020/V106.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T021 — Repeatable Read analytical coherence

Layer Native. NEW TEST REQUIRED. Source overview service sequential transaction. Primary selection(s) PG-055-T021.

Fixture and operation. Independent writer commit and rollback after status query and before group/client/task queries. Independent oracle. Held full response equals pre-write ordered DTO; committed fresh DTO has exact planned delta; rollback fresh repeats baseline; same PID, transaction ordinal, Repeatable Read and snapshot; independent state matches. Observer. Wrap actual adapter dispatch/completion, gate after status result, pg writer and observer separate; no query substitution.

| Assertion | Class                | Acceptance predicate                                                                      |
| --------- | -------------------- | ----------------------------------------------------------------------------------------- |
| A106      | Mandatory primary    | Initial authorization, settings and later reads use one PID and transaction ordinal       |
| A107      | Mandatory supporting | Trace separately records SQL dispatch and completion at Repeatable Read with one snapshot |
| A108      | Mandatory primary    | Held ordered DTO equals pre-writer result                                                 |
| A109      | Mandatory primary    | Commit produces exact fresh ordered DTO deltas                                            |
| A110      | Mandatory primary    | Rollback produces original fresh ordered DTO                                              |
| A111      | Mandatory supporting | Independent completed state matches writer target delta or rollback                       |
| A112      | Mandatory supporting | Protected projections equal after explicit deltas                                         |

| Variant | Independent lane to execute after verified preflight | Applicable assertions              | Observer and evidence                                                                               |
| ------- | ---------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| V107    | writer commits after status                          | A106, A107, A108, A109, A111, A112 | Production adapter trace plus independent writer and observer; attempts/<attempt-id>/T021/V107.json |
| V108    | writer rolls back after status                       | A106, A107, A108, A110, A111, A112 | Production adapter trace plus independent writer and observer; attempts/<attempt-id>/T021/V108.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T022 — Headship freshness and relationship interference

Layer Native. NEW TEST REQUIRED. Source requireDepartmentHead within overview transaction. Primary selection(s) PG-055-T022.

Fixture and operation. Hold current head after authorization; commit/rollback head replacement; move assignment without changing accepted department. Independent oracle. Held authorized response keeps original departmental snapshot; following request from replaced head 403 after commit; successor 200; rollback original head remains authorized; assignment-only movement leaves metrics invariant. Observer. Observe distinct connection identities and exact committed state, no lock-contention claim for MVCC reads.

| Assertion | Class                | Acceptance predicate                                                     |
| --------- | -------------------- | ------------------------------------------------------------------------ |
| A113      | Mandatory primary    | Held former-head request returns original authorized snapshot            |
| A114      | Mandatory primary    | Fresh former head denied after writer commit                             |
| A115      | Mandatory primary    | Fresh successor sees exact department totals                             |
| A116      | Mandatory primary    | Rollback leaves original head authorized                                 |
| A117      | Mandatory primary    | Assignment-only change does not alter analytics                          |
| A118      | Mandatory supporting | Independent connection/transaction/isolation and writer outcome evidence |
| A119      | Mandatory supporting | Protected state equals after declared writer/session effects             |

| Variant | Independent lane to execute after verified preflight  | Applicable assertions        | Observer and evidence                                                                               |
| ------- | ----------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------- |
| V109    | head swap commit                                      | A113, A114, A115, A118, A119 | Production adapter trace plus independent writer and observer; attempts/<attempt-id>/T022/V109.json |
| V110    | head swap rollback                                    | A113, A116, A118, A119       | Production adapter trace plus independent writer and observer; attempts/<attempt-id>/T022/V110.json |
| V111    | assignment change committed without acceptance change | A117, A118, A119             | Production adapter trace plus independent writer and observer; attempts/<attempt-id>/T022/V111.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## T023 — Exact final ties

Layer Contract. CONTRACT CLARIFICATION REQUIRED. Source client final ORDER BY and deadline JSON ORDER BY. Primary selection(s) none.

Fixture and operation. Equal count/name client rows; equal due/title/project name tasks. Independent oracle. Choose stable final identity tie-breaker or allow any order within fully equivalent keys; existing cap membership and all specified ordering remain mandatory. Observer. Product analytics owner with API and UX maintainers.

| Assertion | Class             | Acceptance predicate                                         |
| --------- | ----------------- | ------------------------------------------------------------ |
| A120      | Contract-deferred | Full-key ties final emitted ordering policy remains deferred |

Contract owner resolves the decision before this lane can be implemented.

All separately established authorization, numerical integrity and persistence oracles remain applicable.

## T024 — Malformed successful overview DTO

Layer Contract. CONTRACT CLARIFICATION REQUIRED. Source apiRequest; overview nonvalidated response consumption. Primary selection(s) none.

Fixture and operation. Malformed HTTP 200 payload. Independent oracle. Choose scoped unavailable recovery or safe partial rendering; no acceptance of foreign data or invalid normalized metrics. Observer. Product analytics owner and frontend/API maintainers.

| Assertion | Class             | Acceptance predicate                           |
| --------- | ----------------- | ---------------------------------------------- |
| A121      | Contract-deferred | Malformed-success UI recovery remains deferred |

Contract owner resolves the decision before this lane can be implemented.

All separately established authorization, numerical integrity and persistence oracles remain applicable.

## T025 — Canonical link serialization

Layer Unit. NEW TEST REQUIRED. Source workspace-directory-state.ts; projectWorkspaceHref in project-workspace-api.ts. Primary selection(s) PG-055-T025.

Fixture and operation. Default state; all; completed/all; in-progress; on-hold. Independent oracle. Exact independent URL literals; default values omitted and query order is canonical. Observer. Use actual standalone directory model with existing Node loader; typed detail links remain separate browser assertions.

| Assertion | Class             | Acceptance predicate                                                    |
| --------- | ----------------- | ----------------------------------------------------------------------- |
| A122      | Mandatory primary | Default active directory path omits default query                       |
| A123      | Mandatory primary | All and completed/all use canonical parameter order and preserve values |
| A124      | Mandatory primary | In-progress and on-hold serialize only the status filter                |

| Variant | Independent lane to execute after verified preflight | Applicable assertions | Observer and evidence                                                                   |
| ------- | ---------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| V112    | active defaults                                      | A122                  | Direct return value from transpiled source helper; attempts/<attempt-id>/T025/V112.json |
| V113    | all and completed/all                                | A123                  | Direct return value from transpiled source helper; attempts/<attempt-id>/T025/V113.json |
| V114    | in-progress/on-hold                                  | A124                  | Direct return value from transpiled source helper; attempts/<attempt-id>/T025/V114.json |

Case completion checklist. Verify synthetic actor and preconditions from the fixture manifest. Run each listed operation in its own bounded step. Record raw response/interactions before evaluating the stated predicate. Use the independent observer for the mapped state assertions. Compare expected ordering without sorting observed results. Record each exact assertion and variant disposition and archive before releasing owned resources.

## Required independent iterations inside variant families

The 115 V entries are fixture and operation families. Each line below identifies required child iterations with stable suffixes. Record each child as its own receipt under the parent V's directory, alongside the aggregate parent JSON. Child failure leaves its parent variant incomplete. These entries are subdivisions rather than additional primary selections or scored atoms.

| Parent | Exact child iterations                                                                                                 | Applicable assertion subset                                                               |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| V026   | Use separate client rows for each identity and verify raw order; primary rank fixture contains nine distinct clients.  | Parent-mapped A019, A020, A021, A022                                                      |
| V094   | V094.390, V094.1440                                                                                                    | A094/A096/A098 in each actual viewport                                                    |
| V095   | V095.559, V095.560, V095.561                                                                                           | A094/A095/A098 in each actual viewport                                                    |
| V096   | V096.639, V096.640, V096.641                                                                                           | A094/A096 in each actual viewport                                                         |
| V097   | V097.767, V097.768                                                                                                     | A094 in each actual viewport; shell visual width does not substitute for content width    |
| V098   | V098.1023, V098.1024, V098.1025                                                                                        | A094/A097 at each viewport                                                                |
| V099   | V099.1049, V099.1050, V099.1051                                                                                        | A094/A095 at each viewport                                                                |
| V104   | V104.staff, V104.user, V104.admin, V104.superadmin                                                                     | A103/A105 in four independent authenticated direct API sessions                           |
| V106   | V106.staff, V106.user, V106.admin, V106.superadmin, V106.anonymous                                                     | A104/A105 in five independent browser contexts; anonymous stays a browser route lane here |
| V042   | Suffix .empty for null, .shape for 2028-2-9, .leap for 2027-02-29, .day for 2028-04-31, and .month for 2028-13-01      | A036 in each separate calendar fixture                                                    |
| V032   | Suffix .phase for nonobject phase, .task for nonobject task, .status for unsupported status, .role for non-string role | A024 in each separate malformed fixture                                                   |
| V033   | Suffix .task for duplicate task ID, .phase for duplicate phase ID, .cross for phase/task namespace collision           | A024/A026 in each collision fixture                                                       |

Run same-actor repeats in fresh fixture lanes or record the exact reset. In T018 trigger actual account revalidation through nexus:account-updated with a synthetic /api/auth/me response; do not use a local React state setter. Log whether the same PreferencesProvider instance remains mounted and distinguish that from the B account-id remount. For the deadline UI DTO fixture also include two separate projects sharing a task ID in the same due list, then replace the DTO once. Assert both rows via their independent project names and exact refreshed row contents; retain duplicate-key diagnostics separately. V069.duplicate-id uses A064/A065 for both eligible occurrences and the refreshed contents.

The successful progress example with no denominator is an authorized no-task scope whose API returns a zero-task workspace row. This reaches Overall completion 0 / 0 tasks · 0%, whereas the zero-project scope reaches No projects yet. Do not demand a chart in that empty branch.

## T013 proportional display completion

| Assertion | Class             | Independent predicate                                                                                                                                  |
| --------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A125      | Mandatory primary | Status breakdown shares are [29%,29%,14%,14%,14%] in the case's canonical status order on the base fixture.                                            |
| A126      | Mandatory primary | Client C2 and C1 display 57% and 43% respectively; counts are 4 and 3 and each share uses all 7 eligible projects.                                     |
| A127      | Mandatory primary | Top-card In Progress, Completed and On Hold meters use 2/7, 1/7 and 1/7 respectively, expose those raw ARIA counts and render widths 29%, 14% and 14%. |
| A128      | Mandatory primary | The authorized group and colliding ungrouped labels show 2/6 tasks · 33% and 1/1 tasks · 100% respectively.                                            |

| Variant | Independent lane                                                   | Applicable assertions  | Observer and evidence                                                                                                                             |
| ------- | ------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| V115    | Current head, base legal DTO, positive counts in all five statuses | A125, A126, A127, A128 | Read each named region and use rows scoped by status or client name; assert raw meter ARIA and inline width; attempts/<attempt-id>/T013/V115.json |
