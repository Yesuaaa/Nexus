# Converyn boundaries at 4ce0bdb

Source review only. The [ledger](PROGRESS_LEDGER.md) identifies the checkout. No running application or deployment was attested.

## Data flow and decision points

- Next 16 App Router pages under apps/web/src/app use feature components and workspace route policies. /login admits users, /dashboard serves the client portal and /staff-workload requires STAFF headship. Browser Bearer access and refresh state belongs in sessionStorage. apps/web/next.config.ts resolves the same-origin /api rewrite at build time. Default localhost:3001 differs from Docker's api:3001.
- Express 5 apps/api/src/app.ts applies headers, CORS, API no-store, route-specific body limits and feature routers. Health, readiness and database checks have separate handlers. features/auth/auth.controller.ts rate limits login and refresh, logout revokes the authenticated session. Review JWT verification, current account, session and role changes separately from cached portal state. Preserve password reset and recovery token confidentiality.
- Features use lib/db.ts and generated Prisma 7 models against PostgreSQL. DATABASE_URL falls back to DIRECT_URL. A default pool of ten per process matters for contention. CLI configuration is a separate boundary. Never infer the CLI database from API readiness. Workload routes use requireAuth, requireDepartmentHead and row locks. Verify current assignment, update version, audit attribution and committed state together.
- Public project and service content crosses a publication boundary. Client requests, conversation membership, attachments, profile images, service images and employee documents cross owner and storage boundaries. Treat filenames, MIME metadata, message bodies and realtime events as untrusted. Supabase storage and realtime, Resend auth mail, Xendit callbacks and assistant provider calls stay disconnected. No SMS adapter verified. Local service image storage is development-specific. Production-mode tests need inert doubles or blocked cases.
- Billing, expenses, vendor bills, payroll settlements, attendance and leave contain financial and employee data. Check approval authority, consistent totals, single committed transitions, rollback, retry semantics and redacted operational logs. Client acknowledgment alone cannot establish persistence.

## Synthetic authorization contracts

Use separate fresh browser contexts and synthetic UUIDs per row, clients C1/C2, employees S1/S2 in departments D1/D2 and heads H1/H2. Include active and revoked sessions. Headship is a relationship. Each cell is a review expectation subject to the current feature checks in auth.permissions.ts, auth.capabilities.ts and controllers.

| Actor        | Catalog and requests                                     | Workload and personnel                                        | Money and administration                                                   |
| ------------ | -------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Anonymous A  | Published reads, explicitly public forms only            | None                                                          | None                                                                       |
| USER C1      | Own client requests and participant messages, exclude C2 | No internal roster                                            | Only authorized own documents, no approvals                                |
| STAFF S1     | Assigned work and member conversations                   | Eligible self-service, no head authority                      | Own eligible payslips only                                                 |
| STAFF H1     | Current assignment or head scope                         | D1 workload only, exclude D2                                  | No implicit payroll or account grant                                       |
| ADMIN M      | Granted service and client operations                    | Granted HR and administrative views, separate from head route | Explicit financial capability required, no accounts grant                  |
| SUPERADMIN R | Administrative grants subject to action checks           | Administrative scope, retain workflow constraints             | Account lifecycle and other-account password reset subject to target rules |

No actor changes their own role or active state. Only SUPERADMIN may reset another account password. Verify non-disclosure on denial across UI, API, exports, events and persisted effects. Unknown grants remain blocked pending contract review.

## Existing harnesses and history

apps/web/playwright.config.ts uses Chromium, defaults to loopback 5273 and can load .env.regression.local before choosing live mode. Do not run it in the host checkout. apps/api/tests/support/pglite-app.ts supplies offline Express and in-memory migrations. It cannot prove native locks, pooling or durability. scripts/tests/run-pg056-native.ps1 through run-pg063-native.ps1 provide precedent for owner checks. PG-063 publishes a loopback port and uses a volume. This runner publishes none.

Dockerfile splits development, migration, API and standalone web builds. compose.yaml reads environment files. compose.prod.yaml and mobile build files are outside lab execution. No compose stack is inherited.

[PG-028 incident](../page-verification/PHASE_2_PROGRESS_LEDGER.md) remains open. Missing DIRECT_URL allowed a historical migration command to select an external pooler. No pending changes reported does not establish absence of effects. Owner review outstanding. No reconnection. [PG-063 addendum](../page-verification/phase-2/PG-063/PG-063_ADVERSARIAL_EXECUTION_ADDENDUM.md) retains H020/H022 failures, H021 partial, native H024–026 passes and C001–004 deferrals. Carry these as historical context only.

## Continuation findings

apps/api/src/server.ts validates PostgreSQL URL shape, JWT material and enabled email configuration. Production readiness depends on DB health. Startup also schedules log and message purges, meeting completion, staff chat reconciliation and reminders. Attribute background writes separately during fixture comparisons. apps/api/prisma.config.ts reads dotenv and requires a local DIRECT_URL for mutations. scripts/migration-targets.mjs recognizes db and loopback and rejects host overrides. This is an additional check beyond the historical PG-028 context. It cannot prove server identity.

The M row represents potential grants. Resolve actual adminAccessProfiles, page access and role permissions. auth.capabilities.ts requires ADMIN and PAYROLL_MANAGE for payroll management. SUPERADMIN payroll access is read-only subject to PAYROLL_READ. Session geolocation can use ipapi when explicitly enabled. Landing video embeds introduce browser-side YouTube dependencies. See the [integration register](SEC01_FULL_STACK_READINESS_REPORT.md) before activating the application.
