# PG-060 Test Case Specification

Source anchors are relative to the repository root. Client and management page files live in `apps/web/src/features/services/pages/`. Public pages live in `apps/web/src/features/public-services/pages/`. The independently mounted APIs are in `apps/api/src/app.ts:97–110`, with business code in `apps/api/src/features/`. All runtime commands in this package are PLANNED — NOT EXECUTED.

33 unique cases, 30 implementable, 199 scored assertions (188 mandatory primary, eight mandatory supporting, three deferred), 160 runtime variants and three deferred entries. Layer totals Unit 3, API 12, Browser 11, Rewrite 1, Native 3, Deferred 3. Dispositions NEW 24, ADD 4, KEEP 2, DEFER 3.

## Scored assertions

| Case | Assertion | Kind                 | Acceptance predicate                                                                                                                |
| ---- | --------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| T001 | A001      | Mandatory primary    | Single ASCII identifier 1–80 survives exactly                                                                                       |
| T001 | A002      | Mandatory primary    | array, empty, 81 characters, slash and percent are dropped                                                                          |
| T001 | A003      | Mandatory primary    | login and register links carry only the encoded service context                                                                     |
| T002 | A004.01   | Mandatory primary    | Reject absent Terms acceptance.                                                                                                     |
| T002 | A004.02   | Mandatory primary    | Reject Boolean false Terms acceptance.                                                                                              |
| T002 | A004.03   | Mandatory primary    | Reject string Terms acceptance.                                                                                                     |
| T002 | A004.04   | Mandatory primary    | Reject noncurrent Terms version with HTTP 409.                                                                                      |
| T002 | A005.01   | Mandatory primary    | Reject missing or false nonbooking acknowledgement.                                                                                 |
| T002 | A005.02   | Mandatory primary    | Reject populated honeypot.                                                                                                          |
| T002 | A006.01   | Mandatory primary    | Trim contact and free-text fields.                                                                                                  |
| T002 | A006.02   | Mandatory primary    | Normalize the sender email.                                                                                                         |
| T002 | A006.03   | Mandatory primary    | Return accepted terms version 1.                                                                                                    |
| T003 | A007.01   | Mandatory primary    | Format public fixed PHP 1250.50 with one-time suffix.                                                                               |
| T003 | A007.02   | Mandatory primary    | Format public recurring PHP 1250.50 with / month suffix.                                                                            |
| T003 | A008.01   | Mandatory primary    | Private amount uses Custom quotation / Contact for pricing.                                                                         |
| T003 | A008.02   | Mandatory primary    | CUSTOM_QUOTE uses Custom quotation / Contact for pricing.                                                                           |
| T003 | A008.03   | Mandatory primary    | Missing amount uses Custom quotation / Contact for pricing.                                                                         |
| T004 | A009      | Mandatory primary    | 13 active same-category ASCII names S01 to S13, hidden inactive S00: page one exact S01–S12                                         |
| T004 | A010      | Mandatory primary    | page two S13                                                                                                                        |
| T004 | A011      | Mandatory primary    | total 13                                                                                                                            |
| T004 | A012.01   | Mandatory primary    | Third-page services array is empty.                                                                                                 |
| T004 | A012.02   | Mandatory primary    | Third-page total remains 13.                                                                                                        |
| T004 | A127      | Mandatory primary    | Search and category variants return exact IDs and totals from the named fixture.                                                    |
| T005 | A013      | Mandatory primary    | Active ID and slug resolve same service                                                                                             |
| T005 | A014      | Mandatory primary    | inactive and unknown return 404                                                                                                     |
| T005 | A015      | Mandatory primary    | private price null                                                                                                                  |
| T005 | A016      | Mandatory primary    | active packages only                                                                                                                |
| T005 | A017.01   | Mandatory primary    | Package order is ascending displayOrder then ID.                                                                                    |
| T005 | A017.02   | Mandatory primary    | Benefit order is ascending displayOrder then ID.                                                                                    |
| T005 | A018.01   | Mandatory primary    | Omit raw imagePath from the detail response.                                                                                        |
| T005 | A018.02   | Mandatory primary    | Omit employee and inquiry records from public detail.                                                                               |
| T005 | A109      | Mandatory primary    | Public packages cap at 30 and the 31st ordered eligible package is omitted.                                                         |
| T005 | A110      | Mandatory primary    | Public benefits cap at 30 and the 31st ordered benefit is omitted.                                                                  |
| T006 | A019.01   | Mandatory primary    | Accept page 1.                                                                                                                      |
| T006 | A019.02   | Mandatory primary    | Accept page 99999.                                                                                                                  |
| T006 | A019.03   | Mandatory primary    | Reject page 0 with HTTP 400.                                                                                                        |
| T006 | A019.04   | Mandatory primary    | Reject page 100000 with HTTP 400.                                                                                                   |
| T006 | A020.01   | Mandatory primary    | Accept a 120-character raw query.                                                                                                   |
| T006 | A020.02   | Mandatory primary    | Reject a 121-character raw query with HTTP 400.                                                                                     |
| T006 | A021      | Mandatory primary    | invalid category rejected                                                                                                           |
| T006 | A022      | Mandatory primary    | read lanes leave business state unchanged                                                                                           |
| T006 | A130      | Mandatory primary    | Repeated non-scalar q returns 400.                                                                                                  |
| T007 | A023.01   | Mandatory primary    | USER list succeeds.                                                                                                                 |
| T007 | A023.02   | Mandatory primary    | USER detail succeeds.                                                                                                               |
| T007 | A024      | Mandatory primary    | anonymous and expired 401                                                                                                           |
| T007 | A025      | Mandatory primary    | authenticated non-USER denied                                                                                                       |
| T007 | A026      | Mandatory primary    | denied submission does not create any request or audit                                                                              |
| T008 | A027      | Mandatory primary    | Active service with and without eligible head returned                                                                              |
| T008 | A028      | Mandatory primary    | bookingAvailable true only with eligible head                                                                                       |
| T008 | A029      | Mandatory primary    | inactive excluded                                                                                                                   |
| T008 | A030      | Mandatory primary    | foreign specialist excluded                                                                                                         |
| T008 | A031      | Mandatory primary    | availability projection omits hidden prices                                                                                         |
| T008 | A111      | Mandatory primary    | Disabled linked head cannot confer booking availability.                                                                            |
| T008 | A131      | Mandatory primary    | Eligible head-backed active service returns bookingAvailable true.                                                                  |
| T009 | A032.01   | Mandatory primary    | Persist the authenticated USER as client.                                                                                           |
| T009 | A032.02   | Mandatory primary    | Persist the exact selected eligible package or null for standard service.                                                           |
| T009 | A032.03   | Mandatory primary    | Persist the eligible preferred specialist or null for automatic assignment.                                                         |
| T009 | A033      | Mandatory primary    | receipt SUBMITTED                                                                                                                   |
| T009 | A034.01   | Mandatory primary    | Persist quoted price 1250.50.                                                                                                       |
| T009 | A034.02   | Mandatory primary    | Persist currency PHP.                                                                                                               |
| T009 | A034.03   | Mandatory primary    | Persist the selected package name.                                                                                                  |
| T009 | A035      | Mandatory primary    | internal price suppressed                                                                                                           |
| T009 | A036.01   | Mandatory primary    | Add exactly one matching request.                                                                                                   |
| T009 | A036.02   | Mandatory primary    | Add exactly one success audit.                                                                                                      |
| T009 | A036.03   | Mandatory primary    | Keep the complete scoped non-delta populations unchanged.                                                                           |
| T009 | A136      | Mandatory supporting | Success audit links the authenticated actor and exact request subject.                                                              |
| T010 | A037      | Mandatory primary    | Reject foreign or inactive package and invalid specialist, inactive service, headless service and invalid requirements              |
| T010 | A038      | Mandatory primary    | audit and domain remain unchanged                                                                                                   |
| T011 | A039      | Mandatory primary    | Same client/key and same normalized input returns same receipt                                                                      |
| T011 | A040      | Mandatory primary    | changed payload conflicts                                                                                                           |
| T011 | A041      | Mandatory primary    | distinct client/key remains isolated                                                                                                |
| T011 | A042.01   | Mandatory primary    | Roll back the new request after induced audit failure.                                                                              |
| T011 | A042.02   | Mandatory primary    | Leave zero new audit entries after induced audit failure.                                                                           |
| T012 | A043      | Mandatory primary    | Invalid acceptance leaves no inquiry                                                                                                |
| T012 | A044.01   | Mandatory primary    | Persist Terms version 1.                                                                                                            |
| T012 | A045      | Mandatory primary    | exact selected service and normalized sender persist                                                                                |
| T012 | A046      | Mandatory primary    | receipt exposes only approved fields                                                                                                |
| T012 | A047.01   | Mandatory primary    | Leave the ServiceRequest population unchanged.                                                                                      |
| T012 | A047.02   | Mandatory primary    | Leave payment rows unchanged.                                                                                                       |
| T012 | A047.03   | Mandatory primary    | Observe no notification attempt through the isolated sink.                                                                          |
| T012 | A135      | Mandatory supporting | Stored Terms acceptance server time lies within the observer time bounds.                                                           |
| T013 | A048      | Mandatory primary    | Same key same fingerprint replays receipt                                                                                           |
| T013 | A049      | Mandatory primary    | changed fingerprint on same key conflicts                                                                                           |
| T013 | A050      | Mandatory primary    | within ten minutes duplicate conflicts                                                                                              |
| T013 | A051      | Mandatory primary    | five qualifying records in hour reject sixth after ingress isolation                                                                |
| T013 | A052      | Mandatory primary    | out-of-window rows excluded                                                                                                         |
| T013 | A128      | Mandatory primary    | Older-than-ten-minute duplicate is eligible for insertion when under hourly budget.                                                 |
| T014 | A053      | Mandatory primary    | Separate ADMIN read/create/manage and action grants                                                                                 |
| T014 | A054      | Mandatory primary    | denied action leaves service/relations/audit unchanged                                                                              |
| T014 | A055      | Mandatory primary    | USER direct admin endpoints denied despite client admission                                                                         |
| T015 | A056      | Mandatory primary    | Create, update, status and inactive deletion each persist expected fields and allowed audit delta                                   |
| T015 | A057      | Mandatory primary    | active delete denied and referenced service historical links protected                                                              |
| T015 | A058      | Mandatory primary    | use task-local image storage only                                                                                                   |
| T015 | A112      | Mandatory primary    | Attempting to delete active service returns a domain rejection and modifies no service, relation or history.                        |
| T015 | A113      | Mandatory primary    | Deleting unreferenced inactive service removes only the selected row and expected owned relation rows; preserve audit attribution.  |
| T015 | A114      | Mandatory primary    | Referenced inactive service remains after deletion refusal; preserve all historical links.                                          |
| T016 | A059.01   | Mandatory primary    | Loading treatment is visible while the list is pending.                                                                             |
| T016 | A059.02   | Mandatory primary    | A 503 produces recoverable catalog error.                                                                                           |
| T016 | A059.03   | Mandatory primary    | Retry replaces the error with the expected first-page list.                                                                         |
| T016 | A059.04   | Mandatory primary    | Page two contains only the ninth fixture item.                                                                                      |
| T016 | A059.05   | Mandatory primary    | Local department-name search intersects selected category.                                                                          |
| T016 | A059.06   | Mandatory primary    | An empty filtered result shows the empty state and zero range.                                                                      |
| T016 | A115      | Mandatory primary    | Local search and filter changes trigger no additional catalog fetch.                                                                |
| T017 | A060.01   | Mandatory primary    | Preserve every original 390px and 1280px journey predicate.                                                                         |
| T017 | A060.02   | Mandatory primary    | Keep selected service identity through detail and package step.                                                                     |
| T017 | A060.03   | Mandatory primary    | Select the recommended package when applying a newly selected service.                                                              |
| T017 | A061.01   | Mandatory primary    | Review follows valid requirements.                                                                                                  |
| T017 | A061.02   | Mandatory primary    | No submit occurs before confirmation.                                                                                               |
| T018 | A062      | Mandatory primary    | Selected eligible query opens its service                                                                                           |
| T018 | A063      | Mandatory primary    | existing valid draft precedence                                                                                                     |
| T018 | A064      | Mandatory primary    | missing package retains requirements and asks to choose again                                                                       |
| T018 | A065      | Mandatory primary    | foreign draft key remains isolated                                                                                                  |
| T018 | A066      | Mandatory primary    | changing with unsaved data prompts confirmation                                                                                     |
| T019 | A067      | Mandatory primary    | Hold first detail                                                                                                                   |
| T019 | A068      | Mandatory primary    | deliver obsolete HTTP success after current detail                                                                                  |
| T019 | A069      | Mandatory primary    | observe old response delivery independently                                                                                         |
| T019 | A070      | Mandatory primary    | old package must never replace new package                                                                                          |
| T019 | A071      | Mandatory primary    | account teardown checked in its own mount lane                                                                                      |
| T020 | A073      | Mandatory primary    | retry keeps submission key                                                                                                          |
| T020 | A074.01   | Mandatory primary    | Successful response populates the receipt.                                                                                          |
| T020 | A075      | Mandatory primary    | rapid click only one in-flight POST                                                                                                 |
| T020 | A116      | Mandatory primary    | The visible cold failure toast uses the title Request not submitted.                                                                |
| T020 | A117      | Mandatory primary    | The visible cold success toast uses the title Service request submitted for review.                                                 |
| T020 | A118      | Mandatory primary    | The successful receipt heading owns focus.                                                                                          |
| T020 | A119      | Mandatory primary    | Only the submitting account's draft is cleared after success.                                                                       |
| T020 | A129      | Mandatory primary    | Exact failure message is present inline when the rejected request settles.                                                          |
| T021 | A076      | Mandatory primary    | Retain landing guest intake selection                                                                                               |
| T021 | A077.01   | Mandatory primary    | Canonical detail link points to the selected slug.                                                                                  |
| T021 | A077.02   | Mandatory primary    | Guest POST binds the selected service ID.                                                                                           |
| T021 | A077.03   | Mandatory primary    | Unchecked Terms prevents submission.                                                                                                |
| T021 | A077.04   | Mandatory primary    | Unchecked acknowledgement prevents submission.                                                                                      |
| T021 | A077.05   | Mandatory primary    | Invalid form directs focus to the first invalid field.                                                                              |
| T021 | A078.01   | Mandatory primary    | HTTP 201 renders its receipt.                                                                                                       |
| T021 | A078.02   | Mandatory primary    | HTTP 409 keeps the form recoverable.                                                                                                |
| T021 | A120      | Mandatory primary    | Keyboard toggles Terms and independent nonbooking acknowledgement via their labeled controls.                                       |
| T022 | A079      | Mandatory primary    | Use public catalog request's real query/page changes                                                                                |
| T022 | A081.01   | Mandatory primary    | Retry recovers the public catalog.                                                                                                  |
| T022 | A081.02   | Mandatory primary    | Back navigation restores search and page.                                                                                           |
| T022 | A121      | Mandatory primary    | The browser records transport cancellation of the obsolete public-list request.                                                     |
| T022 | A122      | Mandatory primary    | An independently delivered obsolete successful response cannot replace current public results.                                      |
| T022 | A132      | Mandatory primary    | Positive obsolete success delivery is independently observed.                                                                       |
| T023 | A082.01   | Mandatory primary    | Keep every original guarded minimum width expression.                                                                               |
| T023 | A082.02   | Mandatory primary    | Keep the original guarded overflow or grid layout expression where present.                                                         |
| T024 | A083.01   | Mandatory primary    | Unavailable service remains visible.                                                                                                |
| T024 | A083.02   | Mandatory primary    | Booking control is disabled.                                                                                                        |
| T025 | A084      | Mandatory primary    | Anonymous redirects                                                                                                                 |
| T025 | A085      | Mandatory primary    | USER catalog                                                                                                                        |
| T025 | A086      | Mandatory primary    | STAFF and ADMIN without service read denied                                                                                         |
| T025 | A087      | Mandatory primary    | privileged reader management                                                                                                        |
| T025 | A088      | Mandatory primary    | expired and disabled never expose either protected view                                                                             |
| T026 | A089      | Mandatory primary    | Retain filters/sort test                                                                                                            |
| T026 | A090.01   | Mandatory primary    | Measure the relevant controls and container geometry.                                                                               |
| T026 | A090.02   | Mandatory primary    | Observe keyboard focus on reachable controls.                                                                                       |
| T026 | A090.03   | Mandatory primary    | Compare exact filtered result population.                                                                                           |
| T026 | A091.01   | Mandatory primary    | Activation feedback is visible after success.                                                                                       |
| T026 | A091.02   | Mandatory primary    | Deletion feedback is visible after success.                                                                                         |
| T026 | A091.03   | Mandatory primary    | Read-only permission prevents acting through hidden controls.                                                                       |
| T027 | A092.01   | Mandatory primary    | Anonymous catalog uses actual same-origin rewrite.                                                                                  |
| T027 | A092.02   | Mandatory primary    | Guest Terms submission uses actual same-origin rewrite.                                                                             |
| T027 | A092.03   | Mandatory primary    | Existing USER selection survives actual auth handoff.                                                                               |
| T027 | A092.04   | Mandatory primary    | USER request submission uses actual same-origin rewrite.                                                                            |
| T027 | A093      | Mandatory primary    | ADMIN and anonymous direct client denial                                                                                            |
| T027 | A094.01   | Mandatory primary    | Independently persist the selected guest inquiry.                                                                                   |
| T027 | A094.02   | Mandatory primary    | Independently persist the selected USER request.                                                                                    |
| T027 | A094.03   | Mandatory primary    | Independently persist the attributed USER audit.                                                                                    |
| T027 | A094.04   | Mandatory primary    | Non-delta protected populations match entry state.                                                                                  |
| T027 | A123      | Mandatory supporting | Durable browser and actual Express receipts agree on attempt ID, method and path for every admitted and denied lane.                |
| T028 | A095.01   | Mandatory primary    | Sender advisory lock completes before key lookup.                                                                                   |
| T028 | A095.02   | Mandatory primary    | Active service FOR SHARE completes before fingerprint lookup.                                                                       |
| T028 | A095.03   | Mandatory primary    | Fingerprint lookup completes before hourly count.                                                                                   |
| T028 | A095.04   | Mandatory primary    | Hourly count completes before insert.                                                                                               |
| T028 | A096      | Mandatory primary    | actual same-sender wait                                                                                                             |
| T028 | A097.01   | Mandatory primary    | Writer commit returns existing receipt to contender.                                                                                |
| T028 | A097.02   | Mandatory primary    | Writer rollback permits the contender to create exactly one new inquiry.                                                            |
| T028 | A098      | Mandatory primary    | service update wait measured separately                                                                                             |
| T028 | A124      | Mandatory supporting | The observer records guest production transaction and connection identity across the advisory lock and inquiry insert.              |
| T029 | A099.01   | Mandatory primary    | Observe actual eligibility read.                                                                                                    |
| T029 | A099.02   | Mandatory primary    | Observe real request INSERT and audit INSERT.                                                                                       |
| T029 | A099.03   | Mandatory primary    | Confirm observed queries share the held request transaction identity.                                                               |
| T029 | A100      | Mandatory primary    | concurrent independent writer changes package public price 1250.50 to 1750.25 after first transactional read                        |
| T029 | A101.01   | Mandatory primary    | Held receipt identifies the persisted request with the previous snapshot price.                                                     |
| T029 | A101.02   | Mandatory primary    | Fresh unique-key receipt identifies the persisted request with the committed price.                                                 |
| T029 | A102      | Mandatory primary    | rollback leaves original price                                                                                                      |
| T029 | A125      | Mandatory supporting | Actual isolation is Repeatable Read on the request transaction.                                                                     |
| T029 | A133      | Mandatory supporting | Production query dispatch ordinals are separate from completion ordinals.                                                           |
| T030 | A103.01   | Mandatory primary    | Observe actual row and count dispatch ordinals.                                                                                     |
| T030 | A103.02   | Mandatory primary    | Observe actual row and count completion ordinals.                                                                                   |
| T030 | A103.03   | Mandatory primary    | Read effective isolation from the application transaction.                                                                          |
| T030 | A104.01   | Mandatory primary    | Independently observe S00 commit between row completion and count dispatch.                                                         |
| T030 | A104.02   | Mandatory primary    | Held ordered array equals original rows.                                                                                            |
| T030 | A104.03   | Mandatory primary    | Held count matches the observed isolation's expected snapshot.                                                                      |
| T030 | A105.01   | Mandatory primary    | Observe S00 rollback.                                                                                                               |
| T030 | A105.02   | Mandatory primary    | Fresh ordered result remains original.                                                                                              |
| T030 | A105.03   | Mandatory primary    | Fresh total remains 13.                                                                                                             |
| T030 | A126      | Mandatory supporting | The independent persisted list fixture agrees with the writer's commit or rollback and scoped unrelated records are unchanged.      |
| T030 | A134      | Mandatory supporting | Production row and count statements share one transaction identity.                                                                 |
| T031 | A106      | Contract-deferred    | Product decision for active ID equal to a different active slug, since predicate OR plus findFirst has no explicit precedence       |
| T032 | A107      | Contract-deferred    | Product decision whether client catalog must stabilize equal-name ordering across local page cuts, since query orders on name alone |
| T033 | A108      | Contract-deferred    | Product decision whether concurrent eligibility loss after snapshot must prevent an otherwise valid in-flight USER submission       |

