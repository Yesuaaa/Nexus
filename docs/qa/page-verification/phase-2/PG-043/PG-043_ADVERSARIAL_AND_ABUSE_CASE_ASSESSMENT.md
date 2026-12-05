# PG-043 adversarial and abuse-case assessment

Static assessment. Q1 covers intended-use misuse, Q2 direct authorization, Q3 confidentiality, Q4 integrity, Q5 state/recovery and Q6 role, relationship and workflow enforcement. Each hypothesis uses only its linked case’s synthetic fixture, primary layer and mapped assertions. No fresh runtime verification or confirmed defect is claimed.

| Hypothesis       | Questions      | Risk and defense oracle                                                                                                                                                                                                                                  | Case / atoms                                    | Classification     |
| ---------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------ |
| PG-043-ABUSE-001 | Q2, Q6         | Route grants. Active SUPERADMIN with both grants admitted; each absent grant denies; inactive or lower role denies                                                                                                                                       | PG-043-T001 / PG-043-B001.* (Unit)              | NOT VERIFIED       |
| PG-043-ABUSE-002 | Q1, Q4         | Closed description catalog. Each listed workflow action has readable copy; fixed event/endpoint mappings and unknown fallback retain original predicates                                                                                                 | PG-043-T002 / PG-043-B002.* (Unit)              | NOT VERIFIED       |
| PG-043-ABUSE-003 | Q3, Q5         | Closed incident taxonomy. Original fixed diagnostic code and safe-reason assertions remain independent from raw exception input                                                                                                                          | PG-043-T003 / PG-043-B003.* (Unit)              | NOT VERIFIED       |
| PG-043-ABUSE-004 | Q2, Q3, Q6     | Reader boundary. Anonymous 401; lower ADMIN/STAFF/USER 403; POST 404; demoted account loses access on next call                                                                                                                                          | PG-043-T004 / PG-043-B004.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-005 | Q2, Q3, Q4, Q6 | Catalog producer attribution. Authorized status mutation succeeds; stored actor/role, subject, exact changes and server trace match fixture                                                                                                              | PG-043-T005 / PG-043-B005.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-006 | Q1, Q4, Q6     | Request and workflow provenance. Owned submission succeeds and repeat produces one success; Head acceptance and workflow response record actual actor and safe field changes; request trace linkage matches                                              | PG-043-T006 / PG-043-B006.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-007 | Q4, Q5         | Business and writer atomicity. Thrown transaction leaves no success and business state unchanged; invalid writer payload rejected; compensation migration preserves expected history and removes abandoned guards                                        | PG-043-T007 / PG-043-B007.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-008 | Q3, Q4, Q5     | Independent enriched failure. Fixture-owned audit rejection produces 500; independent service state proves rollback; separately stored matching incident has approved code, status and attempted change; reader excludes sentinel and unrelated incident | PG-043-T008 / PG-043-B008.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-009 | Q1, Q2, Q3     | Query validation. Retain original invalid-query status checks; add exact relevant error envelope and absence of events, totals and raw detail                                                                                                            | PG-043-T009 / PG-043-B009.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-010 | Q1, Q3, Q4     | Filter and legacy-name projection. Original request filter returns exact expected count; canonical detail and recorded actor preserve old name; legacy name resolves current actor; wildcard characters are literal                                      | PG-043-T010 / PG-043-B010.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-011 | Q1, Q4         | Cutoff and purge. Old row omitted even with older from; exact-cutoff row retained by explicit purge clock; aged row removed                                                                                                                              | PG-043-T011 / PG-043-B011.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-012 | Q1, Q2         | Workspace link and responsive table. One Service Logs route link; exact heading, compact rows and safe summaries; retained desktop and mobile width; desktop-only column assertions remain conditional                                                   | PG-043-T012 / PG-043-B012.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-013 | Q1, Q3, Q5     | Details and retained search. Success details, transition and exact request href; incident displays safe reason, attempted change, diagnostic and trace copy; retained search assertions preserved                                                        | PG-043-T013 / PG-043-B013.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-014 | Q2, Q3, Q6     | Independent session and relationship checks. Inactive, archived, expired and revoked validly issued sessions each 401; valid lower roles with actual relationship each 403; no history metadata on denial                                                | PG-043-T014 / PG-043-B014.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-015 | Q1, Q4         | Scalar and exact filter partitions. Length 80 vs 81; repeated and unknown inputs rejected; page 1/100000 accepted and 100001 rejected; exact bounds inclusive; explicit future upper behavior distinguished from default now                             | PG-043-T015 / PG-043-B015.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-016 | Q1, Q4         | Row pagination and exact order. 26 rows with common trace, timestamp ties order descending by id; first page 25, second 1; high page clamps; empty page is 1; array comparison unsorted                                                                  | PG-043-T016 / PG-043-B016.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-017 | Q3, Q4         | Projection scopes and read-only state. Explicit typed response keys; supported safe changes and legacy failure defaults; full scoped protected state unchanged; only permitted stale session lastActiveAt changes                                        | PG-043-T017 / PG-043-B017.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-018 | Q1, Q3         | Four actor provenance branches. Recorded name wins after rename, legacy joins current actor, deleted legacy actor unavailable, actorless System; null-name existing actor gets bounded fallback                                                          | PG-043-T018 / PG-043-B018.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-019 | Q1, Q3, Q4     | Exact AND and search OR. Conjunctive exact request/subject/outcome scope; search stored labels, approved descriptions and exact UUID; current name only for legacy rows; trim whitespace                                                                 | PG-043-T019 / PG-043-B019.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-020 | Q3, Q4         | Safe detail validation. Write-side rejects excess, unknown event fields and malformed scalar; read-side handles approved bounded structural entries and rejects malformed or over-16 lists; characterization separates writer and reader guard           | PG-043-T020 / PG-043-B020.* (Unit)              | NOT VERIFIED       |
| PG-043-ABUSE-021 | Q2, Q4, Q6     | Producer permissions and replay. Reuse legal retained request workflow fixture with distinct authorized and denied actors; forbidden transition leaves request, receipt and success logs unchanged; replay cannot duplicate audit rows                   | PG-043-T021 / PG-043-B021.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-022 | Q3, Q5         | Incident roots and error buckets. Approved project-unrelated Service Operations 503 classifies safely; normal 4xx and unrelated-root handled 5xx do not create service incident; independent stored trace and sanitization                               | PG-043-T022 / PG-043-B022.* (API/PGlite)        | NOT VERIFIED       |
| PG-043-ABUSE-023 | Q1, Q4         | Filter and page serialization. Page two resets after each supported toolbar change; default from omitted and clock-frozen 24/168-hour values; dismiss drawer first                                                                                       | PG-043-T023 / PG-043-B023.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-024 | Q5             | Foreground and refresh recovery. Pending, 5xx, Try again and accepted footer; focus/online/visibility observed; concurrent refresh coalesces; background 5xx retains and subsequent 403 clears                                                           | PG-043-T024 / PG-043-B024.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-025 | Q4, Q5         | Transport cancellation. Observe old request started and AbortSignal rejection, then exact new rows and footer                                                                                                                                            | PG-043-T025 / PG-043-B025.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-026 | Q4, Q5         | Delivered stale completion. Test-only wrapper observes completed old response body after new acceptance; current rows, footer and drawer remain                                                                                                          | PG-043-T026 / PG-043-B026.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-027 | Q1, Q5         | Keyboard and modal feasibility. At 390,767,768,1440 independently keyboard-select all filters, tab to pagination and row, activate, Escape, verify focus and no overflow; dismiss before toolbar interaction                                             | PG-043-T027 / PG-043-B027.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-028 | Q1, Q3         | Literal rendering and link conditions. Synthetic inert marker rendered literally; corresponding DOM element absent; request link encodes ID and absent when requestId null                                                                               | PG-043-T028 / PG-043-B028.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-029 | Q3, Q5, Q6     | Navigation and signout. Navigate while pending and observe abort; separately deliver old body after unmount; destination unchanged; signout clears history                                                                                               | PG-043-T029 / PG-043-B029.* (Mock Chromium)     | NOT VERIFIED       |
| PG-043-ABUSE-030 | Q2, Q3, Q4, Q6 | Actual rewrite and catalog producer. Real ADMIN status update emits safe catalog event; Chromium SUPERADMIN reader through actual rewrite and drawer matches stored row and receipt; independent ADMIN route and Express denial                          | PG-043-T030 / PG-043-B030.* (Actual rewrite)    | NOT VERIFIED       |
| PG-043-ABUSE-031 | Q4, Q5         | Native log and actor snapshot. Observe real optional actor presearch, count, ordered rows, optional hydration in one Repeatable Read snapshot; independent writer commit and rollback; held and fresh exact ordered IDs, actor names and scoped state    | PG-043-T031 / PG-043-B031.* (Native PostgreSQL) | NOT VERIFIED       |
| PG-043-ABUSE-032 | Q1, Q6         | Request link destination contract. Decide whether encoded request URL should open exact request or land at overview; href assertion independently retained                                                                                               | PG-043-T032 / PG-043-B032.* (Mock Chromium)     | BLOCKED — CONTRACT |
| PG-043-ABUSE-033 | Q1, Q4         | Future upper time bound. Decide whether explicit future to is intentionally honored or must be clamped to asOf                                                                                                                                           | PG-043-T033 / PG-043-B033.* (API/PGlite)        | BLOCKED — CONTRACT |
| PG-043-ABUSE-034 | Q1, Q3         | Billing event scope in Service Logs. Decide whether workflow billing success records are intentionally presented in this organization-wide viewer; current projections and typed exclusions remain testable                                              | PG-043-T034 / PG-043-B034.* (API/PGlite)        | BLOCKED — CONTRACT |
| PG-043-ABUSE-035 | Q4, Q5         | Cross-request rolling pagination. Decide live offset traversal versus pinned cross-request window; intra-response snapshot independent                                                                                                                   | PG-043-T035 / PG-043-B035.* (Mock Chromium)     | BLOCKED — CONTRACT |

