# PG-057 Adversarial and Abuse Case Assessment

Q1 · A current head could overreach across another department, attempt duplicate decisions or delete a business record. Check T004, T007–T009 and T020/T021.

Q2 · Direct inbox operations enforce current headship separately; malformed IDs and manipulated filters still reach server guards. Check T002–T005 and T012.

Q3 · Test that a foreign row cannot influence totals, search, detail, client fields or conversation handoff. Projection sentinels and exact scopes are T004–T006 and T011/T018. Workflow, payment and file contents are excluded from production inbox projections.

Q4 · Same-record actions can race; verify actual locks and independent final graphs. T006/T019 protect snapshot consistency. T008/T009/T020/T021 protect status, log and relationship integrity.

Q5 · Failure can occur before commit, after commit or during refresh. T010/T015/T017/T018 separate transaction rollback, independent commit observation and stale-state rejection. An acknowledgement policy is deferred in T022.

Q6 · Head handoff can revoke next-request access. Client ownership applies to conversation scope, while accept/decline use current service routing, stage and transactional checks. T003/T007/T008/T011/T020 independently verify guards; no workflow approval bypass is authorized by inbox acceptance.

## H001 · Frontend admission

Actor and entry: synthetic actor/parameter through a pure authorization or validation helper. Asset: Frontend admission. Prerequisites and controlled lanes: STAFF head, STAFF no head, USER/ADMIN/SUPERADMIN each with head DTO. Defense/source: permissions.ts:184. Expected invariants and missing observations: Current STAFF head passes the predicate. Ordinary STAFF and USER/ADMIN/SUPERADMIN with fabricated head DTO fail. Observer: role DTOs with and without headOf; evaluate predicate only. Exact trace: T001, A001, A002. Layer Unit. Historical static evidence: service-management-access.test.mjs:58, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H002 · Query parser

