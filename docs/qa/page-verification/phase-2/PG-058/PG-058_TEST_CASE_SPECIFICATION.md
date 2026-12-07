# PG-058 Test Case Specification

All rows are planned. PG-058 prefixes all local IDs. Retention asserts static coverage only.

## Independent fixture M

Create A and B current STAFF head users, ordinary STAFF, former heads as isolated variations, valid session identities and two unrelated USER clients. Insert service SAB linked to A and B, SA linked to A, SB linked only to B. Use valid service and department seed parents from the retained inbox fixture. Use explicit unique IDs and stable Date values. Every request has clientId, serviceId and title. Accepted fixture rows include matching accepting user and timestamp. No actor credentials enter evidence.

| ID  | Service | Accepted | Status               | UTC recency rank |
| --- | ------- | -------- | -------------------- | ---------------- |
| m01 | SAB     | none     | SUBMITTED            | 10               |
| m02 | SA      | none     | SUBMITTED            | 9                |
| m03 | SA      | A        | UNDER_REVIEW         | 9                |
| m04 | SB      | A        | ACTIVATED            | 8                |
| m05 | SA      | A        | CONCLUDED            | 7                |
| m06 | SA      | A        | AWAITING_CLIENT_INFO | 6                |
| m07 | SA      | A        | READY_FOR_QUOTATION  | 5                |
| m08 | SA      | none     | CLOSED               | 4                |
| m09 | SA      | none     | CANCELLED            | 3                |
| m10 | SA      | none     | SUBMITTED            | 2                |
| f01 | SAB     | B        | UNDER_REVIEW         | 12               |
| f02 | SB      | none     | SUBMITTED            | 11               |

Use `2026-11-12T00:30:00Z` for rank 10 and subtract one day per rank below 10; larger rank adds corresponding days. For M all submitted fixtures are unaccepted. Give m01 a null reference and distinct service name in a browser-only DTO fixture when testing row action. Distinct reference fixtures use unique values of 15 and 16 ASCII characters. Expected HA total 10. Counts are SUBMITTED 3, UNDER_REVIEW 1, ACTIVATED 1, CONCLUDED 1, AWAITING_CLIENT_INFO 1, READY_FOR_QUOTATION 1, CLOSED 1, CANCELLED 1. Ordered top five [m01,m02,m03,m04,m05]. HB total 3, SUBMITTED 2, UNDER_REVIEW 1, ordered [f01,f02,m01]. Foreign-invariance lane inserts f03 with service SB and f04 accepted B, new timestamps, and compares entire HA response. Explicit baseline percentages 30.0%, 10.0%, 10.0%, 50.0%. Separate 1/3 fixture yields 33.3%, 66.7% for populated segments. UTC Nov 12 and Los Angeles Nov 11 are pinned to an explicit supported English date preference. Exact display string follows pinned date-format setting and separately verifies the stated calendar day.

## Case completion cards

Each case has a separately selectable primary declaration or named retained execution. Supplemental variant lanes must capture early observations before fail-fast comparison. Use `evidence/<attempt>/<T>/<V>.json` with numeric exits and separately labeled assertions. Primary and supporting observations cannot substitute across layers.

### PG-058-T001 Portal admission

**NEW · Browser · F002 · S1, S2, S5.** STAFF with current headOf; ordinary STAFF; USER; ADMIN; SUPERADMIN; signed out. Enter overview directly after settling account bootstrap. Observer: Chromium DOM, URL, network and fixture-side counters.

- A001 (mandatory primary) — Head renders the named main.
- A002 (mandatory primary) — denied signed-in viewers redirect to their role fallback.
- A003 (mandatory primary) — denied viewers issue no overview GET.
- A004 (mandatory primary) — signed-out viewer is sent to login.
- A005 (mandatory primary) — stale cached actor is unmounted on account refresh denial.

- V001 — head. See exact applicability table.
- V002 — STAFF. See exact applicability table.
- V003 — USER. See exact applicability table.
- V004 — ADMIN. See exact applicability table.
- V005 — SUPERADMIN. See exact applicability table.
- V006 — anonymous. See exact applicability table.
- V089 — mounted account loses headOf. See exact applicability table.

### PG-058-T002 Overview authentication

**NEW · API · F003 · S3, S4.** Synthetic signed tokens and sessions on owned PGlite. GET /api/request-inbox/overview independently of web. Observer: HTTP receipt and independent fixture database handle.

- A006 (mandatory primary) — Missing or invalid token returns 401.
- A007 (mandatory primary) — expired token or session returns 401.
- A008 (mandatory primary) — revoked session or mismatched subject returns 401.
- A009 (mandatory primary) — inactive or deleted account returns 401.
- A010 (mandatory primary) — denial body contains no analytics.

