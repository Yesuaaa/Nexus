# PG-031 Test Implementation Report

Entry HEAD 05b2cee914facf15a096ab6c400c955d1ec616ca on 293-test-full-system-audit-for-verifying-recent-changes. Empty index, inherited ledger edits and eight untracked design reports.

## Approved manifest captured before test edits

## Case manifest

| Full case ID          | Objective                                                                                                     | Priority | Actor / synthetic fixture                                                                                | Primary layer                   | Declaration / disposition                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| PG-031-F001-A001-T001 | An unknown dynamic ID reaches the actual Next not-found response and does not call the detail API             | High     | SUPERADMIN; unknown-module path                                                                          | Browser                         | superadmin-module-access.spec.ts:372; ADDITIONAL ASSERTION REQUIRED          |
| PG-031-F001-A001-T002 | A registered but implemented=false ID reaches notFound and no detail API                                      | High     | SUPERADMIN; isolated scratch copy with one synthetic disabled registry entry                             | Browser                         | New Playwright declaration; NEW TEST REQUIRED                                |
| PG-031-F001-A002-T003 | The staff-only my-payroll registry ID cannot be used as an administrative dynamic entry                       | High     | STAFF and SUPERADMIN sessions; /module/my-payroll                                                        | Browser                         | Extend superadmin-module-access.spec.ts:372; ADDITIONAL ASSERTION REQUIRED   |
| PG-031-F002-A001-T004 | Authorized detail requests return the exact safe module DTO without domain writes                             | High     | Active SUPERADMIN, plus allowed role-specific Payroll/Billing variants                                   | API/PGlite                      | module-access.test.ts and PG-030 T013; EXISTING COVERAGE SUFFICIENT          |
| PG-031-F002-A002-T005 | Direct detail calls enforce authentication, current actor capabilities, active state, and unknown-ID handling | High     | Anonymous, SUPERADMIN, ADMIN, STAFF, USER, expired/revoked/inactive synthetic sessions                   | API/PGlite                      | module-access.test.ts and PG-030 T014; EXISTING COVERAGE SUFFICIENT          |
| PG-031-F003-A001-T006 | Direct UI routes honor exact role and grant boundaries, including Payroll's separate access rule              | High     | SUPERADMIN, ADMIN, STAFF, USER, anonymous                                                                | Browser                         | Existing route-denial and Payroll declarations; EXISTING COVERAGE SUFFICIENT |
| PG-031-F004-A001-T007 | The project-management ID dispatches to the Project Management overview                                       | High     | SUPERADMIN; exact module metadata and empty overview fixtures                                            | Browser                         | New Playwright declaration; NEW TEST REQUIRED                                |
| PG-031-F004-A002-T008 | The service-operations ID dispatches to Request Overview through its transition wrapper                       | High     | SUPERADMIN; deterministic administrative-request read fixtures                                           | Browser                         | New Playwright declaration; NEW TEST REQUIRED                                |
| PG-031-F004-A003-T009 | Payroll ID opens the correct overview for ADMIN and read-only SUPERADMIN                                      | High     | Existing ADMIN at 390px and SUPERADMIN at 1440px; payroll read fixtures                                  | Browser                         | superadmin-module-access.spec.ts:213; EXISTING COVERAGE SUFFICIENT           |
| PG-031-F004-A004-T010 | The four other accessible top-level IDs render their registry metadata and generic empty state                | Medium   | SUPERADMIN for people-hr, attendance-monitoring, administration; ADMIN for billing-finance               | Browser                         | Four new Playwright declarations; NEW TEST REQUIRED                          |
| PG-031-F005-A001-T011 | Loading, HTTP failure, accessible Retry, and recovery remain usable                                           | High     | SUPERADMIN; first detail read held then denied, retry succeeds with a valid module DTO                   | Browser                         | Extend superadmin-module-access.spec.ts:192; ADDITIONAL ASSERTION REQUIRED   |
| PG-031-F005-A002-T012 | A route change/unmount during a held detail read cannot replace the current route content                     | High     | SUPERADMIN; two deterministic module-detail fixtures and held first request                              | Browser                         | New Playwright declaration; NEW TEST REQUIRED                                |
| PG-031-F006-A001-T013 | The page and shared shell remain reachable across source-derived responsive thresholds                        | Medium   | SUPERADMIN; administration fallback fixture at 761, 762, 763, 767, 768, 769, 1523, 1524, and 1525 CSS px | Browser                         | Nine new width declarations; NEW TEST REQUIRED                               |
| PG-031-F007-A001-T014 | The dynamic entry's actual detail GET traverses Browser → Next → Express → disposable PGlite                  | High     | SUPERADMIN UI entry and ADMIN direct detail denial; task-owned synthetic sessions and state              | Integration                     | New actual rewrite integration declaration; NEW TEST REQUIRED                |
| PG-031-F008-A001-T015 | Define safe UI behavior for a malformed successful detail response                                            | Medium   | SUPERADMIN; synthetic 200 bodies missing, nulling, or mistyping module                                   | No primary layer until decision | PG-031-C001; CONTRACT CLARIFICATION REQUIRED                                 |

