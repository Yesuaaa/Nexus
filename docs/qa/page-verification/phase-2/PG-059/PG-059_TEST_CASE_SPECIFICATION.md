# PG-059 Test Case Specification

All operations are planned. IDs are local to PG-059. N means new, A additive, R existing sufficient and D contract clarification required. Source keys resolve in Functional Discovery. Record assertion and variant IDs, exact expected and actual values and attempt identity at `evidence/<attempt>/<T>/<V>-<iteration>.json`.

## Independent fixture M

Create synthetic USER A, B and empty C, ordinary and formerly assigned STAFF, heads HA/HB of distinct departments, ADMIN and SUPERADMIN. Use migrated FK parents from client-requests.test.ts. A and B own distinct requests on the same public service. One accepted request in each department remains scoped by clientId. Seed increasing UTC calendar dates for A IDs r01–r12, except r11/r12 share the greatest timestamp. In ID order statuses are SUBMITTED, UNDER_REVIEW, ACTIVATED, AWAITING_CLIENT_INFO, READY_FOR_QUOTATION, CONCLUDED, CLOSED, CANCELLED, SUBMITTED, SUBMITTED, CONCLUDED, CLOSED. Summary total 12, pending 3, inProgress 4, completed 2, cancelled 3. Desc page1 [r12,r11,r10,r09,r08,r07,r06,r05,r04,r03], page2 [r02,r01]. Asc page1 [r01,r02,r03,r04,r05,r06,r07,r08,r09,r10], page2 [r11,r12]. SUBMITTED desc [r10,r09,r01], filtered total 3, unchanged summary. B owns b01 SUBMITTED/b02 CONCLUDED, summary 2/1/0/1/0. C receives zeros. B-only title marker must yield A filtered total zero. Seed own separate search-field markers, three literal percent/underscore/backslash markers with distinct lookalikes, and an own package whose current related name differs from its stored snapshot name. Keep all comparators independent of production.

Separate M from isolated cancellation/payment guard cases. Use migrated Invoice and related InvoicePayment, InvoiceCheckout, or WorkflowPayment fixture parents and fabricated references, amount PHP 1.00 and no provider traffic. Mark legacy-but-schema-valid records explicitly. Negative parameter cases use valid HTTP requests and synthetic IDs. Compare complete scoped table populations before and after. Eligible cancellation changes status/updatedAt and adds one success audit only. Session.lastActiveAt is separate. Denied or rolled-back writes preserve domain and success history; log an independently verified incident if emitted. A committed operation followed by lost acknowledgement is separately classified.

## Case completion cards

### PG-059-T001 Lifecycle labels

R · Unit · F002 · S3–S5, S7. Existing status declaration. Observer: node:test result and iteration value.

- A001 (mandatory primary) — 5 shared labels and descriptions exactly equal literal array.
- A002 (mandatory primary) — Booking and request labels equal across the 5 values.

- V001 — five literals. Applies to A001, A002.

### PG-059-T002 Filter parser boundaries

N · Unit · F003 · S3–S5, S7. Direct parseClientRequestFilters. Observer: node:test result and iteration value.

- A003 (mandatory primary) — Default page 1, blank search and status, desc.
- A004 (mandatory primary) — Plain decimal page 1 and 100000 accepted.
- A005 (mandatory primary) — 0, 100001, decimal, exponent, whitespace, array rejected.
- A006 (mandatory primary) — 100 ASCII search accepted and 101 rejected after trim.
- A007 (mandatory primary) — Status enum permits all 8 but rejects bad/array.
- A008 (mandatory primary) — Sort accepts asc/desc and rejects other/array.

- V002 — defaults. Applies to A003.
- V003 — page edges. Applies to A004.
- V004 — invalid page iterations. Applies to A005.
- V005 — search lengths. Applies to A006.
- V006 — status lanes. Applies to A007.
- V007 — sort lanes. Applies to A008.

### PG-059-T003 Portal admission

A · Browser · F004 · S1–S3, S8. Existing denial loop, additive USER/head/anonymous evidence in existing suite. Observer: Chromium DOM, network and separate fixture observation.

- A009 (mandatory primary) — STAFF ADMIN SUPERADMIN redirect /module.
- A010 (mandatory primary) — Denied roles issue zero list fetches.
- A011 (mandatory primary) — Anonymous goes /login with zero history fetch.
- A012 (mandatory primary) — USER renders Booked Requests.
- A013 (mandatory primary) — STAFF with and without current headOf remains denied.

- V008 — STAFF ADMIN SUPERADMIN. Applies to A009, A010.
- V009 — anonymous. Applies to A011.
- V010 — USER. Applies to A012.
- V011 — STAFF head and former. Applies to A009, A010, A013.

### PG-059-T004 Backend vertical admission

A · API · F005 · S4–S7. Existing client routes denial nested test + endpoint-specific isolated variants. Observer: HTTP receipt and independent database observer.

- A014 (mandatory primary) — Missing/invalid/expired/revoked session returns 401 on GET and cancel.
- A015 (mandatory primary) — Inactive/deleted valid session returns 401.
- A016 (mandatory primary) — Valid non-USER returns 403 irrespective of head/grants.
- A017 (mandatory primary) — Response contains no history or target state.
- A018 (mandatory supporting) — Denied operations preserve business tables.

