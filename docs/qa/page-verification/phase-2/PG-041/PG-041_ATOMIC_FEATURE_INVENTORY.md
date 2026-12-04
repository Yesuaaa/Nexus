# PG-041 atomic feature inventory

Static design at `fde7ef78f625157e50c372c1128818f98348bd2c`. Planned oracles describe future assertions. Historical declarations were inspected as source.

181 atomic assertions in 29 behavior families and 29 unique cases: 16 NEW, 1 ADDITIONAL ASSERTION, 8 EXISTING SUFFICIENT, 4 CONTRACT BLOCKED. Implementable denominator 25. Primary layers (all / implementable): Unit 2/2, API/PGlite 13/11, Mocked browser 12/10, Actual rewrite 1/1, Native PostgreSQL 1/1. 76 coverage rows across ten categories; 13 boundary rows.

Each inventory family groups related assertions. Source basenames and full paths are resolved in Functional Discovery and Existing Test Baseline.

| Behavior    | Acceptance behavior                                                         | Source symbol span                                                      | Categories                                      | Priority | Owning case |
| ----------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- | -------- | ----------- |
| PG-041-B001 | Route policy requires current Superadmin and both grants                    | route-policy.ts:220–231; route-policy.test.mjs:552–576                  | Functional Security                             | High     | PG-041-T001 |
| PG-041-B002 | Workspace System Tool entry, title and responsive layout                    | people-hr-logs-page.tsx:23–34; people-hr-logs.spec.ts:89–134,182–186    | Functional Accessibility                        | Normal   | PG-041-T002 |
| PG-041-B003 | Anonymous and lower-role API denial and no POST handler                     | controller.ts:37–52; auth.middleware.ts:23–69,85–95                     | Negative Security                               | High     | PG-041-T003 |
| PG-041-B004 | Query validation                                                            | controller.ts:17–36,54–86                                               | Negative Edge-case Security                     | High     | PG-041-T004 |
| PG-041-B005 | Employee producer creates shared operation and reader returns full effects  | employee-creation.service.ts:37–102; repository.ts:35–46,78–127         | Integration Functional Data-integrity           | Normal   | PG-041-T005 |
| PG-041-B006 | Projection masks private profile values and invalid transition values       | projection.ts:23–147,249–254                                            | Data-integrity Security                         | High     | PG-041-T006 |
| PG-041-B007 | Origin allowlist and grouped pagination with equal dates                    | repository.ts:35–46,89–117                                              | Functional Edge-case Data-integrity             | Normal   | PG-041-T007 |
| PG-041-B008 | Live attribution and deleted identity fallback                              | repository.ts:49–56; projection.ts:263–273                              | Functional Edge-case                            | Normal   | PG-041-T008 |
| PG-041-B009 | Search empty/recovery and grouped drawer rendering                          | audit-logs-page.tsx:70–135,407–409,488–524                              | Functional Accessibility                        | Normal   | PG-041-T009 |
| PG-041-B010 | Account and session rejection                                               | auth.middleware.ts:23–69,85–95                                          | Negative Security Abuse-case                    | High     | PG-041-T010 |
| PG-041-B011 | Scalar, length, page and date boundaries                                    | controller.ts:54–86; repository.ts:59–60                                | Edge-case Functional Negative                   | Normal   | PG-041-T011 |
| PG-041-B012 | Combined filters match one effect, then expand the entire allowed operation | repository.ts:59–76,89–117                                              | Functional Data-integrity Edge-case             | Normal   | PG-041-T012 |
| PG-041-B013 | Explicit safe response shape and read-only observation                      | projection.ts:94–147,255–285; auth.middleware.ts:50–55                  | Data-integrity Security Abuse-case              | High     | PG-041-T013 |
| PG-041-B014 | Search normalization and upper bound                                        | controller.ts:66–95; repository.ts:59–76                                | Functional Edge-case Data-integrity             | Normal   | PG-041-T014 |
| PG-041-B015 | Projection primary effect and description rules                             | projection.ts:150–245                                                   | Functional Data-integrity                       | Normal   | PG-041-T015 |
| PG-041-B016 | Action, area, time and paging serialization                                 | audit-logs-page.tsx:50–59,337–390,411–483,506–515                       | Functional Integration Edge-case                | Normal   | PG-041-T016 |
| PG-041-B017 | Initial loading, error and retry                                            | audit-logs-page.tsx:488–505; use-paginated-list.ts:151–206              | Recovery Functional                             | Normal   | PG-041-T017 |
| PG-041-B018 | Superseded search cancellation                                              | use-paginated-list.ts:151–204; audit-logs-api.ts:71–97                  | Concurrency Recovery                            | High     | PG-041-T018 |
| PG-041-B019 | Late completion despite cancelled signal                                    | use-paginated-list.ts:151–204                                           | Concurrency Recovery                            | High     | PG-041-T019 |
| PG-041-B020 | Focus refresh coalesces and distinguishes background failure                | use-paginated-list.ts:151–204                                           | Recovery Concurrency                            | High     | PG-041-T020 |
| PG-041-B021 | Keyboard view action and dialog focus                                       | audit-logs-table.tsx:99 onward; audit-logs-page.tsx:135–161             | Accessibility Edge-case                         | Normal   | PG-041-T021 |
| PG-041-B022 | Safe rendering of synthetic visible text                                    | audit-logs-table.tsx:40–60; audit-logs-page.tsx:70–135                  | Abuse-case Security Accessibility               | High     | PG-041-T022 |
| PG-041-B023 | Access change and navigation cleanup                                        | portal-layout.tsx:21–78; use-paginated-list.ts:199–204                  | Security Recovery                               | High     | PG-041-T023 |
| PG-041-B024 | Actual rewrite and isolated employee producer                               | apps/web/next.config.ts:62–74; apps/api/src/app.ts:93                   | Integration Security Data-integrity             | High     | PG-041-T024 |
| PG-041-B025 | Native reader snapshot across commit and rollback                           | repository.ts:78–127                                                    | Concurrency Integration Data-integrity Recovery | High     | PG-041-T025 |
| PG-041-B026 | Accepted event filters with no eligible origin                              | controller.ts:17–25; projection.ts:48–60; people-hr-logs-page.tsx:10–21 | Functional Edge-case                            | Normal   | PG-041-T026 |
| PG-041-B027 | Malformed 200 response                                                      | audit-logs-api.ts:89–97; use-paginated-list.ts:162–190                  | Negative Recovery                               | Normal   | PG-041-T027 |
| PG-041-B028 | Authorized identifiers and lifecycle transitions                            | projection.ts:69–147,255–275                                            | Security Data-integrity                         | High     | PG-041-T028 |
| PG-041-B029 | Visible history after remote access revocation                              | portal-layout.tsx:21–78; use-paginated-list.ts:151–204                  | Security Concurrency Recovery                   | High     | PG-041-T029 |

