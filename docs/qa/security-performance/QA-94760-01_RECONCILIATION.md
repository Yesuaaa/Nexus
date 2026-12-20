# QA-94760-01 · Reconciliation complete for the implemented workflow

**Classification — outdated test expectation with a fixture inconsistency.** No application defect or security control failure established. The broader approval policy has a documentation conflict. No severity assigned.

[Original three failures](regression-9476091c.json) remain FAIL. [Run records](closure-3d338351.json) and [SHA-256 manifest](integrity.json). Prefix all lane names with `node scripts/sec01/stack.mjs`. Run numbers below refer to the one-based order of the JSON array. Run 4 contracts, exit 0 at 3d3383515209ac2f1bd7434f792b66982fa04cc8, recorded all 16 combined checks true.

## Why the messages differ

apps/api/tests/features/leave/leave-requests/transfers.ts makes the receiving head the verifier. In attendance-conflicts.ts lines 93–123 the test directly inserts a VERIFIED adjustment and expects both admin and superadmin to reach the overlap check. It then expects superadmin to approve an adjacent PENDING request. The original stack trace did not identify the loop actor. The second expectation was never reached.

The more specific executable contract in apps/api/tests/features/attendance/overtime.test.ts around lines 480–530 denies superadmin approval even after verification and requires an independent admin. apps/api/src/features/attendance/attendance.management.ts lines 1790–1885 checks scope, status, independent ADMIN and verification before validating leave around lines 398–407. The interval rule uses approved days with positive leave minutes in leave.repository.ts. The general guidance in docs/features/attendance-interface.md lines 74 and 182 describes wider superadmin and fallback decisions. Obtain a product decision on those exceptional paths before changing either contract. This result addresses a staffed department with a current independent head.

## Native decision lanes

scripts/sec01/populated.sql, fixture-access.sql and closure.mjs define the fixtures and checks. S1 belongs to D1 under H1. H2 leads D2. An overnight shift crosses approved Manila leave on November 24. Leave has three decisions. The legacy adjustment is a seeded pre-existing verified record for 00:00–02:00. The second adjustment is submitted via POST /api/attendance/adjustments for 23:00–00:00, immediately before leave. Review uses POST /api/attendance/adjustments/{id}/review with decision APPROVED.

| Case                                                                      | Expected and observed result                                                 | Stored effect                                |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------- |
| M1 with HR only                                                           | 403 Attendance management access is required                                 | Legacy remains VERIFIED                      |
| R1 grants M1 workforce request read and edit                              | 200, SQL contains edit                                                       | Same M1 session gains review authority       |
| M1 with independent H1 verification, overlap                              | 409 Overtime overlaps approved leave. Ask HR to reconcile the leave first.   | No final reviewer                            |
| R1 on overlapping or adjacent verified record, or adjacent pending record | 409 Department Head verification and independent admin approval are required | No final reviewer added                      |
| S1 adjacent and same-key replay                                           | 201 PENDING 60 minutes, replay 201                                           | One record, unchanged audit count on replay  |
| H2 outside department                                                     | 404 Adjustment not found                                                     | PENDING                                      |
| M1 before head                                                            | 403 Department Head verification is required before HR review                | PENDING                                      |
| H1 then M1                                                                | 200 VERIFIED then 200 APPROVED                                               | 60 minutes, verifiedById h1, reviewedById m1 |
| After explicit restoration of original page set                           | 403 Insufficient page permissions                                            | Same session loses review access             |

Audit rows advanced from 251 to 254. The observed adjustment transitions were INSERT by S1, UPDATE by H1 and UPDATE by M1. Denials preserved status, verifier, final reviewer and audit count. Independent leave, time and financial history hashes matched. The original downstream correction and exception assertions remain BLOCKED in that original case.

## Pilot discrepancies

Run 2 incorrectly assumed HR included workforce management. Run 3 restored a specific page list, which encounters the page guard before the management guard. Both returned 403. Runs 2 and 3 also returned 500 on adjacent submission. PostgreSQL reported a WorkflowNotification row policy failure in run 3. The isolated role had been created after migrations. Run 4 granted only scoped notification insert and select in the fixture, with row security retained. The preserved pilot failures describe lab setup. Production grants were never inspected. No application or historical test source changed.
