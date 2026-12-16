# Employee Management (Admin)

- Developed: 2026-10-26
- Issue: #37
- Status: Implemented

## Scope and implementation

Employee Management is available to Superadmins and Admins with employee read access. Superadmins can open it from Account Management in the Administration sidebar.

The directory uses the existing EXP admin canvas, Inter typography, navy actions, compact tables, and shadcn/Radix components. These choices keep the page consistent with Account Management and Department Management. Motion is limited to the existing dialog, menu, and drawer transitions.

Admins can search, filter, and page through employee records; add or edit employment details; view an employee drawer; and update employment status. Adding an employee creates a portal account in the same transaction. Superadmins choose Staff or Admin when creating an employee. Admins with employee creation access create Staff accounts. The directory lists undeleted Admin and Staff accounts, then employee records without a login. Accounts without a linked HR record appear with Not set employment fields; editing them opens Complete employee details and creates only the HR profile. Employee records without a login show "No login" and can still be viewed, edited, marked active or inactive, and given a new login. Editing employment details never accepts a password. Employee Management does not expose arbitrary account linking or unlinking.

The Department Management Employees and Teams drawer assigns people to departments and teams without changing portal-account associations or access. Portal-user provisioning and employee synchronization remain managed by their existing flows.

## Data and integration rules

Employees have their own employee ID, personal information, department, position, employment type, status, required start date, and optional team. Active and On Leave allow sign-in. Inactive disables sign-in and revokes sessions. `POST /api/employees` accepts `accountRole` as `STAFF` or `ADMIN` and defaults to `STAFF` when omitted. The server only accepts `ADMIN` from Superadmins. New logins mirror the employee's name, email, contact number, position, department, and team.

Department and team assignments are validated together. Profile edits mirror name, email, contact number, department, team, and position into the linked account while retaining its ID, password, role, and activation state. Only a Superadmin can change the email of an Admin's account; for everyone else, including that Admin, the API refuses the change and the form shows the email as read-only.

Edit forms for employees, departments, and teams send only the fields that changed. Employee and department edits also send the `updatedAt` they started from as `expectedUpdatedAt`; when the record changed since, the API answers 409 with code `STALE_RECORD` and the form keeps what was typed on top of the latest details. Department heads and team leads must be reassigned before an update that would leave them without the required assignment.

## Validation

The form shows an error after a field loses focus or when submission focuses the first invalid field. A reserved message line keeps the layout steady. The API enforces the same rules:

- Employee ID is required, starts with EXP-, and is limited to 40 characters using letters, numbers, hyphens, and underscores. The form fixes the prefix and allows editing the suffix. Automatically provisioned employees also receive EXP- IDs. Existing records are not bulk-renumbered: an older EMP- ID stays until someone types a new one.
- Full name is required, 2 to 100 characters, starts with a letter, and accepts Unicode letters, combining marks (an accent typed separately, Devanagari or Thai vowel signs), spaces, hyphens, apostrophes, and periods, the same rule as registration and the profile page. Names are saved in Unicode NFC form, so "José" typed with a separate accent is stored like the precomposed spelling.
- Email is required and must be valid; contact number is required, must have 11 digits, and start with `08` or `09`.
- Position and start date are required. Position is 2 to 100 characters, must include a letter, and accepts letters, any Unicode number (such as 2 or Ⅱ), spaces, and `. , : ' & / ( ) + # _ - – —`, for example "UI/UX Designer", "C++ Developer", "R&D Lead", "Engineer II – Platform", or "QA_Lead". Department Management uses the same rule for member positions. The start date must be a real calendar date. New employees must have a start date on or after the current date in Asia/Manila.
- Employment type and department are required. Team requires an explicit team selection or the `No team` option.
- Adding an employee or creating a login through the separate modal requires a password and confirmation. Both password fields have Show/Hide buttons. Passwords require at least 12 characters with uppercase, lowercase, number, and special character.

Superadmins select the account role before entering employee details. For Staff, **Create Staff** saves the employee and login. For Admin, **Configure Access** opens the same presets and page permission matrix used by Access Control. **Create Admin** saves the employee, login, and selected page permissions together. An empty selection gives the new Admin no delegated page access. Initial permissions are recorded in the account creation history.

Employee and account creation is atomic. A duplicate employee ID or portal-account email rolls back both records and any initial permission assignment. Matching email alone is never used to attach an existing account.

Employment types are Full-time, Part-time, Contract, and Intern. Statuses are Active, Inactive, and On leave. Teams must belong to the selected department.