## Atomic assertion register

The 29 rows above are behavior families and source indexes. Only the 181 sub-IDs below count as atoms. A family supplies the category, source span and priority for every atom unless the explicit assertion specifies a narrower boundary. Each atom maps to one case, its assertion site or planned declaration in the case specification, and its case-level Q and hypothesis mapping. Multiple atoms share a registration when they observe different outcomes from the same fixture. The four contract atoms remain separate from the implementable assertions.

| Atomic ID      | Independently observable assertion                                          | Owning case | Q mapping      |
| -------------- | --------------------------------------------------------------------------- | ----------- | -------------- |
| PG-041-B001.01 | Active SUPERADMIN with both grants can open exact route                     | PG-041-T001 | Q2, Q6         |
| PG-041-B001.02 | Portal workspace resolves to people-hr                                      | PG-041-T001 | Q2, Q6         |
| PG-041-B001.03 | ADMIN with both grants is denied                                            | PG-041-T001 | Q2, Q6         |
| PG-041-B001.04 | STAFF with both grants is denied                                            | PG-041-T001 | Q2, Q6         |
| PG-041-B001.05 | USER with both grants is denied                                             | PG-041-T001 | Q2, Q6         |
| PG-041-B001.06 | Inactive SUPERADMIN is denied                                               | PG-041-T001 | Q2, Q6         |
| PG-041-B001.07 | SUPERADMIN missing module grant is denied                                   | PG-041-T001 | Q2, Q6         |
| PG-041-B001.08 | SUPERADMIN missing read grant is denied                                     | PG-041-T001 | Q2, Q6         |
| PG-041-B002.01 | System Tool has exactly one logs link in this workspace                     | PG-041-T002 | Q1             |
| PG-041-B002.02 | Click resolves exact route                                                  | PG-041-T002 | Q1             |
| PG-041-B002.03 | Page has exact heading                                                      | PG-041-T002 | Q1             |
| PG-041-B002.04 | Default time label is Last 30 days                                          | PG-041-T002 | Q1             |
| PG-041-B002.05 | Default action label is All actions                                         | PG-041-T002 | Q1             |
| PG-041-B002.06 | Default area label is All areas                                             | PG-041-T002 | Q1             |
| PG-041-B002.07 | Outcome control absent                                                      | PG-041-T002 | Q1             |
| PG-041-B002.08 | Actor and affected record ID controls absent                                | PG-041-T002 | Q1             |
| PG-041-B002.09 | No button named exactly Refresh                                             | PG-041-T002 | Q1             |
| PG-041-B002.10 | Document width stays within viewport at 390 and 1440                        | PG-041-T002 | Q1             |
| PG-041-B003.01 | Missing bearer returns 401                                                  | PG-041-T003 | Q2, Q3, Q6     |
| PG-041-B003.02 | Valid ADMIN bearer returns 403                                              | PG-041-T003 | Q2, Q3, Q6     |
| PG-041-B003.03 | Valid STAFF bearer returns 403                                              | PG-041-T003 | Q2, Q3, Q6     |
| PG-041-B003.04 | Valid USER bearer returns 403                                               | PG-041-T003 | Q2, Q3, Q6     |
| PG-041-B003.05 | Authorized POST has no route and returns 404                                | PG-041-T003 | Q2, Q3, Q6     |
| PG-041-B004.01 | Page zero rejected                                                          | PG-041-T004 | Q1, Q2         |
| PG-041-B004.02 | Excluded source rejected                                                    | PG-041-T004 | Q1, Q2         |
| PG-041-B004.03 | Invalid event rejected                                                      | PG-041-T004 | Q1, Q2         |
| PG-041-B004.04 | Unknown array-shaped key rejected                                           | PG-041-T004 | Q1, Q2         |
| PG-041-B004.05 | Malformed subject rejected                                                  | PG-041-T004 | Q1, Q2         |
| PG-041-B004.06 | Malformed operation UUID rejected                                           | PG-041-T004 | Q1, Q2         |
| PG-041-B004.07 | Reversed dates rejected                                                     | PG-041-T004 | Q1, Q2         |
| PG-041-B004.08 | Invalid date rejected                                                       | PG-041-T004 | Q1, Q2         |
| PG-041-B004.09 | NUL rejected                                                                | PG-041-T004 | Q1, Q2         |
| PG-041-B004.10 | Each rejection preserves exact error envelope and omits history keys        | PG-041-T004 | Q1, Q2         |
| PG-041-B005.01 | Empty database returns no events                                            | PG-041-T005 | Q4             |
| PG-041-B005.02 | Admin employee creation returns 201                                         | PG-041-T005 | Q4             |
| PG-041-B005.03 | Account and workforce history share persisted operation UUID                | PG-041-T005 | Q4             |
| PG-041-B005.04 | Each of six independent filters returns total one and same UUID             | PG-041-T005 | Q4             |
| PG-041-B005.05 | Null retentionDays                                                          | PG-041-T005 | Q4             |
| PG-041-B005.06 | Exact producer description                                                  | PG-041-T005 | Q4             |
| PG-041-B005.07 | Null correlation ID                                                         | PG-041-T005 | Q4             |
| PG-041-B005.08 | Staff login effect first                                                    | PG-041-T005 | Q4             |
| PG-041-B005.09 | Exact sorted Department Employee Staff login effects                        | PG-041-T005 | Q4             |
| PG-041-B006.01 | Successful replies set no-store                                             | PG-041-T006 | Q3             |
| PG-041-B006.02 | Successful replies omit privacy markers                                     | PG-041-T006 | Q3             |
| PG-041-B006.03 | Email is label-only by after-property predicate                             | PG-041-T006 | Q3             |
| PG-041-B006.04 | Invalid HR status is label-only by after-property predicate                 | PG-041-T006 | Q3             |
| PG-041-B006.05 | Linked account ID has approved null-to-ID transition                        | PG-041-T006 | Q3             |
| PG-041-B006.06 | Unmatched lower bound zero results                                          | PG-041-T006 | Q3             |
| PG-041-B006.07 | Private profile value is not searchable                                     | PG-041-T006 | Q3             |
| PG-041-B006.08 | Profile description and ordered field summary                               | PG-041-T006 | Q3             |
| PG-041-B006.09 | Department head appointment description                                     | PG-041-T006 | Q3             |
| PG-041-B007.01 | Excluded account and workforce origins do not expand eligible operation     | PG-041-T007 | Q4             |
| PG-041-B007.02 | Excluded workforce subject matches no results                               | PG-041-T007 | Q4             |
| PG-041-B007.03 | 26 eligible team operations counted                                         | PG-041-T007 | Q4             |
| PG-041-B007.04 | Page size 25                                                                | PG-041-T007 | Q4             |
| PG-041-B007.05 | Requested page 99 clamps to page two                                        | PG-041-T007 | Q4             |
| PG-041-B007.06 | Equal timestamps sort descending by operation UUID                          | PG-041-T007 | Q4             |
| PG-041-B008.01 | Live name follows rename                                                    | PG-041-T008 | Q3             |
| PG-041-B008.02 | Actor role stays ADMIN after live role becomes STAFF                        | PG-041-T008 | Q3             |
| PG-041-B008.03 | Current actor attribution CURRENT                                           | PG-041-T008 | Q3             |
| PG-041-B008.04 | Missing actor falls back to ID with UNAVAILABLE                             | PG-041-T008 | Q3             |
| PG-041-B008.05 | Missing team label null with retained ID and type                           | PG-041-T008 | Q3             |
| PG-041-B008.06 | Deleted team summary uses generic text                                      | PG-041-T008 | Q3             |
| PG-041-B009.01 | Unmatched query displays no-match copy                                      | PG-041-T009 | Q1             |
| PG-041-B009.02 | Matching query replaces no-match with two row controls                      | PG-041-T009 | Q1             |
| PG-041-B009.03 | Summary shows exactly three effects                                         | PG-041-T009 | Q1             |
| PG-041-B009.04 | Independent operation stays distinct                                        | PG-041-T009 | Q1             |
| PG-041-B009.05 | Drawer shows recorded changes and Staff login headings                      | PG-041-T009 | Q1             |
| PG-041-B009.06 | Employee effects share one heading                                          | PG-041-T009 | Q1             |
| PG-041-B009.07 | Assignment text and transition visible                                      | PG-041-T009 | Q1             |
| PG-041-B009.08 | Group heading border is zero                                                | PG-041-T009 | Q1             |
| PG-041-B009.09 | Boolean transition renders Not set to Yes                                   | PG-041-T009 | Q1             |
| PG-041-B009.10 | Label-only field renders Changed                                            | PG-041-T009 | Q1             |
| PG-041-B009.11 | Operation ID appears                                                        | PG-041-T009 | Q1             |
| PG-041-B009.12 | Correlation label absent                                                    | PG-041-T009 | Q1             |
| PG-041-B009.13 | Close then second row displays different operation ID and status transition | PG-041-T009 | Q1             |
| PG-041-B010.01 | Inactive actor bearer rejected                                              | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B010.02 | Archived actor bearer rejected                                              | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B010.03 | Revoked session rejected                                                    | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B010.04 | Expired session rejected                                                    | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B010.05 | Role demotion evaluated against current account                             | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B010.06 | Denial omits events and totals                                              | PG-041-T010 | Q2, Q3, Q6     |
| PG-041-B011.01 | Search length 80 accepted                                                   | PG-041-T011 | Q1, Q4         |
| PG-041-B011.02 | Search length 81 rejected                                                   | PG-041-T011 | Q1, Q4         |
| PG-041-B011.03 | Repeated scalar rejected                                                    | PG-041-T011 | Q1, Q4         |
| PG-041-B011.04 | Unknown key rejected                                                        | PG-041-T011 | Q1, Q4         |
| PG-041-B011.05 | Page one accepted                                                           | PG-041-T011 | Q1, Q4         |
| PG-041-B011.06 | Page 100000 accepted                                                        | PG-041-T011 | Q1, Q4         |
| PG-041-B011.07 | Page 100001 rejected                                                        | PG-041-T011 | Q1, Q4         |
| PG-041-B011.08 | Equal date bounds include exact timestamp                                   | PG-041-T011 | Q1, Q4         |
| PG-041-B011.09 | Valid bounds exclude immediately preceding and succeeding fixtures          | PG-041-T011 | Q1, Q4         |
| PG-041-B012.01 | Cross-effect conjunction does not match                                     | PG-041-T012 | Q1, Q4         |
| PG-041-B012.02 | Same-effect conjunction matches                                             | PG-041-T012 | Q1, Q4         |
| PG-041-B012.03 | Selected operation expands eligible sibling outside matched time range      | PG-041-T012 | Q1, Q4         |
| PG-041-B012.04 | Count represents operation groups                                           | PG-041-T012 | Q1, Q4         |
| PG-041-B012.05 | Expansion preserves effect ordering by timestamp then row ID                | PG-041-T012 | Q1, Q4         |
| PG-041-B012.06 | Different matched and expanded timestamps do not change page ranking        | PG-041-T012 | Q1, Q4         |
| PG-041-B013.01 | Exact event and effect keys                                                 | PG-041-T013 | Q3, Q4         |
| PG-041-B013.02 | Unknown and private values excluded                                         | PG-041-T013 | Q3, Q4         |
| PG-041-B013.03 | Known typed transition preserved                                            | PG-041-T013 | Q3, Q4         |
| PG-041-B013.04 | Scoped domain rows unchanged                                                | PG-041-T013 | Q3, Q4         |
| PG-041-B013.05 | Scoped history rows unchanged                                               | PG-041-T013 | Q3, Q4         |
| PG-041-B013.06 | Fresh session activity stays unchanged                                      | PG-041-T013 | Q3, Q4         |
| PG-041-B013.07 | Stale session may advance only lastActiveAt                                 | PG-041-T013 | Q3, Q4         |
| PG-041-B013.08 | Boolean session note exposes approved label without raw flag                | PG-041-T013 | Q3, Q4         |
| PG-041-B014.01 | Whitespace matches omitted search                                           | PG-041-T014 | Q1, Q4         |
| PG-041-B014.02 | Mixed case matches current name                                             | PG-041-T014 | Q1, Q4         |
| PG-041-B014.03 | Literal percent does not wildcard                                           | PG-041-T014 | Q1, Q4         |
| PG-041-B014.04 | Omitted upper bound defaults to request time                                | PG-041-T014 | Q1, Q4         |
| PG-041-B014.05 | Future upper bound clamps to request time                                   | PG-041-T014 | Q1, Q4         |
| PG-041-B014.06 | No lower bound exposes older eligible history                               | PG-041-T014 | Q1, Q4         |
| PG-041-B015.01 | Department effect selected primary                                          | PG-041-T015 | Q4             |
| PG-041-B015.02 | Team effect selected primary                                                | PG-041-T015 | Q4             |
| PG-041-B015.03 | Employee profile can override Staff login profile                           | PG-041-T015 | Q4             |
| PG-041-B015.04 | Null-to-ID head change describes appointment                                | PG-041-T015 | Q4             |
| PG-041-B015.05 | ID-to-null describes removal                                                | PG-041-T015 | Q4             |
| PG-041-B016.01 | Page two serialized                                                         | PG-041-T016 | Q1, Q4         |
| PG-041-B016.02 | Action change resets page                                                   | PG-041-T016 | Q1, Q4         |
| PG-041-B016.03 | Area change resets page                                                     | PG-041-T016 | Q1, Q4         |
| PG-041-B016.04 | Time change resets page                                                     | PG-041-T016 | Q1, Q4         |
| PG-041-B016.05 | Filter changes clear drawer                                                 | PG-041-T016 | Q1, Q4         |
| PG-041-B016.06 | Nonempty filters combine in serialized GET                                  | PG-041-T016 | Q1, Q4         |
| PG-041-B016.07 | Default 720-hour lower bound                                                | PG-041-T016 | Q1, Q4         |
| PG-041-B016.08 | 24-hour lower bound                                                         | PG-041-T016 | Q1, Q4         |
| PG-041-B016.09 | 168-hour lower bound                                                        | PG-041-T016 | Q1, Q4         |
| PG-041-B016.10 | Search edit resets page and selection                                       | PG-041-T016 | Q1, Q4         |
| PG-041-B016.11 | Empty filter omitted                                                        | PG-041-T016 | Q1, Q4         |
| PG-041-B017.01 | Initial pending indicator visible                                           | PG-041-T017 | Q5             |
| PG-041-B017.02 | Foreground error replaces pending UI                                        | PG-041-T017 | Q5             |
| PG-041-B017.03 | Retry repeats logical filters                                               | PG-041-T017 | Q5             |
| PG-041-B017.04 | Success clears error and exposes current rows                               | PG-041-T017 | Q5             |
| PG-041-B017.05 | Settled footer matches current total                                        | PG-041-T017 | Q5             |
| PG-041-B018.01 | Old list request actually starts                                            | PG-041-T018 | Q4, Q5         |
| PG-041-B018.02 | Superseded transport observes abort                                         | PG-041-T018 | Q4, Q5         |
| PG-041-B018.03 | Old fetch rejects with abort                                                | PG-041-T018 | Q4, Q5         |
| PG-041-B018.04 | New list accepted and footer reflects only new list                         | PG-041-T018 | Q4, Q5         |
| PG-041-B019.01 | Older response resolves after accepted newer response                       | PG-041-T019 | Q4, Q5         |
| PG-041-B019.02 | Delivered obsolete body cannot replace rows                                 | PG-041-T019 | Q4, Q5         |
| PG-041-B019.03 | Obsolete result cannot replace footer                                       | PG-041-T019 | Q4, Q5         |
| PG-041-B019.04 | Obsolete result cannot reopen drawer                                        | PG-041-T019 | Q4, Q5         |
| PG-041-B020.01 | Focus starts refresh when settled                                           | PG-041-T020 | Q5             |
| PG-041-B020.02 | Concurrent focus coalesces                                                  | PG-041-T020 | Q5             |
| PG-041-B020.03 | Background 500 preserves rows                                               | PG-041-T020 | Q5             |
| PG-041-B020.04 | Next successful refresh changes rows                                        | PG-041-T020 | Q5             |
| PG-041-B020.05 | Visibility restoration refreshes                                            | PG-041-T020 | Q5             |
| PG-041-B020.06 | Reconnect refreshes                                                         | PG-041-T020 | Q5             |
| PG-041-B021.01 | Tab reaches named row action                                                | PG-041-T021 | Q1, Q5         |
| PG-041-B021.02 | Enter opens named dialog                                                    | PG-041-T021 | Q1, Q5         |
| PG-041-B021.03 | Escape closes dialog                                                        | PG-041-T021 | Q1, Q5         |
| PG-041-B021.04 | Focus returns to invoking action                                            | PG-041-T021 | Q1, Q5         |
| PG-041-B021.05 | Keyboard filter operates at 390                                             | PG-041-T021 | Q1, Q5         |
| PG-041-B021.06 | Same keyboard assertions at 767 and 768 as nested viewport changes          | PG-041-T021 | Q1, Q5         |
| PG-041-B022.01 | Synthetic text appears literally                                            | PG-041-T022 | Q1, Q3         |
| PG-041-B022.02 | Corresponding markup node absent                                            | PG-041-T022 | Q1, Q3         |
| PG-041-B022.03 | Inert observation marker remains unchanged                                  | PG-041-T022 | Q1, Q3         |
| PG-041-B023.01 | Signout removes history and drawer                                          | PG-041-T023 | Q3, Q5, Q6     |
| PG-041-B023.02 | Leaving history aborts active list request                                  | PG-041-T023 | Q3, Q5, Q6     |
| PG-041-B023.03 | Late completion does not affect destination                                 | PG-041-T023 | Q3, Q5, Q6     |
| PG-041-B023.04 | Page-owned records clear after actual subsequent authorization denial       | PG-041-T023 | Q3, Q5, Q6     |
| PG-041-B024.01 | Browser business request stays same-origin                                  | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.02 | Express receives matching method path and filter                            | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.03 | Authenticated SUPERADMIN receives 200                                       | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.04 | Actual drawer maps persisted operation and exact effects                    | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.05 | ADMIN route redirects without page history fetch                            | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.06 | ADMIN separate same-origin request returns Express 403 envelope             | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.07 | Reader preserves domain and history rows                                    | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B024.08 | Session activity isolated from protected state                              | PG-041-T024 | Q2, Q3, Q4, Q6 |
| PG-041-B025.01 | First actual production query emits count and ordered IDs                   | PG-041-T025 | Q4, Q5         |
| PG-041-B025.02 | Both reads use same adapter transaction sequence                            | PG-041-T025 | Q4, Q5         |
| PG-041-B025.03 | Repeatable Read verified on same connection after first query               | PG-041-T025 | Q4, Q5         |
| PG-041-B025.04 | Held response sees baseline name and effect IDs on commit                   | PG-041-T025 | Q4, Q5         |
| PG-041-B025.05 | Fresh response sees committed name and effects                              | PG-041-T025 | Q4, Q5         |
| PG-041-B025.06 | Held response sees baseline on rollback                                     | PG-041-T025 | Q4, Q5         |
| PG-041-B025.07 | Fresh response sees baseline on rollback                                    | PG-041-T025 | Q4, Q5         |
| PG-041-B025.08 | Observer verifies persisted identity source and effect set                  | PG-041-T025 | Q4, Q5         |
| PG-041-B025.09 | Unexpected domain and history rows unchanged                                | PG-041-T025 | Q4, Q5         |
| PG-041-B025.10 | Empty ID page skips expansion                                               | PG-041-T025 | Q4, Q5         |
| PG-041-B026.01 | Out-of-catalog recognized action status pending C001                        | PG-041-T026 | Q1             |
| PG-041-B027.01 | Malformed successful list response policy pending C002                      | PG-041-T027 | Q5             |
| PG-041-B028.01 | Authorized identifier and relationship value allowlist pending C003         | PG-041-T028 | Q3             |
| PG-041-B029.01 | Idle eviction after remote revocation pending C004                          | PG-041-T029 | Q3, Q5, Q6     |
