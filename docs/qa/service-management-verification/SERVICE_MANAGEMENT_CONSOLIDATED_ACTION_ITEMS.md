# Converyn service management and operations team handoff

Independent review copy · 21 December 2026 · owner-approved 440 branch · cb9003a0ff39b5dc6f96eee35b70aeafb69fb88b

**Decision requested.** Prioritize the message-link retention race and assignment focus defect. Assign owners to the remaining findings and approve the disputed business rules before changing expected results. All actions are open. No production change was made.

48 service features across 48 web addresses and 188 API operations. Of 508 registered cases, 339 PASS, 113 FAIL, 0 PARTIAL, 0 BLOCKED, 0 NOT RUN, 56 DEFERRED. Four confirmed defects were reproduced. Failed test cases include legacy assertions and fixture problems. The five linked scenarios passed in direct and browser transport runs. Nine bounded business outcomes were reached. The continuous visible UI and simulated commencement-to-report paths remain incomplete.

All evidence filenames below resolve under docs/qa/service-management-verification/evidence/ unless a report or source file is named. PG identifiers refer to docs/qa/page-verification/phase-2/ and TODO identifiers to docs/qa/security-performance/CONVERYN_CONSOLIDATED_ACTION_ITEMS.md. SVC identifiers cross-reference this verification program. P1 means prioritize before operational acceptance. P2 means schedule a bounded correction, confirmation or evidence improvement. These are review priorities. No owner or deadline was assumed.

## Confirmed defects

### SVC-A-001 · SVC-DEF-001 · Request Inbox deletion · P1

**Evidence.** PG-057 T021 V097 A083–A084. native057.txt · SVC-N057D. A second session committed a message after eligibility was read. Delete returned 204. The request disappeared, messageRequestId became null and one successful deletion audit persisted. A linked message must prevent removal.

**Recommended action.** Make the relationship and eligibility decision atomic through commit. Reject a conflicting removal and preserve the request, message link and audit history.

**Acceptance and regression.** Repeat V097 on PostgreSQL with two sessions. Require 409, original IDs and zero delete success audits. Include rollback, unrelated records, invoice, workflow and concurrent acceptance controls.

### SVC-A-002 · SVC-DEF-002 · Staff assignment validation · P1

**Evidence.** TODO-035 · PG-063 T022 V165 and supporting V164. focus.txt · hold63.txt · SVC-FOCUS. Invalid Project and Staff submissions left focus on an aria-hidden native select with 1px height. The visible control was unfocused. Validation text appeared without a write.

**Recommended action.** Focus the visible invalid combobox and associate its accessible error. Keep the draft intact.

**Acceptance and regression.** For both entry points confirm the actual focused control is visible, keyboard operable and named, the error is announced and there is no mutation until corrected. Verify retry and Escape at 390, 559, 560, 767, 768 and 1440.

### SVC-A-003 · SVC-DEF-003 · Department overview routing columns · P2

**Evidence.** PG-022-F008-A001-T019. widths.txt · support.txt · SVC-WIDTH. At 640 CSS pixels Head, Teams and Services are visible. Created is visible at 1024. The approved page specification hides them through those widths.

**Recommended action.** Apply the documented inclusive thresholds or have the owner supersede the layout contract. Preserve row identity and accessible service counts.

**Acceptance and regression.** Use real header widths at 390, 560, 561, 640, 641, 1024 and 1025. Require hidden through the approved cutoff and visible above. Measure actual gap stacking on the grid.

### SVC-A-004 · SVC-DEF-004 · Department staffing picker · P2

**Evidence.** PG-021-D-001 · PG-021-F001-A015-T001. members.txt · department-member-workflows.spec.ts:154. The detail already lists qa-current. An intentionally stale candidate page returned it again. One Assign Current member button appeared where zero were required. No duplicate database membership was established.

**Recommended action.** Exclude existing IDs when rendering eligible assignments. Preserve the server membership guard.

**Acceptance and regression.** Reintroduce the known member on both candidate pages, after retry and on late response. Require zero assign controls for that ID and exactly one for each eligible peer. Verify a repeated direct assignment cannot add membership twice.

## Improvements, unresolved discrepancies and verification gaps

### SVC-A-101 · Request inbox and client history · P1

**Evidence.** core.txt, real057.txt, warm057.txt, helpers.txt, real059.txt and warm059.txt.

**Action.** Resolve Under Review versus Under Consultation, home and login destinations, post-acceptance chat timing and the exact owner summary.

