# Module status and business rules

Verified against the working tree on 2026-11-15, including uncommitted implementations. “Implemented” means source wiring exists, not that this audit deployed it or reran every behavioral suite. Paths are repository-relative. Reinspect affected code/tests before editing. This index does not limit future requirements.

## Accounts and module access

Account editing (2026-11-16): Superadmin Account Management uses a row-action edit panel for name, email, contact number and permitted role changes. `PATCH /api/users/:id` saves profile and role atomically with management history; self-role changes and leadership/promotion restrictions remain enforced. Employee HR fields and department/team assignment remain in People & HR. The inline Access column and bulk role save are removed.

Profile interface update (2026-12-05; regression verification deferred): The About card opens the same textarea editor for all account roles. Staff with an Employee retain the specialist bio save and version check. Other accounts save up to 2,000 characters through the existing `PATCH /api/auth/profile` with `{ about }`, stored as `User.settings.profileAbout` under a row lock without creating an Employee or adding a migration. Profile GET exposes `about`; the preferences reader excludes this metadata from preference validation. The portal topbar has one appearance toggle beside notifications, showing Moon in light mode and Sun in dark mode, with a tooltip naming the target mode; account-menu appearance entries are removed.

Implemented: account administration, JWT/session/refresh handling, fixed permissions, administrative capabilities, module registration, and route policy. Start with API `src/features/auth`, `users`, `modules`, and web `src/features/auth`, `accounts`, `workspaces`.

- `SUPERADMIN` has account-management and global administrative grants. Current `ADMIN` permissions include people/departments/services and separate `clients:read` / `clients:create`, but no `accounts:*`. Feature-specific Employee/Client provisioning has separate authorization.
- `STAFF` operations depend on current assignments/headship and feature conditions. Client maps to `USER`. Role changes, inactivity, and retirement are enforced on subsequent authenticated requests.
- Sign-in returns `ACCOUNT_DEACTIVATED` after verifying the password for an inactive, unarchived account. Unknown accounts, incorrect passwords, and archived accounts return the generic credential error. The web portals localize the deactivation toast.
- Administrative module access, organization read, management, and business-conversation inspection do not create assigned Staff, Head, Employee self-service, or owning Client identity. Explicit role/workflow checks still apply.
- Preserve self-role/status restrictions, Superadmin-only password resets, session revocation, retirement/restoration/permanent-deletion rules, and history-linked deletion protections.

Read `docs/rbac.md` and these records under `docs/features/`: `module-role-access.md`, `superadmin-authorization-foundation.md`, `superadmin-module-registration.md`, `client-creation-permission-separation.md`. Trace both permission maps and affected controllers/services before changing access.

## People, departments, clients, and attribution

Attendance review update (2026-11-16): overtime and corrections share Head verification → HR final decision. HR organization queues/counts/notifications exclude pending Head reviews; Superadmin can decide at either stage, preserving self-review denials, validation, and audit attribution. Correction verification does not mutate sessions. See migration `20261116120000_attendance_correction_verification` and `docs/features/attendance-interface.md`.

Implemented: HR records distinct from login accounts, account/employee lifecycle, client management, department/team structure and leadership, temporary head handoff/restoration, and scoped management attribution. Sources: API `src/features/employees`, `users`, `departments`, `clients`, and `src/shared/management-history.ts`; schema `AccountManagementChange` / `WorkforceManagementChange`.

