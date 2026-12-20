# Converyn consolidated action items and improvement register

20 December 2026 · Independent review copy  
Branch `440-testsec-security-penetration-performance-and-reliability-phases`  
Evidence revision `fd650f9d8c57b59867cfd31d23c8960771852ead`

## 1. Executive summary

**46 unique actions. Program disposition remains PARTIAL — QUALIFIED CONSOLIDATED ASSESSMENT COMPLETE.** The immediate action is a responsible-owner review of the open PG-028 datasource incident using retained evidence only. The confirmed application defect is PG-028-D-001, where a deleting viewer still saw archived content. No additional confirmed vulnerability or production defect follows from the fixture failures or incomplete assessments.

The register contains one confirmed application defect, one historical incident, nine security assessment or control gaps, five performance optimizations, two accessibility and usability items, three reliability items, seven QA corrections and verification needs, eight product decisions, five database and finance actions and five additional benchmarking requirements. The seven QA items include three direct test corrections, one lab-policy verification and three infrastructure or evidence requirements.

**How to use this document.** Section 3 is the decision index. Section 4 carries the evidence, owner proposal and acceptance conditions for each ID. Section 5 preserves the measured starting points. Sections 6–10 describe scope, order and sign-off. Action owners are suggested roles only. All work described is prospective. This document grants no execution authority.

## 2. Priority summary

P0 means immediate owner attention. P1 means high priority because the issue affects a user outcome, money, privacy or important assurance. P2 means medium priority for narrower uncertainty or a dependent follow-up. P3 means lower priority beyond the bounded scope. These are proposed sequencing priorities. They do not assign vulnerability severity, deadlines or permission to start blocked work.

| Category                                  |  P0 |  P1 |  P2 |  P3 | Total |
| ----------------------------------------- | --: | --: | --: | --: | ----: |
| A · Application defects                   |   0 |   1 |   0 |   0 |     1 |
| B · Security controls and assessment gaps |   0 |   7 |   2 |   0 |     9 |
| C · Performance optimization              |   0 |   3 |   2 |   0 |     5 |
| D · Accessibility and usability           |   0 |   2 |   0 |   0 |     2 |
| E · Reliability and recovery              |   0 |   0 |   2 |   1 |     3 |
| F · Test fixtures and QA infrastructure   |   0 |   6 |   1 |   0 |     7 |
| G · Product contracts                     |   0 |   3 |   5 |   0 |     8 |
| H · Database and financial verification   |   0 |   4 |   1 |   0 |     5 |
| I · Additional benchmarking               |   0 |   0 |   5 |   0 |     5 |
| J · Historical incidents                  |   1 |   0 |   0 |   0 |     1 |
| **Total**                                 |   1 |  26 |  18 |   1 |    46 |

1 OPEN · 8 REQUIRES PRODUCT DECISION · 1 PENDING FIX · 9 REQUIRES INVESTIGATION · 14 PENDING VERIFICATION · 6 BLOCKED · 7 DEFERRED.

## 3. Master action register

Each ID has one primary category. Evidence codes link to reports and are expanded in Section 10. Short labels in this table are supplemented by the full acceptance and regression conditions below.

