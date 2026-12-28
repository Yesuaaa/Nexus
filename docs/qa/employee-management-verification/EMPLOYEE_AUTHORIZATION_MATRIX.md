# Actor, resource and operation matrix

[EMP-12 final handoff](EMPLOYEE_MANAGEMENT_FINAL_HANDOFF.md) replaces prior status, decision and verifier instructions. Use evidence/emp12/verify.cjs.txt for the current manifest.

## Coverage boundaries and manual work

- **EMP-024.** Node requests via Next and Express used GET /api/employees?pageSize=100, linked Alice detail and account-only detail. Default ADMIN, read-only ADMIN and SUPERADMIN received 200. Ordinary STAFF, Head and USER received 403 without protected markers. All protected digests matched. privacy.txt lists exact nested keys. No compensation amount, reason marker, credential, token or grant markers were found. No financial visibility is inferred from employee access.
- docs/features/employee-management.md, employee-table.tsx, employee-details-drawer.tsx and use-employee-table.ts support identity, image, email and contact, role, status, placement, type, date, filtering and archive display. Editors also use updatedAt and linked identifiers for mutation and account workflows. Department and team names support display. Read-only necessity for createdAt, updatedAt, raw accountId, department.code and redundant departmentId/teamId alongside nested IDs remains unspecified, including account-only timestamps. D01 establishes purpose limitation without granting these fields. Compare exact per-projection keys once resolved. No undocumented field alone is called a defect.

See the final handoff for the EMP-091 guard failure and superseding SUPERADMIN-only decision.

---

## Archived pre-EMP-12 report

All sections below describe the previous verification and preserve its original decisions and counts.

## Current verification

EMP-024 now includes 18 populated projection checks across six actors in evidence/closure/privacy.txt. D1 still conflicts with AGENTS.md. No delegated reset was executed.

[Verification closure](EMPLOYEE_MANAGEMENT_VERIFICATION_CLOSURE.md) | [Case comparison](EMPLOYEE_OUTSTANDING_CASE_RECONCILIATION.md) | [Decisions](EMPLOYEE_PRODUCT_DECISION_REGISTER.md)

## Original run record

The material below preserves the baseline. Earlier totals, outstanding work and verifier instructions apply only to that snapshot.

All paths below use `/api/employees`. R requires employees:read, C requires employees:create and create page access, E requires employees:manage and edit, D requires employees:manage and delete. M is the manage permission check on status options.

| #   | Method and relative path          | Gate | Resource and additional contract                                                                                                             |
| --- | --------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | GET /                             | R    | Directory, filter and overview totals, separate archive                                                                                      |
| 2   | GET /:id                          | R    | HR or account-only detail                                                                                                                    |
| 3   | GET /team-options                 | R    | Department-scoped names, independent of full department detail                                                                               |
| 4   | GET /:id/status-options           | M    | Replacement context for status change                                                                                                        |
| 5   | POST /                            | C    | 201 profile with login. Only SUPERADMIN creates Admin or supplies privileged access                                                          |
| 6   | POST /accounts/:accountId/profile | C    | 201 attach by identity, preserve existing credentials                                                                                        |
| 7   | PUT /:id                          | E    | 200 partial profile, employment, placement or status. Guarded role and Admin email changes, self restrictions and optional expectedUpdatedAt |
| 8   | POST /:id/account                 | C    | 201 provision missing Staff login                                                                                                            |
| 9   | POST /:id/account/password        | E    | 204 Staff credential reset, revoke sessions, no-store                                                                                        |
| 10  | PATCH /:id/account/status         | E    | 204 boolean isActive. Linked UI also uses #7                                                                                                 |
| 11  | DELETE /:id/account               | D    | 204 archive inactive login                                                                                                                   |
| 12  | POST /:id/account/restore         | E    | 204 restore archived login inactive                                                                                                          |
| 13  | DELETE /:id/account/permanent     | D    | 204 remove archived login, retain HR history                                                                                                 |

## Observations by actor

Every API cell below applies to all operations in the group. Evidence in [admission](evidence/admission.txt), [API](evidence/api.txt), [browser](evidence/browser.txt) and [updated selectors](evidence/journey.txt). Session checks use auth.middleware.ts, page grants use admin-page.middleware.ts, auth.permissions.ts and the employees.controller.ts guards. Staff login actions exclude self and privileged targets. No department ownership exception grants directory access.

| Actor                                     | Directory and overview UI                                                       | #1–3       | #4         | #5,6,8         | #7,9,10,12       | #11,13         |
| ----------------------------------------- | ------------------------------------------------------------------------------- | ---------- | ---------- | -------------- | ---------------- | -------------- |
| Anonymous                                 | Redirect, no data reads in mock                                                 | 401        | 401        | 401            | 401              | 401            |
| Expired, session removed or disabled      | Revoked session checked on save and reload, expiry and disabled UI not replayed | 401        | 401        | 401            | 401              | 401            |
| USER or ordinary STAFF                    | Redirect in mock                                                                | 403        | 403        | 403            | 403              | 403            |
| Current or former Head on same session    | STAFF gate, head-specific navigation not rerun                                  | 403        | 403        | 403            | 403              | 403            |
| ADMIN explicit empty grants               | Overview excluded in mock                                                       | 403        | 403        | 403            | 403              | 403            |
| ADMIN grants removed after successful GET | Open save rejected, reload to /module                                           | 403        | 403        | 403            | 403              | 403            |
| ADMIN read only                           | Controls assessed by source                                                     | 200        | 403        | 403            | 403              | 403            |
| ADMIN delegated grants                    | Read UI needs employee access. canEditEmployee distinguishes attach from update | R          | M          | C              | E                | D              |
| ADMIN default synthetic fixture           | Both pages admitted                                                             | yes        | yes        | Staff          | eligible targets | eligible Staff |
| SUPERADMIN                                | Both admitted                                                                   | yes        | yes        | includes Admin | subject guards   | eligible Staff |
| Transferred STAFF                         | No implied directory authority                                                  | detail 403 | STAFF rule | STAFF rule     | STAFF rule       | STAFF rule     |

Numeric rows are exact independent Express observations. Grant symbols describe source rules with representative positive executions, not exhaustive combinations. First ten denied actors × 13 operations had stable Employee, User, Department, Team with members and both management-history digests after each response. Read-only admin obtained the first three responses only. Negative mutations used empty payloads to verify middleware ordering. Assertions exclude credential and named pay keys, synthetic identifier, contact and email in denials. A seeded monthly EmployeeCompensation row was also checked for SUPERADMIN and read-only ADMIN on both list and detail. Contact email was present while rate and reason canaries were absent (projection.txt). These checks do not constitute a complete nested-field data classification review.

Frontend checks used the supported navigation destinations and request ordering. Anonymous directory goes to /internal/login. USER goes to /dashboard and STAFF to /module in the fixture. Actual browser writes use an authorized ADMIN. The isolated stack independently uses m1 with HR access. A Team Lead alone is STAFF. #9 conflicts with the broad AGENTS reset rule. docs/rbac.md explicitly permits the scoped Staff exception. Seek written resolution before changing either contract. Also reconcile docs/features/employee-management.md line 56 PATCH with actual POST restore.
