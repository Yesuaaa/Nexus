# PG-057 Atomic Feature Inventory

105 scored assertions (80 mandatory primary, 24 mandatory supporting, one deferred). PG-057-F001 is an unscored Phase 1 trace alias spanning all rows. Each case heading is the parent of its A identifiers below. Variants have their own register in the specification. Retained runner predicates continue to gate full PASS even if independent atomic checks pass.

## T001 Frontend admission

Source: permissions.ts:184.

- A001 · Mandatory primary · Current STAFF head passes the predicate
- A002 · Mandatory primary · Ordinary STAFF and USER/ADMIN/SUPERADMIN with fabricated head DTO fail

## T002 Query parser

Source: request-inbox.schema.ts:21.

- A003 · Mandatory primary · Absent fields resolve page 1, empty search, pending, createdAt asc
- A004 · Mandatory primary · Valid values return trimmed search and chosen sort/view/page
- A005 · Mandatory primary · Invalid input yields null

## T003 Session and current head guard

Source: accounts.ts:26; auth.middleware.ts; controller:16.

- A006 · Mandatory primary · Missing, expired and revoked sessions denied with 401
- A007 · Mandatory primary · Ordinary STAFF, former head and other roles denied with 403 when session remains valid
- A008 · Mandatory primary · Replacement STAFF head can access on next request
- A009 · Mandatory primary · Head without Employee row remains eligible
- A087 · Mandatory supporting · Session activity changes only lastActiveAt for a successful current session at the documented threshold

## T004 Scope and confidentiality

Source: service:12–71,184–204.

- A010 · Mandatory primary · Unaccepted A/B row appears once for each eligible head
- A011 · Mandatory primary · Accepted A review row appears only for A even if service no longer routed to A
- A012 · Mandatory primary · Foreign linked accepted row contributes zero to B totals
- A013 · Mandatory primary · Detail existing foreign and absent identities return same 404
- A014 · Mandatory primary · List/detail contain exact approved DTO keys
- A088 · Mandatory primary · List response has no additional protected booking or client properties
- A089 · Mandatory primary · Detail response adds only projectGoals, projectRequirements and additionalDetails to approved list projection

## T005 Search literals and admission order

Source: schema:21; service:96; pagination.ts:103; validation.ts.

- A015 · Mandatory primary · Search OR uses ID, reference, service, package, client name and email case-insensitively
- A016 · Mandatory primary · Title-only term matches zero
- A017 · Mandatory primary · Percent, underscore and backslash treated literally
- A018 · Mandatory primary · Invalid filters or ID returns 400 only after admission

## T006 Ordered windows and status semantics

Source: service:76–145; pagination.ts:10–65.

- A019 · Mandatory primary · Each status view returns only mapped enum labels
- A020 · Mandatory primary · Cancelled includes CLOSED and CANCELLED
- A021 · Mandatory primary · Five sort columns honor direction, ascending ID tie and nulls last where set
- A022 · Mandatory primary · Rows and total agree on page 1/2/3 with size 10
- A023 · Mandatory primary · Old catalog omits unsupported status labels without query error
- A090 · Mandatory primary · Every accepted direction changes only the primary sort and retains ID asc as the secondary sort

## T007 Acceptance effects and binding

Source: service:322–415; workflow.access.ts:127.

- A024 · Mandatory primary · Writes accepted department, actor, timestamp and UNDER_REVIEW to exact target
- A025 · Mandatory primary · Conversation key equals target client plus accepting department
- A026 · Mandatory supporting · New workflow inherits service flags, CONSULTATION and one CONSULTATION_OPENED event
- A027 · Mandatory primary · One REQUEST_ACCEPTED record with correct subject and actor
- A028 · Mandatory supporting · Unrelated rows and delivery/payment records unchanged
- A091 · Mandatory supporting · Booking conversationId equals the independently queried client/department conversation ID
- A092 · Mandatory supporting · Reused conversation keeps its prior bookings and messages and changes only updatedAt
- A093 · Mandatory supporting · CONSULTATION_OPENED is attributed to the accepting actor and bound to the selected request

