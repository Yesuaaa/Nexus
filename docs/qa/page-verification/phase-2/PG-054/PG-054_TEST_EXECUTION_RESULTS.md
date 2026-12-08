# PG-054 execution results

Phase 2.2 remains in progress. The unit command ran from apps/api with a sanitized environment.

```powershell
node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 --test-name-pattern '^PG-054-T00[12]' tests/pg054-workspace-detail.unit.test.ts
```

Exit 0. Two primary declarations and 15 nested lanes passed. Verified V001–V013 and V184–V185.

The Express/PGlite command used the same runner. Redacted preflight preserved only operating-system variables, set NODE_ENV=test and PAYROLL_LOCAL_SIMULATOR=false, and excluded inherited DB, direct, shadow and provider settings. The fixture asserted absent datasource overrides before the harness created its own ephemeral IPv4 PGlite socket.

```powershell
node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 --test-name-pattern '^PG-054-T00[34]' tests/pg054-workspace-detail.test.ts
node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 --test-name-pattern '^PG-054-T00[345]' tests/pg054-workspace-detail.test.ts
```

The first command exited 2 before runtime because the reused synthetic seed provisions but does not return a staffB account object. The second command used the seeded account identifier, exited 0, and reported three passing primary declarations and 23 passing nested lanes, V014–V036. The driver emitted a query-concurrency deprecation warning. V022 independently queried all public base tables, excluding only Session.lastActiveAt, and verified the selected head's activity advanced. No browser, actual rewrite or native PostgreSQL result exists for this phase.

## Hydration, plan and task continuation

Commands reused the sanitized embedded harness from apps/api and selected the following patterns against tests/pg054-workspace-detail.test.ts. Raw diagnostics are archived together with variant IDs and numeric exits under test-results/pg054-phase22.

| Pattern         | Exit | Archived attempt                               | Outcome                                                                                                                     |
| --------------- | ---- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ^PG-054-T006    | 2    | T006-3980331515a544f78de8e63a72776114.log      | Compile failure from untyped fixture metadata.                                                                              |
| ^PG-054-T00[67] | 0    | T006-T007-7005749874eb4b92aeea0dd749ac531e.log | T006 complete. T007 rollback and distinct stale winner evidence still incomplete in this attempt.                           |
| ^PG-054-T007    | 1    | T007-b9b059ee268f4bd69286e537a197073e.log      | V054 received 500 after injection, but the initial incident read did not find the asynchronous record.                      |
| ^PG-054-T00[78] | 0    | T007-T008-b9cf0dff96184d40974c6cd45f5188ac.log | T007 and T008 complete. Bounded independent readback found the V054 incident and verified rollback across protected tables. |

## Task, column, lead and lifecycle execution

The same sanitized embedded command used selectors ^PG-054-T009, ^PG-054-T010, ^PG-054-T011 and ^PG-054-T01[23]. Full results and exits are in the evidence manifest. T009 and T011 each exited 0. T010 exited 1 in both attempts, with six passing variants and the same V072 status mismatch. The second attempt repeated its prerequisite sequence to independently verify protected state at the failed terminal predicate. T012 initially exited 2 during TypeScript compilation and subsequently passed its primary declaration in the combined run.

## Separate Projects review execution

The first T013 attempt and the T013 portion of the first combined T012–T013 invocation stalled before lane completion. Both owned command sessions were interrupted, and their logs retain the reached output. The nested attribution subtest had been queued on the parent while that parent was awaiting the current child. The corrected T013 invocation exited 0. T013 passed again after the authorization lane was switched to a valid pending change request.

In the T013–T014 combined attempt, T013 passed and T014 failed its success-lane protected-state comparisons. The original comparisons omitted the expected local WorkflowNotification linked to the cancellation event and were sensitive to independent observer row order after restoring the expected workflow delta. The corrected T014 run independently asserted the exact local notification and compared workflow snapshots by request key. T014 exited 0. The original failure logs are retained.

T015 selected ^PG-054-T015 under the sanitized Express/PGlite launcher and passed. The log shows the original and next note revision, their author and workflow-event linkage, then independent negative lanes. The inherited four evidence hashes and all 15 current manifest entries reverified.