Actor and entry: synthetic actor/parameter through a pure authorization or validation helper. Asset: Query parser. Prerequisites and controlled lanes: absent, all nine accepted views, all five sort columns and both directions, page 1/100000, page 0/100001/nondecimal, query arrays, 100/101 characters. Defense/source: request-inbox.schema.ts:21. Expected invariants and missing observations: Absent fields resolve page 1, empty search, pending, createdAt asc. Valid values return trimmed search and chosen sort/view/page. Invalid input yields null. Observer: Call parseInboxFilters with literal query records and compare independent constants. Exact trace: T002, A003, A004, A005. Layer Unit. Historical static evidence: pg057-inbox-filters.test.ts, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H003 · Session and current head guard

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Session and current head guard. Prerequisites and controlled lanes: anonymous, expired, revoked, disabled/deleted, USER, ADMIN/SUPERADMIN with head relationship, ordinary STAFF, former/replacement, head without Employee. Defense/source: accounts.ts:26; auth.middleware.ts; controller:16. Expected invariants and missing observations: Missing, expired and revoked sessions denied with 401. Ordinary STAFF, former head and other roles denied with 403 when session remains valid. Replacement STAFF head can access on next request. Head without Employee row remains eligible. Observer: issueSession fixture, move headId and independently read account state and results. For disabled/deleted expect 401; for role change with valid session expect policy denial. Exact trace: T003, A006, A007, A008, A009, A087. Layer API. Historical static evidence: request-inbox.test.ts:517,696, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H004 · Scope and confidentiality

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Scope and confidentiality. Prerequisites and controlled lanes: shared P, accepted AX, accepted B, C unrelated, different client same service, absent, removed route. Defense/source: service:12–71,184–204. Expected invariants and missing observations: Unaccepted A/B row appears once for each eligible head. Accepted A review row appears only for A even if service no longer routed to A. Foreign linked accepted row contributes zero to B totals. Detail existing foreign and absent identities return same 404. List/detail contain exact approved DTO keys. Observer: Use baseline fixture and independent SQL to enumerate eligible IDs, counts and projected keys; include confidential sentinel fields in backing records. Exact trace: T004, A010, A011, A012, A013, A014, A088, A089. Layer API. Historical static evidence: request-inbox.test.ts:535, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H005 · Search literals and admission order

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Search literals and admission order. Prerequisites and controlled lanes: one lane per indexed field, title only, literal percent/underscore/backslash, malformed page, malformed ID, nonhead malformed. Defense/source: schema:21; service:96; pagination.ts:103; validation.ts. Expected invariants and missing observations: Search OR uses ID, reference, service, package, client name and email case-insensitively. Title-only term matches zero. Percent, underscore and backslash treated literally. Invalid filters or ID returns 400 only after admission. Observer: Seed distinct search terms and a foreign collision. Observe IDs and all totals plus denial status. GET detail ID cap 80 vs client URL selection cap 100. Exact trace: T005, A015, A016, A017, A018. Layer API. Historical static evidence: request-inbox.test.ts:535, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H006 · Ordered windows and status semantics

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Ordered windows and status semantics. Prerequisites and controlled lanes: all/pending/under-review/activated/concluded/awaiting-information/ready-for-quotation/closed/cancelled, reference/client nulls, equal sort keys, page 1/2/3, old enum. Defense/source: service:76–145; pagination.ts:10–65. Expected invariants and missing observations: Each status view returns only mapped enum labels. Cancelled includes CLOSED and CANCELLED. Five sort columns honor direction, ascending ID tie and nulls last where set. Rows and total agree on page 1/2/3 with size 10. Old catalog omits unsupported status labels without query error. Observer: Use ordered fixture L01–L12, tied dates, mixed statuses, references including null and clients with null name. Compare literal arrays before checking totals. Exact trace: T006, A019, A020, A021, A022, A023, A090. Layer API. Historical static evidence: request-inbox.test.ts:362,731,770, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H007 · Acceptance effects and binding

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Acceptance effects and binding. Prerequisites and controlled lanes: SUBMITTED, legacy unassigned UNDER_REVIEW, new/reused conversation, different-client and different-department twins, forged extraneous body fields. Defense/source: service:322–415; workflow.access.ts:127. Expected invariants and missing observations: Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target. Conversation key equals target client plus accepting department. New workflow inherits service flags, CONSULTATION and one CONSULTATION_OPENED event. One REQUEST_ACCEPTED record with correct subject and actor. Unrelated rows and delivery/payment records unchanged. Observer: Before/after SQL with fixed elapsed-time interval and canonical synthetic fixture keys. Compare existing conversation except permitted updatedAt. One independent state check per mutation. Exact trace: T007, A024, A025, A026, A027, A028, A091, A092, A093. Layer API. Historical static evidence: request-inbox.test.ts:635, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H008 · Decline and payment guard

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Decline and payment guard. Prerequisites and controlled lanes: SUBMITTED, UNDER_REVIEW unclaimed, recorded invoice payment, workflow payment, expired/cancelled vs active checkout via intercepted provider function, missing configuration, foreign unrelated/linked accepted. Defense/source: service:217–269; workflow-cancellation.ts:8. Expected invariants and missing observations: Legal decline closes only the selected unaccepted booking. One actor-attributed REQUEST_DECLINED record. Unavailable or active checkout and observed positive payment produce 409. Payment rejection restores request and has no success audit. Linked accepted elsewhere yields 409 while unrelated target yields 404. Observer: Use local fake for checkout states, capture calls without secret details; compare complete target graph and foreign scope. Decline performs tentative update before payment checks. Exact trace: T008, A029, A030, A031, A032, A033, A094. Layer API. Historical static evidence: request-inbox.test.ts:161, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H009 · Delete eligibility and rollback

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Delete eligibility and rollback. Prerequisites and controlled lanes: CLOSED, CANCELLED, active, accepted, workflow/project/invoice/meeting/message blockers in separate coherent fixtures, foreign, test-only delete exception. Defense/source: service:276–327; schema.prisma:661–714. Expected invariants and missing observations: 204 removes only selected unaccepted CLOSED or CANCELLED row. One REQUEST_DELETED record remains on successful deletion. Accepted, nonterminal or dependent target reports 409. Outside scope has 404 and no mutation. Injected delete failure rolls back the earlier log. Observer: Read rows with independent Prisma/SQL and compare affected plus unrelated accounts and workflow/audit tables. Use legal foreign keys and fixture statuses allowed by schema. Exact trace: T009, A034, A035, A036, A037, A038, A095. Layer API. Historical static evidence: request-inbox.test.ts:280, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H010 · Acceptance rollback

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Acceptance rollback. Prerequisites and controlled lanes: new conversation, reused conversation, failure at workflow event or service log. Defense/source: service:378–415; workflow.access.ts:127. Expected invariants and missing observations: Injected workflow or audit failure returns sanitized error. No acceptance or conversation association commits. Workflow event and operation log remain absent. Prior shared conversation survives unmodified. Observer: Inject scoped trigger before insert on selected event/log table in disposable database. Remove after lane; compare independent snapshots. Exact trace: T010, A039, A040, A041, A042, A096. Layer API. Historical static evidence: pg057-inbox.test.ts, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H011 · Conversation handoff authorization

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Conversation handoff authorization. Prerequisites and controlled lanes: accepted, unaccepted, foreign, owner/unrelated client, two bookings sharing conversation, two departments for same client. Defense/source: page:99; request-conversations.controller.ts:59; request-conversations.service.ts:465. Expected invariants and missing observations: Accepted request resolves exact request/conversation pair for its current department head. Unrelated head is denied independently of UI gate. Client lane follows own-request conversation authorization. No other booking’s identifiers or history cross asserted boundaries. Observer: GET request conversation by request ID; observe actual statuses and exact response ID and readable booking population using source contract and baseline UI tests. Exact trace: T011, A043, A044, A045, A046, A097, A098. Layer API. Historical static evidence: pg057-inbox.test.ts, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H012 · Portal denial