- V012 — anonymous/invalid/expired JWT/expired session/revoked. Applies to A014, A017, A018.
- V013 — disabled/trashed. Applies to A015, A017, A018.
- V014 — STAFF ordinary/current/former and ADMIN/SUPERADMIN. Applies to A016, A017, A018.

### PG-059-T005 Client ownership baseline

R · API · F006 · S4–S7. Original history scopes records nested test. Observer: HTTP receipt and independent database observer.

- A019 (mandatory primary) — GET with foreign clientId supplied returns 200.
- A020 (mandatory primary) — Owner total is 1.
- A021 (mandatory primary) — Owner first ID equals submitted request.
- A022 (mandatory primary) — Own projectGoals preserved.
- A023 (mandatory primary) — clientId projection absent.
- A024 (mandatory primary) — Summary owner total and pending are 1.
- A025 (mandatory primary) — Other client total is 0.

- V015 — original USER and CLIENT_B. Applies to A019, A020, A021, A022, A023, A024, A025.

### PG-059-T006 All persisted statuses

R · API · F007 · S4–S7. Original CLIENT_B lifecycle nested loop. Observer: HTTP receipt and independent database observer.

- A026 (mandatory primary) — Each of eight GET filters returns 200.
- A027 (mandatory primary) — Matching count 2 for SUBMITTED and 1 otherwise.
- A028 (mandatory primary) — Every returned status matches requested value.
- A029 (mandatory primary) — Unfiltered summary equals 9/2/4/1/2.

- V016 — all eight status iterations. Applies to A026, A027, A028, A029.

### PG-059-T007 Filtered paging and literal search

A · API · F008 · S4–S7. Preserve historical pagination/filter nested check; use fresh M for additive lanes. Observer: HTTP receipt and independent database observer.

- A030 (mandatory primary) — Descending pages match literal ID arrays.
- A031 (mandatory primary) — Ascending same-timestamp order uses id asc.
- A032 (mandatory primary) — Filtered total and owner-wide summary remain distinct.
- A033 (mandatory primary) — Percent underscore and backslash match literal markers.
- A034 (mandatory primary) — Backend id/title/ref/snapshot package/service search works case-insensitively.
- A035 (mandatory primary) — Related package name alone and foreign-only marker give zero.
- A036 (mandatory primary) — Page 100000 yields empty rows with original totals.

- V017 — M desc page1/2. Applies to A030, A032.
- V018 — M asc equal timestamp. Applies to A031, A032.
- V019 — literal percent/underscore/backslash. Applies to A032, A033.
- V020 — five searchable fields. Applies to A032, A034.
- V021 — related package and foreign controls. Applies to A032, A035.
- V022 — page 100000. Applies to A036.

### PG-059-T008 Exact projection and empty owner

N · API · F009 · S4–S7. A with M and private related sentinels, C with zero rows. Observer: HTTP receipt and independent database observer.

- A037 (mandatory primary) — Top-level keys requests/total/page/pageSize/summary.
- A038 (mandatory primary) — Own row and nested keys match explicit projection.
- A039 (mandatory primary) — Private payment/workflow/client identities and foreign details absent.
- A040 (mandatory primary) — Client C receives exact empty list and zero summary.

- V023 — A. Applies to A037, A038, A039.
- V024 — C. Applies to A037, A040.

### PG-059-T009 Owner history read immutability

N · API · F010 · S4–S7. M plus linked workflow conversation invoice audit and fresh/aged sessions. Observer: HTTP receipt and independent database observer.

- A041 (mandatory primary) — Before/after complete protected tables equal.
- A042 (mandatory primary) — Aged valid session may change lastActiveAt only.
- A043 (mandatory primary) — Recent session stays byte equal.
- A044 (mandatory primary) — Invalid session causes no session mutation.

- V025 — aged. Applies to A041, A042.
- V026 — fresh. Applies to A041, A043.
- V027 — invalid. Applies to A041, A044.

### PG-059-T010 Eligible cancellations

A · API · F011 · S4–S7. Retain cancellation nested suite; isolated replicas per status to inspect log. Observer: HTTP receipt and independent database observer.

- A045 (mandatory primary) — Each valid owned unaccepted status returns 200 and success true.
- A046 (mandatory primary) — Target changes to CANCELLED with allowed updatedAt.
- A047 (mandatory primary) — Exactly one owner-attributed success audit records target, status and correlation.
- A048 (mandatory primary) — Second attempt returns 409 with no extra success audit.
- A049 (mandatory supporting) — All unrelated state unchanged.

- V028 — each of SUBMITTED/UNDER_REVIEW/AWAITING_CLIENT_INFO/READY_FOR_QUOTATION. Applies to A045, A046, A047, A049.
- V029 — repeat. Applies to A048, A049.

### PG-059-T011 Ineligible cancellation

N · API · F012 · S4–S7. Isolated two owners, foreign same service, owner accepted and terminal records. Observer: HTTP receipt and independent database observer.

- A050 (mandatory primary) — Foreign/missing/accepted/terminal/activated return common 409.
- A051 (mandatory primary) — Denial body carries no foreign record details.
- A052 (mandatory supporting) — Target, related rows and success audit population unchanged.