## T016–T018 Express/PGlite attempts

The command body remained `node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 --test-name-pattern <pattern> tests/pg054-workspace-detail.test.ts` from `apps/api`. Separate attempts used `^PG-054-T016 `, `^PG-054-T017 `, `^PG-054-T018 ` and the combined T017/T018 selection. Logs in the SHA-256 manifest preserve compilation failures, initial observer discrepancies, subsequent executions and exits.

T016 exited 0 with eleven variant lanes for workflow and relationship prerequisites, successful operation state and independently checked effects. The T017 rejection returns HTTP 200 and records the exact rejected milestone/submission plus actor and feedback. A181 requires complete equality excluding only a permitted session touch and a separately asserted 5xx incident. The recorded successful mutation changes the protected projection, so the approved A181 predicate fails. The initial escalation equality check was an incorrect implementation of A182. The corrected A182 checks the exact escalation delta and compares the rest of the population. The send comparison now canonicalizes RequestWorkflow rows by the independent request identity after separately asserting the permitted version increment, request timestamp, file visibility change, message and event. T017 still exits 1 solely on A181.

T018 observes the independent file rows, current and historical download bytes, target detachment and untouched state. The wire Content-Type for the approved synthetic plain-text fixture is exactly `text/plain; charset=utf-8`. The initial expectation omitted the charset. The query observer found an empty relation query ending in `IN (NULL)` for the mismatched foreign submission. This cannot read a file-byte row. The corrected lane rejects any byte-select statement with a nonempty predicate and checks both a mismatched submission/milestone and the foreign department head against the correctly paired resources. The corrected runner selects T018 alone and exits 0.

## Mocked Chromium and retained declarations

Each scoped run used `node node_modules/@playwright/test/cli.js test --config playwright.pg054.config.ts --grep <selector> --output results` from the run-owned mirror. Added runs also set `--reporter=list,json` and archive the structured report. Next ran `node node_modules/next/dist/bin/next dev --webpack -H 127.0.0.1 -p 31854` with a fixed dead loopback proxy and no copied dotenv. The default sandbox attempt failed with Next child-process spawn EPERM and was followed by an approved isolated process-capable launch.

The original retained selection `P15-00[1235]` exited 1 with two passes and two failures. P15-001 cleared the loading region and rendered the 404. P15-002 redirected the USER with no detail read. P15-003 timed out waiting for the original `getByRole("tab", { name: "Work", exact: true })`; its save payload and resulting phase/task assertions were unreached. P15-005 selected Put on hold but did not render the required exact on-hold header text within the assertion window. Resume, exact accumulated actions and the final page-overflow check were unreached. These are retained regression assertion discrepancies. The runs alone establish no production root cause.

## Native PostgreSQL 16 evidence

The isolated Docker engine reported 29.9.2 and the cached `postgres:16` image was used with `--pull=never`. The first attempt stopped at inspection-template quoting, then the container name, unique PG-054 attempt label and published loopback port were independently verified before cleanup. Corrected launchers used only a fresh owned `pg054_disposable` database at `127.0.0.1:35854`. Migrations were copied from the repository and applied solely inside the verified owned container with `psql -X -v ON_ERROR_STOP=1`. No existing database received a connection. Synthetic datasource credentials were scoped to the child and omitted from evidence.

The exact selected test command was `node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 --test-name-pattern '^PG-054-T03[012]' tests/features/project-workspace/pg054-workspace-detail.postgres.integration.ts` from `apps/api`. The earlier executable attempt exited 1 on observer specificity and an unsupported note management-audit expectation. An intermediate correction exited 2 at TypeScript compilation. The final attempt exited 0 for all three primary selections and all six commit/rollback lanes. Its archived raw diagnostics record distinct SQL dispatch and completion ordinals, the adapter transaction ordinals, connection identities, Repeatable Read and snapshot comparisons, actual lock waiters, response statuses and independent persisted state.