- V007 — missing token. See exact applicability table.
- V008 — invalid token. See exact applicability table.
- V009 — expired JWT. See exact applicability table.
- V010 — expired session. See exact applicability table.
- V011 — revoked session. See exact applicability table.
- V012 — wrong subject. See exact applicability table.
- V013 — inactive. See exact applicability table.
- V014 — trashed. See exact applicability table.

### PG-058-T003 Live Head authorization

**NEW · API · F004 · S3, S4.** A/B heads and valid ordinary/former/USER/ADMIN/SUPERADMIN sessions; active STAFF head with no Employee. GET overview before and after independently replacing A head. Observer: HTTP receipt and independent fixture database handle.

- A011 (mandatory primary) — Non-head and other roles return 403 without department data.
- A012 (mandatory primary) — active current STAFF head without linked Employee returns 200.
- A013 (mandatory primary) — former head returns 403 after commit.
- A014 (mandatory primary) — replacement sees A only.

- V015 — ordinary STAFF. See exact applicability table.
- V016 — USER. See exact applicability table.
- V017 — ADMIN. See exact applicability table.
- V018 — SUPERADMIN. See exact applicability table.
- V019 — no Employee. See exact applicability table.
- V020 — former and successor. See exact applicability table.

### PG-058-T004 Retained department overview baseline

**RETAIN · API · F005 · S3, S4.** Original parent Design fixture. Retained nested read with list and overview. Observer: HTTP receipt and independent fixture database handle.

- A015 (mandatory primary) — Overview HTTP 200.
- A016 (mandatory primary) — department equals Design id/name.
- A017 (mandatory primary) — total 2.
- A018 (mandatory primary) — SUBMITTED 2.
- A019 (mandatory primary) — recent ID set equals original booking and contested records.

- V021 — original Design fixture. See exact applicability table.

### PG-058-T005 Scoped aggregation and ordered top five

**NEW · API · F006 · S3, S4.** Synthetic fixture M with all eight statuses and two foreign sentinels. GET overview as HA; repeat after adding foreign rows; request again with unused query params. Observer: HTTP receipt and independent fixture database handle.

- A020 (mandatory primary) — Exact top-level shape.
- A021 (mandatory primary) — total 10.
- A022 (mandatory primary) — full status map.
- A023 (mandatory primary) — exact ordered five IDs.
- A024 (mandatory primary) — independently verified foreign additions leave analytical response unchanged.
- A025 (mandatory primary) — query knobs do not alter response.

- V022 — M. See exact applicability table.
- V023 — foreign insert. See exact applicability table.
- V024 — unused view/search/page/from. See exact applicability table.
- V025 — HB complement. See exact applicability table.

### PG-058-T006 Sparse, empty and limits

**NEW · API · F007 · S3, S4.** Independent eligible cohorts of size 0,1,4,5,6 and a nullable reference. GET overview at each population size. Observer: HTTP receipt and independent fixture database handle.

- A026 (mandatory primary) — Total equals independently seeded cohort size.
- A027 (mandatory primary) — grouped object contains only present statuses.
- A028 (mandatory primary) — recent length is min(total,5).
- A029 (mandatory primary) — ordered IDs match seeded order.
- A030 (mandatory primary) — null reference survives projection.

- V026 — 0. See exact applicability table.
- V027 — 1. See exact applicability table.
- V028 — 4. See exact applicability table.
- V029 — 5. See exact applicability table.
- V030 — 6. See exact applicability table.

### PG-058-T007 Authorized response projection

**NEW · API · F008 · S3, S4.** M including nonempty private synthetic detail and client contact sentinels. Inspect JSON keys and compare sentinels independently. Observer: HTTP receipt and independent fixture database handle.

- A031 (mandatory primary) — Department keys are id/name.
- A032 (mandatory primary) — recent keys exactly match requestSelect.
- A033 (mandatory primary) — nested service and client keys match projection.
- A034 (mandatory primary) — private detail, auth, attachment and financial fields absent.

- V031 — eligible recent request. See exact applicability table.
- V032 — denied actor with same fixture. See exact applicability table.

### PG-058-T008 Scoped read immutability

**NEW · API · F009 · S3, S4.** M with related synthetic workflow/message/audit records and sessions around touch threshold. Snapshot with independent data handle before and after repeated allowed/denied GETs. Observer: HTTP receipt and independent fixture database handle.

- A035 (mandatory supporting) — Exact scoped business projections remain equal.
- A036 (mandatory primary) — fresh sessions stay unchanged.
- A037 (mandatory primary) — older admitted or authenticated non-head session may change only lastActiveAt.
- A038 (mandatory primary) — invalid session changes nothing.

- V033 — fresh. See exact applicability table.
- V034 — older head. See exact applicability table.
- V035 — older nonhead. See exact applicability table.
- V036 — invalid. See exact applicability table.

### PG-058-T009 Module and sidebar routing