## T008 Decline and payment guard

Source: service:217–269; workflow-cancellation.ts:8.

- A029 · Mandatory primary · Legal decline closes only the selected unaccepted booking
- A030 · Mandatory primary · One actor-attributed REQUEST_DECLINED record
- A031 · Mandatory primary · Unavailable or active checkout and observed positive payment produce 409
- A032 · Mandatory supporting · Payment rejection restores request and has no success audit
- A033 · Mandatory primary · Linked accepted elsewhere yields 409 while unrelated target yields 404
- A094 · Mandatory supporting · Decline changes no conversation, event, notification or payment row in any permitted checkout lane

## T009 Delete eligibility and rollback

Source: service:276–327; schema.prisma:661–714.

- A034 · Mandatory primary · 204 removes only selected unaccepted CLOSED or CANCELLED row
- A035 · Mandatory primary · One REQUEST_DELETED record remains on successful deletion
- A036 · Mandatory primary · Accepted, nonterminal or dependent target reports 409
- A037 · Mandatory primary · Outside scope has 404 and no mutation
- A038 · Mandatory primary · Injected delete failure rolls back the earlier log
- A095 · Mandatory supporting · Failed delete rolls back its already-issued REQUEST_DELETED audit

## T010 Acceptance rollback

Source: service:378–415; workflow.access.ts:127.

- A039 · Mandatory supporting · Injected workflow or audit failure returns sanitized error
- A040 · Mandatory supporting · No acceptance or conversation association commits
- A041 · Mandatory primary · Workflow event and operation log remain absent
- A042 · Mandatory primary · Prior shared conversation survives unmodified
- A096 · Mandatory supporting · Failure leaves no target workflow row or orphan workflow event

## T011 Conversation handoff authorization

Source: page:99; request-conversations.controller.ts:59; request-conversations.service.ts:465.

- A043 · Mandatory primary · Accepted request resolves exact request/conversation pair for its current department head
- A044 · Mandatory supporting · Unrelated head is denied independently of UI gate
- A045 · Mandatory primary · Client lane follows own-request conversation authorization
- A046 · Mandatory primary · No other booking’s identifiers or history cross asserted boundaries
- A097 · Mandatory primary · Unaccepted owning client receives waiting envelope with null conversation and empty messages
- A098 · Mandatory primary · A foreign explicit booking selector yields no foreign booking details in the authorized conversation response

## T012 Portal denial

Source: route-policy.ts:746; permissions.ts:184.

- A047 · Mandatory primary · Workspace gate redirects disallowed actor
- A048 · Mandatory primary · Inbox navigation link absent and inbox read count zero in the retained route-denial fixture
- A099 · Mandatory primary · USER lands on dashboard and each denied workforce actor lands on module

## T013 Directory, polling and failure recovery

Source: page:45,77,232; use-paginated-list.ts:154.

- A049 · Mandatory primary · Loaded preview matches package and excludes title-only text
- A050 · Mandatory primary · View/sort switches use exact outgoing parameters and page reset
- A051 · Mandatory primary · Current rows update after visible refresh or data change
- A052 · Mandatory primary · Initial failure exposes retry and an empty success shows empty state
- A053 · Mandatory primary · Out-of-range page re-requests last page

## T014 Query selection and keyboard drawer

Source: page:60–97,302; table:24,94; request-details-drawer.tsx:80.

- A054 · Mandatory primary · Valid request query selects only exact returned ID
- A055 · Mandatory primary · Invalid or absent query does not open wrong drawer
- A056 · Mandatory primary · Drawer labels and scoped actions correspond to loaded record
- A057 · Mandatory primary · Escape/Close restores exact opener or heading fallback
- A058 · Mandatory primary · Table remains usable on both sides of 800px container breakpoint
- A100 · Mandatory primary · Opened drawer targets exactly the keyboard-selected request even when multiple rows have similar labels