T030 compares ordered held and fresh workstreams directly, sees the original p2 note in the held response, restores the original ordered population after rollback and observes only p1 after commit. The SQL observer reads the committed p2 note independently. T031 identifies the actual blocked plan update, verifies the stale API 409 after writer commit and the API 200 after writer rollback, and verifies the exact surviving plan and history. T032 observes the parent-note lock after the Project lock. Commit yields the single independently inserted next version and waiting-author 409. Rollback yields the waiting-author 201, one next version, one linked workflow event and no invented management audit. Each successful lane checks all public base-table populations with only its explicitly asserted deltas and projected Session.lastActiveAt excluded.

## Genuine Next.js rewrite

T029 used actual Chromium, loopback Next on 31854, a same-origin rewrite to Express on 31855 and its own ephemeral PGlite datasource. The separate fixture ran from apps/api through `node scripts/run-tests.mjs --test-isolation=none --test-concurrency=1 tests/support/pg054-workspace-detail-browser.ts`. The browser ran from the isolated mirror through `node node_modules/@playwright/test/cli.js test --config playwright.pg054.config.ts --grep PG-054-T029 --reporter=list,json --output results`. The config checked the effective mode, origin, proxy, evidence-key shape and disabled live mode before dispatch. The fixture rejected inherited datasource overrides, disabled storage writes and used only synthetic sessions. The first browser attempt exited 1 on a reversed synthetic createdAt-order expectation. Its durable receipts still show the independent mutation and denial lanes. The first API wrapper exit field was blank, although the archived Node reporter completed successfully. Both corrected attempts preserve numeric browser and Express wrapper exits, and the last recorded both as 0.

The final archive is `test-results/pg054-phase22/rewrite-63aaa7863e594d8187c922d8de1c8522/`. Head A and assigned ordinary STAFF returned 200 for the same typed group URL, with exact ordered populations [p1,p2] and [p1] respectively. Browser PATCH `/api/project-workspace/group%3Apg054-rewrite-group/projects/pg054-rewrite-project-a-assigned/tasks/pg054-task` returned 200. The real request sent the synthetic ordinary STAFF actor claim while the stored workflow event and management audit attributed the change to the authenticated head. Direct USER and foreign Head reads returned 403 and 404. A separate USER browser context redirected to /dashboard with zero workspace detail requests. Browser and Express correlated matching methods, raw encoded paths, status and actor. The independent readback observed p1's exact task state, the untouched p2 and protected population, the intended event and audit, and equal post-denial state. Synthetic User and Session rows were compared using database-generated row digests, with only Session.lastActiveAt excluded from its projection. Ordered response assertions used the response arrays directly.

| Lane                    | Actor                 | HTTP      | Raw request correlation ID           |
| ----------------------- | --------------------- | --------- | ------------------------------------ |
| Group reader            | pg054-rewrite-head-a  | GET 200   | 44a8d2b7-927e-4e4e-b601-99164e3817d8 |
| Assignment reader       | pg054-rewrite-staff-a | GET 200   | 0e5a8e81-cfb1-4f30-a3ff-ba5a4a981c34 |
| Board operation         | pg054-rewrite-head-a  | PATCH 200 | c6a585f3-ae59-403e-8cd1-01501c766050 |
| USER direct API         | pg054-rewrite-client  | GET 403   | 37dda0c1-3186-44ed-b1e3-7edc462e2feb |
| Foreign head direct API | pg054-rewrite-head-b  | GET 404   | a5158998-e86f-491d-930d-dcb63f6dc3c7 |

The evidence archive includes the standalone raw receipt JSON, Playwright reporter JSON, Next and Express diagnostics, preflight, exits and source-to-archive SHA-256 comparisons. Disabled realtime subscriptions may return 503 on separate portal background endpoints. These are outside workspace detail and did not exercise a live provider.

## Final mocked Chromium dispositions