**RETAIN · Browser · F010 · S1, S2, S5.** Existing STAFF head restoreSession with mocked overview and directory. Select Service Operations workspace in module-scoped navigation spec. Observer: Chromium DOM, URL, network and fixture-side counters.

- A039 (mandatory primary) — Overview URL matches.
- A040 (mandatory primary) — Request group expanded.
- A041 (mandatory primary) — overview link aria-current page.
- A042 (mandatory primary) — unrelated workload and project links absent.

- V037 — existing configured selection. See exact applicability table.

### PG-058-T010 Metrics and distribution rendering

**ADDITIVE · Browser · F011 · S1, S2, S5.** Mock exact M response plus 0, all-pending and rounding lanes. Inspect region, cards, legend, meter and pending panel. Observer: Chromium DOM, URL, network and fixture-side counters.

- A043 (mandatory primary) — Exact four metric values.
- A044 (mandatory primary) — exact legend counts and percentages.
- A045 (mandatory primary) — remainder only when positive.
- A046 (mandatory primary) — accessible meter label reflects segment counts.
- A047 (mandatory primary) — pending action visible only for positive pending on settled success.

- V038 — M. See exact applicability table.
- V039 — empty. See exact applicability table.
- V040 — all-pending. See exact applicability table.
- V041 — 1/3 versus 2/3. See exact applicability table.

### PG-058-T011 Recent rows and dates

**NEW · Browser · F012 · S1, S2, S5.** Mock M response with normal, 15-character, 16-character and null references plus midnight instant. Check rendered rows and date preference in separate mounts. Observer: Chromium DOM, URL, network and fixture-side counters.

- A048 (mandatory primary) — Rendered row order equals API order.
- A049 (mandatory primary) — service/status labels match known fixture.
- A050 (mandatory primary) — long reference becomes first 12 plus ellipsis.
- A051 (mandatory primary) — null falls back to ID.
- A052 (mandatory primary) — time datetime preserves ISO.
- A053 (mandatory primary) — date matches each independently selected timezone.
- A054 (mandatory primary) — footer exact.

- V042 — UTC. See exact applicability table.
- V043 — America/Los_Angeles. See exact applicability table.
- V044 — null. See exact applicability table.
- V045 — lengths 15/16. See exact applicability table.

### PG-058-T012 Navigation and keyboard

**NEW · Browser · F013 · S1, S2, S5.** Mock M plus list/detail for exact linked destinations. Tab by native keyboard and Enter on each control in independent reset lanes. Observer: Chromium DOM, URL, network and fixture-side counters.

- A055 (mandatory primary) — All controls visibly actionable with exact accessible names.
- A056 (mandatory primary) — each activation sends expected pathname and view/request query.
- A057 (mandatory primary) — destination selects expected view or authorized drawer.
- A058 (mandatory primary) — no unrelated detail flag.

- V046 — pending card. See exact applicability table.
- V047 — review card. See exact applicability table.
- V048 — active card. See exact applicability table.
- V049 — total card. See exact applicability table.
- V050 — header. See exact applicability table.
- V051 — pending-panel. See exact applicability table.
- V052 — footer. See exact applicability table.
- V053 — recent row. See exact applicability table.

### PG-058-T013 Responsive usability

**ADDITIVE · Browser · F014 · S1, S2, S5.** M unbroken service text plus normal fixture. Measure viewport and computed card and panel grids, table wrapper and keyboard action. Observer: Chromium DOM, URL, network and fixture-side counters.

- A059 (mandatory primary) — Card columns transition at documented viewport thresholds.
- A060 (mandatory primary) — distribution panels change at lg.
- A061 (mandatory primary) — allowable table overflow stays within table wrapper.
- A062 (mandatory primary) — recent action remains reachable by keyboard.

- V054 — 390. See exact applicability table.
- V055 — 559. See exact applicability table.
- V056 — 560. See exact applicability table.
- V057 — 561. See exact applicability table.
- V058 — 1023. See exact applicability table.
- V059 — 1024. See exact applicability table.
- V060 — 1025. See exact applicability table.
- V061 — 1049. See exact applicability table.
- V062 — 1050. See exact applicability table.
- V063 — 1051. See exact applicability table.
- V064 — 1440. See exact applicability table.

### PG-058-T014 Loading, failures and retry

**ADDITIVE · Browser · F015 · S1, S2, S5.** Controlled first GET and refreshed responses on same account. Hold initial response; release errors; retry independently. Observer: Chromium DOM, URL, network and fixture-side counters.

- A063 (mandatory primary) — Loading placeholders and aria-busy distinguished from zero.
- A064 (mandatory primary) — API error visible with Try again.
- A065 (mandatory primary) — panels unavailable after failure.
- A066 (mandatory primary) — retry settles exact new values.
- A067 (mandatory primary) — empty state contains no rows.

- V065 — initial hold. See exact applicability table.
- V066 — 503 then M. See exact applicability table.
- V067 — 403 then empty. See exact applicability table.
- V068 — refresh 503 then recovery. See exact applicability table.