## Case-completion checklists and variant applicability

Case aliases F001–F033 are unscored. Variant status must be reported independently so a failed required iteration remains visible even when its general predicate succeeds. A shared assertion can apply to multiple variant iterations without adding declarations. V098's headless evidence is reused from T024.

### T001 Context parser

Unit. NEW TEST REQUIRED. Runner selection: T001 Context parser in the Unit command target.

Call the named pure parser, validator or formatter without importing a test module at discovery. Record literal expected return or error.

- [ ] V001 1. A001, A003.
- [ ] V002 80. A001, A003.
- [ ] V003 81. A002.
- [ ] V004 empty. A002.
- [ ] V005 array. A002.
- [ ] V006 slash. A002.
- [ ] V007 percent. A002.

- [ ] Archive each lane under `PG-060/<attempt>/T001/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T002 Guest validation

Unit. NEW TEST REQUIRED. Runner selection: T002 Guest validation in the Unit command target.

Call the named pure parser, validator or formatter without importing a test module at discovery. Record literal expected return or error.

- [ ] V008 valid. A004.01, A004.02, A004.03, A004.04, A005.01, A005.02, A006.01, A006.02, A006.03.
- [ ] V009 missing. A004.01.
- [ ] V010 false. A004.02.
- [ ] V011 string. A004.03.
- [ ] V012 stale. A004.04.
- [ ] V013 bot. A005.02.
- [ ] V014 no acknowledgement. A005.01.

- [ ] Archive each lane under `PG-060/<attempt>/T002/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T003 Pricing labels