## Case specifications

### PG-031-F001-A001-T001 — unknown ID not-found boundary

- **Objective and actor:** As an authenticated SUPERADMIN, request /module/unknown-module directly.
- **Action and setup:** Preserve the existing unknown-route declaration, fixture setup, title, and original assertion. Capture the main-document response and listen for /api/modules/ requests using bounded request events.
- **Exact oracle:** The main-document response is 404; the Administrative workspace main is absent; no GET /api/modules/unknown-module or list request is issued. Keep the existing no-content assertion.
- **Layer and boundary:** Browser + Next routing; does not prove Express denial.
- **Source/evidence:** Dynamic page.tsx:11–16; existing declaration superadmin-module-access.spec.ts:372–381. Existing assertion only checks main count zero and was not part of PG-030's five destination selection.
- **Cleanup/dependency:** No writes. Reset only the synthetic browser session through existing fixture cleanup.

### PG-031-F001-A001-T002 — disabled registry entry not-found boundary

- **Objective and actor:** Exercise the implemented=false branch with a known ID and authorized SUPERADMIN.
- **Action and setup:** In an isolated task-owned scratch copy only, change one copied registry value to implemented=false before launching the copied Next app. Preserve production source and the checked-out JSON. Navigate to that registered ID.
- **Exact oracle:** The Next document returns 404; no module-detail request occurs; no administrative main or registry metadata is rendered.
- **Layer and boundary:** Browser + Next route guard. Existing pure unit evidence that disabled entries are omitted from route policy is not a substitute.
- **Source/evidence:** Dynamic page.tsx:12–16; module-registry.test.mjs:60–89. All eight actual registry entries are currently implemented=true, so there is no live ID for this branch.
- **Cleanup/dependency:** Verify scratch-copy root ownership, never touch the user checkout, do not inherit .env files, and remove only the task-owned scratch resources after processes exit. This is planned, not executed.

### PG-031-F001-A002-T003 — staff-only ID cannot become an administrative entry

- **Objective and actors:** A STAFF actor with its normal Staff My Payroll eligibility and a SUPERADMIN with global access both attempt /module/my-payroll.
- **Action and setup:** Add bounded actor-specific steps to the existing unknown/unavailable route test. Preserve its original unknown-module assertion. Record the URL and requests.
- **Exact oracle:** Portal route policy denies /module/my-payroll for both actors and redirects to /module; the module-detail API is not requested by the child page. Do not redirect STAFF to /dashboard or claim this denies the separate /my-payroll route.
- **Layer and boundary:** Mocked Browser for client route gating; API behavior remains T005. API service returns 403 to an actor without module access and 404 to an otherwise authorized actor because staffOnly is filtered after capability.
- **Source/evidence:** route-policy.ts:141–173; portal-layout.tsx:24–31,62; modules.service.ts:36–47; API test module-access.test.ts:59–66.
- **Cleanup/dependency:** Synthetic accounts only; retain original test title, hook, and assertion.

### PG-031-F002-A001-T004 — exact authorized detail projection and read integrity