### PG-058-T015 Transport abort and stale settlement

**NEW · Browser · F016 · S1, S2, S5.** M then disjoint same-account M2; independent ordinary and delayed client fulfillment lanes. Dispatch existing data-change event twice while overview stays mounted; separate navigate-away/signout lane. Observer: Chromium DOM, URL, network and fixture-side counters.

- A068 (mandatory primary) — Observe cancellation of the same in-flight request via a browser requestfailed event with abort reason or Chromium network cancellation.
- A069 (mandatory primary) — positive obsolete fetch resolution recorded in separate lane.
- A070 (mandatory primary) — obsolete values never overwrite current data.
- A071 (mandatory primary) — teardown removes overview.
- A072 (mandatory primary) — next mounted actor starts without prior names/counts.

- V069 — mounted refresh. See exact applicability table.
- V070 — reordered settlement. See exact applicability table.
- V071 — navigate away. See exact applicability table.
- V072 — signout and new account. See exact applicability table.

### PG-058-T016 Genuine rewrite and handoff

**NEW · Rewrite · F017 · S1–S6.** Real HEAD A/B, former ordinary STAFF and M on disposable PGlite. Browser loads overview via Next rewrite then exact detail handoff; denied lane independently calls Express. Observer: browser/Express correlation plus independent fixture database handle.

- A073 (mandatory primary) — Actual correlated overview receipt 200 for HA.
- A074 (mandatory primary) — M metrics and recent order visible.
- A075 (mandatory primary) — authorized detail handoff.
- A076 (mandatory primary) — B has distinct permitted population.
- A077 (mandatory primary) — denied portal has zero overview calls.
- A078 (mandatory primary) — direct Express denies 403.
- A079 (mandatory supporting) — independent scoped state equality.

- V073 — HA. See exact applicability table.
- V074 — HB. See exact applicability table.
- V075 — ordinary STAFF frontend plus backend. See exact applicability table.

### PG-058-T017 Native overview interleave

**NEW · Native · F018 · S4, S6.** Native M; separate connection inserts eligible newer SUBMITTED record X while count completed. Gate groupBy dispatch after count, observe production transaction, perform commit or rollback and release. Observer: adapter SQL events and independent PostgreSQL observer.

- A080 (mandatory primary) — Same transaction and connection for analytical statements.
- A081 (mandatory primary) — actual configured isolation captured.
- A082 (mandatory primary) — count/group/rows exact for observations defined below.
- A083 (mandatory primary) — fresh request matches committed or rolled-back state.
- A084 (mandatory supporting) — no reader side business writes.

- V076 — insert commit. See exact applicability table.
- V077 — insert rollback. See exact applicability table.
- V078 — repeat with eligible status update. See exact applicability table.

### PG-058-T018 Native headship and routing freshness

**NEW · Native · F019 · S4, S6.** Native M; replace HA with HA2 or change shared service eligibility while request paused. Observe two headship reads outside analytics transaction; independent writer commits or rolls back before analytical dispatch. Observer: adapter SQL events and independent PostgreSQL observer.

- A085 (mandatory primary) — Fresh former head denied after committed replacement.
- A086 (mandatory primary) — fresh successor has exact A population.
- A087 (mandatory primary) — after rollback original actor remains eligible.
- A088 (mandatory primary) — report admitted in-flight outcome by explicit branch.
- A089 (mandatory supporting) — full state equals intended writer delta.

- V079 — head replacement commit. See exact applicability table.
- V080 — replacement rollback. See exact applicability table.
- V081 — service unlink commit. See exact applicability table.
- V082 — accepting department reassignment commit. See exact applicability table.

### PG-058-T019 Snapshot product policy

**DEFER · Native · F020 · S4, S6.** Native held commit lane. Compare count vs grouped sums and recents. Observer: adapter SQL events and independent PostgreSQL observer.

- A090 (deferred) — Decide whether same-snapshot coherence is mandatory for all overview responses.

- V083 — held commit with mixed statement snapshots. See exact applicability table.

### PG-058-T020 Stale department label after denied refresh

**DEFER · Browser · F021 · S1, S2, S5.** Previously nonempty overview then 403 refresh. Observe header and analytics panels. Observer: Chromium DOM, URL, network and fixture-side counters.

- A091 (deferred) — Decide if the historical department label may remain visible after authority is uncertain.

- V084 — 403 after success. See exact applicability table.

### PG-058-T021 Authorized DTO minimization

**DEFER · API · F022 · S3, S4.** Eligible synthetic client with contact fields. Inspect exact current projection. Observer: HTTP receipt and independent fixture database handle.

- A092 (deferred) — Decide if currently authorized contact/details unused by overview should be removed.

- V085 — authorized current head response. See exact applicability table.

### PG-058-T022 Static route policy matrix