Actor and entry: synthetic portal actor through /request-inbox. Asset: Portal denial. Prerequisites and controlled lanes: registered role/head matrix. Defense/source: route-policy.ts:746; permissions.ts:184. Expected invariants and missing observations: Workspace gate redirects disallowed actor. Inbox heading absent and access notice shown where retained. Observer: Retain original fixture and locator assertions; observe portal redirect in Chromium, separate from API authorization. Exact trace: T012, A047, A048, A099. Layer Browser. Historical static evidence: request-inbox.spec.ts:816, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H013 · Directory, polling and failure recovery

Actor and entry: synthetic portal actor through /request-inbox. Asset: Directory, polling and failure recovery. Prerequisites and controlled lanes: 390/1440 for retained loops, pending/cancelled, first 503 then success, page 3 shrinks to 2, nonempty then empty. Defense/source: page:45,77,232; use-paginated-list.ts:154. Expected invariants and missing observations: Loaded preview matches package and excludes title-only text. View/sort switches use exact outgoing parameters and page reset. Current rows update after visible refresh or data change. Initial failure exposes retry and an empty success shows empty state. Out-of-range page re-requests last page. Observer: Intercept owned API only, hold and compare query, aria-busy and exact row IDs. Do not infer backend security from mocks. Exact trace: T013, A049, A050, A051, A052, A053. Layer Browser. Historical static evidence: request-inbox.spec.ts:46,111,140, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H014 · Query selection and keyboard drawer

Actor and entry: synthetic portal actor through /request-inbox. Asset: Query selection and keyboard drawer. Prerequisites and controlled lanes: 390/1440, measured 799/800/801 container when achievable, exact/same-prefix/invalid query, row action and direct-query opener. Defense/source: page:60–97,302; table:24,94; request-details-drawer.tsx:80. Expected invariants and missing observations: Valid request query selects only exact returned ID. Invalid or absent query does not open wrong drawer. Drawer labels and scoped actions correspond to loaded record. Escape/Close restores exact opener or heading fallback. Table remains usable on both sides of 800px container breakpoint. Observer: Use aria-label Request inbox and row trigger keyed by ID. Keyboard open menu, activate Review request, Escape; measure actual container width separately from viewport. Exact trace: T014, A054, A055, A056, A057, A058, A100. Layer Browser. Historical static evidence: request-inbox.spec.ts:653, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H015 · Decision recovery and confirmation