Unit. NEW TEST REQUIRED. Runner selection: T003 Pricing labels in the Unit command target.

Call the named pure parser, validator or formatter without importing a test module at discovery. Record literal expected return or error.

- [ ] V015 fixed. A007.01.
- [ ] V016 recurring. A007.02.
- [ ] V017 private. A008.01.
- [ ] V018 quote. A008.02.
- [ ] V019 missing. A008.03.

- [ ] Archive each lane under `PG-060/<attempt>/T003/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T004 Public directory exact population

API. NEW TEST REQUIRED. Runner selection: T004 Public directory exact population in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V020 1. A009, A011.
- [ ] V021 2. A010, A011.
- [ ] V022 3. A012.01, A012.02.
- [ ] V023 name. A127. Searching for exact token Atlas matches only S03 by name.
- [ ] V024 description. A127. Searching for exact token indigo matches only S05 by description.
- [ ] V025 no match. A127. A token absent from name and description returns an empty first page with total zero.
- [ ] V026 category. A127. Selecting a different supported category returns only its independently seeded service D01.

- [ ] Archive each lane under `PG-060/<attempt>/T004/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T005 Public projection and detail

API. NEW TEST REQUIRED. Runner selection: T005 Public projection and detail in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V027 ID. A013, A018.01, A018.02.
- [ ] V028 slug. A013, A018.01, A018.02.
- [ ] V029 inactive. A014.
- [ ] V030 unknown. A014.
- [ ] V031 private. A015.
- [ ] V032 public. A015.
- [ ] V033 31 packages. A016, A017.01, A109.
- [ ] V034 31 benefits. A017.02, A110.