| Action ID | Category | Module                      | Issue / Requirement                                | Priority | Status                    | Recommended Action                                                                                                                               | Acceptance Criteria                                                                                                                    | Evidence Reference                                                                                          |
| --------- | -------- | --------------------------- | -------------------------------------------------- | -------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| TODO-001  | J        | Incident response           | Disposition of historical datasource contact       | P0       | OPEN                      | Review retained command, configuration and change records without reconnecting.                                                                  | Owner signs scope, impact, uncertainty and remaining containment actions                                                               | PG-028 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T025 and phase ledger    |
| TODO-002  | G        | Service archive             | Define archive and continuous chat semantics       | P1       | REQUIRES PRODUCT DECISION | Specify list, detail, hide, revisit and later-message behavior per viewer.                                                                       | Approve examples for active, archived, hidden and newly active threads for both participants.                                          | PG-028-C003 / T030 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T030         |
| TODO-003  | A        | Service messages            | Correct per-viewer deletion visibility             | P1       | PENDING FIX               | Align archive listing and detail with the viewer marker and approved lifecycle.                                                                  | Owner list excludes the hidden thread and detail returns 404 under the retained contract                                               | PG-028-D-001 / T012 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T012        |
| TODO-004  | F        | Messages browser            | Reconcile archived rail fixtures                   | P1       | REQUIRES INVESTIGATION    | Trace mock state, accessible control names and routing against approved archive semantics.                                                       | Four actor and width variants reach intended archive, read, delete and revisit steps or retain explicit failures.                      | PG-028 T011 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T011                |
| TODO-005  | G        | Internal chat               | Define concurrent pair creation and retry          | P2       | REQUIRES PRODUCT DECISION | Decide permitted roles, winner, conflict and replay responses.                                                                                   | Signed table defines response and persisted conversation count for each pair and retry.                                                | PG-028-C001 / T026 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T026         |
| TODO-006  | G        | Project chat                | Define replay after completion                     | P2       | REQUIRES PRODUCT DECISION | Specify receipt, visibility and replay behavior for previously accepted versus new messages.                                                     | Approve status, message count and history for each ordering.                                                                           | PG-028-C002 / T027 · [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T027         |
| TODO-007  | G        | Overtime                    | Set authority and validation precedence            | P1       | REQUIRES PRODUCT DECISION | Decide normal, absent or ineligible head, transfer, fallback, self-review, rejection and override cases.                                         | Sign off actor, grant, state, decision, status, error precedence, timestamps and audit attribution for each branch.                    | QA-94760-01 · [OT](QA-94760-01_RECONCILIATION.md) · Why the messages differ                                 |
| TODO-008  | F        | Leave regression            | Rebuild the interrupted approval scenario          | P1       | PENDING VERIFICATION      | Separate valid reviewer, insufficient grant, wrong actor and overlap fixtures                                                                    | All branches have approved oracles and the formerly unreached assertions have recorded results                                         | QA-94760-01 · [OT](QA-94760-01_RECONCILIATION.md) · Native decision lanes                                   |
| TODO-009  | F        | Payroll migrations          | Restore staged readiness coverage                  | P1       | PENDING VERIFICATION      | Identify the intended staged schema boundary and correct prerequisites without substituting full-history results.                                | Record migration versions, table availability and actual readiness and traffic assertions                                              | QA-65046-01 · [S02](SEC02_EXECUTION.md) · QA-65046-01                                                       |
| TODO-010  | F        | Lab role policies           | Verify fixture parity and least privilege          | P1       | PENDING VERIFICATION      | Document creation order, permitted synthetic recipients and exact page grants                                                                    | Fresh setup demonstrates required grants, retained row security, permitted notification and denied unrelated access                    | Closure runs 2–4 · [OT](QA-94760-01_RECONCILIATION.md) · Pilot discrepancies                                |
| TODO-011  | F        | Runner custody              | Verify the final runner revision end to end        | P1       | PENDING VERIFICATION      | Plan an authorized replay with exact source, image, dependency, runner and manifest identities.                                                  | Each applicable lane has its own exit, complete predicate log and ownership proof                                                      | FINAL §18 · [COV](FINAL_COVERAGE_AND_LIMITATIONS.md) · Manifest interpretation                              |
| TODO-012  | F        | Browser evidence            | Close future interruption evidence gaps            | P2       | PENDING VERIFICATION      | Preserve partial runs and capture stage witnesses before teardown on future exits.                                                               | Each new run has pre/post traffic and inventory evidence or a marked incomplete interval                                               | PERF-01 interrupted runs · [UI](PERF01_FRONTEND_BENCHMARK.md) · Reconciliation and populated pages          |
| TODO-013  | F        | Scanner isolation           | Establish scanner-specific admission               | P1       | BLOCKED                   | Require an independently reviewed observer-specific allowlist, ownership and isolation evidence before admission.                                | Reviewer records target, port, origin, proxy, database identity, resource ceilings, isolation, inert providers and teardown witnesses  | SEC-01 / SEC-05 · [S01](SEC01_FULL_STACK_READINESS_REPORT.md) · Isolated observer run                       |
| TODO-014  | B        | Application source          | Complete independent source assessment             | P1       | BLOCKED                   | Obtain a permitted independent source review covering frontend, API, middleware, libraries, Prisma and deployment configuration.                 | Retain reviewed revision, rule versions, file scope, exclusions, parse failures, reviewed findings and dispositions.                   | GAP-02-01 / SEC-02 · [S02](SEC02_EXECUTION.md) · Comprehensive request blocked                              |
| TODO-015  | B        | Dependencies                | Reconcile package and image advisories             | P1       | BLOCKED                   | Request an authorized inventory and advisory assessment of direct, transitive, development, OS, container and deployment components.             | Record lock and image digests, advisory database date, exclusions, affected paths, triage and fix availability.                        | GAP-03-01 / SEC-03 · [S03](SEC03_EXECUTION.md) · Comprehensive request blocked                              |
| TODO-016  | B        | Secret exposure             | Obtain confidential coverage disposition           | P1       | BLOCKED                   | Require a permitted confidential review of repository, configuration, CI and historical scope                                                    | Owner documents included files and commits, exclusions, redacted findings and containment decisions where applicable.                  | GAP-04-01 / SEC-04 · [S04](SEC04_EXECUTION.md) · Comprehensive request blocked                              |
| TODO-017  | B        | Passive web review          | Obtain authorized passive assessment evidence      | P1       | BLOCKED                   | Maintain hold until separately permitted and independently admitted                                                                              | Retain approved scope, scanner version, observed requests, exclusions, alerts and triage decisions.                                    | SEC-05 / ZAP · [S05](SEC05_PASSIVE_SECURITY_ASSESSMENT.md) · Passive hold                                   |
| TODO-018  | B        | Independent security review | Resolve active assessment coverage gap             | P1       | BLOCKED                   | Keep the gap open pending a separately permitted independent assessment and documented scope.                                                    | Require reviewer sign-off on rules of engagement, boundaries, tested coverage, omissions and redacted results.                         | SEC-06 scope exclusion · [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §9                                     |
| TODO-019  | B        | Access control              | Complete uncovered actor and write decisions       | P1       | PENDING VERIFICATION      | Map remaining supported writes, administrative workload, department changes, private fields and attachment ownership across applicable personas. | Each applicable action has allowed and denied evidence, exact response fields, database and audit effects or explicit deferred reason. | SEC-07 / S1–S4 · [S07](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) · Additional backend variants    |
| TODO-020  | B        | Media                       | Verify image and file handling contracts           | P2       | PENDING VERIFICATION      | Define approved synthetic media examples, permitted operations and metadata projections.                                                         | Record exact outcomes for allowed and denied grants, content acceptance and absence of private metadata.                               | S6 · [MAP](SECURITY_COVERAGE_MATRIX.md) · S6                                                                |
| TODO-021  | B        | Integrations                | Verify inert provider boundaries                   | P1       | PENDING VERIFICATION      | Review supported origin, schema and delivery behavior using approved inert fixtures only.                                                        | Document valid and invalid decisions, no remote delivery and no duplicate side effects                                                 | S7 · [MAP](SECURITY_COVERAGE_MATRIX.md) · S7                                                                |
| TODO-022  | B        | Public routes               | Reconcile publication and status exposure          | P2       | PENDING VERIFICATION      | Match documented public endpoints and allowed fields with the approved route inventory.                                                          | Every scoped route has an owner, access designation, field contract and discrepancy disposition.                                       | S8 · [MAP](SECURITY_COVERAGE_MATRIX.md) · S8                                                                |
| TODO-023  | C        | Staff Workload              | Reduce script and main-thread cost                 | P1       | REQUIRES INVESTIGATION    | Profile long tasks and component commits before splitting inactive bundles or deferring panels                                                   | Proposed median TBT ≤400 ms per viewport and mobile JS time ≤850 ms.                                                                   | OPT-01 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-01                                                |
| TODO-024  | C        | Attendance                  | Stabilize check-in layout                          | P1       | REQUIRES INVESTIGATION    | Trace shifts during status, history and font loading                                                                                             | Proposed median CLS ≤0.10 per viewport with no displaced primary control.                                                              | OPT-02 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-02                                                |
| TODO-025  | C        | Request Inbox               | Reduce rendering and redundant fetching            | P1       | REQUIRES INVESTIGATION    | Trace initiators, refresh scheduling and component work before deduplicating or narrowing rerenders.                                             | Proposed desktop median TBT ≤350 ms and one initial list fetch per filter key before intentional refresh.                              | OPT-03 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-03                                                |
| TODO-026  | C        | Shared assets               | Evaluate render-blocking resources                 | P2       | REQUIRES INVESTIGATION    | Identify critical CSS and font costs                                                                                                             | Proposed ≥5% median FCP gain on affected profiles without CLS or LCP regression over 5%.                                               | OPT-05 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-05                                                |
| TODO-027  | C        | Request listing             | Investigate latency variation and sort cost        | P2       | REQUIRES INVESTIGATION    | Separate connection startup, query, serialization and transport time before considering index changes.                                           | Proposed serial median ≤35 ms, already met in this sample, and 100% correct responses                                                  | OPT-07 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-07                                                |
| TODO-028  | D        | Shared controls             | Resolve accessible names and contrast              | P1       | REQUIRES INVESTIGATION    | Identify affected elements, review design tokens and align visible labels and accessible names where confirmed.                                  | Proposed zero affected audit failures on six combinations with correct names and keyboard access.                                      | OPT-04 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-04                                                |
| TODO-029  | E        | Realtime messaging          | Bound retries and restore one subscription         | P2       | REQUIRES INVESTIGATION    | Review reconnect pacing, unmount cancellation and fallback against a simulated dependency.                                                       | Proposed ≤3 attempts in first 10 s, zero orphan subscriptions, one active stream within 30 s after restoration and no duplicates.      | OPT-06 · [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-06                                                |
| TODO-030  | H        | Payroll                     | Verify populated payroll authorization and release | P1       | PENDING VERIFICATION      | Define approved synthetic payroll, personal payslip, reporting, export and release cases with separation of duties.                              | Owner-only detail, denied peer and unauthorized admin access, independent approval and reconciled snapshots and audit entries.         | S5 / SEC-07 · [S07](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) · Financial variants                |
| TODO-031  | H        | Billing                     | Verify posted invoices and collections             | P1       | PENDING VERIFICATION      | Prepare owned synthetic issuance, adjustment, collection and cancellation states.                                                                | Issued, paid and outstanding amounts agree across lists, detail, reports, receipts and independent rows                                | S5 / SEC-07 · [API](PERF02_API_BENCHMARK.md) · Populated read profile                                       |
| TODO-032  | H        | Payments                    | Reconcile approval and duplicate settlement        | P1       | PENDING VERIFICATION      | Model supported synthetic payment lifecycle, independent approvals, receipt loss and retry with no live provider.                                | One authorized settlement per logical payment with matching obligation, receipt, ledger and audit history                              | S5 / S7 · [GAPS](REMAINING_VERIFICATION_GAPS.md) · SEC-07                                                   |
| TODO-033  | H        | Native PostgreSQL           | Attribute query costs and reconcile statistics     | P2       | PENDING VERIFICATION      | Capture before and after opaque query-ID statistics with buffers, role and fixture cardinality.                                                  | Deltas for calls, execution and blocks reconcile to the five query families with unmatched activity explained.                         | PERF-04 / P4 · [DB](PERF04_DATABASE_BENCHMARK.md) · Populated native query profile                          |
| TODO-034  | H        | Financial concurrency       | Compare serial and concurrent financial writes     | P1       | DEFERRED                  | Specify a separately approved paired payroll and payment workload with serial controls and owner readback.                                       | Each approved ordering reconciles final rows, totals, audit order, retries, lock waits, conflict responses and rollback                | PERF-04 / S5 · [DB](PERF04_DATABASE_BENCHMARK.md) · Contention and recovery                                 |
| TODO-035  | D        | Workload dialogs            | Resolve keyboard navigation and visible focus gaps | P1       | REQUIRES INVESTIGATION    | Trace entry, focus and removal flows independently of successful direct dialog setup.                                                            | All six widths reach the intended dialogs and details                                                                                  | PG-063 H020–H022 · [H63](../page-verification/phase-2/PG-063/PG-063_FINAL_VERIFICATION.md) · T020–T022      |
| TODO-036  | G        | Workload capacity           | Decide duplicate write and audit semantics         | P2       | REQUIRES PRODUCT DECISION | Choose latest accepted write or deduplication and define audit ordering.                                                                         | Approve response, final compound-key row and audit count for each ordering.                                                            | PG-063-C001 / A099 · [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C001      |
| TODO-037  | G        | Workload privacy            | Define in-flight authorization and exposed fields  | P1       | REQUIRES PRODUCT DECISION | Define the authorization instant and minimum former or transferred assignee projection.                                                          | Approve allowed keys and disposition of in-flight and subsequent reads.                                                                | PG-063-C002 / A100 · [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C002      |
| TODO-038  | G        | Capacity planning           | Select schedule and leave sources                  | P2       | REQUIRES PRODUCT DECISION | Choose schedule source, manual versus derived capacity, partial-day and time-zone handling.                                                      | Approve example daily and weekly values including daylight-saving boundaries where applicable.                                         | PG-063-C003 / A101 · [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C003      |
| TODO-039  | G        | Workload recovery           | Decide malformed success handling                  | P2       | REQUIRES PRODUCT DECISION | Choose clearing or visibly retaining last valid data with confidentiality rules.                                                                 | Approve visible status, field retention, retry and current-account restoration rules.                                                  | PG-063-C004 / A102–A103 · [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C004 |
| TODO-040  | I        | Browser benchmarking        | Establish comparable cache and rendering profiles  | P2       | PENDING VERIFICATION      | Collect matched fresh and warm distributions for login, workload and priority pages                                                              | At least three valid runs per agreed route, viewport and cache state with median, range, payloads, DOM, component trace and audit IDs. | PERF-01 / P1 · [UI](PERF01_FRONTEND_BENCHMARK.md) · Populated priority pages                                |
| TODO-041  | I        | Staged stress               | Define safe response to gradual load               | P2       | DEFERRED                  | Seek a distinct approved staged profile with admission checks, rates, resource limits and recovery budget.                                       | Retain per-stage correctness, latency, resource and connection use, stop reason and readiness evidence.                                | PERF-03 / P3 · [PLAN](PERFORMANCE_TEST_PLAN.md) · P3                                                        |
| TODO-042  | I        | Spike response              | Evaluate transient burst recovery                  | P2       | DEFERRED                  | Define a separately approved short burst and return-to-baseline profile.                                                                         | Document agreed burst, maximum observed latency, queue behavior, errors, restoration interval and state comparison.                    | PERF-03 / P3 · [PLAN](PERFORMANCE_TEST_PLAN.md) · P3                                                        |
| TODO-043  | I        | Endurance                   | Assess sustained resource behavior                 | P2       | DEFERRED                  | Define an independently approved duration and rate with resource trend monitoring.                                                               | Provide time series for memory, connections, latency, errors, maintenance activity and final state within agreed limits.               | PERF-03 / P3 · [PLAN](PERFORMANCE_TEST_PLAN.md) · P3                                                        |
| TODO-044  | I        | Service capacity            | Define evidence for capacity and latency budgets   | P2       | DEFERRED                  | Agree demand mix, representative data, infrastructure assumptions and service objectives before any authorized capacity study.                   | Document sample adequacy, tail estimates only where supported, hardware, bottlenecks, limits and untested ranges                       | PERF-02 / PERF-03 · [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §§11–13                                     |
| TODO-045  | E        | Request recovery            | Trace cancellation and retry through persistence   | P2       | DEFERRED                  | Define a future approved trace across client, API and database with explicit cancellation semantics.                                             | Correlate final request, transaction and session states                                                                                | REL-01 / Q5 · [REL](REL01_RECOVERY_VERIFICATION.md) · Additional recovery checks                            |
| TODO-046  | E        | Service resilience          | Define availability and recovery evidence          | P3       | DEFERRED                  | Agree recovery objectives and separately scoped dependency, restore and failover exercises before making availability claims.                    | Owner-approved recovery time and recovery point objectives have matched evidence or explicit unsupported status.                       | REL-01 / R1 · [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §14                                               |

## 4. Detailed action-item records

The problem and evidence fields describe the outstanding requirement and its baseline. Where causal evidence is absent, possible explanations are hypotheses requiring investigation. Every acceptance criterion is prospective. Preserve prior outcomes even if a future variant passes.

### TODO-001 · Disposition of historical datasource contact

**J · Historical incidents** / Incident response  
**OPEN** · **P0** — External effects remain unknown.  
**Finding** — PG-028 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — A migration selected an external pooler when DIRECT_URL was missing. Zero pending or applied migrations were reported. Later local checks cannot establish impact.
- **Recommended action** — Review retained command, configuration and change records without reconnecting.
- **Expected outcome** — Establish impact and accountable disposition.
- **Acceptance** — Owner signs scope, impact, uncertainty and remaining containment actions. Keep OPEN until recorded.
- **Regression verification** — Review independent target checks for both datasource variables using synthetic records only.
- **Dependencies** — Retained custody records
- **Suggested owner** — Incident owner and data custodian
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T025 and phase ledger

### TODO-002 · Define archive and continuous chat semantics

**G · Product contracts** / Service archive  
**REQUIRES PRODUCT DECISION** · **P1** — Deletion behavior depends on viewer rules.  
**Finding** — PG-028-C003 / T030 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — No selected lifecycle scenario settled archive projection versus continuous conversation history.
- **Recommended action** — Specify list, detail, hide, revisit and later-message behavior per viewer.
- **Expected outcome** — Give API and browser a shared contract.
- **Acceptance** — Approve examples for active, archived, hidden and newly active threads for both participants.
- **Regression verification** — Map each transition to list and direct-detail expectations.
- **Dependencies** — Product and privacy review
- **Suggested owner** — Messaging product owner
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T030

### TODO-003 · Correct per-viewer deletion visibility

**A · Application defects** / Service messages  
**PENDING FIX** · **P1** — Deleted history remained visible to the deleting viewer.  
**Finding** — PG-028-D-001 / T012 · **Confirmed defect severity** — No formal rating stated in the cited defect record.

- **Problem and evidence** — Two authorized deletes returned 200 and left one marker. The owner list still included the thread and detail returned 200 instead of 404. Cause unverified.
- **Recommended action** — Align archive listing and detail with the viewer marker and approved lifecycle.
- **Expected outcome** — Restore per-viewer hiding without losing history.
- **Acceptance** — Owner list excludes the hidden thread and detail returns 404 under the retained contract. Other participant retains history. One marker remains.
- **Regression verification** — Replay two deletes, active 409 and foreign 404. Compare protected booking, conversation and message rows.
- **Dependencies** — TODO-002 for lifecycle edges
- **Suggested owner** — Messaging API engineer
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T012

### TODO-004 · Reconcile archived rail fixtures

**F · Test fixtures and QA infrastructure** / Messages browser  
**REQUIRES INVESTIGATION** · **P1** — Two actor flows stopped before later checks.  
**Finding** — PG-028 T011 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — At 1440 and 390 USER saw one of two expected links. STAFF lacked the named archive control. Independent keyboard check passed.
- **Recommended action** — Trace mock state, accessible control names and routing against approved archive semantics.
- **Expected outcome** — Make previously unreachable checks meaningful.
- **Acceptance** — Four actor and width variants reach intended archive, read, delete and revisit steps or retain explicit failures.
- **Regression verification** — Keep original oracle and keyboard result visible. Compare with actual API behavior.
- **Dependencies** — TODO-002, TODO-003 for integration
- **Suggested owner** — Browser QA engineer
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T011

### TODO-005 · Define concurrent pair creation and retry

**G · Product contracts** / Internal chat  
**REQUIRES PRODUCT DECISION** · **P2** — Concurrent response policy is unsettled.  
**Finding** — PG-028-C001 / T026 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Role and pair races were contract-deferred.
- **Recommended action** — Decide permitted roles, winner, conflict and replay responses.
- **Expected outcome** — Make duplicate outcomes predictable.
- **Acceptance** — Signed table defines response and persisted conversation count for each pair and retry.
- **Regression verification** — Compare simultaneous creation and lost response with a serial control.
- **Dependencies** — Messaging and identity rules
- **Suggested owner** — Messaging product owner
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T026

### TODO-006 · Define replay after completion

**G · Product contracts** / Project chat  
**REQUIRES PRODUCT DECISION** · **P2** — Ambiguous retries can confuse senders.  
**Finding** — PG-028-C002 / T027 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Lost acknowledgment across project completion was deferred.
- **Recommended action** — Specify receipt, visibility and replay behavior for previously accepted versus new messages.
- **Expected outcome** — Avoid accidental duplicate delivery or misleading success.
- **Acceptance** — Approve status, message count and history for each ordering.
- **Regression verification** — Cover commit before archive, retry after archive and a new send.
- **Dependencies** — Project lifecycle rules
- **Suggested owner** — Project product owner
- **Source** — [H28](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md) · T027

### TODO-007 · Set authority and validation precedence

**G · Product contracts** / Overtime  
**REQUIRES PRODUCT DECISION** · **P1** — Contradictory guidance blocks a trustworthy approval oracle.  
**Finding** — QA-94760-01 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — The general guide describes wider decisions. The implemented flow requires head verification and an independent authorized ADMIN. SUPERADMIN approval stops before overlap checks.
- **Recommended action** — Decide normal, absent or ineligible head, transfer, fallback, self-review, rejection and override cases.
- **Expected outcome** — Establish an authoritative decision table.
- **Acceptance** — Sign off actor, grant, state, decision, status, error precedence, timestamps and audit attribution for each branch.
- **Regression verification** — Review worked examples with overlapping leave and an interval ending exactly at midnight.
- **Dependencies** — Attendance and payroll policy review
- **Suggested owner** — Workforce product owner
- **Source** — [OT](QA-94760-01_RECONCILIATION.md) · Why the messages differ

### TODO-008 · Rebuild the interrupted approval scenario

**F · Test fixtures and QA infrastructure** / Leave regression  
**PENDING VERIFICATION** · **P1** — Later leave checks remain blocked.  
**Finding** — QA-94760-01 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Three original 409 message failures persist. Run 4 passed 16 grouped checks including adjacent 60-minute approval and three audit transitions.
- **Recommended action** — Separate valid reviewer, insufficient grant, wrong actor and overlap fixtures. Restore correction and exception continuation.
- **Expected outcome** — Distinguish test drift from a product mismatch.
- **Acceptance** — All branches have approved oracles and the formerly unreached assertions have recorded results. Retain all three failures.
- **Regression verification** — Check H1 verification, H2 denial, ADMIN versus SUPERADMIN, replay, unchanged protected rows and audit sequence.
- **Dependencies** — TODO-007, TODO-010
- **Suggested owner** — Workforce QA engineer
- **Source** — [OT](QA-94760-01_RECONCILIATION.md) · Native decision lanes

### TODO-009 · Restore staged readiness coverage

**F · Test fixtures and QA infrastructure** / Payroll migrations  
**PENDING VERIFICATION** · **P1** — Required traffic checks never ran.  
**Finding** — QA-65046-01 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Missing PayrollEmployeeDestination stopped setup twice. Results were 4/5 then 3/4. Full native history is a different fixture.
- **Recommended action** — Identify the intended staged schema boundary and correct prerequisites without substituting full-history results.
- **Expected outcome** — Make staged release behavior assessable.
- **Acceptance** — Record migration versions, table availability and actual readiness and traffic assertions. Retain NOT VERIFIED pending evidence.
- **Regression verification** — Compare intended incomplete and ready states in owned fixtures with independent schema identity checks.
- **Dependencies** — Approved staged migration contract
- **Suggested owner** — Payroll QA engineer and DBA
- **Source** — [S02](SEC02_EXECUTION.md) · QA-65046-01

### TODO-010 · Verify fixture parity and least privilege

**F · Test fixtures and QA infrastructure** / Lab role policies  
**PENDING VERIFICATION** · **P1** — A lab permission mismatch masked intended assertions.  
**Finding** — Closure runs 2–4 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Notification inserts returned 500 twice. Scoped policies permitted the final run. HR initially got 403 and explicit grant restoration changed the denying guard’s message.
- **Recommended action** — Document creation order, permitted synthetic recipients and exact page grants. Keep the corrected role fixture separate from staging.
- **Expected outcome** — Prevent lab-only permissions from distorting results.
- **Acceptance** — Fresh setup demonstrates required grants, retained row security, permitted notification and denied unrelated access. No inference about deployed grants.
- **Regression verification** — Compare status, notification count and rollback before and after permitted fixture creation. Record both 403 branches.
- **Dependencies** — Dedicated disposable role and owner identity
- **Suggested owner** — QA infrastructure engineer
- **Source** — [OT](QA-94760-01_RECONCILIATION.md) · Pilot discrepancies

### TODO-011 · Verify the final runner revision end to end

**F · Test fixtures and QA infrastructure** / Runner custody  
**PENDING VERIFICATION** · **P1** — Static checks cannot establish runtime equivalence.  
**Finding** — FINAL §18 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Refactored scripts and mismatch exit handling lack a full subsequent execution. Historical report.mjs pins an earlier revision.
- **Recommended action** — Plan an authorized replay with exact source, image, dependency, runner and manifest identities.
- **Expected outcome** — Reproducible execution and failure reporting.
- **Acceptance** — Each applicable lane has its own exit, complete predicate log and ownership proof. Version-aware verification preserves old manifests.
- **Regression verification** — Verify valid scopes, all ten rejected variants, nonzero mismatch exits, timeouts and owned cleanup including failure paths.
- **Dependencies** — Reviewed runner revision and compatible fixtures
- **Suggested owner** — Release QA lead
- **Source** — [COV](FINAL_COVERAGE_AND_LIMITATIONS.md) · Manifest interpretation

### TODO-012 · Close future interruption evidence gaps

**F · Test fixtures and QA infrastructure** / Browser evidence  
**PENDING VERIFICATION** · **P2** — Two runs lack final traffic confirmation.  
**Finding** — PERF-01 interrupted runs · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Docker exec stopped after 14 original observations. HEAD drift stopped a populated job after eight and rejected a contracts launch. Entry redirects were excluded.
- **Recommended action** — Preserve partial runs and capture stage witnesses before teardown on future exits.
- **Expected outcome** — Make incomplete runs identifiable and auditable.
- **Acceptance** — Each new run has pre/post traffic and inventory evidence or a marked incomplete interval. No retroactive clearance.
- **Regression verification** — Verify abort and resume bookkeeping, destination identity, unique iteration keys, resource labels and preservation of unrelated objects.
- **Dependencies** — TODO-011
- **Suggested owner** — Lab QA engineer
- **Source** — [UI](PERF01_FRONTEND_BENCHMARK.md) · Reconciliation and populated pages

### TODO-013 · Establish scanner-specific admission

**F · Test fixtures and QA infrastructure** / Scanner isolation  
**BLOCKED** · **P1** — Dynamic work lacks independent containment proof.  
**Finding** — SEC-01 / SEC-05 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Browser isolation and ten rejected scopes do not demonstrate scanner port restrictions, proxy identity or complete provider suppression.
- **Recommended action** — Require an independently reviewed observer-specific allowlist, ownership and isolation evidence before admission.
- **Expected outcome** — Keep off-scope traffic impossible within the approved lab design.
- **Acceptance** — Reviewer records target, port, origin, proxy, database identity, resource ceilings, isolation, inert providers and teardown witnesses. Keep admission closed on missing evidence.
- **Regression verification** — Require documented denial of unexpected targets and scope drift, including maintenance and integration traffic.
- **Dependencies** — Permitted lab scope and TODO-011
- **Suggested owner** — Platform security engineer
- **Source** — [S01](SEC01_FULL_STACK_READINESS_REPORT.md) · Isolated observer run

### TODO-014 · Complete independent source assessment

**B · Security controls and assessment gaps** / Application source  
**BLOCKED** · **P1** — Control registration checks cannot establish vulnerability coverage.  
**Finding** — GAP-02-01 / SEC-02 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Semgrep found three expected registrations in three TypeScript targets. Comprehensive analysis was restricted.
- **Recommended action** — Obtain a permitted independent source review covering frontend, API, middleware, libraries, Prisma and deployment configuration.
- **Expected outcome** — Establish actual coverage and triage decisions.
- **Acceptance** — Retain reviewed revision, rule versions, file scope, exclusions, parse failures, reviewed findings and dispositions.
- **Regression verification** — Require evidence linking each confirmed correction to a regression case and independent review.
- **Dependencies** — Permitted review scope and data handling rules
- **Suggested owner** — Application security lead
- **Source** — [S02](SEC02_EXECUTION.md) · Comprehensive request blocked

### TODO-015 · Reconcile package and image advisories

**B · Security controls and assessment gaps** / Dependencies  
**BLOCKED** · **P1** — Known exposure remains undetermined.  
**Finding** — GAP-03-01 / SEC-03 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 377 CycloneDX components were inventoried with vulnerability detection disabled and development dependencies omitted.
- **Recommended action** — Request an authorized inventory and advisory assessment of direct, transitive, development, OS, container and deployment components.
- **Expected outcome** — Establish version applicability and residual risk.
- **Acceptance** — Record lock and image digests, advisory database date, exclusions, affected paths, triage and fix availability.
- **Regression verification** — Require comparison after version changes plus functional compatibility evidence.
- **Dependencies** — Permitted assessment and approved metadata handling
- **Suggested owner** — Dependency security owner
- **Source** — [S03](SEC03_EXECUTION.md) · Comprehensive request blocked

### TODO-016 · Obtain confidential coverage disposition

**B · Security controls and assessment gaps** / Secret exposure  
**BLOCKED** · **P1** — Exposure status remains unknown.  
**Finding** — GAP-04-01 / SEC-04 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Two example files and filename history cannot establish current or historical content safety.
- **Recommended action** — Require a permitted confidential review of repository, configuration, CI and historical scope. Retain only redacted decisions.
- **Expected outcome** — Account for possible exposures without publishing credentials.
- **Acceptance** — Owner documents included files and commits, exclusions, redacted findings and containment decisions where applicable.
- **Regression verification** — Require independent evidence for disposition of any confirmed exposure and exclusions. Never validate credentials in QA.
- **Dependencies** — Authorized handling and incident process
- **Suggested owner** — Security operations lead
- **Source** — [S04](SEC04_EXECUTION.md) · Comprehensive request blocked

### TODO-017 · Obtain authorized passive assessment evidence

**B · Security controls and assessment gaps** / Passive web review  
**BLOCKED** · **P1** — No scanner traffic exists.  
**Finding** — SEC-05 / ZAP · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — ZAP availability did not produce any passive observations.
- **Recommended action** — Maintain hold until separately permitted and independently admitted. Require sanitized review of headers, cache, cookies, redirects, errors and content types.
- **Expected outcome** — Establish passive coverage by route and actor.
- **Acceptance** — Retain approved scope, scanner version, observed requests, exclusions, alerts and triage decisions.
- **Regression verification** — Require matched follow-up observations for any confirmed issue under the same controls.
- **Dependencies** — TODO-013 and independent permission
- **Suggested owner** — Web security reviewer
- **Source** — [S05](SEC05_PASSIVE_SECURITY_ASSESSMENT.md) · Passive hold

### TODO-018 · Resolve active assessment coverage gap

**B · Security controls and assessment gaps** / Independent security review  
**BLOCKED** · **P1** — Functional passes do not establish security clearance.  
**Finding** — SEC-06 scope exclusion · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Active penetration testing was not completed. No supported vulnerability count exists.
- **Recommended action** — Keep the gap open pending a separately permitted independent assessment and documented scope.
- **Expected outcome** — Establish defensible residual-risk decisions.
- **Acceptance** — Require reviewer sign-off on rules of engagement, boundaries, tested coverage, omissions and redacted results.
- **Regression verification** — Require independent confirmation for any future corrective work. No activity authorized by this register.
- **Dependencies** — Separate permission, independent reviewer and applicable isolation gates
- **Suggested owner** — Security assurance lead
- **Source** — [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §9

### TODO-019 · Complete uncovered actor and write decisions

**B · Security controls and assessment gaps** / Access control  
**PENDING VERIFICATION** · **P1** — Selected reads leave state-changing boundaries unverified.  
**Finding** — SEC-07 / S1–S4 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 80 matrix matches covered 29 successes and 51 denials. Additional ownership, grant and role vectors cover selected operations.
- **Recommended action** — Map remaining supported writes, administrative workload, department changes, private fields and attachment ownership across applicable personas.
- **Expected outcome** — Make authorization traceable at the API and persistence layers.
- **Acceptance** — Each applicable action has allowed and denied evidence, exact response fields, database and audit effects or explicit deferred reason.
- **Regression verification** — Check active and revoked relationships, self restrictions, stale sessions, cross-client and cross-department preservation. Keep financial cases in TODO-030–TODO-032.
- **Dependencies** — Approved actor contracts and TODO-011
- **Suggested owner** — Authorization QA lead
- **Source** — [S07](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) · Additional backend variants

### TODO-020 · Verify image and file handling contracts

**B · Security controls and assessment gaps** / Media  
**PENDING VERIFICATION** · **P2** — Private metadata and media acceptance remain uncertain.  
**Finding** — S6 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — The control map proposes owner and service grant checks without complete results.
- **Recommended action** — Define approved synthetic media examples, permitted operations and metadata projections.
- **Expected outcome** — Ensure scoped access and predictable validation.
- **Acceptance** — Record exact outcomes for allowed and denied grants, content acceptance and absence of private metadata.
- **Regression verification** — Verify unchanged protected files and rows on denial and owner-only retrieval where applicable.
- **Dependencies** — Media policy and isolated storage
- **Suggested owner** — Storage QA engineer
- **Source** — [MAP](SECURITY_COVERAGE_MATRIX.md) · S6

### TODO-021 · Verify inert provider boundaries

**B · Security controls and assessment gaps** / Integrations  
**PENDING VERIFICATION** · **P1** — Trust and duplicate delivery decisions need evidence.  
**Finding** — S7 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Provider suppression does not establish callback or assistant contract correctness.
- **Recommended action** — Review supported origin, schema and delivery behavior using approved inert fixtures only.
- **Expected outcome** — Establish verifiable integration boundaries.
- **Acceptance** — Document valid and invalid decisions, no remote delivery and no duplicate side effects. Financial ledger effects belong to TODO-032.
- **Regression verification** — Reconcile supported retries, dependency failure, protected state and suppressed external traffic.
- **Dependencies** — Approved simulator and provider contract
- **Suggested owner** — Integration QA engineer
- **Source** — [MAP](SECURITY_COVERAGE_MATRIX.md) · S7

### TODO-022 · Reconcile publication and status exposure

**B · Security controls and assessment gaps** / Public routes  
**PENDING VERIFICATION** · **P2** — Health success does not verify all public projections.  
**Finding** — S8 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Five successful health reads did not cover publication filters or full route inventory.
- **Recommended action** — Match documented public endpoints and allowed fields with the approved route inventory.
- **Expected outcome** — Limit anonymous responses to published records and minimal status.
- **Acceptance** — Every scoped route has an owner, access designation, field contract and discrepancy disposition.
- **Regression verification** — Check published and unpublished synthetic content, healthy and unavailable states and absence of private fields.
- **Dependencies** — Approved public data contract
- **Suggested owner** — API QA engineer
- **Source** — [MAP](SECURITY_COVERAGE_MATRIX.md) · S8

### TODO-023 · Reduce script and main-thread cost

**C · Performance optimization** / Staff Workload  
**REQUIRES INVESTIGATION** · **P1** — Highest populated median blocking time.  
**Finding** — OPT-01 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Mobile JS 1,086.6 ms, main thread 2,048.2 ms and TBT 772.9 ms. Desktop TBT 700.8 ms. JS transfer 387,063 bytes.
- **Recommended action** — Profile long tasks and component commits before splitting inactive bundles or deferring panels. Module attribution is hypothetical.
- **Expected outcome** — Faster interactions with the same roster.
- **Acceptance** — Proposed median TBT ≤400 ms per viewport and mobile JS time ≤850 ms.
- **Regression verification** — Compare fresh and warm H1 runs, roster content, allocation controls and department boundaries.
- **Dependencies** — Mapped production build, fixed roster and TODO-040
- **Suggested owner** — Frontend performance engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-01

### TODO-024 · Stabilize check-in layout

**C · Performance optimization** / Attendance  
**REQUIRES INVESTIGATION** · **P1** — Mobile controls can shift substantially.  
**Finding** — OPT-02 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Populated mobile CLS 0.3243, desktop 0.0917. Earlier mobile pair 0.0233. Cause unknown.
- **Recommended action** — Trace shifts during status, history and font loading. Reserve dimensions where confirmed.
- **Expected outcome** — Stable primary controls during asynchronous updates.
- **Acceptance** — Proposed median CLS ≤0.10 per viewport with no displaced primary control.
- **Regression verification** — Compare empty, populated and delayed responses including touch and keyboard focus.
- **Dependencies** — Deterministic time, fonts and responsive design review
- **Suggested owner** — Attendance web engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-02

### TODO-025 · Reduce rendering and redundant fetching

**C · Performance optimization** / Request Inbox  
**REQUIRES INVESTIGATION** · **P1** — Lowest populated desktop score.  
**Finding** — OPT-03 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Desktop 68, LCP 1,577.9 ms, TBT 527.6 ms and 559 DOM elements. Repeat reads observed. Causality unknown.
- **Recommended action** — Trace initiators, refresh scheduling and component work before deduplicating or narrowing rerenders.
- **Expected outcome** — Faster filters and pagination with current data.
- **Acceptance** — Proposed desktop median TBT ≤350 ms and one initial list fetch per filter key before intentional refresh.
- **Regression verification** — Check H1 filtering, pagination, return, refresh, totals, focus and stale-result handling. Separate harness identity calls.
- **Dependencies** — Profiler, stable list and polling contract
- **Suggested owner** — Inbox web engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-03

### TODO-026 · Evaluate render-blocking resources

**C · Performance optimization** / Shared assets  
**REQUIRES INVESTIGATION** · **P2** — Estimated savings were usually zero.  
**Finding** — OPT-05 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 18 flags with zero predicted FCP savings on 17 and 100 ms on one.
- **Recommended action** — Identify critical CSS and font costs. Adopt only reproducible improvements.
- **Expected outcome** — Avoid changes with negligible benefit.
- **Acceptance** — Proposed ≥5% median FCP gain on affected profiles without CLS or LCP regression over 5%.
- **Regression verification** — Compare matched navigation traces, visible content and layout for both cache states.
- **Dependencies** — TODO-040 and request timing traces
- **Suggested owner** — Web platform engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-05

### TODO-027 · Investigate latency variation and sort cost

**C · Performance optimization** / Request listing  
**REQUIRES INVESTIGATION** · **P2** — Variation is measurable but sparsely sampled.  
**Finding** — OPT-07 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Serial search median 28.075 ms and max 84.75 ms. Related SQL plan sorted ten returned rows after offset. No proven causal link.
- **Recommended action** — Separate connection startup, query, serialization and transport time before considering index changes.
- **Expected outcome** — Explain latency variability while preserving ownership.
- **Acceptance** — Proposed serial median ≤35 ms, already met in this sample, and 100% correct responses. Require repeatable benefit for any index change.
- **Regression verification** — Compare first and subsequent reads with identical filters, pagination, ordering and client separation.
- **Dependencies** — TODO-033 and stable cardinality
- **Suggested owner** — API performance engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-07

### TODO-028 · Resolve accessible names and contrast

**D · Accessibility and usability** / Shared controls  
**REQUIRES INVESTIGATION** · **P1** — Both flags occurred in every populated sample.  
**Finding** — OPT-04 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 18/18 contrast and 18/18 label mismatch flags. Exact nodes and manual impact remain unverified.
- **Recommended action** — Identify affected elements, review design tokens and align visible labels and accessible names where confirmed.
- **Expected outcome** — Readable and discoverable controls.
- **Acceptance** — Proposed zero affected audit failures on six combinations with correct names and keyboard access.
- **Regression verification** — Manual screen-reader, keyboard and visual checks on priority pages, delayed states and post-logout focus.
- **Dependencies** — Accessible-name review and assistive technology
- **Suggested owner** — Accessibility specialist
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-04

### TODO-029 · Bound retries and restore one subscription

**E · Reliability and recovery** / Realtime messaging  
**REQUIRES INVESTIGATION** · **P2** — Repeated offline retries need independent attribution.  
**Finding** — OPT-06 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 36 inquiry event 503s with credentials suppressed. Twelve console flags do not establish a common cause.
- **Recommended action** — Review reconnect pacing, unmount cancellation and fallback against a simulated dependency.
- **Expected outcome** — Prevent abandoned subscriptions and restore current messages.
- **Acceptance** — Proposed ≤3 attempts in first 10 s, zero orphan subscriptions, one active stream within 30 s after restoration and no duplicates.
- **Regression verification** — Use simulated outage, recovery and account replacement. Verify pending UI and message identity.
- **Dependencies** — Inert realtime simulator and agreed fallback
- **Suggested owner** — Realtime engineer
- **Source** — [OPT](PERFORMANCE_OPTIMIZATION_ROADMAP.md) · OPT-06

### TODO-030 · Verify populated payroll authorization and release

**H · Database and financial verification** / Payroll  
**PENDING VERIFICATION** · **P1** — Calculated items leave approval and personal visibility uncertain.  
**Finding** — S5 / SEC-07 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 11 periods, 44 items and PHP 836,000 calculated net. Zero approved runs in the populated profile.
- **Recommended action** — Define approved synthetic payroll, personal payslip, reporting, export and release cases with separation of duties.
- **Expected outcome** — Only authorized actors see and approve the correct amounts.
- **Acceptance** — Owner-only detail, denied peer and unauthorized admin access, independent approval and reconciled snapshots and audit entries.
- **Regression verification** — Compare personal versus admin views, revoked grants, period boundaries and rejected transitions.
- **Dependencies** — Finance rules and verified native migration history. TODO-009 remains independent.
- **Suggested owner** — Payroll QA lead
- **Source** — [S07](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) · Financial variants

### TODO-031 · Verify posted invoices and collections

**H · Database and financial verification** / Billing  
**PENDING VERIFICATION** · **P1** — Draft totals cannot demonstrate posted balances.  
**Finding** — S5 / SEC-07 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 48 drafts totaling PHP 60,000. No issued revenue in the timed dataset. Prior stale cancellation and deletion returned 409.
- **Recommended action** — Prepare owned synthetic issuance, adjustment, collection and cancellation states.
- **Expected outcome** — Reconcile document amounts and permitted transitions.
- **Acceptance** — Issued, paid and outstanding amounts agree across lists, detail, reports, receipts and independent rows. Denied changes leave totals intact.
- **Regression verification** — Compare clients, authorized finance and other admins. Exercise supported stale versions and decimal rounding.
- **Dependencies** — Approved posting rules and independent expected balances
- **Suggested owner** — Billing QA lead
- **Source** — [API](PERF02_API_BENCHMARK.md) · Populated read profile

### TODO-032 · Reconcile approval and duplicate settlement

**H · Database and financial verification** / Payments  
**PENDING VERIFICATION** · **P1** — Monetary effects require independent reconciliation.  
**Finding** — S5 / S7 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Offline idempotency evidence exists. Native posted settlement and complete payment approval matrix remain unverified.
- **Recommended action** — Model supported synthetic payment lifecycle, independent approvals, receipt loss and retry with no live provider.
- **Expected outcome** — Prevent duplicate monetary effects and preserve attribution.
- **Acceptance** — One authorized settlement per logical payment with matching obligation, receipt, ledger and audit history. Unauthorized or invalid transitions preserve balances.
- **Regression verification** — Compare accepted, rejected, repeated and stale events with independent before and after state.
- **Dependencies** — TODO-021 and TODO-031, finance-approved simulator
- **Suggested owner** — Payments QA lead
- **Source** — [GAPS](REMAINING_VERIFICATION_GAPS.md) · SEC-07

### TODO-033 · Attribute query costs and reconcile statistics

**H · Database and financial verification** / Native PostgreSQL  
**PENDING VERIFICATION** · **P2** — Cumulative totals obscure per-query cost.  
**Finding** — PERF-04 / P4 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Five populated plans, 2,093 cumulative calls and 518.681 ms including setup. Earlier five plans retained only as summaries.
- **Recommended action** — Capture before and after opaque query-ID statistics with buffers, role and fixture cardinality.
- **Expected outcome** — Separate query work from startup and unrelated activity.
- **Acceptance** — Deltas for calls, execution and blocks reconcile to the five query families with unmatched activity explained.
- **Regression verification** — Check independent aggregates, ownership, joins, actual rows and plan differences without resetting shared statistics.
- **Dependencies** — Owned native role, stable data and statistics visibility
- **Suggested owner** — Database performance engineer
- **Source** — [DB](PERF04_DATABASE_BENCHMARK.md) · Populated native query profile

### TODO-034 · Compare serial and concurrent financial writes

**H · Database and financial verification** / Financial concurrency  
**DEFERRED** · **P1** — Earlier locks cannot establish balance safety.  
**Finding** — PERF-04 / S5 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Counter rollback 4.930 ms and request-row rollback 19.048 ms. Paired API reads did not exercise posting.
- **Recommended action** — Specify a separately approved paired payroll and payment workload with serial controls and owner readback.
- **Expected outcome** — Detect inconsistent approval, double posting and partial commits.
- **Acceptance** — Each approved ordering reconciles final rows, totals, audit order, retries, lock waits, conflict responses and rollback. Record any divergence.
- **Regression verification** — Cover current versus stale writers and interrupted commits with at most the approved transaction budget.
- **Dependencies** — TODO-030–TODO-033, separate financial scope and resource budget
- **Suggested owner** — Database QA lead and finance reviewer
- **Source** — [DB](PERF04_DATABASE_BENCHMARK.md) · Contention and recovery

### TODO-035 · Resolve keyboard navigation and visible focus gaps

**D · Accessibility and usability** / Workload dialogs  
**REQUIRES INVESTIGATION** · **P1** — Keyboard entry and validation focus failed in retained variants.  
**Finding** — PG-063 H020–H022 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — V134–156 had 23 activation or destination failures. V159 incomplete, V160 passed. Project and Staff focus V164–165 failed. Cause unverified.
- **Recommended action** — Trace entry, focus and removal flows independently of successful direct dialog setup.
- **Expected outcome** — Restore complete keyboard journeys and focus recovery.
- **Acceptance** — All six widths reach the intended dialogs and details. Validation focuses visible triggers and removal has a predictable fallback.
- **Regression verification** — Retain containment, Escape, Cancel, stale rejection and suppressed write checks. Include a truly removed opener.
- **Dependencies** — Accessible focus contract and deterministic dialog fixtures
- **Suggested owner** — Accessibility QA lead
- **Source** — [H63](../page-verification/phase-2/PG-063/PG-063_FINAL_VERIFICATION.md) · T020–T022

### TODO-036 · Decide duplicate write and audit semantics

**G · Product contracts** / Workload capacity  
**REQUIRES PRODUCT DECISION** · **P2** — Lost acknowledgments leave receipt semantics unclear.  
**Finding** — PG-063-C001 / A099 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Duplicate capacity writes and consecutive before-values were deferred.
- **Recommended action** — Choose latest accepted write or deduplication and define audit ordering.
- **Expected outcome** — A deterministic capacity and history oracle.
- **Acceptance** — Approve response, final compound-key row and audit count for each ordering.
- **Regression verification** — Compare delayed receipt, repeated commit, independent writer and rollback timelines.
- **Dependencies** — Audit owner input
- **Suggested owner** — Workload product owner
- **Source** — [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C001

### TODO-037 · Define in-flight authorization and exposed fields

**G · Product contracts** / Workload privacy  
**REQUIRES PRODUCT DECISION** · **P1** — Revocation timing affects data minimization.  
**Finding** — PG-063-C002 / A100 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Current reads and fresh denials do not settle in-flight permissions or former-assignee details.
- **Recommended action** — Define the authorization instant and minimum former or transferred assignee projection.
- **Expected outcome** — Avoid ambiguous visibility after reassignment.
- **Acceptance** — Approve allowed keys and disposition of in-flight and subsequent reads.
- **Regression verification** — Compare before, during and after revocation with transferred and former local assignees.
- **Dependencies** — Privacy review
- **Suggested owner** — Authorization product owner
- **Source** — [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C002

### TODO-038 · Select schedule and leave sources

**G · Product contracts** / Capacity planning  
**REQUIRES PRODUCT DECISION** · **P2** — Capacity and attendance can be interpreted differently.  
**Finding** — PG-063-C003 / A101 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Approved leave context and manual capacity exist. Automatic adjustment was deferred.
- **Recommended action** — Choose schedule source, manual versus derived capacity, partial-day and time-zone handling.
- **Expected outcome** — Consistent daily and weekly planning totals.
- **Acceptance** — Approve example daily and weekly values including daylight-saving boundaries where applicable.
- **Regression verification** — Compare independent expected totals and manual overrides with leave and attendance records.
- **Dependencies** — Workforce and attendance policy input
- **Suggested owner** — Workforce planning owner
- **Source** — [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C003

### TODO-039 · Decide malformed success handling

**G · Product contracts** / Workload recovery  
**REQUIRES PRODUCT DECISION** · **P2** — A malformed success may leave confusing state.  
**Finding** — PG-063-C004 / A102–A103 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Valid recovery and stale rejection cannot establish the policy for malformed 2xx bodies.
- **Recommended action** — Choose clearing or visibly retaining last valid data with confidentiality rules.
- **Expected outcome** — Predictable error and recovery behavior.
- **Acceptance** — Approve visible status, field retention, retry and current-account restoration rules.
- **Regression verification** — Use controlled malformed and valid responses across account changes. Verify prior private context cannot leak.
- **Dependencies** — API response contract and privacy review
- **Suggested owner** — Web product owner
- **Source** — [W63](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md) · C004

### TODO-040 · Establish comparable cache and rendering profiles

**I · Additional benchmarking** / Browser benchmarking  
**PENDING VERIFICATION** · **P2** — Fresh sessions do not establish warm performance.  
**Finding** — PERF-01 / P1 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 40 original and 18 additional fresh observations. No dedicated warm series, component trace or separate non-client dashboard evidence.
- **Recommended action** — Collect matched fresh and warm distributions for login, workload and priority pages. Confirm role landing routes and shared host conditions.
- **Expected outcome** — Separate cache effects from rendering and data volume.
- **Acceptance** — At least three valid runs per agreed route, viewport and cache state with median, range, payloads, DOM, component trace and audit IDs.
- **Regression verification** — Verify identity, intended content and status. Keep redirected or interrupted samples separate.
- **Dependencies** — TODO-012, stable host, browser and data recipe
- **Suggested owner** — Frontend performance QA
- **Source** — [UI](PERF01_FRONTEND_BENCHMARK.md) · Populated priority pages

### TODO-041 · Define safe response to gradual load

**I · Additional benchmarking** / Staged stress  
**DEFERRED** · **P2** — Serial and paired profiles give no stress curve.  
**Finding** — PERF-03 / P3 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Two clients completed 12 reads only.
- **Recommended action** — Seek a distinct approved staged profile with admission checks, rates, resource limits and recovery budget.
- **Expected outcome** — Document behavior within an explicitly bounded envelope.
- **Acceptance** — Retain per-stage correctness, latency, resource and connection use, stop reason and readiness evidence.
- **Regression verification** — Compare to serial baseline and protected state after each authorized stage.
- **Dependencies** — Separate scope, budget, monitoring and TODO-011
- **Suggested owner** — Performance engineer
- **Source** — [PLAN](PERFORMANCE_TEST_PLAN.md) · P3

### TODO-042 · Evaluate transient burst recovery

**I · Additional benchmarking** / Spike response  
**DEFERRED** · **P2** — Brief demand changes remain unmeasured.  
**Finding** — PERF-03 / P3 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — No spike series was executed.
- **Recommended action** — Define a separately approved short burst and return-to-baseline profile.
- **Expected outcome** — Quantify transient errors and recovery.
- **Acceptance** — Document agreed burst, maximum observed latency, queue behavior, errors, restoration interval and state comparison.
- **Regression verification** — Verify identity, bounded retry behavior and post-burst correctness against the agreed baseline.
- **Dependencies** — TODO-041 and explicit burst approval
- **Suggested owner** — Performance engineer
- **Source** — [PLAN](PERFORMANCE_TEST_PLAN.md) · P3

### TODO-043 · Assess sustained resource behavior

**I · Additional benchmarking** / Endurance  
**DEFERRED** · **P2** — Short snapshots cannot show drift.  
**Finding** — PERF-03 / P3 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — 13 populated resource samples covered only bounded reads. No sustained run.
- **Recommended action** — Define an independently approved duration and rate with resource trend monitoring.
- **Expected outcome** — Identify resource growth and recovery behavior.
- **Acceptance** — Provide time series for memory, connections, latency, errors, maintenance activity and final state within agreed limits.
- **Regression verification** — Compare equal windows and cooldown, including session continuity and duplicate suppression.
- **Dependencies** — TODO-041 and separate endurance budget
- **Suggested owner** — Reliability engineer
- **Source** — [PLAN](PERFORMANCE_TEST_PLAN.md) · P3

### TODO-044 · Define evidence for capacity and latency budgets

**I · Additional benchmarking** / Service capacity  
**DEFERRED** · **P2** — Planning decisions lack representative traffic evidence.  
**Finding** — PERF-02 / PERF-03 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — Six or eight serial samples per route and 12 paired responses cannot support p95, p99 or maximum users.
- **Recommended action** — Agree demand mix, representative data, infrastructure assumptions and service objectives before any authorized capacity study.
- **Expected outcome** — Produce a qualified operating envelope with uncertainty.
- **Acceptance** — Document sample adequacy, tail estimates only where supported, hardware, bottlenecks, limits and untested ranges. No production inference from the current lab.
- **Regression verification** — Compare agreed traffic mixes and recovery windows against serial controls and independent monitoring.
- **Dependencies** — TODO-040–TODO-043, approved service objectives and environment equivalence review
- **Suggested owner** — Capacity planning lead
- **Source** — [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §§11–13

### TODO-045 · Trace cancellation and retry through persistence

**E · Reliability and recovery** / Request recovery  
**DEFERRED** · **P2** — Client abort alone cannot establish downstream cancellation.  
**Finding** — REL-01 / Q5 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — AbortError at 36.23 ms and next identity 200 in 560 ms. Offline stale-response and single-retry checks passed.
- **Recommended action** — Define a future approved trace across client, API and database with explicit cancellation semantics.
- **Expected outcome** — Account for in-flight work after interruption without stale or duplicate effects.
- **Acceptance** — Correlate final request, transaction and session states. No unauthorized replay, duplicate action or stale account display.
- **Regression verification** — Compare cancellation before and after acceptance, delayed response, logout and account replacement.
- **Dependencies** — Approved trace handling and TODO-039 for workload error policy
- **Suggested owner** — Reliability QA engineer
- **Source** — [REL](REL01_RECOVERY_VERIFICATION.md) · Additional recovery checks

### TODO-046 · Define availability and recovery evidence

**E · Reliability and recovery** / Service resilience  
**DEFERRED** · **P3** — Broader resilience is outside bounded recovery.  
**Finding** — REL-01 / R1 · **Confirmed defect severity** — Not applicable.

- **Problem and evidence** — One API restart restored readiness in 1,264 ms. DB access 200→503→200 has no independent recovery interval. No backup or failover evidence.
- **Recommended action** — Agree recovery objectives and separately scoped dependency, restore and failover exercises before making availability claims.
- **Expected outcome** — Define recovery boundaries and data-loss tolerances.
- **Acceptance** — Owner-approved recovery time and recovery point objectives have matched evidence or explicit unsupported status.
- **Regression verification** — Compare readiness, retained sessions, committed data, protected state and recovery duration under controlled future scenarios.
- **Dependencies** — Separate resilience authorization, isolated recovery environment and approved objectives
- **Suggested owner** — Service reliability owner
- **Source** — [FINAL](FINAL_CONSOLIDATED_ASSESSMENT.md) · §14

## 5. Performance baseline and improvement targets

**Measured in the lab.** Lighthouse 13.9.1 and Chromium 156.0.8078.80 used fresh browsers on a shared host. Desktop was 1350 × 940 and mobile 390 × 844 with provided throttling. The original cells summarize pairs from 40 observations. Populated cells summarize triples from 18 observations. All are medians. A fresh browser does not establish a cold server cache. The workload run used a roster. Its separate allocation fixture was outside the timed browser series.

| Page           | Viewport | Original score / blocking ms | Populated score / blocking ms | Populated LCP ms | Populated CLS | JS transfer bytes |
| -------------- | -------- | ---------------------------- | ----------------------------- | ---------------: | ------------: | ----------------: |
| Staff Workload | Desktop  | 76 / 471.7                   | 69 / 700.8                    |           1372.5 |        0.0104 |            387063 |
| Staff Workload | Mobile   | 87.5 / 502.6                 | 81 / 772.9                    |           1548.4 |        0.0412 |            387063 |
| Request Inbox  | Desktop  | 71.5 / 595.3                 | 68 / 527.6                    |           1577.9 |             0 |            361760 |
| Request Inbox  | Mobile   | 92 / 348.9                   | 90 / 399.8                    |             1385 |             0 |            361760 |
| Attendance     | Desktop  | 72.5 / 473                   | 75 / 405.7                    |           1408.3 |        0.0917 |            383612 |
| Attendance     | Mobile   | 92 / 356.7                   | 74 / 405.6                    |           1164.6 |        0.3243 |            383612 |

TBT is total blocking time. LCP is largest contentful paint. CLS is cumulative layout shift, a unitless measure. The two series differ in data, host overlap and execution timing. They cannot establish causality. The harness made a final identity request. Identify initiators before treating repeated calls as redundant.

| Workload           | Measured evidence                                                                                                                                            | Interpretation                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Health             | Five 200 responses, median 2.469 ms                                                                                                                          | Separate from business endpoints                                                                |
| Original reads     | 64 successful responses, eight per route. Medians 21.851–37.343 ms                                                                                           | Empty attendance and finance results                                                            |
| Populated serial   | 60 successful responses, six per route. Medians 16.950–32.745 ms                                                                                             | Roster 32.745, Inbox 31.300, history 28.350, payroll overview 17.820 and invoice list 24.935 ms |
| Paired search      | Two clients, six pairs, 12 correct. Median 24.825 and maximum 74.89 ms                                                                                       | Ownership held. No capacity inference                                                           |
| Native plans       | Attendance 0.174, payroll 0.196, billing 0.088, department 0.163 and ownership 0.278 ms                                                                      | Single database execution each, excluding HTTP and ORM overhead                                 |
| Resource snapshots | Populated API 0–16.43% CPU and 176.1–212 MiB. DB 0.04–11.99% and 129–158.9 MiB. Web 0–1.17% and 56.58–60.91 MiB. Five to nine app connections including idle | Thirteen stage snapshots, no sustained trend                                                    |

Synthetic scope included 242 requests, four employees across two departments, 119 closed sessions, 11 payroll periods and 48 draft invoices. See [API distributions](PERF02_API_BENCHMARK.md), [paired reads](PERF03_CONCURRENCY_ASSESSMENT.md) and [SQL plans](PERF04_DATABASE_BENCHMARK.md). No approved payroll payout or issued revenue was demonstrated by these benchmarks.

**Proposed future acceptance targets only.** Preserve the [roadmap](PERFORMANCE_OPTIMIZATION_ROADMAP.md) conditions. Require comparable fixture, build, viewport, hardware and cache groups before judging improvement.

| Reference         | Proposal                                                                      | Guardrail                                                                         |
| ----------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| OPT-01 · TODO-023 | TBT ≤400 ms per viewport and mobile JS time ≤850 ms                           | Preserve workload data and controls                                               |
| OPT-02 · TODO-024 | CLS ≤0.10 per viewport                                                        | Keep primary controls stable                                                      |
| OPT-03 · TODO-025 | Desktop TBT ≤350 ms, one initial request per filter key                       | Preserve intentional refresh and focus                                            |
| OPT-04 · TODO-028 | Zero affected audit flags across six combinations                             | Require manual verification too                                                   |
| OPT-05 · TODO-026 | ≥5% median FCP improvement                                                    | No CLS or LCP regression over 5%                                                  |
| OPT-06 · TODO-029 | ≤3 attempts in first 10 s and one active stream within 30 s after restoration | No orphan stream or duplicates                                                    |
| OPT-07 · TODO-027 | Serial median ≤35 ms and 100% correct ownership                               | Threshold met in the small sample. Require demonstrable gain before index changes |

## 6. Outstanding security assessments

The program established selected functional decisions across ten personas. Comprehensive discovery remains incomplete. No new confirmed vulnerability was established, and there is no evidence-based zero-vulnerability count, CVSS rating or certification.

| Assessment                          | Current basis                                                         | Legitimate evidence required                                                                                                               |
| ----------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC-01 · TODO-013                   | PARTIAL. Application readiness did not admit a scanner.               | Independent scanner-specific containment, target and teardown attestation                                                                  |
| SEC-02–04 · TODO-014–016            | PARTIAL. Broader work blocked before launch by platform restrictions. | Permitted independent reports with actual coverage, versions, scope, omissions and confidential disposition. No substitute scan or bypass. |
| SEC-05 · TODO-017                   | ON HOLD. No passive or active ZAP assessment.                         | Separate permission and verified admission before any future scoped evidence                                                               |
| SEC-06 · TODO-018                   | Functional scope COMPLETE. Active penetration assessment absent.      | Separately governed assessment with reviewer decisions. Preserve supported lifecycle results.                                              |
| SEC-07 · TODO-019–022, TODO-030–034 | PARTIAL. Operational and financial coverage is selective.             | Per-actor outcomes, independent persistence and audit evidence, controlled integration simulations and posted financial examples           |

Functional controls to preserve include password changes retaining sessions until explicit revocation, refresh rotation, account deactivation, owner-only records, independent approval, current role checks and denial of self-role and status changes. No item authorizes repository uploads, external traffic or historical datasource access.

## 7. Product-owner decisions

Each decision needs an approved example table and an owner-recorded rationale. These are eight independent decisions, including historical carryovers. A policy change must preserve the earlier observation and explicitly define the new expectation.

| Decision               | Question requiring a decision                                                                                                            | Dependent work                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| TODO-002 · PG-028-C003 | How should archive list, direct detail and new messages behave for each viewer after hiding a thread?                                    | TODO-003–004. Preserve the independent T012 failure.                  |
| TODO-005 · PG-028-C001 | Which status, receipt and thread count apply to concurrent role and pair creation?                                                       | Internal chat creation and retry assertions                           |
| TODO-006 · PG-028-C002 | What happens when a project closes between a committed send and lost acknowledgment replay?                                              | Project message lifecycle assertions                                  |
| TODO-007 · QA-94760-01 | Who may verify, reject or approve overtime when the head is eligible, missing, transferred or conflicted? Which validation occurs first? | TODO-008. Distinguish explicit workforce grant from HR profile alone. |
| TODO-036 · PG-063-C001 | Are repeated capacity writes deduplicated or individually acknowledged and audited?                                                      | Receipt and audit sequencing                                          |
| TODO-037 · PG-063-C002 | When does authority become fixed in flight, and which former-assignee fields remain visible?                                             | TODO-019                                                              |
| TODO-038 · PG-063-C003 | Which schedule controls capacity and how should approved leave affect it?                                                                | Workload and attendance value comparisons                             |
| TODO-039 · PG-063-C004 | Should invalid success bodies clear context or retain visibly stale data?                                                                | TODO-045 and web recovery expectations                                |

## 8. Dependencies and recommended sequence

1. **Containment and custody.** Route TODO-001 to the incident owner immediately. Preserve evidence. In parallel, establish the version and fixture prerequisites in TODO-009–012. No historical reconnection.
2. **Decide behavior.** Resolve the eight Section 7 decisions with relevant owners. Prioritize archive semantics, overtime authority and workload privacy. Resolve the known viewer defect and rail fixture separately. Keep rejected and unreached variants in scope.
3. **Restore assurance.** Queue TODO-013–018 with the appropriate independent reviewers. A blocked review remains blocked until its actual restriction is cleared. Undertake permitted control and financial decisions separately under TODO-019–022 and TODO-030–034. Establish read and ledger correctness before paired writes.
4. **Improve user-facing behavior.** Use TODO-040 for comparable profiles, then prioritize TODO-023–025, TODO-028 and TODO-035. Treat TODO-026–027 as conditional investigations. Link TODO-029 to the recovery review.
5. **Expand evidence only under separate scope.** Stage TODO-041 before TODO-042–043, then assess TODO-044. Define distinct resilience objectives for TODO-045–046. Record remaining unsupported claims explicitly before any release decision.

## 9. Regression and acceptance checklist

Use this checklist after future approved changes. Nothing is checked off by the creation of this register.

- [ ] Record the action ID, authority, approved contract, revision, runner, dependency lock and image identities. Identify which earlier evidence remains applicable.
- [ ] Verify disposable ownership, target identity, isolation, synthetic data, disabled integrations, resource limits, stop conditions and independent teardown before claiming a valid run.
- [ ] Keep baseline cases, expected and actual responses, field projections, persisted changes, audit history, denied effects and unreached assertions separately identifiable.
- [ ] Include appropriate functional, negative, security, accessibility, integration, abuse, data integrity, edge, concurrency and recovery variants. Map Q1 misuse, Q2 direct entry, Q3 leakage, Q4 malformed or concurrent actions, Q5 interruption and Q6 relationship or workflow boundaries.
- [ ] Check anonymous, client, staff, head, delegated admin and superadmin variants as applicable. Reconcile permissions after revocation and account replacement.
- [ ] Verify one logical effect on approved retries, independent financial totals, unchanged protected rows and the accepted outcome of conflicts and rollback.
- [ ] Compare fresh and warm profiles separately, report individual runs and distributions, and perform manual keyboard and assistive-technology review. Do not infer capacity or field experience from short lab runs.
- [ ] Preserve redacted artifacts, hashes, resource inventories, interruptions and denials. Record the applicable quality-gate results for future changes.
- [ ] Obtain independent review against the stated acceptance criteria and record residual risk, decision and evidence before changing an action status.

## 10. Evidence and reconciliation

### Source index

The following references use paths relative to this document. Section 4 pairs each code with a case, section or row for review outside the repository.

- **H28** — [PG-028_FINAL_VERIFICATION](../page-verification/phase-2/PG-028/PG-028_FINAL_VERIFICATION.md)
- **OT** — [QA-94760-01_RECONCILIATION](QA-94760-01_RECONCILIATION.md)
- **S02** — [SEC02_EXECUTION](SEC02_EXECUTION.md)
- **S01** — [SEC01_FULL_STACK_READINESS_REPORT](SEC01_FULL_STACK_READINESS_REPORT.md)
- **S03** — [SEC03_EXECUTION](SEC03_EXECUTION.md)
- **S04** — [SEC04_EXECUTION](SEC04_EXECUTION.md)
- **S05** — [SEC05_PASSIVE_SECURITY_ASSESSMENT](SEC05_PASSIVE_SECURITY_ASSESSMENT.md)
- **COV** — [FINAL_COVERAGE_AND_LIMITATIONS](FINAL_COVERAGE_AND_LIMITATIONS.md)
- **UI** — [PERF01_FRONTEND_BENCHMARK](PERF01_FRONTEND_BENCHMARK.md)
- **FINAL** — [FINAL_CONSOLIDATED_ASSESSMENT](FINAL_CONSOLIDATED_ASSESSMENT.md)
- **S07** — [SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md)
- **MAP** — [SECURITY_COVERAGE_MATRIX](SECURITY_COVERAGE_MATRIX.md)
- **OPT** — [PERFORMANCE_OPTIMIZATION_ROADMAP](PERFORMANCE_OPTIMIZATION_ROADMAP.md)
- **API** — [PERF02_API_BENCHMARK](PERF02_API_BENCHMARK.md)
- **GAPS** — [REMAINING_VERIFICATION_GAPS](REMAINING_VERIFICATION_GAPS.md)
- **DB** — [PERF04_DATABASE_BENCHMARK](PERF04_DATABASE_BENCHMARK.md)
- **H63** — [PG-063_FINAL_VERIFICATION](../page-verification/phase-2/PG-063/PG-063_FINAL_VERIFICATION.md)
- **W63** — [PG-063_GAPS_AND_DEPENDENCIES](../page-verification/phase-2/PG-063/PG-063_GAPS_AND_DEPENDENCIES.md)
- **PLAN** — [PERFORMANCE_TEST_PLAN](PERFORMANCE_TEST_PLAN.md)
- **REL** — [REL01_RECOVERY_VERIFICATION](REL01_RECOVERY_VERIFICATION.md)

Additional authorities include the [executive summary](EXECUTIVE_SUMMARY.md), [final findings](FINAL_FINDINGS_REGISTER.md), [remediation sequence](REMEDIATION_AND_REGRESSION_PLAN.md), [security findings](SECURITY_FINDINGS.md), [static limitations](STATIC_SECURITY_ASSESSMENT_SUMMARY.md), [progress ledger](PROGRESS_LEDGER.md), [authentication results](SEC06_AUTHENTICATION_SESSION_VERIFICATION.md), [recovery smoke](SESSION_AND_PERFORMANCE_REGRESSION.md), [test plan](MASTER_TEST_PLAN.md), [lab setup](QA_LAB_SETUP.md), [tool inventory](TOOL_INVENTORY.md), [historical incident ledger](../page-verification/PHASE_2_PROGRESS_LEDGER.md) and [PG-028 execution results](../page-verification/phase-2/PG-028/PG-028_TEST_EXECUTION_RESULTS.md). The [architecture report](ARCHITECTURE_AND_THREAT_MODEL.md) explicitly carries [PG-063](../page-verification/phase-2/PG-063/PG-063_ADVERSARIAL_EXECUTION_ADDENDUM.md) as historical context. Its failures and partial variants are carried forward for review only. No additional confirmed defect classification is inferred.

### Evidence units and limits

- [Readiness](readiness-65046bcc.json) and [offline records](regression-9476091c.json) preserve the payroll and leave failures separately. The 240 passing and one failing regression records include parent groups. Two leave repeats preserve three historical occurrences of the same failure.
- [Original matrix and business reads](functional-9476091c.json) retain 80 checks and 64 reads. [Closure records](closure-3d338351.json) retain six runs. Runs 2, 4 and 6 contribute 23, 16 and 14 passing vectors. The 16 overtime checks are included in 53. Run 2 also had two mismatches. Diagnostic run 3 had six passes and two mismatches. Benchmark run 5 contains separate serial and paired samples.
- [Original browser data](frontend-9476091c.json) and [populated browser data](populated-ui-3d338351.json) retain separate populations. The original entry redirects and interrupted runs cannot supply missing witnesses. Server cancellation traces, production telemetry, component initiator stacks, comprehensive scanner reports and financial concurrency evidence are unavailable.
- The [reporting manifest](integrity.json) records 56 paths. The previous 50 paths, 39 baseline paths and [11 checkpoint references](checkpoint-01.json) overlap. These are retained custody records, not additive test totals. This standalone register does not revise the retained evidence set or claim a fresh runtime verification.
- The incoming commit after a40f310e contains the six final reports, ledger and manifest. Prior independent ignore-file commits, lab history and all earlier outcomes remain untouched. The nine closure stacks reported owned resources absent, with five containers, five networks, ten volumes and 25 images in both inventories. This statement relies on retained evidence only.

### Deduplication decisions

The confirmed viewer defect, browser oracle discrepancy, product contract and datasource incident have distinct owners and acceptance evidence. The original and repeated overtime failures belong to one fixture action and one policy decision. Early provisioning and migration-history issues already addressed in the lab are regression prerequisites in TODO-009–012, not new application defects. The scanner gate is counted once under F. OPT-04 belongs to D and OPT-06 to E. Financial concurrency belongs to H and is excluded from the five category I counts. Stress, spike and endurance have different stopping and acceptance evidence. The deferred reliability records describe future scope, not failures of the completed bounded recovery phase.

All unresolved outcomes from the consolidated assessment are mapped to the 46 primary records. The program remains partial. This is a documentation handoff only.