- Employee creation supports new Staff provisioning and attaching a profile to an existing account, transactionally. Generic form updates cannot reassign account associations; preserve explicit lifecycle operations.
- `EmploymentType`: `FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERN`; `EmployeeStatus`: `ACTIVE`, `INACTIVE`, `ON_LEAVE`. HR status and login active/retired state are distinct.
- Teams belong to departments. Preserve assignment integrity, explicit team/“No team” selection, eligible head replacements, and guarded restoration. Department GET handlers must not repair or mutate business records.
- `employees.schema.ts` requires trimmed Employee IDs of 2–40 characters matching `^EXP-[A-Za-z0-9_-]+$`. Employee, registration and profile names use the shared `isPersonName` predicate on the `normalizePersonName` (trimmed NFC) form (same as the web `NAME_PATTERN` with `normalizeName`: a letter, then letters, combining marks, spaces, `.`, `'`, `’`, `-`) and 2–100 length; the profile API lets a saved legacy name be resent unchanged. Employee and department member positions use the shared `isJobTitle` predicate (web `JOB_TITLE_PATTERN`: at least one letter; letters, combining marks, any `\p{N}` number, spaces and `. , : ' ’ & / ( ) + # _ - – —`) and 2–100 length. The 2026-12-05 letters-and-spaces-only rule was reverted on 2026-12-08. Employee mobile numbers use `^0[89]\d{9}$`; generic account/client/profile contacts allow optional `+`, digits, spaces, and hyphens under the shared predicate.
- Employee directory update (2026-12-05; verification deferred): deactivated logins display/filter/sort as Inactive without changing HR status. Archive restoration uses the Staff-only `PATCH /api/employees/:id/account/restore`, preserves inactive state/credentials/HR assignments, revokes sessions, and records `RESTORED` under `EMPLOYEE_MANAGEMENT` transactionally. Team descriptions use the department description rule (letters, spaces, periods, commas; up to 500 characters) in API, web and Atlas; the 2026-12-05 free-text change was reverted on 2026-12-08.
- API `src/shared/validation.ts` and web `src/lib/validation.ts` are reusable validators, but email predicates differ. Do not assert identical cross-tier acceptance or silently change policy during unrelated work. Password policy remains 12 characters minimum, 1024 bytes maximum, with upper/lower/numeric/special characters.
- Attribution covers scoped Account Management, Client Management, Employee creation/profile attachment/account lifecycle/PUT, Department creation/update/deletion/member routes, and all three Team mutation routes with actual metadata/Lead/membership/synchronization effects. Team updates re-read their before-state under transaction protection; deletion rejects membership scope drift before writes. Member/Lead identity overlap coalesces into final-state history under one actor/operation/transaction. Existing eligibility/precheck placement and per-path lock orders remain without a cross-session concurrency guarantee. Actor/origin come from authenticated backend context. History allows specified IDs/state/field names and excludes secrets/personal field values. Metadata-only Team updates retain old-Lead synchronization, so actual legacy Employee birth or repair is still attributed. Original 26-endpoint coverage is reconciled in the Team report; do not infer universal mutation coverage, backfill, export, or a history viewer.

Read these `docs/features/` records: `employee-management.md`, `client-management.md`, `department-data-access-security.md`, `department-get-integrity.md`, `administrative-attribution-persistence-foundation.md`, `account-management-actor-attribution.md`, `client-management-actor-attribution.md`, `employee-account-lifecycle-attribution.md`, `employee-creation-profile-attribution.md`, `employee-update-head-attribution.md`, `department-creation-update-attribution.md`, `department-deletion-attribution.md`, `department-member-attribution.md`, `team-management-attribution.md`. The earlier `administrative-mutation-attribution-audit.md` predates later integrations; its “not implemented” wording is historical, not current coverage.

## Services, workflow, projects, workload, and messaging

Abandoned branch 266 (2026-11-17): its applied management-history immutability migration is retained for ledger compatibility and compensated by `20261117160000_revert_branch266_history_guards`. Both management-history tables/data and the current Service Operations log foundation remain. See `docs/features/branch266-database-rollback.md` for verified target scope and deployment result.

Service Operations logs (2026-11-17): `/module/service-operations/logs` and `/api/service-operation-logs` provide Superadmin-only structured activity and safe 5xx incident inspection with actor attribution, affected-record labels, allowlisted before/after or attempted changes, operation-specific messages, closed diagnostic codes/reasons, correlation-aware server output, 30-day expiry and startup/hourly pruning. Success writes share domain transactions. See `docs/features/service-operation-logs.md` for precise coverage, privacy, legacy and outage limitations; this is not universal mutation or messaging history.

Project Management logs (2026-11-18) provide the Superadmin-only viewer at `/module/project-management/logs` and API at `/api/project-management-logs`. Workspace, plan, task, milestone, deliverable and Client project mutations write transactional success events. Scoped HTTP 5xx incidents persist independently. See `docs/features/project-management-logs.md` for the event matrix, retention and privacy rules.

The sidebar's **System Tool** section shows the log link for the active workspace. **Service Logs** and **Project Logs** each open the history of their own module.

Superadmin opens the organization-wide request overview through **Service → Request**. Department heads use **Service → Overview** for department totals and **Service → Request** for their department inbox.

**Project Management → Staff Workload** provides **Overview** and **Management** for Department Heads and Superadmins. Department Heads can manage department workload, and Superadmins have organization-wide read-only access.

Implemented: catalog/pricing/packages, public active-service discovery at `/api/services/available`, client requests/booked services, Head inbox, conversation-centered requirements/consultation/quotation/agreement/payment workflow, project workspaces/milestones/deliverables/review/change requests, workload, and administrative oversight.