- [ ] Archive each lane under `PG-060/<attempt>/T005/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T006 Public input boundaries

API. NEW TEST REQUIRED. Runner selection: T006 Public input boundaries in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V035 1. A019.01, A022.
- [ ] V036 99999. A019.02, A022.
- [ ] V037 0. A019.03, A022.
- [ ] V038 100000. A019.04, A022.
- [ ] V039 120. A020.01, A022.
- [ ] V040 121. A020.02, A022.
- [ ] V041 array. A022, A130.
- [ ] V042 unknown category. A021, A022.

- [ ] Archive each lane under `PG-060/<attempt>/T006/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T007 Independent client authorization

API. NEW TEST REQUIRED. Runner selection: T007 Independent client authorization in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V043 USER. A023.01, A023.02.
- [ ] V044 STAFF. A025, A026.
- [ ] V045 ADMIN. A025, A026.
- [ ] V046 SUPERADMIN. A025, A026.
- [ ] V047 anonymous. A024, A026.
- [ ] V048 expired. A024, A026.
- [ ] V049 disabled. A024, A026.

- [ ] Archive each lane under `PG-060/<attempt>/T007/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T008 Client eligibility and safe projection

API. NEW TEST REQUIRED. Runner selection: T008 Client eligibility and safe projection in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V050 active with head. A027, A028, A031, A131.
- [ ] V051 active without head. A027, A028.
- [ ] V052 inactive. A029.
- [ ] V053 foreign specialist. A030.
- [ ] V054 disabled head. A028, A111.

- [ ] Archive each lane under `PG-060/<attempt>/T008/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T009 Signed-in binding and snapshots

API. NEW TEST REQUIRED. Runner selection: T009 Signed-in binding and snapshots in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V055 public package. A032.01, A032.02, A032.03, A033, A034.01, A034.02, A034.03, A036.01, A036.02, A036.03, A136.
- [ ] V056 private package. A032.01, A032.02, A032.03, A033, A035, A036.01, A036.02, A036.03, A136.
- [ ] V057 standard service. A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136.
- [ ] V058 specialist. A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136.
- [ ] V059 automatic assignment. A032.01, A032.02, A032.03, A033, A036.01, A036.02, A036.03, A136.

- [ ] Archive each lane under `PG-060/<attempt>/T009/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T010 Signed-in malformed and stale targets

API. NEW TEST REQUIRED. Runner selection: T010 Signed-in malformed and stale targets in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V060 foreign package. A037, A038.
- [ ] V061 inactive package. A037, A038.
- [ ] V062 foreign specialist. A037, A038.
- [ ] V063 inactive service. A037, A038.
- [ ] V064 no head. A037, A038.
- [ ] V065 invalid fields. A037, A038.

- [ ] Archive each lane under `PG-060/<attempt>/T010/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T011 Signed-in replay and rollback

API. NEW TEST REQUIRED. Runner selection: T011 Signed-in replay and rollback in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V066 equal. A039.
- [ ] V067 changed. A040.
- [ ] V068 other client. A041.
- [ ] V069 audit failure. A042.01, A042.02.

