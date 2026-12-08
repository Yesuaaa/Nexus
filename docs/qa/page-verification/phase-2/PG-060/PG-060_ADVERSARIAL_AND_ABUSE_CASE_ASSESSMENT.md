# PG-060 Adversarial and Abuse-Case Assessment

Source anchors are relative to the repository root. Client and management page files live in `apps/web/src/features/services/pages/`. Public pages live in `apps/web/src/features/public-services/pages/`. The independently mounted APIs are in `apps/api/src/app.ts:97–110`, with business code in `apps/api/src/features/`. All runtime commands in this package are PLANNED — NOT EXECUTED.

Q1 asks whether allowed catalogue, selection or submission capabilities can be misused. Independently compare booking and guest request persistence, sender limits, replay and expected write deltas.
Q2 asks whether UI gates can be bypassed. Exercise direct middleware contract denials separately using synthetic valid accounts and ordinary requests.
Q3 asks whether an inactive, private-price, unrelated specialist or protected inquiry can influence rows, totals or outward payloads. Seed positive and negative canaries independently.
Q4 asks whether repeats, adversarial inputs or concurrent changes affect saved integrity. Verify validation, source-backed replay and actual transaction behavior in isolated lanes.
Q5 asks whether delayed responses, errors or failed writes leave stale state or false success. Observe UI, HTTP and DB separately.
Q6 asks whether service, client, package, specialist or admin privileges can be confused. Compare exact related identifiers and role/action grants.

| Question | Hypothesis and case crosswalk                         | Evidence boundary                                                             |
| -------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Q1       | H009–H015, H018, H020, H027–H029                      | Authorized actor's bounded effect and denial comparisons                      |
| Q2       | H001, H006–H008, H010, H014, H025, H027               | Portal admission and separate Express route checks                            |
| Q3       | H003–H005, H008–H009, H012, H018–H019, H027, H030     | Raw projection, exact lists/totals, independent scope and cleared stale state |
| Q4       | H002, H006, H009–H013, H015, H020, H028–H030          | Validation, replay, actual dispatch and persisted comparisons                 |
| Q5       | H011, H016, H018–H022, H026–H030                      | Retry, abort, positive obsolete delivery, rejection and rollback              |
| Q6       | H007–H010, H014–H015, H017–H018, H024–H029, H031–H033 | Exact binding, scope, permissions and deferred policy                         |

## H001 Context parser

T001 / A001, A002, A003. Unit layer. Actor and entry point: independent caller of the mapped pure helper. Controlled fixtures and misuse conditions: 1, 80, 81, empty, array, slash, percent. Expected invariant: Single ASCII identifier 1–80 survives exactly; array, empty, 81 characters, slash and percent are dropped; login and register links carry only the encoded service context. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H002 Guest validation

T002 / A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03. Unit layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: valid, missing, false, string, stale, bot, no acknowledgement. Expected invariant: Terms boolean true and version 1 required; separate acknowledgement and empty honeypot required; trimmed valid payload emits normalized email and accepted version. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H003 Pricing labels

T003 / A007.01, A007.02, A008.01, A008.02, A008.03. Unit layer. Actor and entry point: independent caller of the mapped pure helper. Controlled fixtures and misuse conditions: fixed, recurring, private, quote, missing. Expected invariant: Public fixed and recurring price show independent amount and interval; private, quote and missing amount use source fallback without revealing hidden price. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H004 Public directory exact population

T004 / A009, A010, A011, A012.01, A012.02, A127. API layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: 1, 2, 3, name, description, no match, category. Expected invariant: 13 active same-category ASCII names S01 to S13, hidden inactive S00: page one exact S01–S12; page two S13; total 13; page three empty and total 13. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H005 Public projection and detail

T005 / A013, A014, A015, A016, A017.01, A017.02, A018.01, A018.02, A109, A110. API layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: ID, slug, inactive, unknown, private, public, 31 packages, 31 benefits. Expected invariant: Active ID and slug resolve same service; inactive and unknown return 404; private price null; active packages only; package and benefit ordering by display order then ID; no raw image path or staff/inquiry records. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H006 Public input boundaries

T006 / A019.01, A019.02, A019.03, A019.04, A020.01, A020.02, A021, A022, A130. API layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: 1, 99999, 0, 100000, 120, 121, array, unknown category. Expected invariant: Page 1 and 99999 accepted, 0 and 100000 rejected; 120 raw query characters accepted, 121 rejected; invalid category rejected; read lanes leave business state unchanged. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H007 Independent client authorization

T007 / A023.01, A023.02, A024, A025, A026. API layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: USER, STAFF, ADMIN, SUPERADMIN, anonymous, expired, disabled. Expected invariant: USER list and detail admitted; anonymous and expired 401; authenticated non-USER denied; denied submission does not create any request or audit. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H008 Client eligibility and safe projection