- V030 — foreign/missing/accepted/ACTIVATED/CONCLUDED/CLOSED/CANCELLED. Applies to A050, A051, A052.

### PG-059-T012 Payment and audit rollback

N · API · F013 · S4–S7. Own unaccepted SUBMITTED plus legal invoice-payment, pending invoice checkout or workflow payment; independent local audit failure. Observer: HTTP receipt and independent database observer.

- A053 (mandatory primary) — Blocking dependent guard returns 409.
- A054 (mandatory primary) — Audit fault returns 500.
- A055 (mandatory primary) — Original status remains after rollback.
- A056 (mandatory supporting) — No success audit/dangling write or payment effect.
- A057 (mandatory primary) — Synthetic no-provider unblocked control succeeds.

- V031 — paid invoice/live invoice checkout/recorded positive workflow payment/provider unavailable. Applies to A053, A055, A056.
- V032 — audit insert failure. Applies to A054, A055, A056.
- V033 — unblocked. Applies to A057.

### PG-059-T013 Conversation boundary

N · API · F014 · S4–S7. A/B own requests; accepted A linked conversation and independent foreign conversation. Observer: HTTP receipt and independent database observer.

- A058 (mandatory primary) — Own unaccepted eligible request returns exact waiting shape and canSend false.
- A059 (mandatory primary) — Own accepted resolves only permitted conversation.
- A060 (mandatory primary) — Foreign request and foreign conversation return 404.
- A061 (mandatory primary) — Foreign booking parameter never selects foreign booking and falls back to own alias or allowed result.
- A062 (mandatory primary) — Denied responses omit messages/files.

- V034 — waiting. Applies to A058.
- V035 — accepted. Applies to A059.
- V036 — foreign request/conversation. Applies to A060, A062.
- V037 — cross booking. Applies to A061, A062.

### PG-059-T014 Submission boundary and replay

A · API · F015 · S4–S7. Existing submission validations/pricing/replay and isolated new observer via linked catalog endpoint. Observer: HTTP receipt and independent database observer.

- A063 (mandatory primary) — Same-client same key and equal payload returns same receipt.
- A064 (mandatory primary) — Changed comparable payload returns 409.
- A065 (mandatory primary) — Same key different client stays independent.
- A066 (mandatory primary) — Stored brief, package/specialist and public pricing are correct.
- A067 (mandatory primary) — One submission audit per successful new record.
- A068 (mandatory primary) — Malformed validator input and ineligible service/package/specialist produce exact 400/409 without writes.

- V038 — identical replay. Applies to A063, A066, A067.
- V039 — changed payload. Applies to A064, A067.
- V040 — two clients. Applies to A065, A067.
- V041 — snapshot. Applies to A066, A067.
- V042 — invalid shape/current catalog relation. Applies to A068.

### PG-059-T015 Creation text limits

N · Unit · F016 · S3–S5, S7. Validate exact request input with synthetic v4 key and explicit null optional IDs. Observer: node:test result and iteration value.

- A069 (mandatory primary) — Whitespace trims on accepted value.
- A070 (mandatory primary) — Service ID 200 succeeds and 201 fails.
- A071 (mandatory primary) — Optional explicit null accepted and invalid/missing entries rejected.
- A072 (mandatory primary) — UUID v4 enforced.
- A073 (mandatory primary) — Goals/requirements/timeline/additional lengths enforce 2000/5000/300/5000.
- A074 (mandatory primary) — No terms state returned.

- V043 — whitespace. Applies to A069.
- V044 — service limit. Applies to A070.
- V045 — package/specialist null or omitted. Applies to A071.
- V046 — key. Applies to A072.
- V047 — text limit each. Applies to A073.
- V048 — terms extras. Applies to A074.

### PG-059-T016 History controls baseline

R · Browser · F017 · S1–S3, S8. Original test loop 390/1440. Observer: Chromium DOM, network and separate fixture observation.

- A075 (mandatory primary) — Original heading and appearance.
- A076 (mandatory primary) — Pagination and pending filter footers.
- A077 (mandatory primary) — Search results and filtered empty state.
- A078 (mandatory primary) — Original details content/pricing and close.
- A079 (mandatory primary) — Sort request asc and row visible.
- A080 (mandatory primary) — Original CTA href and no document overflow.

- V049 — 390 and 1440. Applies to A075, A076, A077, A078, A079, A080.

### PG-059-T017 Status presentation

R · Browser · F018 · S1–S3, S8. Original manager lifecycle labels declaration. Observer: Chromium DOM, network and separate fixture observation.

- A081 (mandatory primary) — Dashboard link reaches the exact Booked Requests heading.
- A082 (mandatory primary) — Exact five mapped labels are visible in the table.

- V050 — retained five-status fixture. Applies to A081, A082.

### PG-059-T018 Initial failure and first request empty

R · Browser · F019 · S1–S3, S8. Original 503 and retry example. Observer: Chromium DOM, network and separate fixture observation.

- A083 (mandatory primary) — Original error feedback and Retry.
- A084 (mandatory primary) — Retry recovers to zero/first-request empty state.

- V051 — original fail and retry. Applies to A083, A084.

