# Execution results

440-testsec-security-penetration-performance-and-reliability-phases · 46e97ada7352912650ad86f92e9a2df846e69ca2 · 22 December 2026, Asia/Singapore

53 cases — 40 PASS, 5 FAIL, 2 PARTIAL, 3 BLOCKED, 0 NOT RUN, 3 DEFERRED

272 mandatory observations — 240 PASS, 21 FAIL, 3 PARTIAL, 5 BLOCKED, 0 NOT RUN, 3 DEFERRED

185 variant groups — 148 PASS, 25 FAIL, 2 PARTIAL, 6 BLOCKED, 0 NOT RUN, 4 DEFERRED

47 cases could be exercised. All were attempted. The [register](DEPARTMENT_TEST_CASE_REGISTER.md) is the observation ledger. Transcript stems below resolve under evidence/ with a .txt extension. Raw Windows transcripts are preserved in [the archive](evidence/transcripts.zip). Text copies use UTF-8 and replace absolute workspace prefixes where present. Playwright error-context paths refer to temporary output. [Selected snapshots](evidence/snapshots.txt) preserve material DOM evidence.

## Raw runner reconciliation

| Transcript            | Pass / fail          | Interpretation                                                                                       |
| --------------------- | -------------------- | ---------------------------------------------------------------------------------------------------- |
| unit                  | 11 / 0               | Department validation and project directory state                                                    |
| api                   | 246 / 0              | Nested Node results include parent suites. Exceptions from forced transaction failures are expected. |
| linked, grants, stale | 13 / 0, 8 / 0, 1 / 0 | Overlapping synthetic organization and service cases, extra grants and version check                 |
| native                | 1 / 0                | 197 migrations, two backend IDs overlapping at candidate lock                                        |
| browser               | 30 / 11              | 41 instances including two real rewrite checks and a failed auxiliary locator                        |
| width                 | 0 / 1                | Corrected geometry probe, all ten widths measured                                                    |
| wide                  | 3 / 2                | Three wide controls passed, both paced Escape cases failed                                           |
| more                  | 6 / 0                | Real lifecycle plus five mock observations. Malformed and volume policy remain deferred.             |
| team                  | 3 / 2                | Real team lifecycle and two redirects passed. Privileged fixtures retained details.                  |
| access                | 5 / 0                | Page access by actual details grant and compact sort                                                 |
| recheck               | 1 / 1                | Read-only drawer passes, existing member still offered                                               |
| workload              | 2 / 2                | Removal and totals pass. Focus and keyboard sequence failures remain.                                |
| focus                 | 1 / 12               | Team validation after blur passed. Both assignment controls failed at six widths.                    |

## Browser triage

The original suite remains failed. #3 assumed a native table on Management. The corrected probe waited for visible identity and used actual Overview headers. #9 and #13 expected wide sort buttons at 1280. Both scenarios passed at 1680 and Sort column worked at 1280. #10 and #11 left Edit open. View had already returned focus. #16 observed an early settings request. USER and STAFF made no department request, and removing only departments:read from privileged mocks left details intact. #23 compared counts and comma-separated strings with the current list presentation. Independent grouping assertions passed. #26 used flex direction on a grid. Independent header widths and dt/dd positions confirmed a real discrepancy. #33 omitted details from the read-only mock. Its last click timed out after reload. #34 exposed a current member. #39 showed Add focused, zero selected and Save disabled after invalid input. Explicit blur and waiting for validation before Add allowed the original remaining assertions to pass. The timing cause remains open.

The host build emitted a CSS pseudo-class warning. Next start warned about standalone output. The upstream receipts independently prove the rewrite in this test environment. Node pg warned about concurrent client.query calls. No deployment or provider integration was attempted.

## Case outcomes

