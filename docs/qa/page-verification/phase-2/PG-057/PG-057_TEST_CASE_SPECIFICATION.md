# PG-057 Test Case Specification

Use synthetic clients C1/C2, current active STAFF heads HA/HB/HC, A/B/C departments, an ordinary STAFF member and independent admins. Offer linked service S to A/B, service C only to C. Use P shared unaccepted, AX accepted by A, BX accepted by B, and CX unrelated. A distinct second C1 booking is legal for the same client+department conversation. Use separate negative fixtures for employee absence, stale role and disposed session. Set unique role/login data and use PGlite migrations to enforce real foreign keys. Each action has a pre-action baseline and a result read through a distinct SQL/Prisma observer. Use a test-owned local provider substitute only for payment lookup lanes.

All checklist items require an evidence entry per applicable assertion/variant. If prerequisites fail, record the exact unreached IDs and run the independent lanes. Reference the original source and runner names using the baseline. Role of session updates: allow only expected lastActiveAt on the authenticated session, retain unrelated session equality. Mutation comparisons distinguish protected state and qualifying allowed changes.

## T001 Frontend admission

EXISTING COVERAGE SUFFICIENT. Layer Unit. Runner `service-management-access.test.mjs:58`. Source boundary permissions.ts:184. Fixture, operation and observer: role DTOs with and without headOf; evaluate predicate only. Evidence target `<attempt>/T001/<variant>/observation.json`.

- [ ] A001 Current STAFF head passes the predicate.
- [ ] A002 Ordinary STAFF and USER/ADMIN/SUPERADMIN with fabricated head DTO fail.

| Variant | Fixture lane                             | Applicable assertion IDs |
| ------- | ---------------------------------------- | ------------------------ |
| V001    | STAFF head                               | A001, A002               |
| V002    | STAFF no head                            | A001, A002               |
| V003    | USER/ADMIN/SUPERADMIN each with head DTO | A001, A002               |

## T002 Query parser

NEW TEST REQUIRED. Layer Unit. Runner `pg057-inbox-filters.test.ts`. Source boundary request-inbox.schema.ts:21. Fixture, operation and observer: Call parseInboxFilters with literal query records and compare independent constants. Evidence target `<attempt>/T002/<variant>/observation.json`.

- [ ] A003 Absent fields resolve page 1, empty search, pending, createdAt asc.
- [ ] A004 Valid values return trimmed search and chosen sort/view/page.
- [ ] A005 Invalid input yields null.

| Variant | Fixture lane                              | Applicable assertion IDs |
| ------- | ----------------------------------------- | ------------------------ |
| V004    | absent                                    | A003                     |
| V005    | all nine accepted views                   | A004                     |
| V006    | all five sort columns and both directions | A004                     |
| V007    | page 1/100000                             | A004                     |
| V008    | page 0/100001/nondecimal                  | A005                     |
| V009    | query arrays                              | A005                     |
| V010    | 100/101 characters                        | A004, A005               |

## T003 Session and current head guard

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:517,696`. Source boundary accounts.ts:26; auth.middleware.ts; controller:16. Fixture, operation and observer: issueSession fixture, move headId and independently read account state and results. For disabled/deleted expect 401; for role change with valid session expect policy denial. Evidence target `<attempt>/T003/<variant>/observation.json`.

- [ ] A006 Missing, expired and revoked sessions denied with 401.
- [ ] A007 Ordinary STAFF, former head and other roles denied with 403 when session remains valid.
- [ ] A008 Replacement STAFF head can access on next request.
- [ ] A009 Head without Employee row remains eligible.

- [ ] A087 Session activity changes only lastActiveAt for a successful current session at the documented threshold.

| Variant | Fixture lane                            | Applicable assertion IDs |
| ------- | --------------------------------------- | ------------------------ |
| V011    | anonymous                               | A006                     |
| V012    | expired                                 | A006                     |
| V013    | revoked                                 | A006                     |
| V014    | disabled/deleted                        | A006                     |
| V015    | USER                                    | A007                     |
| V016    | ADMIN/SUPERADMIN with head relationship | A007                     |
| V017    | ordinary STAFF                          | A007                     |
| V018    | former/replacement                      | A007, A008, A087         |
| V019    | head without Employee                   | A009, A087               |

## T004 Scope and confidentiality

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:535`. Source boundary service:12–71,184–204. Fixture, operation and observer: Use baseline fixture and independent SQL to enumerate eligible IDs, counts and projected keys; include confidential sentinel fields in backing records. Evidence target `<attempt>/T004/<variant>/observation.json`.