- [ ] Archive each lane under `PG-060/<attempt>/T011/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T012 Guest Terms and persistence

API. NEW TEST REQUIRED. Runner selection: T012 Guest Terms and persistence in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V070 valid. A044.01, A045, A046, A047.01, A047.02, A047.03, A135. Valid version 1 returns HTTP 201; independently read normalized sender and exact service ID.
- [ ] V071 missing. A043, A047.01, A047.02, A047.03.
- [ ] V072 false. A043, A047.01, A047.02, A047.03.
- [ ] V073 stale. A043, A047.01, A047.02, A047.03.
- [ ] V074 inactive. A047.01, A047.02, A047.03. Inactive service yields HTTP 404 and zero inquiry inserts.
- [ ] V075 unknown. A047.01, A047.02, A047.03. Absent service yields HTTP 404 and zero inquiry inserts.

- [ ] Archive each lane under `PG-060/<attempt>/T012/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T013 Guest replay and budgets

API. NEW TEST REQUIRED. Runner selection: T013 Guest replay and budgets in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V076 replay. A048.
- [ ] V077 changed. A049.
- [ ] V078 inside duplicate. A050.
- [ ] V079 outside duplicate. A128. Distinct key and identical payload with prior record older than ten minutes returns HTTP 201.
- [ ] V080 inside hour. A051.
- [ ] V081 outside hour. A052.

- [ ] Archive each lane under `PG-060/<attempt>/T013/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T014 Management permissions

API. NEW TEST REQUIRED. Runner selection: T014 Management permissions in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V082 ADMIN read-only. A053, A054.
- [ ] V083 missing action grant. A053, A054.
- [ ] V084 missing API permission. A053, A054.
- [ ] V085 USER. A055, A054.
- [ ] V086 STAFF. A055, A054.
- [ ] V087 SUPERADMIN. A053.

- [ ] Archive each lane under `PG-060/<attempt>/T014/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T015 Management persistence

API. NEW TEST REQUIRED. Runner selection: T015 Management persistence in the API command target.

Invoke the route through createApp in the owned fixture. Record settled HTTP receipt and query changed/protected populations through the independent fixture observer.

- [ ] V088 create. A056.
- [ ] V089 update. A056.
- [ ] V089-1 deactivate. A056.
- [ ] V089-2 reactivate. A056.
- [ ] V089-3 active delete. A057, A112.
- [ ] V089-4 inactive delete. A056, A113.
- [ ] V089-5 referenced delete. A058, A114.

- [ ] Archive each lane under `PG-060/<attempt>/T015/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T016 Client browse and retry

Browser. ADDITIONAL ASSERTION REQUIRED. Runner selection: client catalog retries failures and resets pagination when filtering.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V090 loading. A059.01.
- [ ] V091 503. A059.02.
- [ ] V092 retry. A059.03.
- [ ] V093 page 2. A059.04, A115.
- [ ] V094 filtered. A059.05, A115.
- [ ] V095 empty. A059.06, A115.

- [ ] Archive each lane under `PG-060/<attempt>/T016/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T017 Client package journey

Browser. ADDITIONAL ASSERTION REQUIRED. Runner selection: client selects service packages and returns to the catalog (390/1280).

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V096 390. A060.01, A060.02, A060.03, A061.01, A061.02. Use original 390px mobile journey and narrower visible controls.
- [ ] V097 1280. A060.01, A060.02, A060.03, A061.01, A061.02. Use the retained desktop journey including the preferred specialist.
- [ ] V098 Headless prerequisite. Reuse T024/V131 (A083.01, A083.02) only. Review and submit checks are unreachable with booking disabled.

- [ ] Archive each lane under `PG-060/<attempt>/T017/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T018 Draft and handoff

Browser. NEW TEST REQUIRED. Runner selection: T018 Draft and handoff in the Browser command target.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V099 deep link. A062.
- [ ] V100 valid draft. A063.
- [ ] V101 stale package. A064.
- [ ] V102 removed service. A065.
- [ ] V103 foreign account. A063. Owner draft remains unavailable to a different account; use independent salted storage keys.
- [ ] V104 discard. A066.
- [ ] V105 cancel. A066.

- [ ] Archive each lane under `PG-060/<attempt>/T018/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T019 Obsolete detail and teardown

Browser. NEW TEST REQUIRED. Runner selection: T019 Obsolete detail and teardown in the Browser command target.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V106 old success. A067, A068, A069, A070.
- [ ] V107 old error. A067, A070. Observe late failure for old detail and verify it does not replace the current selection or surface errors for the new service.
- [ ] V108 teardown. A071.

- [ ] Archive each lane under `PG-060/<attempt>/T019/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T020 Client receipt and cold feedback

Browser. NEW TEST REQUIRED. Runner selection: T020 Client receipt and cold feedback in the Browser command target.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V109 cold error. A116, A129.
- [ ] V110 cold success. A074.01, A117, A118, A119. Observe successful request receipt and heading focus from unprimed portal.
- [ ] V111 retry. A073.
- [ ] V112 rapid click. A075.

- [ ] Archive each lane under `PG-060/<attempt>/T020/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T021 Public detail and guest form

Browser. ADDITIONAL ASSERTION REQUIRED. Runner selection: a selected service leads to guest intake and shows the API receipt.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V113 390. A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120.
- [ ] V114 767. A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120.
- [ ] V115 768. A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120.
- [ ] V116 1440. A076, A077.01, A077.02, A077.03, A077.04, A077.05, A078.01, A078.02, A120.

- [ ] Archive each lane under `PG-060/<attempt>/T021/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T022 Public catalog async

Browser. NEW TEST REQUIRED. Runner selection: T022 Public catalog async in the Browser command target.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V117 abort. A079, A121. Observe browser transport failure for an obsolete public list request after the query changes.
- [ ] V118 obsolete success. A079, A122, A132. Deliver an obsolete HTTP success positively in the separate signal-ignoring lane and confirm exact current list.
- [ ] V119 obsolete error. A079. Deliver an obsolete failure and confirm current results remain intact.
- [ ] V120 retry. A081.01.
- [ ] V121 back. A081.02.

- [ ] Archive each lane under `PG-060/<attempt>/T022/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T023 Existing package layout

Browser. EXISTING COVERAGE SUFFICIENT. Runner selection: client package card sizing (nine expanded selections).

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V122 390/0. A082.01, A082.02.
- [ ] V123 390/1. A082.01, A082.02.
- [ ] V124 390/2. A082.01, A082.02.
- [ ] V125 1280/0. A082.01, A082.02.
- [ ] V126 1280/1. A082.01, A082.02.
- [ ] V127 1280/2. A082.01, A082.02.
- [ ] V128 1920/0. A082.01, A082.02.
- [ ] V129 1920/1. A082.01, A082.02.
- [ ] V130 1920/2. A082.01, A082.02.