**Acceptance.** Approve one mapping per stored state and destination. Retain exactly four active requests in the 12-row fixture, including three consultations and one activated request.

**Regression.** Cold and warm owner, waiting, accepted, cancelled and foreign paths. Assert URL, field set, disabled actions, two-owner history and persisted acceptance.

### SVC-A-102 · Project and deliverable contracts · P1

**Evidence.** api.txt TAP 111,113,136,153 and extraApi.txt TAP 36,40,50,79,82,83.

**Action.** Reconcile CLIENT_REVIEW, staffChatId, deliverablePaymentRequired, delivery transitions and file access with the current approved policy.

**Acceptance.** Document exact authorized field sets and count buckets. Ensure owner downloads follow settlement and foreign access remains denied.

**Regression.** Compare settled, unpaid, free, superseded and unrelated files. Recheck counts, details, review decisions and both sides of the delivery transition against independent rows.

### SVC-A-103 · Portal and direct admission · P1

**Evidence.** TODO-019, core.txt, support.txt, helpers.txt, real058.txt, real060.txt, real061.txt, real063.txt.

**Action.** Reconcile stale login routes and permission grants. Finish actor-by-operation coverage where only navigation or a partial write path ran.

**Acceptance.** Each applicable actor reaches the intended page or redirect. Independent direct reads and writes enforce the documented status and preserve protected data.

**Regression.** Visitor, USER, ordinary STAFF, current and former Head, ADMIN grants and SUPERADMIN across own, other-client, linked and unrelated departments.

### SVC-A-104 · Public catalog and service configuration · P2

**Evidence.** core.txt, real060.txt, real061.txt, flow.txt L01 and L05.

**Action.** Investigate delayed details, guest receipt navigation, combined filter resets, catalog cancellation and manager overview. Verify historical package edits.

**Acceptance.** Latest selection alone renders. Valid booking has one receipt. Inactive entries disappear. Existing price and identity follow the approved history contract.

**Regression.** Slow and reversed responses, withdrawal during entry, package rename, changed price, department update, guest retry and logged-in submission.

### SVC-A-105 · Staff and department operations · P1

**Evidence.** PG-004-D-001, TODO-035, support.txt, members.txt, hold63.txt, keys.txt and unassign.txt.

**Action.** Separate fast keyboard behavior from paced interaction. Diagnose dialog Escape, disabled team save, loading feedback, overlap and redirected workload.

**Acceptance.** Correct action opens once by keyboard at every supported width. Escape closes once and returns focus. Retry retains the intended draft and stale responses cannot restore old accounts.

**Regression.** Run original timing and paced input on narrow and desktop widths with actual active elements, new and legacy paths, fresh scope and rejected writes. Preserve PG-021-D-002 and D-003 controls.

### SVC-A-106 · Project reporting and directory · P2

**Evidence.** management.txt, support.txt and history.txt PG-047 through PG-055.

**Action.** Reconcile typed drill-down, navigation, table counts, role labels, dialog behavior, project mutations and stale delivery under the current UI.

**Acceptance.** Document revised selectors only after confirming product behavior. Selected filters, totals, detail identity, ordering and actionable controls agree with independent records.

**Regression.** Equal sort keys across pages, failure then retry, overlapping requests, role changes, review results and keyboard actions at every registered width.

### SVC-A-107 · Audit and billing proof · P2

**Evidence.** PG-016-D-001, related.txt, management.txt, core.txt PG-043.

**Action.** Investigate stale previews, token refresh, drawer teardown and record links. Retain currently passing dialog focus checks.

**Acceptance.** No previous account or obsolete preview remains. Each log entry reaches its intended resource. Retry emits only permitted history.

**Regression.** Test route departure, held then replaced blob, revoked object URL, permission loss, alarm-free retry and exact log search and page results.

### SVC-A-108 · Service conversations and inquiry handoff · P1

**Evidence.** related.txt, warm057.txt, core.txt.

**Action.** Check inquiry reopening, booking-specific files, send and cancellation targets, meeting context and stale navigation. Keep synthetic fixtures isolated.

**Acceptance.** Each action carries the selected booking ID. Delayed responses never overwrite the active thread or move a draft to another client.

**Regression.** Two clients, multiple bookings in one conversation, changed booking during upload, browser reload and reconnect. No historical datasource access.

### SVC-A-109 · Continuous visible UI journey · P1