- [ ] A010 Unaccepted A/B row appears once for each eligible head.
- [ ] A011 Accepted A review row appears only for A even if service no longer routed to A.
- [ ] A012 Foreign linked accepted row contributes zero to B totals.
- [ ] A013 Detail existing foreign and absent identities return same 404.
- [ ] A014 List/detail contain exact approved DTO keys.

- [ ] A088 List response has no additional protected booking or client properties.
- [ ] A089 Detail response adds only projectGoals, projectRequirements and additionalDetails to approved list projection.

| Variant | Fixture lane                  | Applicable assertion IDs |
| ------- | ----------------------------- | ------------------------ |
| V020    | shared P                      | A010, A012, A088         |
| V021    | accepted AX                   | A011, A088, A089         |
| V022    | accepted B                    | A012, A013, A088         |
| V023    | C unrelated                   | A012, A013, A088         |
| V024    | different client same service | A010, A014, A088, A089   |
| V025    | absent                        | A013                     |
| V026    | removed route                 | A011, A088, A089         |

## T005 Search literals and admission order

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:535`. Source boundary schema:21; service:96; pagination.ts:103; validation.ts. Fixture, operation and observer: Seed distinct search terms and a foreign collision. Observe IDs and all totals plus denial status. GET detail ID cap 80 vs client URL selection cap 100. Evidence target `<attempt>/T005/<variant>/observation.json`.

- [ ] A015 Search OR uses ID, reference, service, package, client name and email case-insensitively.
- [ ] A016 Title-only term matches zero.
- [ ] A017 Percent, underscore and backslash treated literally.
- [ ] A018 Invalid filters or ID returns 400 only after admission.

| Variant | Fixture lane                         | Applicable assertion IDs |
| ------- | ------------------------------------ | ------------------------ |
| V027    | one lane per indexed field           | A015                     |
| V028    | title only                           | A016                     |
| V029    | literal percent/underscore/backslash | A017                     |
| V030    | malformed page                       | A018                     |
| V031    | malformed ID                         | A018                     |
| V032    | nonhead malformed                    | A018                     |

## T006 Ordered windows and status semantics

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:362,731,770`. Source boundary service:76–145; pagination.ts:10–65. Fixture, operation and observer: Use ordered fixture L01–L12, tied dates, mixed statuses, references including null and clients with null name. Compare literal arrays before checking totals. Evidence target `<attempt>/T006/<variant>/observation.json`.

- [ ] A019 Each status view returns only mapped enum labels.
- [ ] A020 Cancelled includes CLOSED and CANCELLED.
- [ ] A021 Five sort columns honor direction, ascending ID tie and nulls last where set.
- [ ] A022 Rows and total agree on page 1/2/3 with size 10.
- [ ] A023 Old catalog omits unsupported status labels without query error.

- [ ] A090 Every accepted direction changes only the primary sort and retains ID asc as the secondary sort.

| Variant | Fixture lane                                                                                           | Applicable assertion IDs |
| ------- | ------------------------------------------------------------------------------------------------------ | ------------------------ |
| V033    | all/pending/under-review/activated/concluded/awaiting-information/ready-for-quotation/closed/cancelled | A019, A020               |
| V034    | reference/client nulls                                                                                 | A021, A090               |
| V035    | equal sort keys                                                                                        | A021, A090               |
| V036    | page 1/2/3                                                                                             | A022                     |
| V037    | old enum                                                                                               | A023                     |