- **Objective and actor:** For each currently exposed general ID, and role-specific Payroll/Billing reads, confirm the backend's supported module DTO.
- **Exact oracle:** Successful response has precisely id, title, description, and href with registry-derived values. Repeated list/detail reads preserve the independently observed users, employees, departments, projects, and requests state; separately observe session activity bookkeeping.
- **Layer and boundary:** API/PGlite through actual Express. It is not Next rewrite evidence or PostgreSQL contention evidence.
- **Source/evidence:** modules.controller.ts:13–19; modules.service.ts:26–54; PG-030 T013 exact response bodies and scoped snapshots passed in A1.
- **Disposition/cleanup:** Retain the prior runner evidence at this revision when its fixture and exact hashes remain unchanged. The separate module-access parent checks only Employee count before reads; do not attribute PG-030's wider snapshots to that older parent.

### PG-031-F002-A002-T005 — direct API authorization and session states

- **Actors and controlled calls:** No bearer; SUPERADMIN; ADMIN; STAFF; USER; inactive account; expired token/session; revoked session; unknown, inherited-name, staff-only, and unimplemented registry IDs.
- **Exact oracle:** Missing/invalid session 401; module-access actor receives 403 for general details; only explicit Payroll/Billing read capability gives the role-specific 200; authorized unknown/staff-only IDs return 404. The permission check runs before ID lookup. Exact response bodies are bounded to the API contract.
- **Layer and boundary:** API/PGlite; current persisted account/session through requireAuth and actual Express handlers. Never infer from mocked browser routes.
- **Source/evidence:** modules.controller.ts:8–19; auth.middleware.ts:23–71; modules.service.ts:26–54; existing module-access test plus PG-030 T014 actual expired/revoked status assertions passed.
- **Integrity:** Compare scoped domain snapshots, but keep lastActiveAt separate because requireAuth may touch session activity.
- **Cleanup:** Existing task-owned PGlite fixture teardown only; no remote DSN.

### PG-031-F003-A001-T006 — direct UI role matrix

- **Actors and actions:** Retain the existing STAFF/USER/ADMIN denial of /module/project-management, ADMIN/SUPERADMIN Payroll behavior, STAFF/USER Payroll denial, and anonymous Payroll redirect.
- **Exact oracle:** Denied actor reaches the source-defined redirect; no module-detail request and no protected module heading appear. Authorized Payroll actor reaches its Payroll overview. Separate these client assertions from direct API tests.
- **Layer and boundary:** Browser using synthetic account/session fixtures. Existing test routes intercept downstream Payroll responses. The browser proves route-policy behavior only.
- **Source/evidence:** portal-layout.tsx:20–63; route-policy.ts:141–173,792–798; superadmin-module-access.spec.ts:213–370; module-registry.test.mjs:91–150.
- **Disposition:** Existing declarations are sufficient, but PG-030's selected Browser command did not run all these cases. Run the focused missing selection in Phase 2.2.

### PG-031-F004-A001-T007 — Project Management dispatch

- **Actor/setup:** SUPERADMIN; exact /api/modules/project-management metadata fixture and a deterministic /api/project-management/overview response.
- **Action/oracle:** Directly navigate to /module/project-management. Assert the Project Management overview title/description and the expected overview component state; verify the exact module-detail and child overview requests. Assert the denied/mock variants remain separate and do not establish API permissions.
- **Layer:** Mocked Browser; support with T004/T005 actual API/PGlite evidence.
- **Source/dependency:** module-entry-page.tsx:48–52; project-management-api.ts:58–60. Do not expand this into project creation, assignment, participant, or workflow coverage.
- **Cleanup:** Stateless fixtures and session teardown.

### PG-031-F004-A002-T008 — Service Operations dispatch

- **Actor/setup:** SUPERADMIN; module-detail fixture plus deterministic administrative-request read responses only.
- **Action/oracle:** Navigate to /module/service-operations. Assert Request Overview appears through the special transition wrapper, the page header and administrative-request view are rendered, and the expected reads occur. Do not submit accept/decline or other workflow mutations.
- **Layer:** Mocked Browser. Child service/request authorization remains in its own API cases.
- **Source/dependency:** Dynamic page.tsx:17–21; module-entry-page.tsx:24–29,61–69; administrative-requests-api.ts:48–65. The child page reads /api/administrative-requests; mutations are outside this case.
- **Cleanup:** No domain state mutation; clear browser routes and session fixture.

### PG-031-F004-A003-T009 — Payroll dispatch