- Meeting and consultation creation and confirmed reschedules serialize by client and current head. Reuse `projects/appointment-schedule.ts` for writes that book either participant's time.
- Project chats let assigned staff attach deliverables for review and assigned department heads share approved deliverables. Project consultations use the shared calendar conflict checks and cancel when their project closes or their department head changes. The additive consultation migration supports a staged API rollout when it is the only pending migration. See `docs/features/request-messaging.md` and `docs/prismaGuide.md`.
- Completing an active project requires full settlement of its service booking and client acceptance of each current deliverable. Net verified commencement funds count toward the accepted or recorded booking price before invoice allocation. Bookings without a recorded price use reconciled issued invoices as settlement evidence. Invoice issuance can apply part of a verified commencement credit and leave the rest for later invoices.
- Invoices and manual payment records use the agreed booking currency. Card checkout and consolidated reports use PHP. Billing can apply a verified commencement receipt to several invoice balances. Refunds use unapplied funds first and then reverse the most recent invoice credits. Cash and booking totals count the original deposit once.
- Quotation acceptance checks issued invoice currency and reserves only the commencement amount still due after net invoice receipts. Mandatory commencement for foreign-currency quotations must be paid against an invoice in the booking currency before publication. The booking lock serializes acceptance with invoice collections and live checkout reconciliation. The accepted or recorded booking price caps collection and settlement. Earlier invoice balances above that limit stay available for Billing review, and oversized live card captures stay held until the excess is refunded. Older mismatched invoices stay on payment hold. Project Financial Performance keeps PHP totals separate from attributed invoice amounts in other currencies.
- Net invoice collections can cover a refunded commencement payment before activation. Invoice cancellation checks net collections, and booking cancellation also checks pending or held checkouts. Cash reports retain both dates of refunded collections after invoice cancellation. Closed or cancelled bookings have a zero payable balance. Cash Planning uses collection-date order, while Billing Overview and Receivables use invoice due-date order to assign the remaining agreed balance.

Start with `apps/api/src/app.ts` and mounted controllers in `services`, `client-services`, `service-requests`, `request-inbox`, `request-workflow`, `projects`, `project-workspace`, `workload`, and conversation features. Trace corresponding web features/route entry points and API/PGlite/browser tests.