T008 / A027, A028, A029, A030, A031, A111, A131. API layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: active with head, active without head, inactive, foreign specialist, disabled head. Expected invariant: Active service with and without eligible head returned; bookingAvailable true only with eligible head; inactive excluded; foreign specialist excluded; availability projection omits hidden prices. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H009 Signed-in binding and snapshots

T009 / A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A035, A036.01, A036.02, A036.03, A136. API layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: public package, private package, standard service, specialist, automatic assignment. Expected invariant: Use signed-in client, selected current package and eligible specialist; receipt SUBMITTED; public fixed 1250.50 persists independently with PHP and package name; internal price suppressed; only expected request and audit are added. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H010 Signed-in malformed and stale targets

T010 / A037, A038. API layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: foreign package, inactive package, foreign specialist, inactive service, no head, invalid fields. Expected invariant: Reject foreign or inactive package and invalid specialist, inactive service, headless service and invalid requirements; audit and domain remain unchanged. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H011 Signed-in replay and rollback

T011 / A039, A040, A041, A042.01, A042.02. API layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: equal, changed, other client, audit failure. Expected invariant: Same client/key and same normalized input returns same receipt; changed payload conflicts; distinct client/key remains isolated; induced audit failure rolls back request and audit. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H012 Guest Terms and persistence

T012 / A043, A044.01, A045, A046, A047.01, A047.02, A047.03, A135. API layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: valid, missing, false, stale, inactive, unknown. Expected invariant: Invalid acceptance leaves no inquiry; accepted version 1 persists and server time falls between observer bounds; exact selected service and normalized sender persist; receipt exposes only approved fields; no ServiceRequest, payment or notification. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H013 Guest replay and budgets

T013 / A048, A049, A050, A051, A052, A128. API layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: replay, changed, inside duplicate, outside duplicate, inside hour, outside hour. Expected invariant: Same key same fingerprint replays receipt; changed fingerprint on same key conflicts; within ten minutes duplicate conflicts; five qualifying records in hour reject sixth after ingress isolation; out-of-window rows excluded. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H014 Management permissions

T014 / A053, A054, A055. API layer. Actor and entry point: synthetic privileged or lower-role account exercising directory and service controller. Controlled fixtures and misuse conditions: ADMIN read-only, missing action grant, missing API permission, USER, STAFF, SUPERADMIN. Expected invariant: Separate ADMIN read/create/manage and action grants; denied action leaves service/relations/audit unchanged; USER direct admin endpoints denied despite client admission. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H015 Management persistence

T015 / A056, A057, A058, A112, A113, A114. API layer. Actor and entry point: synthetic privileged or lower-role account exercising directory and service controller. Controlled fixtures and misuse conditions: create, update, deactivate, reactivate, active delete, inactive delete and referenced delete. Expected invariant: Create, update, status and inactive deletion each persist expected fields and allowed audit delta; active delete denied and referenced service historical links protected; use task-local image storage only. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H016 Client browse and retry

T016 / A059.01, A059.02, A059.03, A059.04, A059.05, A059.06, A115. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: loading, 503, retry, page 2, filtered, empty. Expected invariant: Extend client catalog retry declaration with exact 8/1 page arrays for nine active services, category/search intersection including department names, filtered zero range, no new server fetch caused by local filters. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H017 Client package journey

T017 / A060.01, A060.02, A060.03, A061.01, A061.02. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: 390, 1280 and T024 headless booking prerequisite. Expected invariant: Preserve widths and all original assertions; check chosen service identity, recommended selection, disabled booking and requirements-to-review handoff with no POST before confirmation. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H018 Draft and handoff

T018 / A062, A063, A064, A065, A066. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: deep link, valid draft, stale package, removed service, foreign account, discard, cancel. Expected invariant: Selected eligible query opens its service; existing valid draft precedence; missing package retains requirements and asks to choose again; foreign draft key remains isolated; changing with unsaved data prompts confirmation. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H019 Obsolete detail and teardown

T019 / A067, A068, A069, A070, A071. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: old success, old error, teardown. Expected invariant: Hold first detail; deliver obsolete HTTP success after current detail; observe old response delivery independently; old package must never replace new package; account teardown checked in its own mount lane. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H020 Client receipt and cold feedback

T020 / A073, A074.01, A075, A116, A117, A118, A119, A129. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: cold error, cold success, retry, rapid click. Expected invariant: Failure inline and visible toast separately verified from cold portal; retry keeps submission key; success shows receipt, focuses heading, clears only owner draft and announces success; rapid click only one in-flight POST. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H021 Public detail and guest form