Actor and entry: synthetic portal actor through /request-inbox. Asset: Decision recovery and confirmation. Prerequisites and controlled lanes: 390/1440, accept, decline, delete, cancel, 503, 403/404/409, held submit. Defense/source: page:127–210,340–429. Expected invariants and missing observations: Single decision is sent while pending and input is in held lane. Cancel confirmation sends no write. 5xx shows error and preserves retry UI. 403/404/409 refresh authoritative detail/list. Success updates selected state and action availability. Observer: Record action method/path and before/after DOM. Mutation options depend on authoritative detail; run separate lanes per operation. Exact trace: T015, A059, A060, A061, A062, A063. Layer Browser. Historical static evidence: request-inbox.spec.ts:607,653,764; request-inbox-contract-recovery.spec.ts:6, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H016 · Exact chat navigation and errors

Actor and entry: synthetic portal actor through /request-inbox. Asset: Exact chat navigation and errors. Prerequisites and controlled lanes: retain exact-request and access-error lanes. Defense/source: page:99–125. Expected invariants and missing observations: Correct request ID is used in preflight and destination. Unavailable response reports error and keeps current route. Observer: Mock conversation availability, assert URL and toast using original registered sequence. Exact trace: T016, A064, A065. Layer Browser. Historical static evidence: request-inbox.spec.ts:250, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H017 · Transport and obsolete reads

Actor and entry: synthetic portal actor through /request-inbox. Asset: Transport and obsolete reads. Prerequisites and controlled lanes: list view switch, query change after debounce, drawer close and reopen, component teardown, session-role change through supported navigation. Defense/source: use-paginated-list.ts:154–207; page:302; request-details-drawer.tsx. Expected invariants and missing observations: Changing list view or closing drawer cancels eligible previous transport. Independently delivered older result does not replace current list/detail or reopen drawer. Leaving inbox clears UI and suppresses late replacement. Observer: Separate owned blocking HTTP sink from controlled browser fetch-deferred lane that ignores signal and positively resolves obsolete result; assert current rows and target detail after completion. Exact trace: T017, A066, A067, A068, A101. Layer Browser. Historical static evidence: pg057-inbox.spec.ts, with retention and limitations in the baseline. Priority normal. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H018 · Real browser routing and acceptance

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Real browser routing and acceptance. Prerequisites and controlled lanes: A first, B linked loses visibility, ADMIN denied, client conversation owner optional supporting. Defense/source: next.config.ts rewrites; app.ts:175; page:99,127. Expected invariants and missing observations: Browser through Next receives exact Express list/detail payloads. Current head accepts seeded request through actual rewrite. Persisted accepted row, conversation, workflow, event and audit match actor. Foreign and ADMIN lanes do not receive target details. Exact chat handoff uses same request ID. Observer: Owned unmocked Next/Express/PGlite; nonsecret correlation receipt in browser and Express; independent keyed snapshot after each action. Exact trace: T018, A069, A070, A071, A072, A073, A102. Layer Rewrite. Historical static evidence: pg057-inbox.spec.ts integration project, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H019 · Repeatable Read and ordered pagination

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Repeatable Read and ordered pagination. Prerequisites and controlled lanes: separate writer commit and rollback lanes. Defense/source: service:74–147; pagination.ts:61. Expected invariants and missing observations: Catalog, rows and count are observed in one Repeatable Read transaction. Writer commits new eligible row between reader rows and count. Held exact IDs/total stay stable, fresh shows correct IDs/total. Independent rollback leaves original cohort and protected state. Observer: Hold reader after row completion, independent writer creates row dated above L12, resume count. Capture PID, isolation, snapshot, dispatch and completion ordinals. Exact trace: T019, A074, A075, A076, A077, A103. Layer Native. Historical static evidence: pg057-inbox.postgres.integration.ts, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H020 · Guarded decisions and rollback

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Guarded decisions and rollback. Prerequisites and controlled lanes: accept/accept, accept/decline, decline/accept, injected winner rollback, head/routing changed before write guard. Defense/source: service:236–260,349–414. Expected invariants and missing observations: Competing write demonstrably waits on production row lock. Winner commits one legal decision; loser fails declared guard. Winner rollback lets waiting eligible operation proceed. No orphan conversation/workflow or double history. Observer: Use production adapter and independent monitor with pg_blocking_pids. Pause winner after guarded update, submit competing real endpoint and release only after contention proof. Exact trace: T020, A078, A079, A080, A081, A104. Layer Native. Historical static evidence: pg057-inbox.postgres.integration.ts, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H021 · Delete recheck concurrency

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Delete recheck concurrency. Prerequisites and controlled lanes: message linkage, restrictive workflow/invoice relation, current head or route changes before delete, rollback control. Defense/source: service:276–327; schema.prisma:789,874,1185. Expected invariants and missing observations: Observed read eligibility precedes audit and guarded DELETE. Concurrent new business relation is preserved and does not silently lose request linkage. Failed deletion leaves no success audit. Rolled-back writer allows original eligible delete. Observer: Hold before DELETE after audit, create legally linked relation via independent writer, commit, then release. Message FK SetNull makes this a high-priority invariant check; preserve actual status and data if fails. Exact trace: T021, A082, A083, A084, A085, A105. Layer Native. Historical static evidence: pg057-inbox.postgres.integration.ts, with retention and limitations in the baseline. Priority high. Classification unverified controlled hypothesis. Residual risk is bounded to the mapped source boundary pending those observations.