### PG-059-T019 Refresh and panel state alignment

A · Browser · F020 · S1–S3, S8. Original explicit refresh no polling; add separate populated server response lanes. Observer: Chromium DOM, network and separate fixture observation.

- A085 (mandatory primary) — Original refresh updates selected row status.
- A086 (mandatory primary) — Opening details uses loaded DTO and retriggers list only.
- A087 (mandatory primary) — After successful refresh missing selected ID closes panel.
- A088 (mandatory primary) — Page shrink reissues valid last page and consistent footer.
- A089 (mandatory primary) — Focus/visibility refresh without interval polling.

- V052 — original. Applies to A085, A089.
- V053 — open. Applies to A086.
- V054 — remove on refresh. Applies to A087.
- V055 — shrink page2→1. Applies to A088.

### PG-059-T020 Deep link identity and remount

N · Browser · F021 · S1–S3, S8. M page1 own r12, page2 r01, foreign f01, repeated query params. Observer: Chromium DOM, network and separate fixture observation.

- A090 (mandatory primary) — Exact matching loaded ID opens details.
- A091 (mandatory primary) — Foreign or off-page ID does not open on page1.
- A092 (mandatory primary) — Array param ignored.
- A093 (mandatory primary) — Changing request route prop remounts and replaces panel.
- A094 (mandatory primary) — Close remains dismissed in same keyed mount.

- V056 — own page1. Applies to A090, A094.
- V057 — foreign/off-page. Applies to A091.
- V058 — repeated. Applies to A092.
- V059 — own-to-own/foreign. Applies to A093.

### PG-059-T021 Cancellation interaction and recovery

A · Browser · F022 · S1–S3, S8. Retain original 409 then 200 test; supporting keyboard and held 503 lane. Observer: Chromium DOM, network and separate fixture observation.

- A095 (mandatory primary) — Dismiss sends no POST.
- A096 (mandatory primary) — Held confirmation disables duplicate submission.
- A097 (mandatory primary) — 409/503 keeps dialog with exact error.
- A098 (mandatory primary) — Retry 200 refreshes and hides terminal action.
- A099 (mandatory primary) — Accepted/ACTIVATED still exposes frontend cancel but backend remains authoritative.

- V060 — retained V409. Applies to A097, A098.
- V061 — dismiss. Applies to A095.
- V062 — held plus 503 retry. Applies to A096, A097, A098.
- V063 — accepted/ACTIVATED affordance. Applies to A099.

### PG-059-T022 Keyboard and measured layout

N · Browser · F023 · S1–S3, S8. Long service name and exact row markers at two viewports and threshold lanes. Observer: Chromium DOM, network and separate fixture observation.

- A100 (mandatory primary) — History table region scrolls without root overflow.
- A101 (mandatory primary) — Width 760 is table minimum regardless of viewport.
- A102 (mandatory primary) — KPI columns switch at 900 CSS boundary.
- A103 (mandatory primary) — Tab reaches visible scrolled row trigger.
- A104 (mandatory primary) — Enter launches menu and Arrow/Enter views.
- A105 (mandatory primary) — Escape/Close restores the captured connected opener; a detached opener requires measured keyboard recovery.
- A106 (mandatory primary) — Dialog close does not activate cancellation.

- V064 — 390/767/768/899/900/901/1440. Applies to A100, A101, A102, A103.
- V065 — scoped menu and modal at 390/1440. Applies to A103, A104, A105, A106.

### PG-059-T023 Copy and destination actions

A · Browser · F024 · S1–S3, S8. Retain original request chat action declaration; additional copy and panel workspace lanes. Observer: Chromium DOM, network and separate fixture observation.

- A107 (mandatory primary) — Accepted row chat routes encoded exact request ID.
- A108 (mandatory primary) — Unaccepted row chat remains disabled.
- A109 (mandatory primary) — Panel Open request workspace appears for owned loaded row regardless of acceptance.
- A110 (mandatory primary) — Clipboard gets reference or ID and shows copied toast.
- A111 (mandatory primary) — Clipboard rejected displays error toast.

- V066 — original accepted/unaccepted. Applies to A107, A108.
- V067 — panel accepted/unaccepted. Applies to A109.
- V068 — normal and null reference. Applies to A110.
- V069 — clipboard reject. Applies to A111.

### PG-059-T024 Debounce and async isolation

N · Browser · F025 · S1–S3, S8. Old and new distinct search responses, actual held HTTP mock plus independent fetch delivery lane. Observer: Chromium DOM, network and separate fixture observation.

- A112 (mandatory primary) — Debounced settled query preserves literal trim and resets to page1.
- A113 (mandatory primary) — Immediate preview remains local.
- A114 (mandatory primary) — Original native fetch records matched cancelled network request.
- A115 (mandatory primary) — Positive obsolete response decoded separately.
- A116 (mandatory primary) — Obsolete response never replaces current row, summary or panel.
- A117 (mandatory primary) — Account change/remount does not retain old row or details.

- V070 — preview/search. Applies to A112, A113.
- V071 — Chromium cancellation. Applies to A114.
- V072 — obsolete delivery. Applies to A115, A116.
- V073 — account switch. Applies to A117.

### PG-059-T025 Creation confirmation handoff

