# Phase 5.3.3 expected client collection dates

Authorized Admins can set, reschedule, and clear an expected collection date in **Billing & Finance → Management → Invoices → Invoice Details**. Cash Planning projects the existing outstanding balance on that date when available and falls back to the contractual due date otherwise. Authorized Superadmins can view the schedule.

## Vendor Bills and Payroll checkpoints

Vendor Bills checkpoint `7b779517` and Payroll Payment Scheduling checkpoint `333c6349` remain in branch history. The unrelated Projects sidebar and its two browser-test changes remain uncommitted. Before implementation, read-only inspection confirmed that the Vendor Bills migration was already applied on local `nexus_dev`. The earlier local smoke test restored the Cash Planning and Net Collections baselines. The voided bill retains its payment, reversal, expense, and receipt history. The latest isolated regression run verified that a reversed payment no longer contributes to expense or project expense totals. [Vendor Bills implementation and verification](billing-vendor-bills-phase-5-3-2-2-implementation.md)

## Data model and migration

The architecture review found no existing authoritative invoice collection schedule. Invoice metadata, lifecycle dates, and the issued PDF snapshot represent contractual information. A separate relation keeps the estimate independently versioned and loads it only on authorized read paths. This follows Payroll Payment Scheduling's date-only and versioned record pattern.