## T007 Acceptance effects and binding

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:635`. Source boundary service:322–415; workflow.access.ts:127. Fixture, operation and observer: Before/after SQL with fixed elapsed-time interval and canonical synthetic fixture keys. Compare existing conversation except permitted updatedAt. One independent state check per mutation. Evidence target `<attempt>/T007/<variant>/observation.json`.

- [ ] A024 Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- [ ] A025 Conversation key equals target client plus accepting department.
- [ ] A026 New workflow inherits service flags, CONSULTATION and one CONSULTATION_OPENED event.
- [ ] A027 One REQUEST_ACCEPTED record with correct subject and actor.
- [ ] A028 Unrelated rows and delivery/payment records unchanged.

- [ ] A091 Booking conversationId equals the independently queried client/department conversation ID.
- [ ] A092 Reused conversation keeps its prior bookings and messages and changes only updatedAt.
- [ ] A093 CONSULTATION_OPENED is attributed to the accepting actor and bound to the selected request.

| Variant | Fixture lane                                    | Applicable assertion IDs                       |
| ------- | ----------------------------------------------- | ---------------------------------------------- |
| V038    | SUBMITTED                                       | A024, A025, A026, A027, A028, A091, A093       |
| V039    | legacy unassigned UNDER_REVIEW                  | A024, A025, A026, A027, A028, A091, A093       |
| V040    | new/reused conversation                         | A024, A025, A026, A027, A028, A091, A092, A093 |
| V041    | different-client and different-department twins | A024, A025, A028, A091, A093                   |
| V042    | forged extraneous body fields                   | A024, A025, A028, A091, A093                   |

## T008 Decline and payment guard

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:161`. Source boundary service:217–269; workflow-cancellation.ts:8. Fixture, operation and observer: Use local fake for checkout states, capture calls without secret details; compare complete target graph and foreign scope. Decline performs tentative update before payment checks. Evidence target `<attempt>/T008/<variant>/observation.json`.

- [ ] A029 Legal decline closes only the selected unaccepted booking.
- [ ] A030 One actor-attributed REQUEST_DECLINED record.
- [ ] A031 Unavailable or active checkout and observed positive payment produce 409.
- [ ] A032 Payment rejection restores request and has no success audit.
- [ ] A033 Linked accepted elsewhere yields 409 while unrelated target yields 404.

- [ ] A094 Decline changes no conversation, event, notification or payment row in any permitted checkout lane.

| Variant | Fixture lane                                                           | Applicable assertion IDs |
| ------- | ---------------------------------------------------------------------- | ------------------------ |
| V043    | SUBMITTED                                                              | A029, A030, A094         |
| V044    | UNDER_REVIEW unclaimed                                                 | A029, A030, A094         |
| V045    | recorded invoice payment                                               | A031, A032, A094         |
| V046    | workflow payment                                                       | A031, A032, A094         |
| V047    | expired/cancelled vs active checkout via intercepted provider function | A031, A032, A094         |
| V048    | missing configuration                                                  | A031, A032, A094         |
| V049    | foreign unrelated/linked accepted                                      | A032, A033               |

## T009 Delete eligibility and rollback

ADDITIONAL ASSERTION REQUIRED. Layer API. Runner `request-inbox.test.ts:280`. Source boundary service:276–327; schema.prisma:661–714. Fixture, operation and observer: Read rows with independent Prisma/SQL and compare affected plus unrelated accounts and workflow/audit tables. Use legal foreign keys and fixture statuses allowed by schema. Evidence target `<attempt>/T009/<variant>/observation.json`.

- [ ] A034 204 removes only selected unaccepted CLOSED or CANCELLED row.
- [ ] A035 One REQUEST_DELETED record remains on successful deletion.
- [ ] A036 Accepted, nonterminal or dependent target reports 409.
- [ ] A037 Outside scope has 404 and no mutation.
- [ ] A038 Injected delete failure rolls back the earlier log.

- [ ] A095 Failed delete rolls back its already-issued REQUEST_DELETED audit.

| Variant | Fixture lane                                                                    | Applicable assertion IDs |
| ------- | ------------------------------------------------------------------------------- | ------------------------ |
| V050    | CLOSED                                                                          | A034, A035               |
| V051    | CANCELLED                                                                       | A034, A035               |
| V052    | active                                                                          | A036                     |
| V053    | accepted                                                                        | A036                     |
| V054    | workflow/project/invoice/meeting/message blockers in separate coherent fixtures | A036                     |
| V055    | foreign                                                                         | A037                     |
| V056    | test-only delete exception                                                      | A038, A095               |

## T010 Acceptance rollback

NEW TEST REQUIRED. Layer API. Runner `pg057-inbox.test.ts`. Source boundary service:378–415; workflow.access.ts:127. Fixture, operation and observer: Inject scoped trigger before insert on selected event/log table in disposable database. Remove after lane; compare independent snapshots. Evidence target `<attempt>/T010/<variant>/observation.json`.