R · Browser · F026 · S1–S3, S8. Original page-09 confirmation handoff declaration. Observer: Chromium DOM, network and separate fixture observation.

- A118 (mandatory primary) — Original submitted fixture is reached from confirmation.
- A119 (mandatory primary) — Expected history and own details render.

- V074 — original confirmation path. Applies to A118, A119.

### PG-059-T026 Genuine rewrite and cancellation

N · Rewrite · F027 · S4–S7. Real USER A/B M including eligible r01 and foreign row and ADMIN denial in owned PGlite. Observer: browser/Express correlation and independent disposable PGlite.

- A120 (mandatory primary) — Actual browser/Express history and cancel correlation.
- A121 (mandatory primary) — Visible client rows and summary exactly M.
- A122 (mandatory primary) — Own cancel succeeds and refresh reflects status.
- A123 (mandatory supporting) — Independent exact state/audit delta verifies one cancellation.
- A124 (mandatory primary) — Foreign direct cancellation 409 and foreign conversation 404.
- A125 (mandatory primary) — Denied ADMIN frontend and independent API 403.

- V075 — A list/cancel. Applies to A120, A121, A122, A123.
- V076 — B/foreign read and cancellation. Applies to A120, A124.
- V077 — ADMIN. Applies to A125.

### PG-059-T027 Native list snapshot

N · Native · F028 · S4–S7. A M page1 desc; committed or rolled back independent newest eligible insertion X after rows. Observer: adapter query trace and independent PostgreSQL state.

- A126 (mandatory primary) — Actual rows→count→group dispatch/completion and shared Repeatable Read identity.
- A127 (mandatory primary) — Held rows and total/summary remain M for commit and rollback.
- A128 (mandatory primary) — Fresh commit observes X and exact new totals.
- A129 (mandatory primary) — Fresh rollback equals M.
- A130 (mandatory primary) — All protected rows equal except committed X.

- V078 — commit. Applies to A126, A127, A128, A130.
- V079 — rollback. Applies to A126, A127, A129, A130.

### PG-059-T028 Native cancellation races

N · Native · F029 · S4–S7. Own unaccepted SUBMITTED; independent second client request or authorized head decision. Observer: adapter query trace and independent PostgreSQL state.

- A131 (mandatory primary) — Observe actual blocker PID and database row lock at guarded UPDATE.
- A132 (mandatory primary) — Cancel wins commit and competitor 409.
- A133 (mandatory primary) — First cancel rollback permits waiting eligible operation.
- A134 (mandatory primary) — Head acceptance wins commit and owner cancel 409.
- A135 (mandatory supporting) — Exact audit counts/actor and protected field deltas.

- V080 — cancel→cancel commit. Applies to A131, A132, A135.
- V081 — cancel→cancel audit rollback. Applies to A131, A133, A135.
- V082 — accept→cancel commit. Applies to A131, A134, A135.
- V083 — accept→cancel rollback. Applies to A131, A133, A135.

### PG-059-T029 Native same-key submission

N · Native · F030 · S4–S7. A and legal catalog fixed price; independent POST actors across connections; same owner/key for contenders. Observer: adapter query trace and independent PostgreSQL state.

- A136 (mandatory primary) — Actual unique-index wait links second insertion to first transaction.
- A137 (mandatory primary) — Commit yields one record and same receipt for matching payload.
- A138 (mandatory primary) — Rollback allows exactly one persisted winner.
- A139 (mandatory primary) — Different comparable payload after committed winner returns 409.
- A140 (mandatory supporting) — Success audit cardinality and all protected entities independently verified.

- V084 — identical commit. Applies to A136, A137, A140.
- V085 — identical rollback. Applies to A136, A138, A140.
- V086 — changed payload after wait. Applies to A136, A139, A140.

### PG-059-T030 Accepted cancellation affordance contract

D · Browser · F031 · S1–S3, S8. Accepted or ACTIVATED row with rejected cancellation. Observer: Chromium DOM, network and separate fixture observation.

- A141 (deferred) — Determine whether client should hide unavailable action or keep server-confirmed conflict.

- V087 — accepted and ACTIVATED UX policy. Applies to A141.

### PG-059-T031 Off-page confirmation deep link contract

D · Browser · F032 · S1–S3, S8. Own confirmed request ranked on later page. Observer: Chromium DOM, network and separate fixture observation.

- A142 (deferred) — Determine whether route must resolve arbitrary owned request or select loaded page only.

- V088 — off-page linked request product policy. Applies to A142.

### PG-059-T032 History stale information contract

D · Browser · F033 · S1–S3, S8. Previously admitted owner gets transient 5xx or valid 403 while mounted. Observer: Chromium DOM, network and separate fixture observation.

- A143 (deferred) — Determine retention and clearing policy for loaded details when ownership freshness is uncertain.

- V089 — 403 and 5xx policy. Applies to A143.

## Completion and fail-fast checklist

For every case match actor and fixture, select the named runner and record each applicable variant separately. Capture independent state observations before fail-fast response checks where possible. Fail or defer only the applicable predicates. Do not infer final case outcome from runner exit alone. Browser drawer details are loaded DTOs, and the conversation handoff has independent authorization. Exercise denied, rollback and fresh states separately. Verify exact ordered arrays. For native lanes verify actual synchronization then assert held, fresh and persisted predicates separately. Comparison of changed rows excludes only the operation's expected fields. Explicitly test unchanged foreign rows and unrelated dependents independently.