## H022 · Failed refresh confidentiality policy

Actor and entry: synthetic current, foreign or stale actor through the mapped inbox or conversation boundary. Asset: Failed refresh confidentiality policy. Prerequisites and controlled lanes: valid 5xx vs scope-uncertain refresh, committed action with failed acknowledgement. Defense/source: use-paginated-list.ts:176; page:143–207. Expected invariants and missing observations: Product decision specifies when prior list/detail survives a failed or interrupted refresh. Observer: Source characterization in live cases remains mandatory; policy lane awaits decision. Exact trace: T022, A086. Layer Deferred. Historical static evidence: PG-057-C001, with retention and limitations in the baseline. Priority normal. Classification contract-deferred. Residual risk is bounded to the mapped source boundary pending those observations.

## Comprehensive ten-category coverage mappings

### Functional

- T001 Frontend admission · A001, A002 · Unit. Current STAFF head passes the predicate.
- T002 Query parser · A003, A004, A005 · Unit. Absent fields resolve page 1, empty search, pending, createdAt asc.
- T004 Scope and confidentiality · A010, A011, A012, A013, A014, A088, A089 · API. Unaccepted A/B row appears once for each eligible head.
- T005 Search literals and admission order · A015, A016, A017, A018 · API. Search OR uses ID, reference, service, package, client name and email case-insensitively.
- T006 Ordered windows and status semantics · A019, A020, A021, A022, A023, A090 · API. Each status view returns only mapped enum labels.
- T007 Acceptance effects and binding · A024, A025, A026, A027, A028, A091, A092, A093 · API. Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- T008 Decline and payment guard · A029, A030, A031, A032, A033, A094 · API. Legal decline closes only the selected unaccepted booking.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T013 Directory, polling and failure recovery · A049, A050, A051, A052, A053 · Browser. Loaded preview matches package and excludes title-only text.
- T014 Query selection and keyboard drawer · A054, A055, A056, A057, A058, A100 · Browser. Valid request query selects only exact returned ID.
- T016 Exact chat navigation and errors · A064, A065 · Browser. Correct request ID is used in preflight and destination.

### Negative