**Evidence.** flow.txt, linkedBrowser.txt and SERVICE_END_TO_END_VERIFICATION.md.

**Action.** Extend the verified transport journey to actual page controls and role sign-in or test-session restoration with one linked fixture.

**Acceptance.** The same service, request, department, assignment and project reach final client history, Head inbox and reporting without test-supplied application requests.

**Regression.** Compare independent IDs at every step, failed submissions, replacement workload, denied foreign view, completion and unchanged unrelated records.

### SVC-A-110 · Commencement, settlement and reporting · P1

**Evidence.** request-workflow/activation.ts, linkedBrowser.txt and related.txt.

**Action.** Complete the custom quotation journey with a controlled offline provider simulator, stored notifications, ledger and downstream report reconciliation.

**Acceptance.** One valid payment event unlocks only the approved transition. Duplicate and interrupted events cannot duplicate a receipt. Receivables and totals match the final booking.

**Regression.** Underpayment, full payment, duplicate callback, refund, stale approval, rollback, cancelled booking and separate currency totals. No live payment or notification.

### SVC-A-111 · Coverage and fixture maintenance · P2

**Evidence.** failed-observations.tsv, cases.tsv, variants.tsv and linked-routes.tsv.

**Action.** Triage each unsuccessful selection by its cited trace. Repair test setup separately from behavior and reconcile changed contracts before revising expectations.

**Acceptance.** Every failure has a regression, confirmed issue or recorded owner decision. No earlier failure is discarded. Remaining mounted operations have explicit actor, mutation and evidence coverage.

**Regression.** Repeat only affected variants with correlated request, protected row, audit and rollback checks. Preserve cold and warm conditions and conditional helper settings.

### SVC-A-112 · Integration boundaries · P2

**Evidence.** F41–F48, android.txt and SERVICE_COVERAGE_AND_LIMITATIONS.md.

**Action.** Close calendar collision, notification recipient, client history, device handoff and financial projection gaps tied to service operations.

**Acceptance.** No unrelated client data appears. Scheduling uses approved availability and time zones. Stored recipients, calendar records and booking links agree.

**Regression.** Boundary times, overlapping calendars, Head transfer, revoked recipient, mobile device deep link, failed refresh and report reconciliation using synthetic data.

## Product decisions

Each row requires written approval of the stated rule, an exact allowed and denied or boundary example, and a passing regression using the specified inputs. The evidence column preserves each source decision or case ID. PG-051-C004 and PG-052-C001 require one coordinated file-provenance decision with separate page regressions. These are 56 deferred checks. Additional discrepancies in current expectations are handled under SVC-A-101 through SVC-A-112.