35 hypotheses, 31 NOT VERIFIED (12 have direct existing assertion source), 4 contract-blocked. Q1–Q6 mappings: 17, 8, 17, 20, 12, 9. Actual cancellation without positive delivery is insufficient for the stale-body hypothesis. The PG-041 mandatory gaps and PG-042 ordered-response results are historical, and PG-028 remains OPEN.

## Phase 2.2 execution addendum

| Hypothesis       | Case        | Outcome                  |
| ---------------- | ----------- | ------------------------ |
| PG-043-ABUSE-001 | PG-043-T001 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-002 | PG-043-T002 | PARTIAL                  |
| PG-043-ABUSE-003 | PG-043-T003 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-004 | PG-043-T004 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-005 | PG-043-T005 | PARTIAL                  |
| PG-043-ABUSE-006 | PG-043-T006 | PARTIAL                  |
| PG-043-ABUSE-007 | PG-043-T007 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-008 | PG-043-T008 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-009 | PG-043-T009 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-010 | PG-043-T010 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-011 | PG-043-T011 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-012 | PG-043-T012 | NOT VERIFIED             |
| PG-043-ABUSE-013 | PG-043-T013 | NOT VERIFIED             |
| PG-043-ABUSE-014 | PG-043-T014 | NOT VERIFIED             |
| PG-043-ABUSE-015 | PG-043-T015 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-016 | PG-043-T016 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-017 | PG-043-T017 | NOT VERIFIED             |
| PG-043-ABUSE-018 | PG-043-T018 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-019 | PG-043-T019 | NOT VERIFIED             |
| PG-043-ABUSE-020 | PG-043-T020 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-021 | PG-043-T021 | NOT VERIFIED             |
| PG-043-ABUSE-022 | PG-043-T022 | NOT VERIFIED             |
| PG-043-ABUSE-023 | PG-043-T023 | NOT VERIFIED             |
| PG-043-ABUSE-024 | PG-043-T024 | NOT VERIFIED             |
| PG-043-ABUSE-025 | PG-043-T025 | NOT VERIFIED             |
| PG-043-ABUSE-026 | PG-043-T026 | NOT VERIFIED             |
| PG-043-ABUSE-027 | PG-043-T027 | NOT VERIFIED             |
| PG-043-ABUSE-028 | PG-043-T028 | NOT VERIFIED             |
| PG-043-ABUSE-029 | PG-043-T029 | NOT VERIFIED             |
| PG-043-ABUSE-030 | PG-043-T030 | NOT VERIFIED             |
| PG-043-ABUSE-031 | PG-043-T031 | NOT VERIFIED             |
| PG-043-ABUSE-032 | PG-043-T032 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-033 | PG-043-T033 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-034 | PG-043-T034 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-035 | PG-043-T035 | BLOCKED — CONTRACT       |