- [ ] A039 Injected workflow or audit failure returns sanitized error.
- [ ] A040 No acceptance or conversation association commits.
- [ ] A041 Workflow event and operation log remain absent.
- [ ] A042 Prior shared conversation survives unmodified.

- [ ] A096 Failure leaves no target workflow row or orphan workflow event.

| Variant | Fixture lane                             | Applicable assertion IDs     |
| ------- | ---------------------------------------- | ---------------------------- |
| V057    | new conversation                         | A039, A040, A041, A042, A096 |
| V058    | reused conversation                      | A039, A040, A041, A042, A096 |
| V059    | failure at workflow event or service log | A039, A040, A041, A042, A096 |

## T011 Conversation handoff authorization

NEW TEST REQUIRED. Layer API. Runner `pg057-inbox.test.ts`. Source boundary page:99; request-conversations.controller.ts:59; request-conversations.service.ts:465. Fixture, operation and observer: GET request conversation by request ID; observe actual statuses and exact response ID and readable booking population using source contract and baseline UI tests. Evidence target `<attempt>/T011/<variant>/observation.json`.

- [ ] A043 Accepted request resolves exact request/conversation pair for its current department head.
- [ ] A044 Unrelated head is denied independently of UI gate.
- [ ] A045 Client lane follows own-request conversation authorization.
- [ ] A046 No other booking’s identifiers or history cross asserted boundaries.

- [ ] A097 Unaccepted owning client receives waiting envelope with null conversation and empty messages.
- [ ] A098 A foreign explicit booking selector yields no foreign booking details in the authorized conversation response.

| Variant | Fixture lane                                                        | Applicable assertion IDs |
| ------- | ------------------------------------------------------------------- | ------------------------ |
| V060    | accepted                                                            | A043, A046               |
| V061    | unaccepted                                                          | A045, A097               |
| V062    | foreign                                                             | A044, A046               |
| V063    | owner/unrelated client                                              | A045, A046               |
| V064    | two bookings sharing conversation                                   | A043, A046               |
| V065    | two departments for same client                                     | A043, A045, A046         |
| V105    | Authorized conversation with an unrelated explicit booking selector | A098                     |

## T012 Portal denial

EXISTING COVERAGE SUFFICIENT. Layer Browser. Runner `request-inbox.spec.ts:816`. Source boundary route-policy.ts:746; permissions.ts:184. Fixture, operation and observer: Retain original fixture and locator assertions; observe portal redirect in Chromium, separate from API authorization. Evidence target `<attempt>/T012/<variant>/observation.json`.

- [ ] A047 Workspace gate redirects disallowed actor.
- [ ] A048 Inbox navigation link absent and inbox read count zero in the retained route-denial fixture.

- [ ] A099 USER lands on dashboard and each denied workforce actor lands on module.

| Variant | Fixture lane                | Applicable assertion IDs |
| ------- | --------------------------- | ------------------------ |
| V066    | registered role/head matrix | A047, A048, A099         |

## T013 Directory, polling and failure recovery

ADDITIONAL ASSERTION REQUIRED. Layer Browser. Runner `request-inbox.spec.ts:46,111,140`. Source boundary page:45,77,232; use-paginated-list.ts:154. Fixture, operation and observer: Intercept owned API only, hold and compare query, aria-busy and exact row IDs. Do not infer backend security from mocks. Evidence target `<attempt>/T013/<variant>/observation.json`.

- [ ] A049 Loaded preview matches package and excludes title-only text.
- [ ] A050 View/sort switches use exact outgoing parameters and page reset.
- [ ] A051 Current rows update after visible refresh or data change.
- [ ] A052 Initial failure exposes retry and an empty success shows empty state.
- [ ] A053 Out-of-range page re-requests last page.

| Variant | Fixture lane                | Applicable assertion IDs |
| ------- | --------------------------- | ------------------------ |
| V067    | 390/1440 for retained loops | A049, A050, A051         |
| V068    | pending/cancelled           | A050                     |
| V069    | first 503 then success      | A052                     |
| V070    | page 3 shrinks to 2         | A053                     |
| V071    | nonempty then empty         | A052                     |

## T014 Query selection and keyboard drawer

