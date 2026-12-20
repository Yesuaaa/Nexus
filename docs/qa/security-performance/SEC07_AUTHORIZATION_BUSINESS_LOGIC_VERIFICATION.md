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