- Catalog administration retains `services:read` / `services:manage`. Preserve server-side ownership, headship, assignment, state transitions, shared/client visibility, upload/download protections, and idempotency/receipt rules.
- Request lifecycle labels are Pending (`SUBMITTED`), Under Review, Activated, Cancelled, and Concluded. Acceptance sets Under Review, authorized staffed workspace activation sets Activated, and workspace completion sets Concluded in the same transaction. Consultation/quotation stages remain separate workflow state. See `docs/features/department-request-inbox.md` for normalization migrations and compatibility details.
- Service conversations require the owning Client or eligible current Head; project participation requires the owning Client or eligible assigned Staff plus project-state checks. Internal DMs require explicit participant membership. Administrative oversight exposes restricted business metadata, not chat bodies, private DMs, file authority, read markers, or participation.
- Chat replies reference an available message in the same conversation. Project replies shared with the client may only reference client-visible messages. Retry identity includes the reply target, and permanent deletion clears incoming reply references.
- Client–department service threads move to Archived conversations when their last booking ends. Participants retain read access. Accepting another booking for the same client and department reopens the thread.
- `apps/web/src/app/(portal)/billing-logs/page.tsx` calls `/api/request-workflows/billing`. Workflow payments, proof/verification, sandbox flags, and demo-specific presentation exist. This is partial billing functionality, not a complete finance/payroll system or proof of a production payment gateway.
- Production Xendit test checkout supports configured demo client IDs or `*` for every client. Test callbacks use `/api/webhooks/xendit/test` and Xendit test captures stay outside invoice collections. See [Xendit test checkout on the production site](../../../../docs/features/conversation-workflow.md#xendit-test-checkout-on-the-production-site).

Read records under `docs/features/`: `client-service-requests.md`, `department-request-inbox.md`, `conversation-workflow.md`, `request-messaging.md`, `staff-workload.md`, `messaging-privacy-validation.md`, and applicable `superadmin-project-*`, `superadmin-service-request-visibility.md`, `superadmin-workflow-oversight.md`, `superadmin-workload-oversight.md`, `superadmin-messaging-oversight.md`. Old phase limits describe those tasks, not future product boundaries.

## Attendance and calendar

Department placement writes reuse the authenticated management operation in the transaction-local attendance audit context. The transfer trigger groups the department ID change with any verification resets for active correction and overtime reviews. See `docs/features/workforce-compliance-logs.md`.

Workforce Logs text search keeps the original ordered group membership in ten-minute, session-bound PostgreSQL windows that work across API replicas. Each response resolves current display names. See the Workforce Logs contract for window limits and refresh behavior.

Workforce Logs text search accepts literal area codes and their spaced names, including `time-logs` and `Time Logs`.

Workforce Logs projects suspension time and distinguishes manager reconciliation from employee clock-out using the recorded session transitions and authenticated audit context. Correction decisions continue to describe their grouped writes.

Attendance policies support flexible weekly targets and fixed shifts. Fixed targets use scheduled duration minus scheduled unpaid breaks. PostgreSQL resolves and snapshots shift boundaries, and attendance details compare them against recorded punches. Leave and workload continue consuming the existing required-minute targets. See migration `20261122120000_attendance_fixed_schedule` and `docs/features/attendance-interface.md`.

Implemented: attendance policies/assignments, workdays/sessions/breaks, adjustments/review/audit, whole-day leave requests, attendance web screens, and role-aware calendar composition. Sources: API `src/features/attendance` and `src/features/leave`, web `src/features/attendance`, `leave`, and `calendar`. Trace calendar API composition before assuming a dedicated backend calendar router.

Leave requests (2026-11-17) use immutable request/day records and audited decisions. Linked employees submit annual, sick, emergency, unpaid, or other leave; current eligible Heads verify department requests, HR/Admin decides verified or Headless exception-routed requests, and Superadmin retains organization oversight without gaining Employee self-service identity. Self-review is denied. Approved policy snapshots reduce required attendance minutes, block covered clock-ins/corrections, generate private all-day calendar projections, and appear separately in workload planning without mutating manual capacity or `Employee.status`. See migration `20261117120000_leave_requests` and `docs/features/leave-requests-plan.md`.

Preserve administrative versus Employee self-service/Head review boundaries, eligibility, time/policy rules, audit history, and clock-injection fixtures. Attendance does not imply salary/payroll processing.

Leave review fixes (2026-11-17): transferred verified requests require receiving-Head re-verification before final approval. Future approved leave guards policy edits and assignment replacement/removal. Corrections reject intervals crossing leave dates; clock-out recovery preserves recorded work with an audit reason, employee warning, and HR conflict notification. Calendar leave uses explicit date-only boundaries rather than a fixed timezone offset.

Read `docs/features/attendance-foundation.md`, `attendance-backend.md`, `attendance-interface.md`, `leave-requests-plan.md`, `superadmin-attendance-administration.md`, and `calendar.md` in that folder. `attendance-availability-plan.md` is planning context; verify proposed integrations against current attendance/workload code.

## Planned, partial, and experimental

- The shared registry marks Service Operations, Project Management, People & HR, Attendance & Monitoring, and Administration implemented; Billing & Finance is `implemented: false`. Workflow billing exists independently.
- Payroll/salary processing and a comprehensive analytics/reporting suite were not verified as implemented. Describe existing KPI/overview/calendar/attendance displays at their actual scope.
- Mobile has KMP/Compose targets and starter/demo UI/tests; inspected source does not implement mobile login, attendance, task updates, or payroll viewing.
- Sandbox payments and demo billing presentation retain their test/demo qualification; do not present them as production settlement/accounting.

Support authorized future modules and changed requirements. Extend registration, route/access policy, domain code, tests, and references as needed; this document need not list a feature before implementation starts.

## Public service discovery and guest inquiries

Administration also owns public portfolio publishing and its one-to-five-image detail galleries. See [Project Showcase](../../../../docs/features/project-showcase.md) for access, ordering, layouts, and publication rules.

Public service details are server rendered from the public API. The public inquiry action carries the selected service through registration or sign-in into the existing client request flow. The separate guest inquiry endpoint remains available for existing callers, and the public pages do not show a guest form.

The public Services module is implemented in source under API features/public-services and web features/public-services, with public routes at /explore/services and an authenticated administrative inbox at /service-inquiries. A new independent ServiceInquiry entity stores visitor correspondence; it is not ServiceRequest or a booking. Dedicated read/manage permissions are granted only to ADMIN and SUPERADMIN. Service Management and portal navigation link to the inquiry inbox.

Public responses omit private prices, internal consultation flags/notes, departments, and employee data. New inquiries require an active service and start PENDING. Submission uses unique retry keys, transactional duplicate checks, sender limits, a honeypot, and process-local IP rate limits. Review uses optimistic version checks. No booking, project, assignment, or payment is created by these endpoints.

See docs/features/public-services-inquiries.md for contracts, schema and migration. Prisma client generation was run; application test/quality gates were intentionally not run at the user's request. Source implementation does not imply a deployed migration or verified end-to-end behavior.