T021 / A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120. Browser layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: 390, 767, 768, 1440. Expected invariant: Retain landing guest intake selection; independently cover exact canonical slug/link and ID handoff, required Terms and acknowledgement, keyboard checkbox and focus/error; 201 receipt and 409 recovery kept distinct. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H022 Public catalog async

T022 / A079, A081.01, A081.02, A121, A122, A132. Browser layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: abort, obsolete success, obsolete error, retry, back. Expected invariant: Use public catalog request's real query/page changes; distinguish native abort if wired, deliberate successful obsolete delivery in separate lane and rejection/current list; retry and back-state restoration. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H023 Existing package layout

T023 / A082.01, A082.02. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: 390/0, 390/1, 390/2, 1280/0, 1280/1, 1280/2, 1920/0, 1920/1, 1920/2. Expected invariant: Original widths and package-count Cartesian set preserves equal-width and no-overflow predicates. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H024 Existing disabled bookings

T024 / A083.01, A083.02. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: headless service. Expected invariant: Retain the visible unavailable card and disabled booking control. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H025 Portal admission

T025 / A084, A085, A086, A087, A088. Browser layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: anonymous, USER, STAFF, ADMIN without read, ADMIN with read, SUPERADMIN, expired, disabled. Expected invariant: Anonymous redirects; USER catalog; STAFF and ADMIN without service read denied; privileged reader management; expired and disabled never expose either protected view. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H026 Management directory and controls

T026 / A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03. Browser layer. Actor and entry point: synthetic privileged or lower-role account exercising directory and service controller. Controlled fixtures and misuse conditions: 390, 767, 768, 1440. Expected invariant: Retain filters/sort test; verify measured responsive controls and focus, current result exact population; activation/deletion feedback and permission denial use independent mounts. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H027 Real service journey

T027 / A092.01, A092.02, A092.03, A092.04, A093, A094.01, A094.02, A094.03, A094.04, A123. Rewrite layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: public catalog, guest, USER, ADMIN, anonymous. Expected invariant: Anonymous catalog/detail/Terms submit and existing synthetic USER query handoff plus request submit traverse real Next/Express; ADMIN and anonymous direct client denial; independent guest/request/audit and protected-state comparisons. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H028 Guest transaction

T028 / A095.01, A095.02, A095.03, A095.04, A096, A097.01, A097.02, A098, A124. Native layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: commit, rollback, service lock. Expected invariant: Observe normalized-sender advisory lock before replay lookup, then service FOR SHARE, duplicate search, count and insert; actual same-sender wait; commit replays same receipt and rollback lets contender create; service update wait measured separately. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H029 Signed-in Repeatable Read

T029 / A099.01, A099.02, A099.03, A100, A101.01, A101.02, A102, A125, A133. Native layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: commit, rollback. Expected invariant: Observe production eligibility read and request/audit transaction; concurrent independent writer changes package public price 1250.50 to 1750.25 after first transactional read; held request keeps prior exact snapshot, fresh unique-key request sees committed value; rollback leaves original price. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H030 Public list snapshot characterization

T030 / A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A105.01, A105.02, A105.03, A126, A134. Native layer. Actor and entry point: anonymous catalog visitor using public catalog or intake. Controlled fixtures and misuse conditions: commit, rollback. Expected invariant: Observe findMany and count dispatch/completion and effective isolation; writer inserts S00 between actual statements, verify precise held rows and count for observed isolation; rollback lane preserves original, fresh exact ordered results. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: high. Residual risk: mapped invariant could fail even if sibling lanes pass.

## H031 ID/slug ambiguity

T031 / A106. Deferred layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: policy. Expected invariant: Product decision for active ID equal to a different active slug, since predicate OR plus findFirst has no explicit precedence. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: unresolved acceptance policy.

## H032 Equal client names

T032 / A107. Deferred layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: policy. Expected invariant: Product decision whether client catalog must stabilize equal-name ordering across local page cuts, since query orders on name alone. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: unresolved acceptance policy.

## H033 Booking freshness

T033 / A108. Deferred layer. Actor and entry point: synthetic USER through portal or client API, with denied roles where mapped. Controlled fixtures and misuse conditions: policy. Expected invariant: Product decision whether concurrent eligibility loss after snapshot must prevent an otherwise valid in-flight USER submission. Source defense and observer are linked via the functional discovery, specification and execution plan. Historical evidence is bounded by the existing baseline. Open evidence: all mapped runtime lanes after Phase 2.2 authorization. Priority: normal. Residual risk: unresolved acceptance policy.

## Targeted evidence resolution

H021 verifies application-managed form focus without sending invalid data. H026 verifies separately rendered permissions, keyboard action, exact dismissal focus and visible success feedback. H030 verifies actual row/count ordering, transaction identity and data integrity across a controlled independent writer. The detailed observers live in the case specification and execution plan. The ten categories, Q1–Q6 and 33 hypotheses retain their existing scope.