## UI behavior

The Employees navigation uses **Overview** and **Management**. In the employee form, **Account Credentials** appears below **Basic information** when available. Superadmins retain role and password management; Admins with Employee Management edit access can change another Staff account's password while the Staff role remains read-only. This uses the employee-specific password endpoint, which revokes sessions and records the actual actor without storing the password in history. Admins cannot reset Admin, Superadmin, Client, archived, or their own logins through this endpoint.

The directory supports search, department, employment type, and status filters, plus server pagination. The table scrolls independently within the management card and keeps its desktop column header visible, while the surrounding filters and pagination remain available. Loading, retryable errors, empty results, pending actions, and field errors appear in context.

The detail sheet follows Department Management's overlay, focus restoration, scrolling body, fixed footer, and mobile sizing. Department member removal removes only the assignment. Employment status and department membership changes require confirmation.

## Update — 2026-12-05: Directory status and archive restoration

Correction (2026-12-08): the letters-and-spaces-only rule for Full Name and Position was reverted because it rejected real names and job titles and existing records. Full Name again follows the registration rule, and Position accepts the job-title characters listed under the form rules above. Employee ID validation retains its original rules.

The directory badge, status filter, and status sort treat a deactivated login as Inactive, even when its HR status remains Active or On leave. An active account without an HR profile displays Active. The details drawer shows employment status and account status separately. Type and status sorting use their displayed labels alphabetically. Repeated clicks alternate ascending and descending order, including the employee-name order within matching values, while missing values stay last.

Archive offers Restore account for another Staff account to actors with `employees:manage`. `PATCH /api/employees/:id/account/restore` accepts an inactive archived Staff account, including an account without an HR profile. It clears only the archive timestamp and revokes sessions; the account stays inactive with its existing credentials and employee assignments. Restoration and its `RESTORED` account history event share a transaction under `EMPLOYEE_MANAGEMENT`. Self-restoration and Admin credentials remain outside this action.

Correction (2026-12-08): team descriptions follow the department description rule again: letters, spaces, periods, and commas, up to 500 characters, in the form, the API, and Atlas. The free-text change was reverted.

Implementation verification for this update is deferred at the user's request. CI, typechecking, and regression suites have not been run for these changes.

## Update — 2026-10-26: Temporary department head handoff

When an Admin deactivates a current department head, the panel selects the longest-serving eligible employee in that department by start date. Employees with no start date are considered after dated employees and ordered by their record creation date. The Admin can choose another active Staff member with an EXP account before confirming. Deactivation and head reassignment require an eligible replacement and are saved together.

When the original head returns to Active, EXP restores them if the temporary assignment is still in place, then clears the temporary handoff. A permanent head change in Department Management clears the handoff so a later status update will not overwrite that decision.

Employee form validation follows registration's interaction pattern: submitting focuses the first invalid field, blur reveals that field's error, and a reserved message line keeps labels, controls, and errors aligned across each two-column row. Every form field is required; the team field must explicitly select either a team or `No team`.

Migration `20261026110000_temporary_department_head_coverage` adds the handoff tracking fields. It was applied to the configured Supabase database on 2026-10-26, and Prisma confirmed the schema was up to date afterward.

## Update — 2026-10-30: Login lifecycle

Edit Employee includes the linked account's name, email, and contact information. Superadmins can also change another Admin or Staff account's role and reset its password from the edit panel. The separate Create login account modal calls POST /api/employees/:id/account and provisions an employee without an existing login.

Use **Deactivate account** or **Reactivate account** from the row menu. Deactivation suspends open shifts and revokes sessions. Reactivation restores sign-in with the existing password. Deactivating a department head prompts for temporary coverage.

Deleting a login first requires deactivation and moves it to Archive using accountDeletedAt. Permanent deletion is a separate confirmed action available from Archive. Archiving preserves its User row, HR link, and assignments; permanent deletion removes its User row and sessions. The employee HR record, department, team, and position remain; the userId becomes null and account-based leadership links are cleared by the existing foreign keys. A new login may then be created with a new identity. No live accounts are removed by this implementation; deletion happens only through a confirmed action. Existing retired rows are not bulk-purged.

## Database rollout

Migration `20261026100000_employee_management` was applied to the configured Supabase database on 2026-10-26. It creates employee records for existing Staff/Admin accounts and department or team members without copying login credentials. Migration status confirmed the database was up to date afterward.

Generating the Prisma client alone does not apply migrations. See the [Prisma guide](../prismaGuide.md) for the deployment command and connection settings.