| Action                    | Area                                                    | Priority | Evidence               | Decision and acceptance rule                                                           | Required regression                                                               |
| ------------------------- | ------------------------------------------------------- | -------- | ---------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| SVC-A-D016-F001-A008-T003 | /billing-logs                                           | P2       | PG-016-F001-A008-T003  | Choose proof preview failure feedback and retry.                                       | Return a failed blob, retry with a valid image and confirm no stale preview.      |
| SVC-A-D017-F001-A010-T002 | /booked-services                                        | P2       | PG-017-F001-A010-T002  | Choose the close-focus destination on direct booking links without an opener.          | Test Escape with a visible and a missing row.                                     |
| SVC-A-D021-C001           | /departments                                            | P2       | PG-021-C001            | Choose atomic bulk team removal or explicit per-member results.                        | Inject a mid-batch failure and reconcile membership, routing and audit rows.      |
| SVC-A-D022-C001           | /departments/overview                                   | P2       | PG-022-C001            | Define malformed department responses.                                                 | Try a missing list and an invalid row and check error, retry and retained state.  |
| SVC-A-D022-C002           | /departments/overview                                   | P2       | PG-022-C002            | Set department overview size and pagination expectations.                              | Compare totals at zero, one page and one over the approved limit.                 |
| SVC-A-D042-C001           | /module/project-management/logs                         | P2       | PG-042-C001            | Define searchable project audit text.                                                  | Compare approved and restricted terms across two projects.                        |
| SVC-A-D042-C002           | /module/project-management/logs                         | P2       | PG-042-C002            | Specify malformed log payload behavior.                                                | Return bad keys and verify retry and clearing.                                    |
| SVC-A-D042-C003           | /module/project-management/logs                         | P2       | PG-042-C003            | Decide live or pinned history navigation.                                              | Insert between pages and compare IDs and counts.                                  |
| SVC-A-D043-C001           | /module/service-operations/logs                         | P1       | PG-043-C001            | Decide whether a request log opens the exact record or only its overview.              | Follow authorized and forbidden links.                                            |
| SVC-A-D043-C002           | /module/service-operations/logs                         | P2       | PG-043-C002            | Decide future date cutoffs.                                                            | Compare explicit future end with server as-of and expiry.                         |
| SVC-A-D043-C003           | /module/service-operations/logs                         | P1       | PG-043-C003            | Set permissible workflow billing fields for logs.                                      | Compare raw projections for each actor.                                           |
| SVC-A-D043-C004           | /module/service-operations/logs                         | P2       | PG-043-C004            | Choose pinned or live service log pagination.                                          | Insert and expire rows between pages.                                             |
| SVC-A-D044-C001           | /module/service-operations/workload                     | P2       | PG-044-C001            | Decide if late Sunday allocations count.                                               | Compare Sunday midnight, midday and following Monday UTC.                         |
| SVC-A-D044-C002           | /module/service-operations/workload                     | P2       | PG-044-C002            | Define revocation clearing time.                                                       | Revoke between reads and observe visible and cached data.                         |
| SVC-A-D044-C003           | /module/service-operations/workload                     | P2       | PG-044-C003            | Define equal-name staff ordering.                                                      | Verify duplicate labels across page cuts with distinct employee IDs.              |
| SVC-A-D047-T024           | /project-management                                     | P2       | PG-047-T024            | Choose shared or independent snapshots across metadata, count, list and drawer.        | Interleave one department update and reconcile identities.                        |
| SVC-A-D047-T025           | /project-management                                     | P1       | PG-047-T025            | Decide on Head email and duplicate employee fields.                                    | Compare exact authorized department keys and denied responses.                    |
| SVC-A-D047-T026           | /project-management                                     | P2       | PG-047-T026            | Choose the tie key and collation for equivalent names.                                 | Sort accented equal names in both directions across page boundaries.              |
| SVC-A-D048-C001           | /project-management/departments/[departmentId]/projects | P1       | PG-048-C001            | Require coherent department header, list and drawer or allow separate instants.        | Commit a transfer between reads.                                                  |
| SVC-A-D048-C002           | /project-management/departments/[departmentId]/projects | P1       | PG-048-C002            | Approve Head email and project description projection.                                 | Verify exact keys against organization and local viewers.                         |
| SVC-A-D048-C003           | /project-management/departments/[departmentId]/projects | P2       | PG-048-C003            | Define stale drawer behavior on a department switch.                                   | Delay both requests and deliver them in reverse.                                  |
| SVC-A-D049-C001           | /project-management/overview                            | P1       | PG-049-C001            | Decide cross-page snapshot guarantees for directory and overview.                      | Change assignment between reads.                                                  |
| SVC-A-D049-C002           | /project-management/overview                            | P1       | PG-049-C002            | Approve ranked employee identity fields.                                               | Compare exact permitted keys for each viewer.                                     |
| SVC-A-D049-C003           | /project-management/overview                            | P2       | PG-049-C003            | Define incomplete legacy plan handling.                                                | Compare SQL null, JSON null and omitted tasks.                                    |
| SVC-A-D050-C001           | /projects                                               | P1       | PG-050-C001            | Resolve STAFF client-project page admission against the API denial.                    | Test direct and menu navigation.                                                  |
| SVC-A-D050-C002           | /projects                                               | P2       | PG-050-C002            | Decide if description, request IDs and staff initials belong in the client list.       | Assert raw keys.                                                                  |
| SVC-A-D050-C003           | /projects                                               | P2       | PG-050-C003            | Define retained rows and unavailable KPIs on refresh failure.                          | Test same and changed accounts.                                                   |
| SVC-A-D051-C001           | /projects/[id]                                          | P1       | PG-051-C001            | Limit note author and attachment fields by participant.                                | Compare client, team and Head projections.                                        |
| SVC-A-D051-C002           | /projects/[id]                                          | P1       | PG-051-C002            | Decide cancellation for missing request or Head.                                       | Compare linked, unlinked and transferred cases.                                   |
| SVC-A-D051-C003           | /projects/[id]                                          | P2       | PG-051-C003            | Specify tie ordering for reviews and change requests.                                  | Seed equal timestamps and compare latest decisions.                               |
| SVC-A-D051-C004           | /projects/[id]                                          | P1       | PG-051-C004            | Define deliverable file provenance across requests.                                    | Verify public-to-client flag and linked ownership separately.                     |
| SVC-A-D052-C001           | /projects/[id]/deliverables/[milestoneId]               | P1       | PG-052-C001            | Resolve current-file provenance jointly with PG-051-C004.                              | Compare mismatched milestone and booking links.                                   |
| SVC-A-D052-C002           | /projects/[id]/deliverables/[milestoneId]               | P2       | PG-052-C002            | Choose delivery version pinning between metadata, file and review.                     | Replace a file mid-flow.                                                          |
| SVC-A-D052-C003           | /projects/[id]/deliverables/[milestoneId]               | P2       | PG-052-C003            | Define review selection and lost acknowledgement.                                      | Repeat a decision after an identical timestamp and interrupted response.          |
| SVC-A-D053-C001           | /project-workspace                                      | P1       | PG-053-C001            | Decide assigned employee access after deactivation.                                    | Compare retained assignment, changed account and fresh reads.                     |
| SVC-A-D053-C002           | /project-workspace                                      | P2       | PG-053-C002            | Define global most-active ranking versus recent subset.                                | Seed an old highly active project beyond the cutoff.                              |
| SVC-A-D053-C003           | /project-workspace                                      | P2       | PG-053-C003            | Define mutation replay after commit.                                                   | Interrupt the acknowledgement and reconcile project, event and log cardinality.   |
| SVC-A-D054-C001           | /project-workspace/[id]                                 | P2       | PG-054-C001            | Choose explicit reload or durable replay for workspace mutations.                      | Fail the response read after commit and compare the retried writes.               |
| SVC-A-D055-C001           | /project-workspace/overview                             | P2       | PG-055-C001            | Resolve identical deadline sort keys.                                                  | Compare exact ordering across repeated reads.                                     |
| SVC-A-D055-C002           | /project-workspace/overview                             | P2       | PG-055-C002            | Specify invalid 200 overview handling.                                                 | Compare malformed totals, unavailable state and valid recovery.                   |
| SVC-A-D057-C001           | /request-inbox                                          | P1       | PG-057-C001            | Choose retained or cleared inbox data on failed refresh.                               | Test 5xx, denial and committed decision with lost response.                       |
| SVC-A-D058-C001           | /request-inbox/overview                                 | P2       | PG-058-C001            | Require coherent overview or accept statement snapshots.                               | Compare committed and rolled-back writer across totals and recents.               |
| SVC-A-D058-C002           | /request-inbox/overview                                 | P1       | PG-058-C002            | Decide whether an old department header may remain on denial.                          | Compare 403, successful refresh and replacement.                                  |
| SVC-A-D058-C003           | /request-inbox/overview                                 | P1       | PG-058-C003            | Approve overview contact fields or narrower projection.                                | Compare raw recent records and displayed fields.                                  |
| SVC-A-D059-C001           | /service-requests                                       | P1       | PG-059-C001            | Align client cancel visibility with unaccepted state and financial restrictions.       | Test accepted and unclaimed statuses with and without receipts.                   |
| SVC-A-D059-C002           | /service-requests                                       | P2       | PG-059-C002            | Decide loaded-page versus globally resolved owner links.                               | Open an off-page ID and a foreign ID.                                             |
| SVC-A-D059-C003           | /service-requests                                       | P1       | PG-059-C003            | Specify stale history after refresh failure.                                           | Compare transient error, hard denial and changed account.                         |
| SVC-A-D060-C001           | /services                                               | P2       | PG-060-C001            | Choose ID or slug precedence or disjoint namespaces.                                   | Use two active rows with cross-namespace collision.                               |
| SVC-A-D060-C002           | /services                                               | P2       | PG-060-C002            | Define the collation tie case or retire the equal-name requirement given unique names. | Verify deterministic page boundaries.                                             |
| SVC-A-D060-C003           | /services                                               | P2       | PG-060-C003            | Decide admission time when the last eligible Head changes.                             | Compare held submission and fresh retry after transfer.                           |
| SVC-A-D061-C001           | /services/overview                                      | P1       | PG-061-C001            | Specify coherent management catalog snapshots.                                         | Compare child and parent changes under commit and rollback.                       |
| SVC-A-D061-C002           | /services/overview                                      | P2       | PG-061-C002            | Define malformed successful services payload handling.                                 | Check explicit error, retry and clearing.                                         |
| SVC-A-D063-C001           | /staff-workload                                         | P2       | PG-063-C001 · TODO-036 | Set semantics and audit count for repeated capacity writes.                            | Compare same key, competing writers and lost acknowledgement.                     |
| SVC-A-D063-C002           | /staff-workload                                         | P1       | PG-063-C002 · TODO-037 | Define in-flight authority and former staff projection.                                | Transfer during an admitted request and compare fresh access and returned fields. |
| SVC-A-D063-C003           | /staff-workload                                         | P2       | PG-063-C003 · TODO-038 | Choose schedule source and leave effect on manual capacity.                            | Compare full and partial days with independent week totals.                       |
| SVC-A-D063-C004           | /staff-workload                                         | P1       | PG-063-C004 · TODO-039 | Choose clearing or visibly stale workload after malformed success.                     | Verify recovery and confidentiality across a user switch.                         |