ADDITIONAL ASSERTION REQUIRED. Layer Browser. Runner `request-inbox.spec.ts:653`. Source boundary page:60–97,302; table:24,94; request-details-drawer.tsx:80. Fixture, operation and observer: Use aria-label Request inbox and row trigger keyed by ID. Keyboard open menu, activate Review request, Escape; measure actual container width separately from viewport. Evidence target `<attempt>/T014/<variant>/observation.json`.

- [ ] A054 Valid request query selects only exact returned ID.
- [ ] A055 Invalid or absent query does not open wrong drawer.
- [ ] A056 Drawer labels and scoped actions correspond to loaded record.
- [ ] A057 Escape/Close restores exact opener or heading fallback.
- [ ] A058 Table remains usable on both sides of 800px container breakpoint.

- [ ] A100 Opened drawer targets exactly the keyboard-selected request even when multiple rows have similar labels.

| Variant | Fixture lane                                   | Applicable assertion IDs |
| ------- | ---------------------------------------------- | ------------------------ |
| V072    | 390/1440                                       | A056, A057, A058         |
| V073    | measured 799/800/801 container when achievable | A058                     |
| V074    | exact/same-prefix/invalid query                | A054, A055, A056         |
| V075    | row action and direct-query opener             | A057, A100               |

## T015 Decision recovery and confirmation

ADDITIONAL ASSERTION REQUIRED. Layer Browser. Runner `request-inbox.spec.ts:607,653,764; request-inbox-contract-recovery.spec.ts:6`. Source boundary page:127–210,340–429. Fixture, operation and observer: Record action method/path and before/after DOM. Mutation options depend on authoritative detail; run separate lanes per operation. Evidence target `<attempt>/T015/<variant>/observation.json`.

- [ ] A059 Single write is sent while the fixture holds the first decision response.
- [ ] A060 Cancel confirmation sends no write.
- [ ] A061 5xx shows error and preserves retry UI.
- [ ] A062 403/404/409 refresh authoritative detail/list.
- [ ] A063 Success updates selected state and action availability.

| Variant | Fixture lane | Applicable assertion IDs     |
| ------- | ------------ | ---------------------------- |
| V076    | 390/1440     | A059, A060, A061, A062, A063 |
| V077    | accept       | A059, A061, A062, A063       |
| V078    | decline      | A059, A060, A061, A062, A063 |
| V079    | delete       | A059, A060, A061, A062, A063 |
| V080    | cancel       | A060                         |
| V081    | 503          | A061                         |
| V082    | 403/404/409  | A062                         |
| V083    | held submit  | A059                         |

## T016 Exact chat navigation and errors

EXISTING COVERAGE SUFFICIENT. Layer Browser. Runner `request-inbox.spec.ts:250`. Source boundary page:99–125. Fixture, operation and observer: Mock conversation availability, assert URL and toast using original registered sequence. Evidence target `<attempt>/T016/<variant>/observation.json`.

- [ ] A064 Correct request ID is used in preflight and destination.
- [ ] A065 Unavailable response reports error and keeps current route.

| Variant | Fixture lane                                | Applicable assertion IDs |
| ------- | ------------------------------------------- | ------------------------ |
| V084    | retain exact-request and access-error lanes | A064, A065               |

## T017 Transport and obsolete reads

NEW TEST REQUIRED. Layer Browser. Runner `pg057-inbox.spec.ts`. Source boundary use-paginated-list.ts:154–207; page:302; request-details-drawer.tsx. Fixture, operation and observer: Separate owned blocking HTTP sink from controlled browser fetch-deferred lane that ignores signal and positively resolves obsolete result; assert current rows and target detail after completion. Evidence target `<attempt>/T017/<variant>/observation.json`.

- [ ] A066 Changing list view or closing drawer cancels eligible previous transport.
- [ ] A067 Independently delivered older result does not replace current list/detail or reopen drawer.
- [ ] A068 Leaving inbox clears UI and suppresses late replacement.

- [ ] A101 The obsolete response is confirmed delivered in the positive completion lane independently of cancellation.

| Variant | Fixture lane                                     | Applicable assertion IDs |
| ------- | ------------------------------------------------ | ------------------------ |
| V085    | list view switch                                 | A066, A067, A101         |
| V086    | query change after debounce                      | A066, A067, A101         |
| V087    | drawer close and reopen                          | A066, A067, A101         |
| V088    | component teardown                               | A066, A067, A068, A101   |
| V089    | session-role change through supported navigation | A068                     |