## Ten-category comprehensive coverage

| Category       | Case                                           | Assertions                               | Variants                           | Source and observer                                                  |
| -------------- | ---------------------------------------------- | ---------------------------------------- | ---------------------------------- | -------------------------------------------------------------------- |
| Functional     | T001 Lifecycle labels                          | A001, A002                               | V001                               | S3–S5, S7; node:test result and iteration value                      |
| Integration    | T001 Lifecycle labels                          | A001, A002                               | V001                               | S3–S5, S7; node:test result and iteration value                      |
| Negative       | T002 Filter parser boundaries                  | A003, A004, A005, A006, A007, A008       | V002, V003, V004, V005, V006, V007 | S3–S5, S7; node:test result and iteration value                      |
| Edge-case      | T002 Filter parser boundaries                  | A003, A004, A005, A006, A007, A008       | V002, V003, V004, V005, V006, V007 | S3–S5, S7; node:test result and iteration value                      |
| Security       | T003 Portal admission                          | A009, A010, A011, A012, A013             | V008, V009, V010, V011             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T003 Portal admission                          | A009, A010, A011, A012, A013             | V008, V009, V010, V011             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Security       | T004 Backend vertical admission                | A014, A015, A016, A017, A018             | V012, V013, V014                   | S4–S7; HTTP receipt and independent database observer                |
| Negative       | T004 Backend vertical admission                | A014, A015, A016, A017, A018             | V012, V013, V014                   | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T004 Backend vertical admission                | A014, A015, A016, A017, A018             | V012, V013, V014                   | S4–S7; HTTP receipt and independent database observer                |
| Security       | T005 Client ownership baseline                 | A019, A020, A021, A022, A023, A024, A025 | V015                               | S4–S7; HTTP receipt and independent database observer                |
| Functional     | T005 Client ownership baseline                 | A019, A020, A021, A022, A023, A024, A025 | V015                               | S4–S7; HTTP receipt and independent database observer                |
| Functional     | T006 All persisted statuses                    | A026, A027, A028, A029                   | V016                               | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T006 All persisted statuses                    | A026, A027, A028, A029                   | V016                               | S4–S7; HTTP receipt and independent database observer                |
| Functional     | T007 Filtered paging and literal search        | A030, A031, A032, A033, A034, A035, A036 | V017, V018, V019, V020, V021, V022 | S4–S7; HTTP receipt and independent database observer                |
| Edge-case      | T007 Filtered paging and literal search        | A030, A031, A032, A033, A034, A035, A036 | V017, V018, V019, V020, V021, V022 | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T007 Filtered paging and literal search        | A030, A031, A032, A033, A034, A035, A036 | V017, V018, V019, V020, V021, V022 | S4–S7; HTTP receipt and independent database observer                |
| Abuse-case     | T007 Filtered paging and literal search        | A030, A031, A032, A033, A034, A035, A036 | V017, V018, V019, V020, V021, V022 | S4–S7; HTTP receipt and independent database observer                |
| Security       | T008 Exact projection and empty owner          | A037, A038, A039, A040                   | V023, V024                         | S4–S7; HTTP receipt and independent database observer                |
| Edge-case      | T008 Exact projection and empty owner          | A037, A038, A039, A040                   | V023, V024                         | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T009 Owner history read immutability           | A041, A042, A043, A044                   | V025, V026, V027                   | S4–S7; HTTP receipt and independent database observer                |
| Abuse-case     | T009 Owner history read immutability           | A041, A042, A043, A044                   | V025, V026, V027                   | S4–S7; HTTP receipt and independent database observer                |
| Functional     | T010 Eligible cancellations                    | A045, A046, A047, A048, A049             | V028, V029                         | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T010 Eligible cancellations                    | A045, A046, A047, A048, A049             | V028, V029                         | S4–S7; HTTP receipt and independent database observer                |
| Abuse-case     | T010 Eligible cancellations                    | A045, A046, A047, A048, A049             | V028, V029                         | S4–S7; HTTP receipt and independent database observer                |
| Negative       | T011 Ineligible cancellation                   | A050, A051, A052                         | V030                               | S4–S7; HTTP receipt and independent database observer                |
| Security       | T011 Ineligible cancellation                   | A050, A051, A052                         | V030                               | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T011 Ineligible cancellation                   | A050, A051, A052                         | V030                               | S4–S7; HTTP receipt and independent database observer                |
| Recovery       | T012 Payment and audit rollback                | A053, A054, A055, A056, A057             | V031, V032, V033                   | S4–S7; HTTP receipt and independent database observer                |
| Concurrency    | T012 Payment and audit rollback                | A053, A054, A055, A056, A057             | V031, V032, V033                   | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T012 Payment and audit rollback                | A053, A054, A055, A056, A057             | V031, V032, V033                   | S4–S7; HTTP receipt and independent database observer                |
| Security       | T013 Conversation boundary                     | A058, A059, A060, A061, A062             | V034, V035, V036, V037             | S4–S7; HTTP receipt and independent database observer                |
| Integration    | T013 Conversation boundary                     | A058, A059, A060, A061, A062             | V034, V035, V036, V037             | S4–S7; HTTP receipt and independent database observer                |
| Integration    | T014 Submission boundary and replay            | A063, A064, A065, A066, A067, A068       | V038, V039, V040, V041, V042       | S4–S7; HTTP receipt and independent database observer                |
| Data-integrity | T014 Submission boundary and replay            | A063, A064, A065, A066, A067, A068       | V038, V039, V040, V041, V042       | S4–S7; HTTP receipt and independent database observer                |
| Negative       | T014 Submission boundary and replay            | A063, A064, A065, A066, A067, A068       | V038, V039, V040, V041, V042       | S4–S7; HTTP receipt and independent database observer                |
| Edge-case      | T015 Creation text limits                      | A069, A070, A071, A072, A073, A074       | V043, V044, V045, V046, V047, V048 | S3–S5, S7; node:test result and iteration value                      |
| Negative       | T015 Creation text limits                      | A069, A070, A071, A072, A073, A074       | V043, V044, V045, V046, V047, V048 | S3–S5, S7; node:test result and iteration value                      |
| Functional     | T016 History controls baseline                 | A075, A076, A077, A078, A079, A080       | V049                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Accessibility  | T016 History controls baseline                 | A075, A076, A077, A078, A079, A080       | V049                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Functional     | T017 Status presentation                       | A081, A082                               | V050                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Edge-case      | T017 Status presentation                       | A081, A082                               | V050                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T018 Initial failure and first request empty   | A083, A084                               | V051                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Negative       | T018 Initial failure and first request empty   | A083, A084                               | V051                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T019 Refresh and panel state alignment         | A085, A086, A087, A088, A089             | V052, V053, V054, V055             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Data-integrity | T019 Refresh and panel state alignment         | A085, A086, A087, A088, A089             | V052, V053, V054, V055             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Security       | T020 Deep link identity and remount            | A090, A091, A092, A093, A094             | V056, V057, V058, V059             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T020 Deep link identity and remount            | A090, A091, A092, A093, A094             | V056, V057, V058, V059             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T021 Cancellation interaction and recovery     | A095, A096, A097, A098, A099             | V060, V061, V062, V063             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Accessibility  | T021 Cancellation interaction and recovery     | A095, A096, A097, A098, A099             | V060, V061, V062, V063             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Negative       | T021 Cancellation interaction and recovery     | A095, A096, A097, A098, A099             | V060, V061, V062, V063             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Accessibility  | T022 Keyboard and measured layout              | A100, A101, A102, A103, A104, A105, A106 | V064, V065                         | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Edge-case      | T022 Keyboard and measured layout              | A100, A101, A102, A103, A104, A105, A106 | V064, V065                         | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Functional     | T023 Copy and destination actions              | A107, A108, A109, A110, A111             | V066, V067, V068, V069             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T023 Copy and destination actions              | A107, A108, A109, A110, A111             | V066, V067, V068, V069             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T023 Copy and destination actions              | A107, A108, A109, A110, A111             | V066, V067, V068, V069             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Concurrency    | T024 Debounce and async isolation              | A112, A113, A114, A115, A116, A117       | V070, V071, V072, V073             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T024 Debounce and async isolation              | A112, A113, A114, A115, A116, A117       | V070, V071, V072, V073             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Security       | T024 Debounce and async isolation              | A112, A113, A114, A115, A116, A117       | V070, V071, V072, V073             | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T025 Creation confirmation handoff             | A118, A119                               | V074                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Functional     | T025 Creation confirmation handoff             | A118, A119                               | V074                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T026 Genuine rewrite and cancellation          | A120, A121, A122, A123, A124, A125       | V075, V076, V077                   | S4–S7; browser/Express correlation and independent disposable PGlite |
| Security       | T026 Genuine rewrite and cancellation          | A120, A121, A122, A123, A124, A125       | V075, V076, V077                   | S4–S7; browser/Express correlation and independent disposable PGlite |
| Data-integrity | T026 Genuine rewrite and cancellation          | A120, A121, A122, A123, A124, A125       | V075, V076, V077                   | S4–S7; browser/Express correlation and independent disposable PGlite |
| Concurrency    | T027 Native list snapshot                      | A126, A127, A128, A129, A130             | V078, V079                         | S4–S7; adapter query trace and independent PostgreSQL state          |
| Data-integrity | T027 Native list snapshot                      | A126, A127, A128, A129, A130             | V078, V079                         | S4–S7; adapter query trace and independent PostgreSQL state          |
| Concurrency    | T028 Native cancellation races                 | A131, A132, A133, A134, A135             | V080, V081, V082, V083             | S4–S7; adapter query trace and independent PostgreSQL state          |
| Data-integrity | T028 Native cancellation races                 | A131, A132, A133, A134, A135             | V080, V081, V082, V083             | S4–S7; adapter query trace and independent PostgreSQL state          |
| Concurrency    | T029 Native same-key submission                | A136, A137, A138, A139, A140             | V084, V085, V086                   | S4–S7; adapter query trace and independent PostgreSQL state          |
| Data-integrity | T029 Native same-key submission                | A136, A137, A138, A139, A140             | V084, V085, V086                   | S4–S7; adapter query trace and independent PostgreSQL state          |
| Integration    | T029 Native same-key submission                | A136, A137, A138, A139, A140             | V084, V085, V086                   | S4–S7; adapter query trace and independent PostgreSQL state          |
| Negative       | T030 Accepted cancellation affordance contract | A141                                     | V087                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Accessibility  | T030 Accepted cancellation affordance contract | A141                                     | V087                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T031 Off-page confirmation deep link contract  | A142                                     | V088                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Integration    | T031 Off-page confirmation deep link contract  | A142                                     | V088                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Security       | T032 History stale information contract        | A143                                     | V089                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |
| Recovery       | T032 History stale information contract        | A143                                     | V089                               | S1–S3, S8; Chromium DOM, network and separate fixture observation    |