**RETAIN · Unit · F023 · S1.** Existing actor matrix and workspace module tests. Evaluate the registered overview route through the original tests. Observer: retained node:test assertions.

- A093 (mandatory primary) — Exact existing matrix admission per actor.
- A094 (mandatory primary) — existing current Head module entry links to the overview.

- V086 — retained matrix iterations. See exact applicability table.
- V087 — current Head workspace declaration. See exact applicability table.

### PG-058-T023 Empty overview UI

**RETAIN · Browser · F024 · S1, S2, S5.** Original mockInbox with state.requests=[]. Open overview directly. Observer: Chromium DOM, URL, network and fixture-side counters.

- A095 (mandatory primary) — No pending message visible.
- A096 (mandatory primary) — no visible-requests message visible.
- A097 (mandatory primary) — Review pending requests link count zero.

- V088 — original empty fixture. See exact applicability table.

## Variant applicability and fail-fast

T001 additional V089 uses refreshed denied account. T001 head-only visibility is checked in the accepted lane, zero request and redirects in denied lanes, account teardown in independently refreshed denied-account lane. T002 each credential lane checks its own 401 and shared shape. T003 current head positive assertions belong to the positive lane, and former/head replacement uses separate before/after requests. T005 HA oracle belongs only to HA scopes; HB uses its independently enumerated three-row oracle. T006 null projection requires a nonempty selected record. T007 only approved response shape belongs to HTTP 200; denied lane checks no related fields. T008 threshold-specific session checks use a fixed timestamp relative to observed start. T010 uses the expected count vector per fixture. T011 timezone and reference lanes inspect only their seeded row. T012 each link has its own destination predicate; only row link asserts detail drawer. T014 run success, denied empty and prior-success refresh tests separately; checked state depends on stage. T015 transport abort and positive settlement are separate and must both be observed; account cleanup uses different sessions and cannot be inferred from navigate-away. T016 direct denial belongs to ordinary STAFF; authorized detail belongs to HA and HB recent visibility uses its distinct oracle. T017 every interleave captures transaction and read tracing; branch-specific persisted delta and response derived in the runner plan. T018 fresh visibility is checked separately for head replacement, rollback, unlink and acceptance reassignment, with no expected in-flight status until the measured boundary has been reconciled. Deferred lanes characterize source and await policy decisions. A case completes only when its applicable mandatory evidence is collected; preserve failed cases and continue independent lanes.

## Comprehensive coverage