- T002 Query parser · A003, A004, A005 · Unit. Absent fields resolve page 1, empty search, pending, createdAt asc.
- T003 Session and current head guard · A006, A007, A008, A009, A087 · API. Missing, expired and revoked sessions denied with 401.
- T004 Scope and confidentiality · A010, A011, A012, A013, A014, A088, A089 · API. Unaccepted A/B row appears once for each eligible head.
- T005 Search literals and admission order · A015, A016, A017, A018 · API. Search OR uses ID, reference, service, package, client name and email case-insensitively.
- T008 Decline and payment guard · A029, A030, A031, A032, A033, A094 · API. Legal decline closes only the selected unaccepted booking.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T012 Portal denial · A047, A048, A099 · Browser. Workspace gate redirects disallowed actor.
- T015 Decision recovery and confirmation · A059, A060, A061, A062, A063 · Browser. Single decision is sent while pending and input is in held lane.

### Edge-case

- T002 Query parser · A003, A004, A005 · Unit. Absent fields resolve page 1, empty search, pending, createdAt asc.
- T005 Search literals and admission order · A015, A016, A017, A018 · API. Search OR uses ID, reference, service, package, client name and email case-insensitively.
- T006 Ordered windows and status semantics · A019, A020, A021, A022, A023, A090 · API. Each status view returns only mapped enum labels.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T014 Query selection and keyboard drawer · A054, A055, A056, A057, A058, A100 · Browser. Valid request query selects only exact returned ID.
- T017 Transport and obsolete reads · A066, A067, A068, A101 · Browser. Changing list view or closing drawer cancels eligible previous transport.
- T019 Repeatable Read and ordered pagination · A074, A075, A076, A077, A103 · Native. Catalog, rows and count are observed in one Repeatable Read transaction.

### Security

- T001 Frontend admission · A001, A002 · Unit. Current STAFF head passes the predicate.
- T003 Session and current head guard · A006, A007, A008, A009, A087 · API. Missing, expired and revoked sessions denied with 401.
- T004 Scope and confidentiality · A010, A011, A012, A013, A014, A088, A089 · API. Unaccepted A/B row appears once for each eligible head.
- T007 Acceptance effects and binding · A024, A025, A026, A027, A028, A091, A092, A093 · API. Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T011 Conversation handoff authorization · A043, A044, A045, A046, A097, A098 · API. Accepted request resolves exact request/conversation pair for its current department head.
- T012 Portal denial · A047, A048, A099 · Browser. Workspace gate redirects disallowed actor.
- T018 Real browser routing and acceptance · A069, A070, A071, A072, A073, A102 · Rewrite. Browser through Next receives exact Express list/detail payloads.
- T021 Delete recheck concurrency · A082, A083, A084, A085, A105 · Native. Observed read eligibility precedes audit and guarded DELETE.

### Abuse-case

- T004 Scope and confidentiality · A010, A011, A012, A013, A014, A088, A089 · API. Unaccepted A/B row appears once for each eligible head.
- T007 Acceptance effects and binding · A024, A025, A026, A027, A028, A091, A092, A093 · API. Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- T008 Decline and payment guard · A029, A030, A031, A032, A033, A094 · API. Legal decline closes only the selected unaccepted booking.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T015 Decision recovery and confirmation · A059, A060, A061, A062, A063 · Browser. Single decision is sent while pending and input is in held lane.
- T020 Guarded decisions and rollback · A078, A079, A080, A081, A104 · Native. Competing write demonstrably waits on production row lock.
- T021 Delete recheck concurrency · A082, A083, A084, A085, A105 · Native. Observed read eligibility precedes audit and guarded DELETE.

### Data-integrity