Partial hypotheses 002, 005 and 006 retain their exact evidence gaps in the final assertion register. No browser or native hypothesis is upgraded by PGlite results.

## Phase 2.2 continuation outcomes

| Hypothesis       | Case        | Outcome                  |
| ---------------- | ----------- | ------------------------ |
| PG-043-ABUSE-001 | PG-043-T001 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-002 | PG-043-T002 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-003 | PG-043-T003 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-004 | PG-043-T004 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-005 | PG-043-T005 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-006 | PG-043-T006 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-007 | PG-043-T007 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-008 | PG-043-T008 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-009 | PG-043-T009 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-010 | PG-043-T010 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-011 | PG-043-T011 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-012 | PG-043-T012 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-013 | PG-043-T013 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-014 | PG-043-T014 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-015 | PG-043-T015 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-016 | PG-043-T016 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-017 | PG-043-T017 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-018 | PG-043-T018 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-019 | PG-043-T019 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-020 | PG-043-T020 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-021 | PG-043-T021 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-022 | PG-043-T022 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-023 | PG-043-T023 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-024 | PG-043-T024 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-025 | PG-043-T025 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-026 | PG-043-T026 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-027 | PG-043-T027 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-028 | PG-043-T028 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-029 | PG-043-T029 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-030 | PG-043-T030 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-031 | PG-043-T031 | VERIFIED IN TESTED SCOPE |
| PG-043-ABUSE-032 | PG-043-T032 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-033 | PG-043-T033 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-034 | PG-043-T034 | BLOCKED — CONTRACT       |
| PG-043-ABUSE-035 | PG-043-T035 | BLOCKED — CONTRACT       |

Final outcomes are linked to the mandatory assertion register. Earlier checkpoint classifications remain historical. No product contract was resolved.