| Field                      | Behavior                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invoiceId`                | Primary key and restrictive invoice foreign key. PostgreSQL allows one schedule row per invoice.                                                        |
| `expectedCollectionDate`   | Nullable PostgreSQL `DATE`. The application interprets it as a Manila calendar day.                                                                     |
| `version`                  | Positive counter enforced by a database check. A missing row has API version 0. Clearing an existing date preserves the row and increments the version. |
| `updatedById`, `updatedAt` | Latest editor and edit time. The actor foreign key uses restrictive deletion.                                                                           |

Migration `20261207030000_invoice_collection_schedule` adds the table and its constraints. It runs no backfill and performs no updates to existing invoice or payment rows. The foreign keys require locks on the referenced invoice and user tables while the constraints are added. Apply during an ordinary deployment window where those locks can be acquired promptly. [Prisma schema](../../apps/api/prisma/schema.prisma) · [Migration SQL](../../apps/api/prisma/migrations/20261207030000_invoice_collection_schedule/migration.sql)

### PostgreSQL verification

- **Clean PostgreSQL 16.** Prisma deployed all 136 migrations and reported the database up to date.
- **Populated PostgreSQL 16.** The test applied preceding migrations, created and issued an invoice, recorded a ₱20,000 manual payment through the API, and applied the exact additive migration SQL. The invoice and payment rows compared equal before and after the migration. The audit count stayed the same and the schedule table started empty. PostgreSQL rejected a duplicate schedule row with error `23505`.
- **Isolation.** Both databases were in a temporary container published on an ephemeral loopback port. The populated test verified the database name, PostgreSQL version, and empty initial invoice schema before provisioning. The runner stopped the container after verification. No real payment provider was called. The Phase 5.3.3 migration was applied only to these disposable databases.

## Invoice Details, authorization, and audit

Invoice Details displays the contractual due date separately. An Admin with Billing management and Invoice edit access can set or move the date on an issued PHP invoice with an outstanding balance. The form accepts today or a later Manila day. Clear asks for confirmation and explains that Cash Planning will use the contractual due date. An issued and fully settled invoice can still display its schedule in read-only form. Existing records remain in the audit log after settlement or cancellation.

The schedule API requires authentication, Billing read, and Invoice read for an Admin or Superadmin. Writes require the Admin role, Billing management, and Invoice edit. Reports-only Admins can see projections where they have Reports access. Staff, Clients, and unauthenticated requests cannot retrieve or change the schedule. The client invoice API and PDF exclude schedule fields. The audit projection requires both access to Service Operations logs and authorized Invoice read to return schedule events.

The mutation reuses the service-request and invoice locks used by billing writes. It rechecks eligibility and the submitted schedule version after acquiring those locks. Two concurrent changes from the same version produce one success and one HTTP 409. A no-op preserves the version and produces no audit entry. Real changes atomically write the date transition, actor, timestamp, and invoice reference to the existing service-operation log. [Schedule service](../../apps/api/src/features/billing/invoice-collection-schedule.ts) · [Invoice Details controls](../../apps/web/src/features/billing/components/invoice-collection-schedule-section.tsx)

## Cash Planning and reconciliation

Cash Planning selects one row per eligible issued invoice using two exclusive branches. An explicit expected date takes precedence even if the contractual date falls outside the requested period. A missing or cleared expected date uses the contractual due date. The effective date determines whether the amount appears as **Upcoming**, **Due today**, or **Overdue**. Overdue balances stay outside dated inflow totals. Activity details and CSV show **Manually scheduled** or **Invoice due date** alongside the contractual date.

Cash Planning uses the same Decimal balance calculation as the invoice. Recorded manual payments and eligible verified commencement payments reduce outstanding balances. Fully settled, draft, and cancelled invoices do not appear. The existing invoice lifecycle uses `CANCELLED` for voided invoices. Simulator and unverified commencement payments leave the projected balance intact. Invoice due dates are required, so the Unscheduled category still applies to relevant payroll or Vendor Bill obligations.

| Scenario                               | Verified result                                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. ₱50,000 issued and ₱20,000 paid     | One ₱30,000 dated inflow on the original due date.                                                                                                           |
| B. Expected date moved                 | One ₱30,000 inflow on the new date, unchanged invoice and payment rows, unchanged Receivables, Revenue, Collections, Finance Overview, and client PDF bytes. |
| C. ₱10,000 additional verified payment | One ₱20,000 inflow on the expected date.                                                                                                                     |
| D. Remaining ₱20,000 paid              | Invoice removed from Cash Planning. Existing schedule and audit history retained.                                                                            |
| E. Date cleared while outstanding      | One ₱30,000 inflow at the contractual due date. A second fixture returned to overdue when its contractual date was past.                                     |

The scenarios used offsets from the Manila test day to preserve the brief's ten-day spacing and keep the tests independent of their run date. Receivables kept using the contractual due date when an overdue invoice moved to today's projected inflows. At Manila midnight, a stored expected date moved from Due today to Overdue. The API also verified inclusive date windows, stale clears, and the effect of simultaneous scheduling and settlement. Scheduling leaves **Net Collections = Total Collected − Total Expenses** unchanged. [Cash Planning calculation](../../apps/api/src/features/billing/billing-cash-planning.ts) · [PostgreSQL reconciliation test](../../apps/api/tests/features/billing/invoice-collection-schedule.test.ts)

## Reuse

| Existing implementation          | Reuse in this phase                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payroll Payment Scheduling       | Reused the versioned date-only data pattern, including keeping a cleared row. Invoice eligibility and row locks stay with billing.                                        |
| Vendor Bills                     | Kept the established separation between a planning date and verified payment records. Preserved Vendor Bill projection, reversal, and expense rules.                      |
| Invoice API and domain services  | Reused the invoice transaction and locks, exact date parsing, Manila calendar utility, existing invoice permissions, outstanding balance, and audit writer.               |
| Invoice Details and reporting UI | Reused the existing panel section, date picker, buttons, alerts, confirmation dialog, resource hook, Cash Planning table and chart, activity inspector, and CSV exporter. |
| QA                               | Used the existing disposable PostgreSQL migration and API helpers, Playwright session fixtures, and Cash Planning regression suite.                                       |

The new schedule service owns the planning-only data contract and version comparison. The Invoice Details section owns the edit, pending, and confirmation state. These additions avoid changing invoice serializers or sharing lifecycle rules between invoices and payroll.

## Verification results and screenshots

| Check                                                                                                                                   | Result                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean migration deployment and populated compatibility                                                                                  | Passed on disposable PostgreSQL 16.                                                                                                                        |
| Financial scenarios, permission checks, simulator exclusion, Manila boundary, audit integrity, and concurrent scheduling and settlement | Passed in the PostgreSQL integration test.                                                                                                                 |
| Existing API and integration regressions                                                                                                | 13 passed. Covered invoices, payments, Cash Planning, Payroll, Vendor Bills, Project Financial Performance, expense idempotency, and Net Collections.      |
| Chromium                                                                                                                                | 7 passed. Invoice Details at 1280px and 390px in light and dark modes. Cash Planning inspection, reporting filters, CSV affordance, and route permissions. |
| TypeScript, ESLint, Prettier, and Git whitespace checks                                                                                 | Passed for this phase.                                                                                                                                     |

- [Desktop light](../../apps/web/test-results/phase-5-3-3/billing-invoice-collection-52943-ing-at-1280px-in-light-mode-chromium/collection-1280-light.png)
- [Desktop dark](../../apps/web/test-results/phase-5-3-3/billing-invoice-collection-b1ae3-ling-at-1280px-in-dark-mode-chromium/collection-1280-dark.png)
- [Mobile light](../../apps/web/test-results/phase-5-3-3/billing-invoice-collection-bc1d3-ling-at-390px-in-light-mode-chromium/collection-390-light.png)
- [Mobile dark](../../apps/web/test-results/phase-5-3-3/billing-invoice-collection-ea5b2-uling-at-390px-in-dark-mode-chromium/collection-390-dark.png)

The browser suite used synthetic API fixtures. The API suite exercised the real database and server. Browser verification covered Chromium. Screenshots are local Playwright artifacts. PostgreSQL test output included the existing driver deprecation warning around concurrent queries on one client.

## Deployment and verdict

**Phase 5.3.3 implementation and disposable verification passed.** Deployment requires separate approval for the target database. Apply the additive migration before deploying the updated API and its generated Prisma client, then deploy the web client. Changes remain uncommitted. Phase 5.3.4 awaits approval.