- [ ] Archive each lane under `PG-060/<attempt>/T023/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T024 Existing disabled bookings

Browser. EXISTING COVERAGE SUFFICIENT. Runner selection: unavailable bookings stay visible with the booking control disabled.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V131 headless service. A083.01, A083.02.

- [ ] Archive each lane under `PG-060/<attempt>/T024/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T025 Portal admission

Browser. NEW TEST REQUIRED. Runner selection: T025 Portal admission in the Browser command target.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V132 anonymous. A084.
- [ ] V133 USER. A085.
- [ ] V134 STAFF. A086.
- [ ] V135 ADMIN without read. A086.
- [ ] V136 ADMIN with read. A087.
- [ ] V137 SUPERADMIN. A087.
- [ ] V138 expired. A088.
- [ ] V139 disabled. A088.

- [ ] Archive each lane under `PG-060/<attempt>/T025/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T026 Management directory and controls

Browser. ADDITIONAL ASSERTION REQUIRED. Runner selection: service directory combines department and status filters, then sorts.

Use scoped role/name locators and network event observers. Record exact DOM, focus, request or screenshot artifact and viewport.

- [ ] V140 390. A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03.
- [ ] V141 767. A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03.
- [ ] V142 768. A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03.
- [ ] V143 1440. A089, A090.01, A090.02, A090.03, A091.01, A091.02, A091.03.

- [ ] Archive each lane under `PG-060/<attempt>/T026/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T027 Real service journey

Rewrite. NEW TEST REQUIRED. Runner selection: T027 Real service journey in the Rewrite command target.

Use actual Next-origin Chromium and Express settled receipts plus the independent PGlite observer.

- [ ] V144 public catalog. A092.01, A094.04, A123.
- [ ] V145 guest. A092.02, A094.01, A094.04, A123.
- [ ] V146 USER. A092.03, A092.04, A094.02, A094.03, A094.04, A123.
- [ ] V147 ADMIN. A093, A094.04, A123.
- [ ] V148 anonymous. A093, A094.04, A123.

- [ ] Archive each lane under `PG-060/<attempt>/T027/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T028 Guest transaction

Native. NEW TEST REQUIRED. Runner selection: T028 Guest transaction in the Native command target.

Use the owned native test-only observer. Record production ordinals, independent lock/identity observations and scoped before/after persistence.

- [ ] V149 commit. A095.01, A095.02, A095.03, A095.04, A096, A097.01, A124. Contend on sender lock, release writer through commit and verify replayed receipt.
- [ ] V150 rollback. A095.01, A095.02, A095.03, A095.04, A096, A097.02, A124. Contend on sender lock, release writer through rollback and verify exactly one contender-created record.
- [ ] V151 service lock. A098. Observe active-service FOR SHARE conflicts with independent service update until transaction resolution.

- [ ] Archive each lane under `PG-060/<attempt>/T028/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T029 Signed-in Repeatable Read

Native. NEW TEST REQUIRED. Runner selection: T029 Signed-in Repeatable Read in the Native command target.

Use the owned native test-only observer. Record production ordinals, independent lock/identity observations and scoped before/after persistence.

- [ ] V152 commit. A099.01, A099.02, A099.03, A100, A101.01, A101.02, A125, A133. Commit writer package price 1750.25 after held eligibility read. Held request captures 1250.50; fresh request captures 1750.25.
- [ ] V153 rollback. A099.01, A099.02, A099.03, A100, A102, A125, A133. Roll back writer after held eligibility observation. Both held and fresh requests capture 1250.50.

- [ ] Archive each lane under `PG-060/<attempt>/T029/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T030 Public list snapshot characterization

Native. NEW TEST REQUIRED. Runner selection: T030 Public list snapshot characterization in the Native command target.

Use the owned native test-only observer. Record production ordinals, independent lock/identity observations and scoped before/after persistence.

- [ ] V154 commit. A103.01, A103.02, A103.03, A104.01, A104.02, A104.03, A126, A134. Commit S00 after rows and before count. Measure held original rows, held count under actual isolation and exact fresh rows.
- [ ] V155 rollback. A103.01, A103.02, A103.03, A105.01, A105.02, A105.03, A126, A134. Roll back S00 after rows and before count. Held and fresh first page contain S01 through S12 and total 13.

- [ ] Archive each lane under `PG-060/<attempt>/T030/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T031 ID/slug ambiguity

Deferred. CONTRACT CLARIFICATION REQUIRED. Runner selection: Product decision; no runner.

Await the named PG-060 product decision.

- [ ] V156 policy. A106.

- [ ] Archive each lane under `PG-060/<attempt>/T031/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T032 Equal client names

Deferred. CONTRACT CLARIFICATION REQUIRED. Runner selection: Product decision; no runner.

Await the named PG-060 product decision.

- [ ] V157 policy. A107.

- [ ] Archive each lane under `PG-060/<attempt>/T032/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

### T033 Booking freshness

Deferred. CONTRACT CLARIFICATION REQUIRED. Runner selection: Product decision; no runner.

Await the named PG-060 product decision.

- [ ] V158 policy. A108.

- [ ] Archive each lane under `PG-060/<attempt>/T033/<variant>`. A failed prerequisite marks only its dependent checks unreached. Keep unrelated lanes executable.

## Compatibility review

For admissions, denial lanes check denial and protected equality while positive lanes check exact approved response and the owned delta. A successful mutation is evaluated against the original state after subtracting its expected field and related audit effects. A rolled-back mutation expects zero persisted owned delta; a failed acknowledgement requires a fresh observer to determine commit outcome. Session activity is compared independently. UI-owned focus and toast checks never substitute for independent HTTP and DB results. Native snapshot reads and post-commit fresh reads deliberately use different observations.

## Parent reconciliation

The 136-entry baseline is preserved by the entry backup. 39 original primary IDs became unscored parents. 102 replacement primary children keep the acceptance domains below. A072 and A080 reuse already-scored independent assertions to avoid duplicate credit. The other 86 primary IDs, eight supporting IDs and three deferred IDs retain their classification. F001–F033 and the 39 parent IDs are unscored. Child IDs inherit the case, operation, observer and fail-fast dependencies of their mapped concrete lane. Each child receives its own result and evidence pointer under that lane.