## T018 Real browser routing and acceptance

NEW TEST REQUIRED. Layer Rewrite. Runner `pg057-inbox.spec.ts integration project`. Source boundary next.config.ts rewrites; app.ts:175; page:99,127. Fixture, operation and observer: Owned unmocked Next/Express/PGlite; nonsecret correlation receipt in browser and Express; independent keyed snapshot after each action. Evidence target `<attempt>/T018/<variant>/observation.json`.

- [ ] A069 Browser through Next receives exact Express list/detail payloads.
- [ ] A070 Current head accepts seeded request through actual rewrite.
- [ ] A071 Persisted accepted row, conversation, workflow, event and audit match actor.
- [ ] A072 Foreign and ADMIN lanes do not receive target details.
- [ ] A073 Exact chat handoff uses same request ID.

- [ ] A102 Express and Chromium status, route and correlation ID match each lane.

| Variant | Fixture lane                                                   | Applicable assertion IDs     |
| ------- | -------------------------------------------------------------- | ---------------------------- |
| V090    | Head A lists, inspects, accepts and opens P                    | A069, A070, A071, A073, A102 |
| V103    | Linked Head B after A accepts P and ADMIN in separate contexts | A072, A102                   |

## T019 Repeatable Read and ordered pagination

NEW TEST REQUIRED. Layer Native. Runner `pg057-inbox.postgres.integration.ts`. Source boundary service:74–147; pagination.ts:61. Fixture, operation and observer: Hold reader after row completion, independent writer creates row dated above L12, resume count. Capture PID, isolation, snapshot, dispatch and completion ordinals. Evidence target `<attempt>/T019/<variant>/observation.json`.

- [ ] A074 Catalog, rows and count are observed in one Repeatable Read transaction.
- [ ] A075 Writer commits new eligible row between reader rows and count.
- [ ] A076 Held exact IDs/total stay stable, fresh shows correct IDs/total.
- [ ] A077 Independent rollback leaves original cohort and protected state.

- [ ] A103 Reader query dispatch and completion ordinals are separately observed and linked to the same transaction ID.

| Variant | Fixture lane                                                 | Applicable assertion IDs     |
| ------- | ------------------------------------------------------------ | ---------------------------- |
| V091    | Independent writer commits L13 before held count             | A074, A075, A076, A077, A103 |
| V104    | Independent writer rolls back inserted L13 before held count | A074, A076, A077, A103       |

## T020 Guarded decisions and rollback

NEW TEST REQUIRED. Layer Native. Runner `pg057-inbox.postgres.integration.ts`. Source boundary service:236–260,349–414. Fixture, operation and observer: Use production adapter and independent monitor with pg_blocking_pids. Pause winner after guarded update, submit competing real endpoint and release only after contention proof. Evidence target `<attempt>/T020/<variant>/observation.json`.

- [ ] A078 Competing write demonstrably waits on production row lock.
- [ ] A079 Winner commits one legal decision; loser fails declared guard.
- [ ] A080 Winner rollback lets waiting eligible operation proceed.
- [ ] A081 No orphan conversation/workflow or double history.

- [ ] A104 Observed PostgreSQL blocker and blocked connection identities match the two actual production decision requests.

| Variant | Fixture lane                            | Applicable assertion IDs |
| ------- | --------------------------------------- | ------------------------ |
| V092    | accept/accept                           | A078, A079, A081, A104   |
| V093    | accept/decline                          | A078, A079, A081, A104   |
| V094    | decline/accept                          | A078, A079, A081, A104   |
| V095    | injected winner rollback                | A078, A080, A081, A104   |
| V096    | head/routing changed before write guard | A079, A081               |

## T021 Delete recheck concurrency

NEW TEST REQUIRED. Layer Native. Runner `pg057-inbox.postgres.integration.ts`. Source boundary service:276–327; schema.prisma:789,874,1185. Fixture, operation and observer: Hold before DELETE after audit, create legally linked relation via independent writer, commit, then release. Message FK SetNull makes this a high-priority invariant check; preserve actual status and data if fails. Evidence target `<attempt>/T021/<variant>/observation.json`.