| Category       | Topic / case                                     | Assertions                               | Variant families                                                 | Source/observer                                                             |
| -------------- | ------------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Security       | T001 Portal admission                            | A001, A002, A003, A004, A005             | V001, V002, V003, V004, V005, V006, V089                         | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Integration    | T001 Portal admission                            | A001, A002, A003, A004, A005             | V001, V002, V003, V004, V005, V006, V089                         | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Negative       | T002 Overview authentication                     | A006, A007, A008, A009, A010             | V007, V008, V009, V010, V011, V012, V013, V014                   | S3, S4; HTTP receipt and independent fixture database handle                |
| Security       | T002 Overview authentication                     | A006, A007, A008, A009, A010             | V007, V008, V009, V010, V011, V012, V013, V014                   | S3, S4; HTTP receipt and independent fixture database handle                |
| Security       | T003 Live Head authorization                     | A011, A012, A013, A014                   | V015, V016, V017, V018, V019, V020                               | S3, S4; HTTP receipt and independent fixture database handle                |
| Abuse-case     | T003 Live Head authorization                     | A011, A012, A013, A014                   | V015, V016, V017, V018, V019, V020                               | S3, S4; HTTP receipt and independent fixture database handle                |
| Functional     | T004 Retained department overview baseline       | A015, A016, A017, A018, A019             | V021                                                             | S3, S4; HTTP receipt and independent fixture database handle                |
| Integration    | T004 Retained department overview baseline       | A015, A016, A017, A018, A019             | V021                                                             | S3, S4; HTTP receipt and independent fixture database handle                |
| Functional     | T005 Scoped aggregation and ordered top five     | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Security       | T005 Scoped aggregation and ordered top five     | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Data-integrity | T005 Scoped aggregation and ordered top five     | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Abuse-case     | T005 Scoped aggregation and ordered top five     | A020, A021, A022, A023, A024, A025       | V022, V023, V024, V025                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Edge-case      | T006 Sparse, empty and limits                    | A026, A027, A028, A029, A030             | V026, V027, V028, V029, V030                                     | S3, S4; HTTP receipt and independent fixture database handle                |
| Data-integrity | T006 Sparse, empty and limits                    | A026, A027, A028, A029, A030             | V026, V027, V028, V029, V030                                     | S3, S4; HTTP receipt and independent fixture database handle                |
| Security       | T007 Authorized response projection              | A031, A032, A033, A034                   | V031, V032                                                       | S3, S4; HTTP receipt and independent fixture database handle                |
| Data-integrity | T007 Authorized response projection              | A031, A032, A033, A034                   | V031, V032                                                       | S3, S4; HTTP receipt and independent fixture database handle                |
| Data-integrity | T008 Scoped read immutability                    | A035, A036, A037, A038                   | V033, V034, V035, V036                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Abuse-case     | T008 Scoped read immutability                    | A035, A036, A037, A038                   | V033, V034, V035, V036                                           | S3, S4; HTTP receipt and independent fixture database handle                |
| Functional     | T009 Module and sidebar routing                  | A039, A040, A041, A042                   | V037                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Integration    | T009 Module and sidebar routing                  | A039, A040, A041, A042                   | V037                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Functional     | T010 Metrics and distribution rendering          | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Edge-case      | T010 Metrics and distribution rendering          | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Accessibility  | T010 Metrics and distribution rendering          | A043, A044, A045, A046, A047             | V038, V039, V040, V041                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Functional     | T011 Recent rows and dates                       | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Edge-case      | T011 Recent rows and dates                       | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Accessibility  | T011 Recent rows and dates                       | A048, A049, A050, A051, A052, A053, A054 | V042, V043, V044, V045                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Accessibility  | T012 Navigation and keyboard                     | A055, A056, A057, A058                   | V046, V047, V048, V049, V050, V051, V052, V053                   | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Integration    | T012 Navigation and keyboard                     | A055, A056, A057, A058                   | V046, V047, V048, V049, V050, V051, V052, V053                   | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Accessibility  | T013 Responsive usability                        | A059, A060, A061, A062                   | V054, V055, V056, V057, V058, V059, V060, V061, V062, V063, V064 | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Edge-case      | T013 Responsive usability                        | A059, A060, A061, A062                   | V054, V055, V056, V057, V058, V059, V060, V061, V062, V063, V064 | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Recovery       | T014 Loading, failures and retry                 | A063, A064, A065, A066, A067             | V065, V066, V067, V068                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Negative       | T014 Loading, failures and retry                 | A063, A064, A065, A066, A067             | V065, V066, V067, V068                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Concurrency    | T015 Transport abort and stale settlement        | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Recovery       | T015 Transport abort and stale settlement        | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Security       | T015 Transport abort and stale settlement        | A068, A069, A070, A071, A072             | V069, V070, V071, V072                                           | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Integration    | T016 Genuine rewrite and handoff                 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | S1–S6; browser/Express correlation plus independent fixture database handle |
| Security       | T016 Genuine rewrite and handoff                 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | S1–S6; browser/Express correlation plus independent fixture database handle |
| Data-integrity | T016 Genuine rewrite and handoff                 | A073, A074, A075, A076, A077, A078, A079 | V073, V074, V075                                                 | S1–S6; browser/Express correlation plus independent fixture database handle |
| Concurrency    | T017 Native overview interleave                  | A080, A081, A082, A083, A084             | V076, V077, V078                                                 | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Data-integrity | T017 Native overview interleave                  | A080, A081, A082, A083, A084             | V076, V077, V078                                                 | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Concurrency    | T018 Native headship and routing freshness       | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Security       | T018 Native headship and routing freshness       | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Data-integrity | T018 Native headship and routing freshness       | A085, A086, A087, A088, A089             | V079, V080, V081, V082                                           | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Concurrency    | T019 Snapshot product policy                     | A090                                     | V083                                                             | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Data-integrity | T019 Snapshot product policy                     | A090                                     | V083                                                             | S4, S6; adapter SQL events and independent PostgreSQL observer              |
| Recovery       | T020 Stale department label after denied refresh | A091                                     | V084                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Security       | T020 Stale department label after denied refresh | A091                                     | V084                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Security       | T021 Authorized DTO minimization                 | A092                                     | V085                                                             | S3, S4; HTTP receipt and independent fixture database handle                |
| Security       | T022 Static route policy matrix                  | A093, A094                               | V086, V087                                                       | S1; retained node:test assertions                                           |
| Functional     | T022 Static route policy matrix                  | A093, A094                               | V086, V087                                                       | S1; retained node:test assertions                                           |
| Edge-case      | T023 Empty overview UI                           | A095, A096, A097                         | V088                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |
| Functional     | T023 Empty overview UI                           | A095, A096, A097                         | V088                                                             | S1, S2, S5; Chromium DOM, URL, network and fixture-side counters            |

Overview-owned mutations, pagination and date filtering are N/A because S2 exposes links plus retry and S3 registers a parameterless GET handler. Dialog dismissal and focus return belong to PG-057; test only the overview-triggered handoff. Financial and provider testing is N/A to the overview because S4 executes read statements and allowed auth session activity is separately scoped. All ten categories apply at least once through explicit mappings.

## Exact variant applicability