- **Actors/actions:** Retain ADMIN at 390px and SUPERADMIN at 1440px. Direct /module/payroll navigation through the existing People & HR Payroll link.
- **Exact oracle:** Payroll Overview heading, Payroll totals region, breadcrumb, role-specific read-only text, and responsive overflow expectation remain as currently asserted.
- **Layer and evidence:** Mocked Browser; current declaration at superadmin-module-access.spec.ts:213–328. API role authorization is separately T005. PG-030 did not execute these two title variants in its scoped Browser selection.
- **Scope:** No payroll writes, approval transitions, disbursement, or payroll records are claimed.

### PG-031-F004-A004-T010 — generic module fallback variants

- **Actors/instances:** SUPERADMIN for people-hr, attendance-monitoring, administration; ADMIN for billing-finance. One test registration per ID.
- **Action/oracle:** Directly visit /module/:id with the correct exact detail metadata fixture. Assert the registry title/description and the generic Administrative workspace EmptyState. Assert one detail GET, no list GET, and no child operational API request.
- **Layer:** Mocked Browser. T014 separately exercises Administration's detail request through the actual rewrite. Billing's registry state is true, but its dynamic route's generic placeholder is not a complete finance implementation.
- **Source:** module-registry.json:18–68; route-policy.ts:141–173; module-entry-page.tsx:53–70.
- **Cleanup:** No domain writes; use distinct response bodies and close the browser context.

### PG-031-F005-A001-T011 — loading, denial, retry, and accessible controls

- **Setup:** Extend the existing mocked-backend-denial browser declaration. Hold the first /api/modules/project-management response until the page exposes Opening workspace…; then return the existing 403 body. After preserving its current denial and absent-heading assertions, retry once and return a valid module DTO plus a deterministic overview response.
- **Exact oracle:** Pending status uses role=status; failure uses role=alert and the named Retry button; keyboard focus can reach and activate Retry; a bounded second request succeeds and the Project Management entry appears. Preserve exact original 403/error/no-heading assertions.
- **Layer:** Browser with mocked API. This is not backend authorization evidence.
- **Source:** module-entry-page.tsx:16–47; use-async-resource.ts:49–73; superadmin-module-access.spec.ts:192–211.
- **Cleanup:** Release every held fixture in finally; count requests and avoid sleeps/retries.

### PG-031-F005-A002-T012 — interrupted and stale route reads

- **Actor/setup:** SUPERADMIN; start a held GET for one accessible module and navigate to a second module while the first is pending.
- **Exact oracle:** Destination route and destination title remain current. Record the first request's observed abort/failure, response, or lack of a browser transport event separately. If a response is actually delivered after release, assert it does not replace the destination. Never treat route-handler fulfilment alone as proof of network delivery or client rejection.
- **Layer:** Browser. The component unmount/change behavior is scoped to module metadata; no domain mutations occur.
- **Source:** module-entry-page.tsx:17–20; use-async-resource.ts:49–71.
- **Cleanup:** Bounded deferred gate with a finally release; verify no owned route handler remains.

### PG-031-F006-A001-T013 — responsive and keyboard reachability

- **Widths:** 761, 762, 763, 767, 768, 769, 1523, 1524, and 1525 CSS pixels, each an independent Browser registration using /module/administration.
- **Exact source-derived expectations:** Page padding is clamp(16px, 2.1vw, 32px): the minimum transition occurs between 761 and 762 CSS px and the maximum between 1523 and 1524. The sidebar's explicit max-width:767px behavior changes at 768px. Assert the calculated padding with a stated CSS rounding tolerance, shell visibility/drawer control at the sidebar boundary, the same accessible heading/main, and no horizontal overflow.
- **Layer and boundary:** Browser geometry/keyboard only. This is not an accessibility conformance certification. No page-specific dialog or menu is present; shared shell controls are checked only as they affect this route.
- **Source:** module-entry-page.tsx:34–37; sidebar.tsx:769–828; app-layout.tsx:94–112.
- **Cleanup:** Restore viewport defaults or close each isolated page.

### PG-031-F007-A001-T014 — actual module-detail rewrite integration

