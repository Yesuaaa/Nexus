# PG-055 existing test baseline

25 cases, 23 implementable, 128 scored assertions (112 primary, 14 supporting, 2 deferred), 115 required variants and zero unscored aliases.

| Case | Behavior                                         | Layer    | Disposition                     | Primary selection(s)                                                     |
| ---- | ------------------------------------------------ | -------- | ------------------------------- | ------------------------------------------------------------------------ |
| T001 | Auth session gate                                | API      | NEW TEST REQUIRED               | PG-055-T001                                                              |
| T002 | Current head role and relationship               | API      | ADDITIONAL ASSERTION REQUIRED   | project-workspace-overview.test.ts:90                                    |
| T003 | Accepted-scope noninterference                   | API      | NEW TEST REQUIRED               | PG-055-T003                                                              |
| T004 | Status totals and DTO shape                      | API      | ADDITIONAL ASSERTION REQUIRED   | project-workspace-overview.test.ts:90                                    |
| T005 | Client ranking and remainder                     | API      | NEW TEST REQUIRED               | PG-055-T005                                                              |
| T006 | Stored work-plan admission                       | API      | ADDITIONAL ASSERTION REQUIRED   | project-workspace-overview.test.ts:90                                    |
| T007 | Task-weighted totals and workspace caps          | API      | ADDITIONAL ASSERTION REQUIRED   | project-workspace-overview.test.ts:90, project-workspace-scale.test.ts:7 |
| T008 | Date windows and timezones                       | API      | ADDITIONAL ASSERTION REQUIRED   | project-workspace-overview.test.ts:90                                    |
| T009 | Deadline cap and ordering                        | API      | NEW TEST REQUIRED               | PG-055-T009                                                              |
| T010 | Read integrity and server error                  | API      | NEW TEST REQUIRED               | PG-055-T010                                                              |
| T011 | Portal entry and shell                           | Mock     | ADDITIONAL ASSERTION REQUIRED   | project-workspace.spec.ts:1130, project-workspace.spec.ts:2555           |
| T012 | Loading and figures                              | Mock     | ADDITIONAL ASSERTION REQUIRED   | project-workspace.spec.ts:1215                                           |
| T013 | Accessible charts and deadline presentation      | Mock     | ADDITIONAL ASSERTION REQUIRED   | project-workspace.spec.ts:1215                                           |
| T014 | Directory handoff                                | Mock     | EXISTING COVERAGE SUFFICIENT    | project-workspace.spec.ts:1984                                           |
| T015 | Typed drill-down and inert controls              | Mock     | NEW TEST REQUIRED               | PG-055-T015                                                              |
| T016 | Error, empty and retry                           | Mock     | ADDITIONAL ASSERTION REQUIRED   | project-workspace.spec.ts:1411                                           |
| T017 | Asynchronous replacement and abort               | Mock     | NEW TEST REQUIRED               | PG-055-T017                                                              |
| T018 | Account teardown and reauthentication            | Mock     | NEW TEST REQUIRED               | PG-055-T018                                                              |
| T019 | Measured responsive and keyboard                 | Mock     | ADDITIONAL ASSERTION REQUIRED   | project-workspace.spec.ts:1215                                           |
| T020 | Real departmental analytics                      | Rewrite  | NEW TEST REQUIRED               | PG-055-T020                                                              |
| T021 | Repeatable Read analytical coherence             | Native   | NEW TEST REQUIRED               | PG-055-T021                                                              |
| T022 | Headship freshness and relationship interference | Native   | NEW TEST REQUIRED               | PG-055-T022                                                              |
| T023 | Exact final ties                                 | Contract | CONTRACT CLARIFICATION REQUIRED | None                                                                     |
| T024 | Malformed successful overview DTO                | Contract | CONTRACT CLARIFICATION REQUIRED | None                                                                     |
| T025 | Canonical link serialization                     | Unit     | NEW TEST REQUIRED               | PG-055-T025                                                              |

## Registration and predicates

API project-workspace-overview.test.ts:90 is one Node test using startPgliteApp(t), issued synthetic sessions, request helper, one fixture lifecycle and no registered nested subtests. It asserts ordinary 403, other-head scoped counts, exact seven-project totals and status map, scoped client rows, group and zero-plan row objects, due-date membership, sentinel exclusions and split-zone outcomes. It sorts the upcoming IDs for membership; it supplies no strict ordering evidence. project-workspace-scale.test.ts:7 is one Node declaration asserting 160-project aggregate totals then directory population/paging. Retain all of the combined declarations' original lanes, even where adjacent assertions belong to other pages.

project-workspace.spec.ts has configureRegressionTest() with page error collection and existing session mocks. Relevant exact declarations are lines 1130 (overview/Management and collapsed menu), 1215 (held loading, 60% weighted progress, scoped deadline rows, event +1, navigation, 390/768px), 1411 (503 and empty retry), 1984 (all four KPI handoffs and non-tabbable chart), and 2555 (ordinary STAFF shell and redirect). Five static ordinary top-level registrations for these lanes, zero nested selections and zero parameter expansions in these selections. Retain their methods, ordering conditions, hooks, release handles, exact navigation and count predicates. T011 spans two existing selections, and T007 spans two Node selections; 1215 serves T012, T013 and T019, and the first API declaration serves multiple cases. T014 alone has complete existing evidence by design. New observations go into existing selected declaration or documented supporting steps in the same declaration, never into an unrelated fixture.

The basename project-workspace-overview.spec.ts and projects/workspace-overview.spec.ts cover detail Overview, not this route. shared/project-pages-regression.spec.ts covers portal/directory/detail thresholds; PG-049 scoped runner is administrative analytics; PG-053 and PG-054 runner results are historical references. Their parameter-expanded viewports and native cases do not register a PG-055 slot. No dynamic test discovery or import was executed.

## Denominators

25 cases, 23 implementable, 128 scored assertions (112 primary, 14 supporting, 2 deferred), 115 required variants and zero unscored aliases. Dispositions are 12 new, 10 additive case groups, 1 existing-sufficient and 2 deferred. Retain 7 distinct declarations/selections and plan 12 added primary declarations/selections. Shared selections count once. Additive groups are logical case-owned assertion groups, including multiple groups mapped to one declaration. T007 and T011 are multi-selection cases. T020 adds one unscored Express infrastructure runner; zero separately registered supporting assertion runners are planned. Unit 1; Express/PGlite 10; mocked Chromium 9; rewrite 1; native 2 among implementable unique cases. Fresh runtime evidence count is zero.