| Variant | Case | Iteration                                             | Applicable assertions        |
| ------- | ---- | ----------------------------------------------------- | ---------------------------- |
| V001    | T001 | head                                                  | A001                         |
| V002    | T001 | STAFF                                                 | A002, A003                   |
| V003    | T001 | USER                                                  | A002, A003                   |
| V004    | T001 | ADMIN                                                 | A002, A003                   |
| V005    | T001 | SUPERADMIN                                            | A002, A003                   |
| V006    | T001 | anonymous                                             | A003, A004                   |
| V007    | T002 | missing token                                         | A006, A010                   |
| V008    | T002 | invalid token                                         | A006, A010                   |
| V009    | T002 | expired JWT                                           | A007, A010                   |
| V010    | T002 | expired session                                       | A007, A010                   |
| V011    | T002 | revoked session                                       | A008, A010                   |
| V012    | T002 | wrong subject                                         | A008, A010                   |
| V013    | T002 | inactive                                              | A009, A010                   |
| V014    | T002 | trashed                                               | A009, A010                   |
| V015    | T003 | ordinary STAFF                                        | A011                         |
| V016    | T003 | USER                                                  | A011                         |
| V017    | T003 | ADMIN                                                 | A011                         |
| V018    | T003 | SUPERADMIN                                            | A011                         |
| V019    | T003 | no Employee                                           | A012                         |
| V020    | T003 | former and successor                                  | A013, A014                   |
| V021    | T004 | original Design fixture                               | A015, A016, A017, A018, A019 |
| V022    | T005 | M                                                     | A020, A021, A022, A023       |
| V023    | T005 | foreign insert                                        | A024                         |
| V024    | T005 | unused view/search/page/from                          | A025                         |
| V025    | T005 | HB complement                                         | A020, A021, A022, A023       |
| V026    | T006 | 0                                                     | A026, A027, A028, A029       |
| V027    | T006 | 1                                                     | A026, A027, A028, A029, A030 |
| V028    | T006 | 4                                                     | A026, A027, A028, A029       |
| V029    | T006 | 5                                                     | A026, A027, A028, A029       |
| V030    | T006 | 6                                                     | A026, A027, A028, A029       |
| V031    | T007 | eligible recent request                               | A031, A032, A033, A034       |
| V032    | T007 | denied actor with same fixture                        | A034                         |
| V033    | T008 | fresh                                                 | A035, A036                   |
| V034    | T008 | older head                                            | A035, A037                   |
| V035    | T008 | older nonhead                                         | A035, A037                   |
| V036    | T008 | invalid                                               | A035, A038                   |
| V037    | T009 | existing configured selection                         | A039, A040, A041, A042       |
| V038    | T010 | M                                                     | A043, A044, A045, A046, A047 |
| V039    | T010 | empty                                                 | A043, A044, A045, A046, A047 |
| V040    | T010 | all-pending                                           | A043, A044, A045, A046, A047 |
| V041    | T010 | 1/3 versus 2/3                                        | A043, A044, A045, A046, A047 |
| V042    | T011 | UTC                                                   | A048, A049, A052, A053, A054 |
| V043    | T011 | America/Los_Angeles                                   | A052, A053                   |
| V044    | T011 | null                                                  | A051                         |
| V045    | T011 | lengths 15/16                                         | A050                         |
| V046    | T012 | pending card                                          | A055, A056, A057, A058       |
| V047    | T012 | review card                                           | A055, A056, A057, A058       |
| V048    | T012 | active card                                           | A055, A056, A057, A058       |
| V049    | T012 | total card                                            | A055, A056, A057, A058       |
| V050    | T012 | header                                                | A055, A056, A057, A058       |
| V051    | T012 | pending-panel                                         | A055, A056, A057, A058       |
| V052    | T012 | footer                                                | A055, A056, A057, A058       |
| V053    | T012 | recent row                                            | A055, A056, A057, A058       |
| V054    | T013 | 390                                                   | A059, A060, A061, A062       |
| V055    | T013 | 559                                                   | A059, A060, A061, A062       |
| V056    | T013 | 560                                                   | A059, A060, A061, A062       |
| V057    | T013 | 561                                                   | A059, A060, A061, A062       |
| V058    | T013 | 1023                                                  | A059, A060, A061, A062       |
| V059    | T013 | 1024                                                  | A059, A060, A061, A062       |
| V060    | T013 | 1025                                                  | A059, A060, A061, A062       |
| V061    | T013 | 1049                                                  | A059, A060, A061, A062       |
| V062    | T013 | 1050                                                  | A059, A060, A061, A062       |
| V063    | T013 | 1051                                                  | A059, A060, A061, A062       |
| V064    | T013 | 1440                                                  | A059, A060, A061, A062       |
| V065    | T014 | initial hold                                          | A063                         |
| V066    | T014 | 503 then M                                            | A064, A065, A066             |
| V067    | T014 | 403 then empty                                        | A064, A065, A066, A067       |
| V068    | T014 | refresh 503 then recovery                             | A064, A065, A066             |
| V069    | T015 | mounted refresh                                       | A068                         |
| V070    | T015 | reordered settlement                                  | A069, A070                   |
| V071    | T015 | navigate away                                         | A068, A071                   |
| V072    | T015 | signout and new account                               | A071, A072                   |
| V073    | T016 | HA                                                    | A073, A074, A075, A079       |
| V074    | T016 | HB                                                    | A073, A076, A079             |
| V075    | T016 | ordinary STAFF frontend plus backend                  | A077, A078, A079             |
| V076    | T017 | insert commit                                         | A080, A081, A082, A083, A084 |
| V077    | T017 | insert rollback                                       | A080, A081, A082, A083, A084 |
| V078    | T017 | repeat with eligible status update                    | A080, A081, A082, A083, A084 |
| V079    | T018 | head replacement commit                               | A085, A086, A087, A088, A089 |
| V080    | T018 | replacement rollback                                  | A085, A088, A089             |
| V081    | T018 | service unlink commit                                 | A085, A088, A089             |
| V082    | T018 | accepting department reassignment commit              | A085, A088, A089             |
| V083    | T019 | held commit with mixed statement snapshots            | A090                         |
| V084    | T020 | 403 after success                                     | A091                         |
| V085    | T021 | authorized current head response                      | A092                         |
| V086    | T022 | retained matrix iterations                            | A093                         |
| V087    | T022 | current Head workspace declaration                    | A094                         |
| V088    | T023 | original empty fixture                                | A095, A096, A097             |
| V089    | T001 | Mounted head loses headOf via current-account refresh | A005, A002, A003             |