## Unsuccessful executable cases by primary action

Each listed case requires follow-up. Match the case prefix in failed-observations.tsv to retrieve the specific failing variant, log line and observed result. Cross-cutting evidence work also falls under SVC-A-111.

| Action    | Cases                                                                                                                                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SVC-A-001 | SVC-N057D                                                                                                                                                                                                                                                                                                                                                    |
| SVC-A-002 | SVC-FOCUS                                                                                                                                                                                                                                                                                                                                                    |
| SVC-A-003 | SVC-WIDTH                                                                                                                                                                                                                                                                                                                                                    |
| SVC-A-004 | SVC-J347                                                                                                                                                                                                                                                                                                                                                     |
| SVC-A-101 | SVC-RREAL057, SVC-RREAL059, SVC-B001, SVC-B004, SVC-B012, SVC-B040, SVC-B041, SVC-B043, SVC-B049, SVC-B050, SVC-B051, SVC-B056, SVC-B057, SVC-B058, SVC-B075                                                                                                                                                                                                 |
| SVC-A-102 | SVC-T025, SVC-T026, SVC-T028, SVC-T030, SVC-T039, SVC-T041, SVC-T047, SVC-T048                                                                                                                                                                                                                                                                               |
| SVC-A-103 | SVC-B042, SVC-B089, SVC-B091, SVC-P149, SVC-P158, SVC-P207, SVC-P216, SVC-H356                                                                                                                                                                                                                                                                               |
| SVC-A-104 | SVC-B028, SVC-B033, SVC-B038, SVC-B039, SVC-B085, SVC-B090, SVC-B100, SVC-B105, SVC-P165, SVC-P167, SVC-P168, SVC-P171                                                                                                                                                                                                                                       |
| SVC-A-105 | SVC-B127, SVC-B131, SVC-B132, SVC-B133, SVC-P139, SVC-P141, SVC-P142, SVC-P143, SVC-P148, SVC-P151, SVC-P152, SVC-P153, SVC-P155, SVC-J346, SVC-J352                                                                                                                                                                                                         |
| SVC-A-106 | SVC-P178, SVC-P179, SVC-P181, SVC-P182, SVC-P183, SVC-P185, SVC-P187, SVC-P188, SVC-P194, SVC-P197, SVC-P198, SVC-P199, SVC-P200, SVC-P201, SVC-P202, SVC-P203, SVC-P204, SVC-P205, SVC-P208, SVC-P209, SVC-P211, SVC-P212, SVC-P214, SVC-P215, SVC-P217, SVC-P222, SVC-P223, SVC-P225, SVC-P226, SVC-G315, SVC-G320, SVC-G331, SVC-G332, SVC-G338, SVC-G340 |
| SVC-A-107 | SVC-B066, SVC-P137, SVC-P228, SVC-X258, SVC-X261, SVC-G327                                                                                                                                                                                                                                                                                                   |
| SVC-A-108 | SVC-X269, SVC-X274, SVC-X275, SVC-X277, SVC-X285, SVC-X287, SVC-X289, SVC-X291, SVC-X297, SVC-X307                                                                                                                                                                                                                                                           |

## Review limits

A passing page or warmed route cannot establish an entire business lifecycle. Keep historical evidence and the qualified final assessment intact. PG-028 remediation and its historical external datasource are excluded. Its prior removal from planning does not establish incident or defect closure. No deployment, live billing, notification delivery or general penetration or performance testing is proposed here.