Direct editing, deletion, quotation, payment, attachment upload and activation are N/A to the page's controls. Relevant ownership, checkout cancellation guards and linked handoff remain covered. Page-owned controls receive accessibility checks; backend-only lanes use no browser accessibility oracle.

## Accounting

32 unique cases = 14 new + 8 additive + 7 retained-sufficient + 3 deferred. 29 implementable: 3 Unit, 11 API, 11 Browser, 1 Rewrite, 3 Native. 143 scored = 133 mandatory primary + 7 mandatory supporting + 3 deferred. 86 required variant families and 3 deferred. Each named subiteration receives independent evidence. One unscored alias PG-059-F001, 76 coverage rows, 32 edge rows and 32 hypotheses.

## Concrete planned iteration counts

An iteration can contain before/after assertions for a single controlled sequence, such as a retry or interleave. The families below expand to 206 controlled iterations. The three policy families V087–V089 remain deferred.

| Required variant | Concrete iterations |
| ---------------- | ------------------- |
| V001             | 5                   |
| V002             | 1                   |
| V003             | 2                   |
| V004             | 6                   |
| V005             | 3                   |
| V006             | 10                  |
| V007             | 4                   |
| V008             | 3                   |
| V009             | 1                   |
| V010             | 1                   |
| V011             | 2                   |
| V012             | 10                  |
| V013             | 4                   |
| V014             | 10                  |
| V015             | 2                   |
| V016             | 8                   |
| V017             | 2                   |
| V018             | 2                   |
| V019             | 3                   |
| V020             | 5                   |
| V021             | 2                   |
| V022             | 1                   |
| V023             | 1                   |
| V024             | 1                   |
| V025             | 1                   |
| V026             | 1                   |
| V027             | 1                   |
| V028             | 4                   |
| V029             | 1                   |
| V030             | 7                   |
| V031             | 4                   |
| V032             | 1                   |
| V033             | 1                   |
| V034             | 1                   |
| V035             | 1                   |
| V036             | 2                   |
| V037             | 1                   |
| V038             | 1                   |
| V039             | 1                   |
| V040             | 2                   |
| V041             | 1                   |
| V042             | 8                   |
| V043             | 1                   |
| V044             | 2                   |
| V045             | 6                   |
| V046             | 3                   |
| V047             | 8                   |
| V048             | 1                   |
| V049             | 2                   |
| V050             | 5                   |
| V051             | 1                   |
| V052             | 1                   |
| V053             | 1                   |
| V054             | 1                   |
| V055             | 1                   |
| V056             | 1                   |
| V057             | 2                   |
| V058             | 1                   |
| V059             | 2                   |
| V060             | 1                   |
| V061             | 1                   |
| V062             | 1                   |
| V063             | 2                   |
| V064             | 7                   |
| V065             | 2                   |
| V066             | 2                   |
| V067             | 2                   |
| V068             | 2                   |
| V069             | 1                   |
| V070             | 1                   |
| V071             | 1                   |
| V072             | 1                   |
| V073             | 1                   |
| V074             | 1                   |
| V075             | 1                   |
| V076             | 2                   |
| V077             | 1                   |
| V078             | 1                   |
| V079             | 1                   |
| V080             | 1                   |
| V081             | 1                   |
| V082             | 1                   |
| V083             | 1                   |
| V084             | 1                   |
| V085             | 1                   |
| V086             | 1                   |

V005 uses 100 ASCII characters, 101 ASCII characters, and 100 nonspace characters surrounded by padding. V012–V014 multiply each named credential by history and cancel operations. V017/V018 each run page 1 and page 2 with the named direction. V042 separates invalid body, bad submission key, inactive service, no active linked head, foreign package, omitted required package, inactive specialist and foreign-department specialist. V045 checks null, omitted and nonstring cases separately for each field; V046 uses valid v4, other UUID version and malformed input; V047 checks at and above each limit. V050 observes each of the five rendered status labels. V064/065 distinguish viewport geometry and control interactions. V076 checks B's own list separately from A's foreign-ID denial. For V065 capture the real active element before opener teardown. When the opener remains connected, compare exact restored focus. When it detaches, record actual destination and verify usable keyboard recovery without inventing a configured fallback.

Supplemental observations are unscored: malformed 200 handling, legacy status label text in browser beyond the retained live-five fixture, and a lost acknowledgement after independently proven commit. These do not satisfy mandatory tests.