| Case                           | Result   | Scored observations       | Evidence stems       |
| ------------------------------ | -------- | ------------------------- | -------------------- |
| DPT-001 Draft validation       | PASS     | 3 PASS                    | unit                 |
| DPT-002 Create and edit        | PASS     | 3 PASS                    | api                  |
| DPT-003 Browser CRUD           | PASS     | 5 PASS                    | more                 |
| DPT-004 Versioned saves        | PASS     | 5 PASS                    | stale                |
| DPT-005 Directory              | PASS     | 4 PASS                    | wide access          |
| DPT-006 Directory recovery     | PASS     | 4 PASS                    | browser              |
| DPT-007 Delete integrity       | PASS     | 4 PASS                    | api                  |
| DPT-008 Dependent records      | PASS     | 2 PASS                    | api                  |
| DPT-009 Head eligibility       | PASS     | 3 PASS                    | api                  |
| DPT-010 Temporary leadership   | PASS     | 4 PASS                    | api                  |
| DPT-011 Establish organization | PASS     | 4 PASS                    | linked               |
| DPT-012 Head replacement       | PASS     | 4 PASS                    | linked               |
| DPT-013 Head contention        | PASS     | 5 PASS                    | native               |
| DPT-014 Member inputs          | PASS     | 3 PASS                    | api                  |
| DPT-015 Candidate API          | PASS     | 3 PASS                    | api                  |
| DPT-016 Member replay          | PASS     | 3 PASS                    | linked api           |
| DPT-017 Drawer                 | PASS     | 4 PASS                    | recheck              |
| DPT-018 Picker                 | FAIL     | 3 PASS, 1 FAIL            | browser recheck      |
| DPT-019 Assignment feedback    | PASS     | 4 PASS                    | browser              |
| DPT-020 Edit focus             | PASS     | 4 PASS                    | browser              |
| DPT-021 Transfer               | PASS     | 6 PASS                    | linked api           |
| DPT-022 Member integrity       | PASS     | 3 PASS                    | api                  |
| DPT-023 Team policy            | PASS     | 5 PASS                    | api linked           |
| DPT-024 Team lifecycle         | PASS     | 5 PASS                    | team                 |
| DPT-025 Bulk removal           | PASS     | 4 PASS                    | browser              |
| DPT-026 Team validation        | PARTIAL  | 3 PASS, 1 PARTIAL         | browser focus        |
| DPT-027 Portal access          | PASS     | 3 PASS                    | browser access       |
| DPT-028 Overview admission     | FAIL     | 3 PASS, 1 FAIL            | browser team access  |
| DPT-029 API isolation          | PASS     | 4 PASS                    | api                  |
| DPT-030 Grant transitions      | PASS     | 6 PASS                    | grants               |
| DPT-031 Session invalidation   | PASS     | 2 PASS                    | api                  |
| DPT-032 Read safety            | PASS     | 2 PASS                    | api                  |
| DPT-033 Rewrite proof          | PASS     | 5 PASS                    | browser              |
| DPT-034 Overview totals        | PASS     | 7 PASS                    | browser api          |
| DPT-035 Gap grouping           | PASS     | 3 PASS                    | more                 |
| DPT-036 Overview accessibility | PASS     | 4 PASS                    | browser              |
| DPT-037 Overview recovery      | PASS     | 4 PASS                    | browser              |
| DPT-038 Responsive layout      | FAIL     | 44 PASS, 6 FAIL           | width                |
| DPT-039 Row keyboard           | FAIL     | 2 PASS, 1 FAIL, 1 PARTIAL | browser wide         |
| DPT-040 Service routing        | PASS     | 5 PASS                    | linked               |
| DPT-041 Project protection     | PASS     | 4 PASS                    | linked               |
| DPT-042 Project directory      | PASS     | 4 PASS                    | api unit             |
| DPT-043 Workload               | PASS     | 5 PASS                    | api workload         |
| DPT-044 Staff assignment focus | FAIL     | 24 PASS, 12 FAIL          | focus workload       |
| DPT-045 Workload recovery      | PARTIAL  | 1 PASS, 1 PARTIAL         | workload             |
| DPT-046 Navigation performance | PASS     | 3 PASS                    | stack overview-stack |
| DPT-047 Shared monitoring      | PASS     | 5 PASS                    | stack overview-stack |
| DPT-048 Static assessments     | BLOCKED  | 0 PASS, 3 BLOCKED         | controls             |
| DPT-049 Dynamic assessments    | BLOCKED  | 0 PASS, 1 BLOCKED         | controls             |
| DPT-050 Business load          | BLOCKED  | 0 PASS, 1 BLOCKED         | stack                |
| DPT-051 Batch policy           | DEFERRED | 0 PASS, 1 DEFERRED        | browser              |
| DPT-052 Malformed success      | DEFERRED | 0 PASS, 1 DEFERRED        | more                 |
| DPT-053 Supported size         | DEFERRED | 0 PASS, 1 DEFERRED        | more                 |