## T015 Decision recovery and confirmation

Source: page:127–210,340–429.

- A059 · Mandatory primary · Single write is sent while the fixture holds the first decision response
- A060 · Mandatory primary · Cancel confirmation sends no write
- A061 · Mandatory primary · 5xx shows error and preserves retry UI
- A062 · Mandatory primary · 403/404/409 refresh authoritative detail/list
- A063 · Mandatory primary · Success updates selected state and action availability

## T016 Exact chat navigation and errors

Source: page:99–125.

- A064 · Mandatory primary · Correct request ID is used in preflight and destination
- A065 · Mandatory primary · Unavailable response reports error and keeps current route

## T017 Transport and obsolete reads

Source: use-paginated-list.ts:154–207; page:302; request-details-drawer.tsx.

- A066 · Mandatory primary · Changing list view or closing drawer cancels eligible previous transport
- A067 · Mandatory primary · Independently delivered older result does not replace current list/detail or reopen drawer
- A068 · Mandatory primary · Leaving inbox clears UI and suppresses late replacement
- A101 · Mandatory primary · The obsolete response is confirmed delivered in the positive completion lane independently of cancellation

## T018 Real browser routing and acceptance

Source: next.config.ts rewrites; app.ts:175; page:99,127.

- A069 · Mandatory primary · Browser through Next receives exact Express list/detail payloads
- A070 · Mandatory primary · Current head accepts seeded request through actual rewrite
- A071 · Mandatory supporting · Persisted accepted row, conversation, workflow, event and audit match actor
- A072 · Mandatory primary · Foreign and ADMIN lanes do not receive target details
- A073 · Mandatory primary · Exact chat handoff uses same request ID
- A102 · Mandatory supporting · Express and Chromium status, route and correlation ID match each lane

## T019 Repeatable Read and ordered pagination

Source: service:74–147; pagination.ts:61.

- A074 · Mandatory primary · Catalog, rows and count are observed in one Repeatable Read transaction
- A075 · Mandatory supporting · Writer commits new eligible row between reader rows and count
- A076 · Mandatory primary · Held exact IDs/total stay stable, fresh shows correct IDs/total
- A077 · Mandatory primary · Independent rollback leaves original cohort and protected state
- A103 · Mandatory supporting · Reader query dispatch and completion ordinals are separately observed and linked to the same transaction ID

## T020 Guarded decisions and rollback

Source: service:236–260,349–414.

- A078 · Mandatory primary · Competing write demonstrably waits on production row lock
- A079 · Mandatory supporting · Winner commits one legal decision; loser fails declared guard
- A080 · Mandatory primary · Winner rollback lets waiting eligible operation proceed
- A081 · Mandatory supporting · No orphan conversation/workflow or double history
- A104 · Mandatory supporting · Observed PostgreSQL blocker and blocked connection identities match the two actual production decision requests

## T021 Delete recheck concurrency

Source: service:276–327; schema.prisma:789,874,1185.

- A082 · Mandatory supporting · Observed read eligibility precedes audit and guarded DELETE
- A083 · Mandatory supporting · Concurrent new business relation is preserved and does not silently lose request linkage
- A084 · Mandatory supporting · Failed deletion leaves no success audit
- A085 · Mandatory primary · Rolled-back writer allows original eligible delete
- A105 · Mandatory supporting · Native test distinguishes an explicit read-check denial from a database foreign-key rejection

## T022 Failed refresh confidentiality policy

Source: use-paginated-list.ts:176; page:143–207.

- A086 · Contract-deferred · Product decision specifies when prior list/detail survives a failed or interrupted refresh

Supplemental observations are raw timings, optional mock screenshots and nonasserted observer diagnostics. They carry no scored assertion IDs and cannot replace a mandatory result.