- **Actor and fixture:** Disposable synthetic SUPERADMIN session for the actual page; separate synthetic ADMIN session for a direct detail denial; disposable PGlite only.
- **Path:** Chromium → same-origin GET /api/modules/administration → Next rewrite from next.config.ts → Express modulesRouter → requireAuth/module service → PGlite session/current-user lookup.
- **Exact oracle:** The page renders the Administration title and generic empty state. Express receipts identify the exact GET, status, and synthetic actor. A direct ADMIN request to the same detail through the rewrite returns 403 with no module DTO. No GET /api/modules list occurs. Independently compare protected domain rows before/after; record auth lastActiveAt separately.
- **Boundary:** This proves the dynamic detail rewrite only for the synthetic actors and provider. It does not prove standalone deployment, all modules, selected feature permissions, or PostgreSQL contention.
- **Isolation/dependencies:** Use a copied/scratch Next runtime with explicit task-owned API_PROXY_TARGET. For every launched API/tooling process set DATABASE_URL and DIRECT_URL to the exact disposable PGlite-backed resource, prevent fallback to inherited or repository defaults, verify provider/host/port/database/role for each process, and tear down only verified task-owned resources. Abort on any ambiguous/external destination. No Docker or external datasource is required.

### PG-031-F008-A001-T015 — malformed successful response contract

- **Question:** When GET /api/modules/:id returns HTTP 200 but the body is missing module, module is null, or title/href have the wrong shape, should ModuleEntryPage show a retryable error, notFound/unavailable state, or another explicitly defined fallback?
- **Competing behavior:** Current source can render the named main with no heading or error; a fail-closed error state would be a different product response. Phase 2.1 does not choose between them.
- **Disposition and status:** CONTRACT CLARIFICATION REQUIRED; PG-031-C001. No assertion or runtime probe is authorized until the product decision is documented. Do not label it N/A.

## Registration and preservation record

| Cases      | Sites and variants                                                                                        | Actual new registrations |
| ---------- | --------------------------------------------------------------------------------------------------------- | -----------------------: |
| T002       | `e2e/pg031.spec.ts`, SUPERADMIN, copied Service Operations with its implemented flag false                |                        1 |
| T007, T008 | Same spec, direct Project Management and Service Operations, SUPERADMIN                                   |                        2 |
| T010       | Same spec, People & HR, Workforce Compliance and Administration as SUPERADMIN, Billing & Finance as ADMIN |                        4 |
| T012       | Same spec, held People & HR metadata then Administration, SUPERADMIN                                      |                        1 |
| T013       | Same spec, SUPERADMIN Administration at 761, 762, 763, 767, 768, 769, 1523, 1524 and 1525 CSS px          |                        9 |
| T014       | `e2e-integrated/pg031-rewrite.spec.ts`, one Chromium run with SUPERADMIN and ADMIN                        |                        1 |

18 planned and 18 added runner registrations. Six new Browser declaration templates generate 17 registrations. The Integration has one declaration and one registration. There were no restorations or additional independently registered cases.

Three additive groups extend two original `superadmin-module-access.spec.ts` declarations. T001 adds document status and module GET observation after the existing unknown-ID loop assertion. T003 adds fresh STAFF and SUPERADMIN tabs in two separately named steps after that loop. T011 holds the original 403 response, verifies the pending state, releases the identical failure, preserves the exact alert and missing-heading assertions, and then uses Tab and Enter to reach and activate Retry with a successful fixture. The second response uses the actual administrative project list fixture.

The existing-sufficient T004 and T005 mappings select `module-access.test.ts` and the two PG-030 API declarations. T006 selects three global-denial, two Payroll denial, one anonymous Payroll and two allowed Payroll instances. T009 uses those same two allowed Payroll declarations at 390 and 1440 px. The two instances count once in runner totals. Retained cases share declarations with PG-030 evidence but have a separate current selection.

The approved T007 endpoint is the canonical Project Overview API. Current dynamic code calls `/api/administrative-projects` instead. The test checks the actual dynamic page and request separately and retains the strict approved endpoint assertion. T015 is deferred under PG-031-C001 with ABUSE-009 from the dedicated assessment. The design specification's brief crosswalk also lists ABUSE-008 for T015, which conflicts with the dedicated hypothesis register and its single blocked count. The execution addendum keeps ABUSE-008 as the child workflow hypothesis and records the discrepancy.

The config pins Chromium to one worker and zero retries and disables artifacts that could contain fixture tokens. Runtime modes use a temporary Next copy and explicit loopback rewrite target. The test-only API fixture uses the existing embedded PGlite harness. Execution commands, guard and cleanup evidence are in the execution report.