- [ ] A082 Observed read eligibility precedes audit and guarded DELETE.
- [ ] A083 Concurrent new business relation is preserved and does not silently lose request linkage.
- [ ] A084 Failed deletion leaves no success audit.
- [ ] A085 Rolled-back writer allows original eligible delete.

- [ ] A105 Native test distinguishes an explicit read-check denial from a database foreign-key rejection.

| Variant | Fixture lane                                | Applicable assertion IDs |
| ------- | ------------------------------------------- | ------------------------ |
| V097    | message linkage                             | A082, A083, A084, A105   |
| V098    | restrictive workflow/invoice relation       | A082, A083, A084, A105   |
| V099    | current head or route changes before delete | A082, A084, A105         |
| V100    | rollback control                            | A082, A085               |

## T022 Failed refresh confidentiality policy

CONTRACT CLARIFICATION REQUIRED. Layer Deferred. Runner `PG-057-C001`. Source boundary use-paginated-list.ts:176; page:143–207. Fixture, operation and observer: Source characterization in live cases remains mandatory; policy lane awaits decision. Evidence target `<attempt>/T022/<variant>/observation.json`.

- [ ] A086 Product decision specifies when prior list/detail survives a failed or interrupted refresh.

| Variant | Fixture lane                                 | Applicable assertion IDs |
| ------- | -------------------------------------------- | ------------------------ |
| V101    | valid 5xx vs scope-uncertain refresh         | A086                     |
| V102    | committed action with failed acknowledgement | A086                     |

## Independent ordered-array oracle and consistency review

For V033 use one A-visible request per enum state, IDs S01 through S08 in declared enum order with ascending creation times. With createdAt asc the all view returns S01–S08 in that order, the seven non-composite named views each return S01 through S07 respectively, and cancelled returns [S07,S08]. A foreign S09 with matching status and a distinct newer date contributes zero to every list. For V035 give S01/S02 the same creation time and later S03, giving [S01,S02,S03] asc and [S03,S01,S02] desc. Assign distinct case-stable service names A/A/B, giving those same arrays for service. For status sort set three rows to SUBMITTED, SUBMITTED and UNDER_REVIEW and use those arrays again. Each subiteration records its own direction, expected ordered array and total. Use V034's nullable-field oracle separately.

Where a family lists alternatives or multiple actors, register subiterations using the variant ID and a stable fixture label drawn from the listed value, for example `V016-ADMIN`, `V016-SUPERADMIN`, `V082-403` and `V082-409`. For V014 compare both deactivation and soft deletion. For V103 use separate Chromium contexts and Express receipts for linked HB and ADMIN. Read-only detail and exact chat handoff predicates apply only where a valid target can be reached. The V075 row-menu lane uses keyboard focus on the request-ID-scoped opener; the direct-query lane uses the heading fallback and does not require a menu opener. Record a missing focus restoration as a finding instead of relabeling another element as the opener.

Build 12 A-visible bookings L01–L12 with strictly ascending fixed createdAt, and three excluded newer foreign or already B-accepted rows. Default API createdAt ascending with explicit all yields page 1 [L01,L02,L03,L04,L05,L06,L07,L08,L09,L10], page 2 [L11,L12], page 3 [], total 12. Browser createdAt descending yields [L12,L11,L10,L09,L08,L07,L06,L05,L04,L03], then [L02,L01]. Native commit inserts L13 as newest A-visible; hold ascending page 2 and expect [L11,L12]/12, then fresh [L11,L12,L13]/13. Rollback lane yields [L11,L12]/12 both times. Use separate sort fixtures with ID-tied equal values, null references/client names and case-stable ASCII sort keys. For each nullable sort, set L01=null, L02=B, L03=A, L04=A and assert asc [L03,L04,L02,L01], desc [L02,L03,L04,L01]. For non-null service use A/A/B/C with ID tie as above. Status order is independently fixed from the enum. Scope and counts must be compared before optional preview and retry checks.

Accept permits request status, accepting identity, department, timestamps and conversation link, the one conversation create or existing timestamp update, one new workflow/event and one service operation log. Decline permits status/timestamp and one log. Successful delete removes the eligible row and adds one log, while rejected or rolled-back delete preserves both request and protected graph. Checkout verification reads do not imply payment changes. Session activity stays separate. Tests of failed acknowledgements verify independent database state before interpreting a retry; no requirement for idempotent response. A failed original predicate stays failed even if an overlapping supporting predicate passes.
