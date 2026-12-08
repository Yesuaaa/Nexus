# PG-063 atomic feature inventory

The Phase 1 family PG-063-F001 is an unscored historical alias for the source families below. Every scored assertion has one case owner and maps to the concrete lanes in the specification. Shared PG-044 administrative capabilities are outside the operation's eligible surface.

| Atomic family | Feature or invariant                            | Source owner                                           | Case |
| ------------- | ----------------------------------------------- | ------------------------------------------------------ | ---- |
| F001          | Portal admission                                | workload-page.tsx and its workload components          | T001 |
| F002          | Independent head authorization                  | workload.controller.ts and workload-read.service.ts    | T002 |
| F003          | Scoped roster and projection                    | workload.controller.ts and workload-read.service.ts    | T003 |
| F004          | UTC Monday validator                            | workload.ts / workload.schema.ts                       | T004 |
| F005          | Weekly metric precedence                        | workload.ts / workload.schema.ts                       | T005 |
| F006          | Department-wide KPI                             | workload-page.tsx and its workload components          | T006 |
| F007          | Assignment overlap and picker scope             | workload.controller.ts and workload-read.service.ts    | T007 |
| F008          | Attendance policy requirements                  | workload.controller.ts and workload-read.service.ts    | T008 |
| F009          | Known calendar commitments                      | workload.controller.ts and workload-read.service.ts    | T009 |
| F010          | Approved leave context                          | workload.controller.ts and workload-read.service.ts    | T010 |
| F011          | Capacity write and replay                       | workload.controller.ts and workload-read.service.ts    | T011 |
| F012          | Capacity input boundary                         | workload.controller.ts and workload-read.service.ts    | T012 |
| F013          | Assignment eligibility and ownership            | workload.controller.ts and workload-read.service.ts    | T013 |
| F014          | Allocation duration and allowed overcapacity    | workload.controller.ts and workload-read.service.ts    | T014 |
| F015          | Staffing effects and allowed replacements       | workload.controller.ts and workload-read.service.ts    | T015 |
| F016          | Initial load failure recovery                   | workload-page.tsx and its workload components          | T016 |
| F017          | Capacity failure recovery                       | workload-page.tsx and its workload components          | T017 |
| F018          | Local search, pagination and filters            | workload-page.tsx and its workload components          | T018 |
| F019          | Original head workflow and former allocation UI | workload-page.tsx and its workload components          | T019 |
| F020          | Keyboard and responsive geometry                | workload-page.tsx and its workload components          | T020 |
| F021          | Week lifecycle and obsolete delivery            | workload-page.tsx and its workload components          | T021 |
| F022          | Capacity and assignment validation focus        | workload-page.tsx and its workload components          | T022 |
| F023          | Operational rewrite boundary                    | next.config.ts → app.ts:183                            | T023 |
| F024          | Repeatable Read roster and planning snapshot    | workload.controller.ts, db.ts and installed adapter-pg | T024 |
| F025          | Capacity write contention and rollback          | workload.controller.ts, db.ts and installed adapter-pg | T025 |
| F026          | Assignment, removal, scope transition           | workload.controller.ts, db.ts and installed adapter-pg | T026 |
| F027          | Acknowledgement and concurrent attribution      | Functional Discovery and contract register             | T027 |
| F028          | Scope freshness and cross-department projection | Functional Discovery and contract register             | T028 |
| F029          | Confirmed slots and manual time-off policy      | Functional Discovery and contract register             | T029 |
| F030          | Malformed success recovery                      | Functional Discovery and contract register             | T030 |

No owned employee creation, approvals, leave mutations, provider delivery, attendance writes, payment, capacity templates, project activation or global staffing administration. The established workflow/audit effects are scoped to actual writes. The allowlists for weekly load, assignment picker, and deletion remain distinct.