## Verification

The earlier Employee Management implementation passed the API suite (29 tests), web unit suite (11 tests), production web build, TypeScript checks, and browser checks for employee form validation and creation, the directory toolbar, and mobile layout. After removing Employee Management account controls, API and web TypeScript checks, targeted ESLint, and `git diff --check` passed. Test suites were not rerun for this update.

Accounts awaiting an HR profile can still be deactivated or reactivated. Archive account is available for deactivated accounts. Archive lists soft-deleted Admin and Staff accounts with their archived dates. Admins may permanently delete Staff accounts from there. Superadmins manage Admin accounts. Self-deletion is blocked.

## Account-based directory

GET /api/employees starts from User records with role ADMIN or STAFF and accountDeletedAt=null, then joins Employee by userId. Account name, email and contact information come from User. The EXP ID and employment details come from Employee. The directory displays one status per account. Inactive accounts remain visible. Deleted accounts, client accounts, and Superadmins are excluded. Employee records without an account follow the accounts, with a null accountId and accountRole, so permanently deleting a login never hides the HR record. `pageSize` is optional, from 1 to 100, and defaults to 10. Missing HR fields are null (the employee ID is an empty string) and display as Not set. Employment filters exclude rows without matching HR details. Search uses account identity and linked employee ID, with stable account-based pagination. No accounts are linked by email.

The directory shows **On Leave** when an active employee has approved leave minutes for the current Manila calendar day. Sign-in stays enabled during leave. The directory returns to **Active** when the covered dates end or the approval is reversed, and deactivated accounts display **Inactive**.

Rows without HR details carry accountId, hasEmployeeRecord=false, and a directory ID prefixed with account:. Viewing and login actions work for these rows. POST /api/employees/accounts/:accountId/profile creates the HR profile transactionally for an eligible account without creating or resetting credentials. Duplicate/concurrent profiles are rejected.

GET /api/employees/team-options?departmentId= returns only the ID and name of a department's teams to employee readers. The employee form uses it, so adding or editing an employee does not need Department Management access.

Archive uses GET /api/employees?archived=true. POST /api/employees/:id/account/restore returns an archived Staff login to the directory as inactive and requires the Employee Management edit grant. DELETE /api/employees/:id/account requires an inactive account and archives it with session revocation. DELETE /api/employees/:id/account/permanent requires an archived inactive Staff account and preserves the HR record while clearing account-based relationships. Foreign-key-protected history blocks permanent deletion. Archived credentials cannot authenticate or be recreated through the login-creation endpoint. No existing database rows are changed automatically.

## Update — 2026-11-14: Administrative access consistency

[Phase 3C.2](superadmin-people-hr-administration.md) verifies Superadmin organization-wide HR administration without an Employee, Staff or Head identity. Create, Edit and login controls now require the effective `employees:manage` permission. Staff login lifecycle controls use the backend's account-role metadata and exclude the actor's own account; Admin rows retain HR editing while their credentials remain in Account Management. Existing backend scope, target eligibility, Head coverage and account lifecycle rules are unchanged.

## Update — 2026-11-15: Employee login lifecycle attribution

[Phase 4B.4B.3B](employee-account-lifecycle-attribution.md) records authenticated administrative actors for existing login provisioning, activation/deactivation, archival and permanent deletion. Account/link/FK effects share one operation and transaction without retaining credentials or personal profile values. Existing eligibility, self-protection, HR status, assignments and workflow rules remain. General Employee profile/status/assignment and Department Head management attribution is not implemented by this phase.

## Update — 2026-11-15: Employee creation attribution

[Phase 4B.4B.4A](employee-creation-profile-attribution.md) adds authenticated actor attribution to Employee + Staff account creation and eligible existing-account profile attachment. Account creation is recorded only for a new User; Employee birth and actual assignment synchronization share one operation/transaction without profile values or duplicate mirrored-field events. Existing lifecycle paths, general PUT/status/assignment logic and Department Head management are unchanged.

## Update — 2026-11-15: Employee update and derived leadership attribution

[Phase 4B.4B.4B](employee-update-head-attribution.md) records the authenticated actor for Employee PUT profile/HR/employment/assignment changes and all actual derived synchronization, Head handoff/restoration/title correction and Team Lead effects. All records share the existing business transaction and one operation, using safe IDs/state/field names only. Selection, eligibility, workflow, login status and no-op behavior are preserved. Standalone Department/Team Management attribution remains outside this phase.
