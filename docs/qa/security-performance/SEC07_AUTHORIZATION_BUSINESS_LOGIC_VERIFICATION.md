# SEC-07 · Authorization and business rules · PARTIAL

20 December 2026 · HEAD 9476091cf0ec66ef14d5616d1cfdeb644b846373. [Commands, exits and named test results](regression-9476091c.json) · [Runtime evidence](functional-9476091c.json) · [SHA-256 by file](integrity.json). Source paths below are relative to this revision. For each named offline test, its checked-in assertions define the expected fields, statuses and state. A tick records that the test returned successfully. Node did not emit individual assertion values or counts. Parent tests are included in its totals.

[Execution key](SEC06_AUTHENTICATION_SESSION_VERIFICATION.md). M tested the anonymous visitor, two clients, two ordinary staff, two department heads, limited HR admin m1, payroll admin m2 and superadmin r1. All eight reads per actor went to backend routes through Next.js. Each cell gives expected and actual HTTP status, equal in all 80 cases. All 80 combined status and body checks PASS. JSON triples preserve expected, actual and predicate result in column order.

| Actor | Me  | Settings | Users | Requests | Inbox | Workload | Payroll | Billing |
| ----- | --- | -------- | ----- | -------- | ----- | -------- | ------- | ------- |
| anon  | 401 | 401      | 401   | 401      | 401   | 401      | 401     | 401     |
| c1    | 200 | 200      | 403   | 200      | 403   | 403      | 403     | 403     |
| c2    | 200 | 200      | 403   | 200      | 403   | 403      | 403     | 403     |
| s1    | 200 | 200      | 403   | 403      | 403   | 403      | 403     | 403     |
| s2    | 200 | 200      | 403   | 403      | 403   | 403      | 403     | 403     |
| h1    | 200 | 200      | 403   | 403      | 200   | 200      | 403     | 403     |
| h2    | 200 | 200      | 403   | 403      | 200   | 200      | 403     | 403     |
| m1    | 200 | 200      | 403   | 403      | 403   | 403      | 403     | 403     |
| m2    | 200 | 200      | 403   | 403      | 403   | 403      | 200     | 200     |
| r1    | 200 | 200      | 200   | 403      | 403   | 403      | 200     | 200     |

Under /api, 8 unauthorized responses (401) and 43 forbidden responses (403) required a string error and no keys except error and optional code. The 29 successes required the following fields in [matrix.cjs](../../../scripts/sec01/matrix.cjs).

- auth/me and auth/settings required the properties in SEC-06. users required total 9 and nine entries.
- client/service-requests required total and length 1 and the exact owner's synthetic title. request-inbox required matching department ID and totals 2 for H1, 0 for H2. workload?week=2026-12-14 required own staff name and excluded the other department's staff name.
- payroll/overview required scope.periods 0 and billing/overview required totals.invoiced “0.00”. These distinguish grants on the two admins. Populated financial record isolation remains NOT RUN in M.

## Additional variants and boundaries

Paths below start at apps/api/tests. See A and B for the exact named cases and variants. They use their own synthetic accounts. Only M covers all ten personas.

| Module and references                                                                                                                        | Required and observed behavior                                                                                                                                                                                                                              | Status           |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| A features/auth/{admin-access-profiles,capabilities-integration,administrative-conversations}.test.ts and features/users/role-policy.test.ts | Presets and independent grants respect live roles. Oversight cannot impersonate or mark another party read. Handoff, assignment removal and deactivation change access.                                                                                     | PASS             |
| A features/request-inbox/request-inbox-visibility.test.ts and B request-workflow*.test.ts, request-conversations.test.ts                     | Scoped access, formal approval before activation, notification recipient boundaries and exclusion of internal notes. B administrative-workflow allows metadata inspection without operational authority.                                                    | PASS             |
| A features/attendance/{backend,fixed-schedule}.test.ts                                                                                       | Ownership, missing employee conflict 409, overnight attribution, daily requirements, breaks and scheduling.                                                                                                                                                 | PASS             |
| A features/leave/leave-requests/attendance-conflicts.ts lines 114–115                                                                        | Legacy verified overtime review expects 409 matching “Overtime overlaps approved leave”. Actual 409 with “Department Head verification and independent admin approval are required”. Repeated twice, both exit 1. First failing iteration actor not logged. | FAIL QA-94760-01 |
| A leave-requests.test.ts following the failed assertion                                                                                      | Later workflow checks in the interrupted case did not execute.                                                                                                                                                                                              | BLOCKED          |
| A features/auth/payroll-page-routes.test.ts and B features/payroll/periods.test.ts, features/billing/payroll-report.test.ts                  | Page permission mapping, separate approval access, period boundaries including leap years and approved snapshot access for report and export.                                                                                                               | PASS             |
| A features/billing/{billing-read,booking-settlement}.test.ts and B features/billing/billing-write.test.ts                                    | Issued invoice totals preserved, decimal-safe admin collections idempotent and audited, duplicate or unverified allocations denied and settings writes restricted.                                                                                          | PASS             |
| B features/billing/phase-5-7-stale-mutations.test.ts                                                                                         | Stale cancellation and deletion both 409. Invoice ISSUED, expense 30.01, receipt preserved, zero new audit events. Concurrent current writes one winner each.                                                                                               | PASS             |

Q1 legitimate misuse and Q2 direct entry cover Functional, Negative, Security and Abuse case in M. Q3 leakage covers Integration and Data integrity in M and conversation tests. Q4 malformed input and Concurrency cover credential validation, refresh and stale writes. Q5 Recovery covers service interruption in REL-01. Q6 checks relationship and workflow boundaries in approvals, messaging and leave. Accessibility is sampled in PERF-01. No exhaustive write-by-actor matrix, external settlement, full keyboard review or independent SQL audit reconstruction. QA-65046-01 remains NOT VERIFIED. No inference from hidden controls.

## Closure · additional backend variants

[Run records](closure-3d338351.json) and [SHA-256 manifest](integrity.json). Prefix all lane names with `node scripts/sec01/stack.mjs`. Run numbers below refer to the one-based order of the JSON array. The prior 80 checks stand. New joint assertions reference scripts/sec01/closure.mjs. The two pilot setup discrepancies are excluded from confirmed behavioral passes.

- Run 2 closure. Both owners obtained HTTP 200, their matching request ID and client ID and no internal block on GET request-workflows/{id}. Each foreign client and unrelated H2 received 404. For ES1 history H1 received 200 with employeeId es1, H2 received 404 and ordinary S2 received 403. HR-only M1 received 403 for invoice and payroll lists. M2 received 403 on users/c1. Denied reads required an error with no keys outside error and code. R1 self-role and status writes each returned 403.
- Run 6 relationships. C1 and H1 saw exactly one synthetic message on thread. C2, H2, S1 and R1 each received 404 Conversation not found without messages. H1 saw the seeded allocation and no S2 name. Assignment of ES2 to the D1 project returned 409 Choose active department staff with an active login. Project, staff, thread and message hashes stayed equal. Changing an active head's role returned 409. [Role results](SEC06_AUTHENTICATION_SESSION_VERIFICATION.md).
- Run 4 contracts. [Overtime](QA-94760-01_RECONCILIATION.md) isolates actor permissions, approval order, audit state and duplicate handling. Run 5 verifies financial read permissions on populated drafts and calculations.

These extend Q1–Q3 ownership and direct access, Q4 replay and Q6 workflow coverage. Q5 cancellation is in REL-01. Earlier ten-category mapping remains applicable. Full matrix remains PARTIAL for financial writes and the stopped legacy leave case.