For V020 execute independently before writer commit, after former head denial and after successor admission. V022 uses base M; V023 compares entire pre/post analytical DTO after foreign additions; V024 supplies query values without changing fixture; V025 uses HB literal values. In V054–V064, evaluate each viewport and record exact page/container measurements. Use separate V065 initial hold, V066 initial 503/recovery, V067 403/recover to zero and V068 nonempty refresh failure/recovery. V073–V075 use separate credential contexts. V076–V082 preserve writer commit and rollback separately. V086 expands to five named node:test declarations, one per actual actor. Variant V089 measures zero additional overview calls after denied remount, not absence of legitimate earlier calls.

## Accounting and consistency review

23 cases = 13 new + 3 additive + 4 existing-sufficient + 3 contract-deferred. There are 20 implementable cases: 1 Unit, 7 API, 9 mocked browser, 1 genuine rewrite and 2 native. Retain 13 selection slots: six Unit, one nested API, six mocked browser (one module, one populated, two widths, one retry, one empty). The 13 new declaration/selection slots yield 26 planned primary runner slots. The three additive groups extend three existing declaration templates, with the width template registering twice. Shared nested API parent and non-PG-058 siblings are accounted for separately. Supporting evidence lanes execute inside their primary selections using independently controlled observations. No additional support-only runner slot is needed.

97 scored assertions comprise 90 mandatory primary, four mandatory supporting and three contract-deferred. There are 86 required runtime variant families and three separately deferred variants. The baseline matrix has 90 minimum concrete runtime iterations by expanding V086 to five actor selections; grouped observations within any iteration are recorded by stage. PG-058-F001 stays an unscored parent alias. The case ownership taxonomy carries 23 feature families, 52 comprehensive coverage rows, 23 edge rows and 23 hypotheses.

Production reads have no expected business mutation. Only explicitly aged authenticated sessions can change lastActiveAt. Interleaves allow exactly the independent writer's intended delta. Do not compare complete pre/post snapshots for equality including those writer changes. T017 characterizes current statement isolation without using a one-snapshot requirement from T019. T014 panels unavailable is compatible with deferring historical heading retention. Compare ordered rows exactly and ignore status object field ordering. The declared visible sample and privacy policy use only current allowed DTO keys; proposed minimization is separately deferred.

### Browser link and recent-row oracles

V046 pending card and V051 panel action both navigate to /request-inbox?view=pending and select Pending. V047 uses /request-inbox?view=under-review and selects Under Review. V048 uses /request-inbox?view=activated and selects Activated. V049 total card, V050 header and V052 footer go to /request-inbox with no view or request parameter. V053 scopes the View {service name} request link to m01's row, navigates to /request-inbox?request=m01, sees search=m01 and verifies the exact drawer renders. Only that lane inspects detail. Fixture status labels are Pending for SUBMITTED, Under Review for UNDER_REVIEW/AWAITING_CLIENT_INFO/READY_FOR_QUOTATION, Activated for ACTIVATED, Concluded for CONCLUDED and Cancelled for CLOSED/CANCELLED. Use independent row variants when later status labels are beyond the first five. No date-range input or focus restoration contract is owned by this overview.