- T004 Scope and confidentiality · A010, A011, A012, A013, A014, A088, A089 · API. Unaccepted A/B row appears once for each eligible head.
- T006 Ordered windows and status semantics · A019, A020, A021, A022, A023, A090 · API. Each status view returns only mapped enum labels.
- T007 Acceptance effects and binding · A024, A025, A026, A027, A028, A091, A092, A093 · API. Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- T008 Decline and payment guard · A029, A030, A031, A032, A033, A094 · API. Legal decline closes only the selected unaccepted booking.
- T009 Delete eligibility and rollback · A034, A035, A036, A037, A038, A095 · API. 204 removes only selected unaccepted CLOSED or CANCELLED row.
- T010 Acceptance rollback · A039, A040, A041, A042, A096 · API. Injected workflow or audit failure returns sanitized error.
- T018 Real browser routing and acceptance · A069, A070, A071, A072, A073, A102 · Rewrite. Browser through Next receives exact Express list/detail payloads.
- T019 Repeatable Read and ordered pagination · A074, A075, A076, A077, A103 · Native. Catalog, rows and count are observed in one Repeatable Read transaction.
- T020 Guarded decisions and rollback · A078, A079, A080, A081, A104 · Native. Competing write demonstrably waits on production row lock.
- T021 Delete recheck concurrency · A082, A083, A084, A085, A105 · Native. Observed read eligibility precedes audit and guarded DELETE.

### Concurrency

- T017 Transport and obsolete reads · A066, A067, A068, A101 · Browser. Changing list view or closing drawer cancels eligible previous transport.
- T019 Repeatable Read and ordered pagination · A074, A075, A076, A077, A103 · Native. Catalog, rows and count are observed in one Repeatable Read transaction.
- T020 Guarded decisions and rollback · A078, A079, A080, A081, A104 · Native. Competing write demonstrably waits on production row lock.
- T021 Delete recheck concurrency · A082, A083, A084, A085, A105 · Native. Observed read eligibility precedes audit and guarded DELETE.

### Recovery

- T008 Decline and payment guard · A029, A030, A031, A032, A033, A094 · API. Legal decline closes only the selected unaccepted booking.
- T010 Acceptance rollback · A039, A040, A041, A042, A096 · API. Injected workflow or audit failure returns sanitized error.
- T013 Directory, polling and failure recovery · A049, A050, A051, A052, A053 · Browser. Loaded preview matches package and excludes title-only text.
- T015 Decision recovery and confirmation · A059, A060, A061, A062, A063 · Browser. Single decision is sent while pending and input is in held lane.
- T017 Transport and obsolete reads · A066, A067, A068, A101 · Browser. Changing list view or closing drawer cancels eligible previous transport.
- T022 Failed refresh confidentiality policy · A086 · Deferred. Product decision specifies when prior list/detail survives a failed or interrupted refresh.

### Accessibility

- T013 Directory, polling and failure recovery · A049, A050, A051, A052, A053 · Browser. Loaded preview matches package and excludes title-only text.
- T014 Query selection and keyboard drawer · A054, A055, A056, A057, A058, A100 · Browser. Valid request query selects only exact returned ID.
- T015 Decision recovery and confirmation · A059, A060, A061, A062, A063 · Browser. Single decision is sent while pending and input is in held lane.
- T016 Exact chat navigation and errors · A064, A065 · Browser. Correct request ID is used in preflight and destination.

### Integration

- T007 Acceptance effects and binding · A024, A025, A026, A027, A028, A091, A092, A093 · API. Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target.
- T011 Conversation handoff authorization · A043, A044, A045, A046, A097, A098 · API. Accepted request resolves exact request/conversation pair for its current department head.
- T016 Exact chat navigation and errors · A064, A065 · Browser. Correct request ID is used in preflight and destination.
- T018 Real browser routing and acceptance · A069, A070, A071, A072, A073, A102 · Rewrite. Browser through Next receives exact Express list/detail payloads.
- T019 Repeatable Read and ordered pagination · A074, A075, A076, A077, A103 · Native. Catalog, rows and count are observed in one Repeatable Read transaction.
- T020 Guarded decisions and rollback · A078, A079, A080, A081, A104 · Native. Competing write demonstrably waits on production row lock.

N/A: Inbox scheduling, quote authoring, attachment storage and notification delivery have no route-owned controls or mutations. Their domain tests belong to the downstream feature. Unit does not establish database contention or browser geometry. Mocked Chromium does not establish backend access, persistence, or actual rewrite. Native database lanes do not assert viewport or screen-reader behavior.