| Primary case | Selection   | Latest runner      | Mandatory reconcile                                                                                                                                                                                                              |
| ------------ | ----------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T019         | P15-001     | PASS               | A199/V123 verified.                                                                                                                                                                                                              |
| T020         | P15-002     | PASS               | A200/V124 verified.                                                                                                                                                                                                              |
| T021         | PG-054-T021 | PASS               | A201–A207 and V125–V131 verified with separate head, ordinary STAFF, anonymous, ADMIN and SUPERADMIN lanes.                                                                                                                      |
| T022         | PG-054-T022 | PASS on latest run | A208/V132 intermittent across archived attempts. A209–A213 and V133–V137 verified, including actual browser response JSON consumption, stale sentinel rejection and a full second STAFF login.                                   |
| T023         | P15-003     | FAIL               | A214/V138 retained Work-tab locator timeout. An independent run reached the mounted Work link, verified the saved request version and exact phase and task names, and rendered the saved row. The retained failure still stands. |
| T024         | P15-005     | FAIL               | A215/V139 retained exact header predicate failed. An independent 390px run verified typed hold/resume actions, actual header status text and equal measured viewport/page widths. The retained failure still stands.             |
| T025         | PG-054-T025 | PASS               | A216–A222 and V140–V146 verified.                                                                                                                                                                                                |
| T026         | PG-054-T026 | PASS               | A223–A228 and V147–V152 verified.                                                                                                                                                                                                |
| T027         | PG-054-T027 | PASS               | A229–A234 and V153–V158 verified.                                                                                                                                                                                                |
| T028         | PG-054-T028 | PASS               | A235–A240 and V159–V164 verified.                                                                                                                                                                                                |

T022 used separate unmodified transport and positive delivery lanes. The positive delivery lane removed only the old request's abort signal for that isolated browser context and recorded actual HTTP 200, JSON consumption and absence of a stale sentinel after the destination mounted. The unmodified transport lane recorded `net::ERR_ABORTED` in several runs. A separate attempt timed out after 18 seconds waiting for the actual requestfailed event. No forced route abort was accepted as cancellation evidence. The retained intermittent disposition concerns the observation in this browser fixture. It does not establish a production transport defect. V135 verified visible 503 recovery through Try again, and V136 observed old-token removal, old content clearing and the new synthetic account's independent detail projection. Initial teardown attempts exposed the mock's assumption that an authenticated header would be present on the sign-out transition and a case-sensitive Sign In locator error. The final isolated T022 runner exited 0.

T025 archived actual client widths for Overview, Team and Deliverables and the corresponding fractional CSS content widths and row/header geometry. A rounded deliverables client width of 730px corresponded to a 729.96875px CSS content box. The compact layout persisted at that measured content width and switched at 730.9375px while the measured client width was 731px. Responsive checks used the nearest query container, with viewport extent recorded separately. At viewport widths of 559, 560 and 561px the accessible name remained Manage project status while the measured action widths were 36px, 154.78125px and 154.78125px. Real keyboard interaction verified visible enabled menu content, Escape dismissal, exact opener focus and tab containment in the Board column dialog. The held task state observed an actually disabled row control with one dispatch.

T026 verified mounted List and Board, a loaded-task filter, custom column removal and return to the default lane, eligible movement with the typed workspace/project/task path, terminal disabled controls and a failure/recovery sequence. T027 recorded exact note review and both Projects-mount PATCH requests, feedback retained on failure, an updated note, role-sensitive controls and inactive panel removal. T028 observed the exact named and encoded upload, held pending controls, bounded retry with file retained, a real Chromium download event and independently read version bytes, governed review/send and restricted controls. Corrected test-only fixture snapshots, selectors and observation details are retained in separate archived attempts.

The browser support selection `PG-054-S023-S024` ran beside the retained cases' primary evidence and exited successfully on its corrected attempt. It does not change the 32-case primary denominator. Supporting steps and their exact payloads and measured outcomes are captured in the JSON report under `mock-teardown-retained-5e3dd980f2e74a629322a3137ea9bbc4`.

## Final outcome counts

All 32 approved primary selections executed. Latest selection results are 28 passing and four failing. Among 32 implementable unique cases, 27 are PASS, four are FAIL and one is INTERMITTENT. The separate thirty-third case remains contract-deferred. Of 282 scored assertions, 276 verified, four failed, one is intermittent and one remains contract-deferred. Of 205 variants, 200 verified, four failed and one is intermittent. The register supplies exact evidence for each of the 282 assertions, 205 variants, 330 coverage rows and 33 edge rows. The adversarial addendum reconciles all 33 hypotheses, including Q1–Q6. PG-054-C001 and the OPEN PG-028 external-datasource incident remain.