| Original ID | Replacement IDs                                      |
| ----------- | ---------------------------------------------------- |
| A004        | A004.01, A004.02, A004.03, A004.04                   |
| A005        | A005.01, A005.02                                     |
| A006        | A006.01, A006.02, A006.03                            |
| A007        | A007.01, A007.02                                     |
| A008        | A008.01, A008.02, A008.03                            |
| A012        | A012.01, A012.02                                     |
| A017        | A017.01, A017.02                                     |
| A018        | A018.01, A018.02                                     |
| A019        | A019.01, A019.02, A019.03, A019.04                   |
| A020        | A020.01, A020.02                                     |
| A023        | A023.01, A023.02                                     |
| A032        | A032.01, A032.02, A032.03                            |
| A034        | A034.01, A034.02, A034.03                            |
| A036        | A036.01, A036.02, A036.03                            |
| A042        | A042.01, A042.02                                     |
| A044        | A044.01                                              |
| A047        | A047.01, A047.02, A047.03                            |
| A059        | A059.01, A059.02, A059.03, A059.04, A059.05, A059.06 |
| A060        | A060.01, A060.02, A060.03                            |
| A061        | A061.01, A061.02                                     |
| A072        | A116, A129                                           |
| A074        | A074.01                                              |
| A077        | A077.01, A077.02, A077.03, A077.04, A077.05          |
| A078        | A078.01, A078.02                                     |
| A080        | A121, A122, A132                                     |
| A081        | A081.01, A081.02                                     |
| A082        | A082.01, A082.02                                     |
| A083        | A083.01, A083.02                                     |
| A090        | A090.01, A090.02, A090.03                            |
| A091        | A091.01, A091.02, A091.03                            |
| A092        | A092.01, A092.02, A092.03, A092.04                   |
| A094        | A094.01, A094.02, A094.03, A094.04                   |
| A095        | A095.01, A095.02, A095.03, A095.04                   |
| A097        | A097.01, A097.02                                     |
| A099        | A099.01, A099.02, A099.03                            |
| A101        | A101.01, A101.02                                     |
| A103        | A103.01, A103.02, A103.03                            |
| A104        | A104.01, A104.02, A104.03                            |
| A105        | A105.01, A105.02, A105.03                            |

## Stable boundary subiterations

The variant register still contains 160 runtime families and three deferred entries. The 24 named observations below belong to existing families. Twelve payload and six temporal observations replace the five corresponding single family placeholders. The six retained form/receipt observations are internal to one original browser selection. Counting these observations individually gives 179 runtime concrete iterations. Log all attempts and outcomes independently. Positive length cases share the success predicates from T009 and do not count twice in the scored denominator.

| Case | Iteration | Fixture                                                 | Assertions             | Expected                                                                                   |
| ---- | --------- | ------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| T010 | V065-1    | goals below maximum (1999 ASCII characters)             | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-2    | goals at maximum (2000 ASCII characters)                | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-3    | goals above maximum (2001 ASCII characters)             | A037, A038             | HTTP 400 and zero scoped write delta                                                       |
| T010 | V065-4    | requirements below maximum (4999 ASCII characters)      | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-5    | requirements at maximum (5000 ASCII characters)         | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-6    | requirements above maximum (5001 ASCII characters)      | A037, A038             | HTTP 400 and zero scoped write delta                                                       |
| T010 | V065-7    | expectedTimeline below maximum (299 ASCII characters)   | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-8    | expectedTimeline at maximum (300 ASCII characters)      | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-9    | expectedTimeline above maximum (301 ASCII characters)   | A037, A038             | HTTP 400 and zero scoped write delta                                                       |
| T010 | V065-10   | additionalDetails below maximum (4999 ASCII characters) | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-11   | additionalDetails at maximum (5000 ASCII characters)    | A032.01, A033, A036.01 | HTTP 201 and exact normalized stored field                                                 |
| T010 | V065-12   | additionalDetails above maximum (5001 ASCII characters) | A037, A038             | HTTP 400 and zero scoped write delta                                                       |
| T013 | V078-1    | 599999 ms                                               | A050                   | 409 and no duplicate insert                                                                |
| T013 | V078-2    | exactly 600000 ms                                       | A050                   | 409 and no duplicate insert                                                                |
| T013 | V079-1    | 600001 ms                                               | A128                   | 201 with distinct UUID below hourly budget                                                 |
| T013 | V080-1    | five distinct sender records aged 3599999 ms or less    | A051                   | 429 and no sixth durable record                                                            |
| T013 | V080-2    | fifth sender record exactly 3600000 ms old              | A051                   | 429 and no sixth durable record                                                            |
| T013 | V081-1    | fifth sender record 3600001 ms old                      | A052                   | 201 because exactly four qualifying prior records                                          |
| T021 | V116-R1   | form at 1440×844                                        | A076                   | Original Playwright expressions at 487–495 pass; keep measured width and phase as evidence |
| T021 | V116-R2   | form at 820×844                                         | A076                   | Original Playwright expressions at 487–495 pass; keep measured width and phase as evidence |
| T021 | V116-R3   | form at 390×844                                         | A076                   | Original Playwright expressions at 487–495 pass; keep measured width and phase as evidence |
| T021 | V116-R4   | receipt at 1440×844                                     | A076                   | Original Playwright expressions at 583–597 pass; keep measured width and phase as evidence |
| T021 | V116-R5   | receipt at 820×844                                      | A076                   | Original Playwright expressions at 583–597 pass; keep measured width and phase as evidence |
| T021 | V116-R6   | receipt at 390×844                                      | A076                   | Original Playwright expressions at 583–597 pass; keep measured width and phase as evidence |

## Targeted closure: T021 invalid-field focus

Source: `public-inquiry-page.tsx:31–52,85–139,245–376`, `components/ui/checkbox.tsx:11–33`, `lib/validation.ts:22`, and `app/explore/services/[id]/inquire/page.tsx:204–245`.

Start each existing width variant on a fresh anonymous inquiry for the retained active Test Service, with no receipt, pending submission or previous errors. Baseline fields are First name `Alex`, Last name `Rivera`, Email `alex.rivera@example.test`, Contact number `+639123456789`, Subject `Website redesign`, Message `Please review the website redesign.`, both consent boxes checked and optional Suffix and hidden Website empty. Apply only the exceptions below. Use viewport height 844. Tab to the exact **Send inquiry** button and press Enter. Wait for the inline error to render, then observe the active element after the scheduled animation-frame callback. Do not call focus from the test.

| Variant | Viewport   | Exact exception                           | Expected focused control                                                                       | Exact feedback                                                                                                    |
| ------- | ---------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| V113    | 390 × 844  | Clear First name                          | textbox **First name**, `#inquiry-firstName`                                                   | Enter your first name.                                                                                            |
| V114    | 767 × 844  | Email `not-an-email`; Subject `ab`        | textbox **Email**, `#inquiry-email`                                                            | Enter a valid email address. Also show Enter a subject (3–160 characters).                                        |
| V115    | 768 × 844  | Uncheck Terms and booking acknowledgement | checkbox `#inquiry-termsAccepted`, label beginning **I agree to the Terms of Use**             | Agree to the terms before sending your inquiry. Also show Acknowledge that an inquiry does not confirm a booking. |
| V116    | 1440 × 844 | Uncheck booking acknowledgement only      | checkbox `#inquiry-agreed`, label **I understand that an inquiry does not confirm a booking.** | Acknowledge that an inquiry does not confirm a booking.                                                           |

The form has `noValidate`. Required flags and the email input type expose semantics and state, while the submit handler controls focus and messaging even for a malformed email. It trims fields, then inserts errors in first name, last name, email, contact, subject, message, Terms, acknowledgement order. The combined-name length error uses first name only when both name parts are present. `Object.keys(issues)[0]` controls focus. Suffix is optional and has no error key of its own. The website honeypot is outside the accessible/tab sequence, stays empty, and has no client focus branch. For each lane verify `aria-invalid=true`, the exact `aria-describedby` target `#inquiry-error-<field>`, visible feedback, exact active-element identity and zero inquiry POSTs after validation settles. For multi-error cases verify both messages and exactly the first invalid control focused. A missing focus move fails A077.05 even if validation blocks submission. Preserve the separate keyboard checkbox and successful API receipt lanes and all original retained expressions.

## Targeted closure: T026 responsive management lanes

At every width run the lanes below in separate clean mocked ADMIN mounts and keep A089's original retained selection unchanged. Seed expanded navigation with `nexus.layout.sidebar-collapsed=false` before page load and wait for settled table and shell geometry. Fixtures are `design-active` (**Design Active**, Design, active), `design-inactive` (**Design Inactive**, Design, inactive), and `ops-inactive` (**Operations Inactive**, Operations, inactive), with distinct creation times and order matching the retained table default. Full ADMIN lanes grant services read/create/manage and service edit/delete page actions. The read-only fixture grants service read only and explicitly denies create/manage and edit/delete. No fixture asks the keyboard to reach disabled, merely DOM-present or visually clipped controls.

| Variant | Fixed viewport | Expected shell and toolbar                                                                                    | Expected table                                                |
| ------- | -------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| V140    | 390 × 900      | <767 shell margin 0 / 6px inset each side; <560 search spans width and two 44px-high selects sit side by side | <920 content width, card grid; nominal table border box 344px |
| V141    | 767 × 900      | expanded shell margin 240px / 8px insets; >=560 flex/wrap toolbar, 34px-high selects                          | <920 card grid; nominal border box 476.8px                    |
| V142    | 768 × 900      | expanded shell margin 240px / 8px insets; >=560 flex/wrap toolbar, 34px-high selects                          | <920 card grid; nominal border box 477.8px                    |
| V143    | 1440 × 900     | expanded shell margin 240px / 8px insets; >=560 flex toolbar, 34px-high selects                               | >=920 six-column table; nominal border box 1121.5px           |

Source: `components/layout/app-layout.tsx:17–29,90–133`, `service-management-page.tsx:165–220`, `service-table.tsx:32–33,145–221,285–355`, `components/ui/filter-select.tsx:53–58,142–157`, `components/ui/responsive-data-table.tsx:12–35`. Installed Tailwind `dist/lib.mjs` max variants use strict `width < threshold` for viewport and container. For A090.01, record exact actual shell, main, table, row and actionable-control width/height via DOMRect, plus computed padding, border, visibility and grid tracks. Compute expected table border-box width from shell client width minus shell inline padding and main border and inline padding (`clamp(16px,2.1vw,32px)`); nominal widths assume no scrollbar gutter. Use a 1px rounding tolerance and subtract the actual table border to obtain query content width. Measure actual container height; it varies with wrapped content. Require positive, visible, unclipped interactive rectangles rather than inventing a fixed height. Card header `sr-only` survives in DOM and can expose accessible names; the card lane does not activate its clipped sort controls.

**Selectors and keyboard protocol.** Within the named main **Service management**, use region **Services**, table **Services**, role row containing a rowheader with exact service name, and row button **More actions for <name>**, ID `#service-actions-<id>`. Portalled menu has role menu and name **Actions for <name>**; use its exact menuitem names. Use page-level keyboard events from the document's initial focus, Tab forward and inspect active element after every step. Bound discovery to one full tab traversal. Use no locator focus, clicks, forced actions or programmatic focus. Tab order through the main starts with enabled header actions, then **Search services**, **Filter by department**, **Filter by status**, and the table controls; other shell tab stops are allowed. Check actual focus, visibility, enabled state, in-viewport rect and hit testing independently. ARIA expanded or a DOM match alone does not satisfy visibility.

| Independent lane, across V140–V143                | Sequence, exact outcome and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A090.01–A090.03 toolbar/filter and menu dismissal | From Search services type `Design`, wait for ready table, Tab to combobox **Filter by department** and open with Enter. Home then ArrowDown selects exact option **Design** from All Departments, Design, Operations; confirm with Enter and require focus back on the department trigger. Tab to **Filter by status**, Enter then End and Enter chooses **Inactive**; require focus on status trigger and exact ordered visible rowheader array `["Design Inactive"]`. Reopen status with Enter, Escape without changing value, verify popup gone and exact status trigger focus. Tab to the matching row trigger, Enter, observe menu geometry and **View service**, **Edit**, **Activate service**, **Delete service** in order, then Escape; verify exact row-trigger focus and no mutation. |
| A091.01 activation                                | Fresh unfiltered full ADMIN. Tab to Design Inactive trigger; ArrowDown to open, Home to View service then ArrowDown twice to **Activate service**, Enter. Assert focused **Cancel** in dialog **Activate Service?**, with correct subject. Escape, require exact original row-trigger focus and no request. Reopen, tab once from Cancel to **Activate Service**, Enter; observe one PATCH to `/api/services/design-inactive/status` with `{"isActive":true}`, resolve the held success, require same keyed row with Active, dialog gone, original trigger focused, and visible **Service activated** feedback.                                                                                                                                                                                  |
| A091.02 deletion                                  | Fresh full ADMIN, target the inactive Design row. Open menu via keyboard, End to **Delete service** and Enter. Scope to dialog **Delete service?**, focused **Cancel**. Enter on Cancel dismisses without request and returns to the exact row trigger. Reopen, Tab once from Cancel to **Delete service**, Enter; observe one DELETE to `/api/services/design-inactive`, resolve success, verify exact remaining rows and visible **Service deleted** feedback. The successful deletion removes its opener; the modal has no fallback for this lane. Record active element after deletion and verify subsequent keyboard navigation reaches a visible surviving control. Require exact opener restoration on Cancel, not a focus claim for a removed DOM element.                               |
| A091.03 read-only                                 | Fresh read-only ADMIN. Verify Create Service absent and Tab reaches the same named row trigger. Open by Enter and verify the menu has exactly one visible enabled item **View service**. Edit, Activate/Deactivate and Delete are absent, not off-screen actionable items. Escape from the menu returns focus to the same row trigger, with no mutation or confirmation dialog. Repeat availability checks on an active row to verify the alternate status item is also absent.                                                                                                                                                                                                                                                                                                                  |

`service-row-actions.tsx` and `row-actions-menu.tsx` define item order, Escape restoration and action selection. The latter focuses the trigger before dispatching the dialog action. `confirmation-dialog.tsx`, `modal.tsx` and `use-restore-focus.ts` define focused Cancel, enabled Escape/Cancel before pending, busy close guards and restoration to the connected opener. Pending appearance, exact receipt, menu/dialog visibility, row mutation and visible toast are separate evidence. Each status/delete success lane uses a fresh stable provider and observes rendered feedback, not the toast function call. A missing opener restoration or hidden reachable control is recorded against its original expectation; no fallback focus is injected. Preserve retained test expressions, width loops and conditional specialist registration untouched.
