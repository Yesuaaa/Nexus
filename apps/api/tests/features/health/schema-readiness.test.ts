import assert from "node:assert/strict"
import { test } from "node:test"
import { createHash } from "node:crypto"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { checkSchemaReadiness } from "../../../src/features/health/schema-readiness.js"
import { payrollReleaseMigrations } from "../../../src/features/health/payroll-schema-release.js"
import {
  invoiceSettlementMigration,
  invoiceSettlementSchemaAvailable,
} from "../../../src/features/billing/invoice-settlement-schema.js"
import { projectConsultationMigration } from "../../../src/features/project-conversations/project-consultation-schema.js"
import {
  applyMigrations,
  migrationNames,
  readMigration,
  recordAppliedMigrations,
  startPgliteApp,
} from "../../support/pglite-app.js"

test("production health and traffic require the release ledger and schema", async (t) => {
  const { db, origin } = await startPgliteApp(t, {
    app: { requireReadyDatabase: true },
  })

  async function check(status: 200 | 503) {
    for (const [path, expected] of [
      ["health", 200],
      ["db-check", 200],
      ["ready", status],
    ] as const) {
      const response = await fetch(`${origin}/api/${path}`)
      assert.equal(response.status, expected, path)
      assert.deepEqual(await response.json(), {
        status: expected === 200 ? "ok" : "unavailable",
      })
    }
    const response = await fetch(`${origin}/api/auth/me`)
    assert.equal(response.status, status === 200 ? 401 : 503)
    if (status === 503)
      assert.deepEqual(await response.json(), { status: "unavailable" })
  }

  await check(503)
  await recordAppliedMigrations(db)
  await check(200)

  const latest = (await migrationNames())
    .filter(
      (name) =>
        name !== invoiceSettlementMigration &&
        name !== projectConsultationMigration &&
        !payrollReleaseMigrations.has(name),
    )
    .at(-1)!
  await db.query(
    `UPDATE public._prisma_migrations SET finished_at = NULL WHERE migration_name = $1`,
    [latest],
  )
  await check(503)
  await db.query(
    `UPDATE public._prisma_migrations SET finished_at = now() WHERE migration_name = $1`,
    [latest],
  )
  await check(200)

  await db.exec(
    `INSERT INTO public._prisma_migrations (migration_name, checksum, finished_at) VALUES ('future_release', 'fixture', now())`,
  )
  await check(503)
  await db.exec(
    `UPDATE public._prisma_migrations SET finished_at = NULL, rolled_back_at = now() WHERE migration_name = 'future_release'`,
  )
  await check(200)

  await db.exec(
    `ALTER TABLE public."LeaveRequest" RENAME COLUMN "reason" TO "renamed_reason"`,
  )
  await check(503)
  await db.exec(
    `ALTER TABLE public."LeaveRequest" RENAME COLUMN "renamed_reason" TO "reason"`,
  )
  await check(200)

  await db.query(
    `UPDATE public._prisma_migrations SET checksum = 'mismatch' WHERE migration_name = $1`,
    [latest],
  )
  await check(503)
})

test("the project consultation release serves existing traffic before its additive migration", async (t) => {
  const { db, prisma, origin } = await startPgliteApp(t, {
    app: { requireReadyDatabase: true },
    async migrate(database) {
      await applyMigrations(
        database,
        (name) => name !== projectConsultationMigration,
      )
      await recordAppliedMigrations(database)
      await database.query(
        "DELETE FROM public._prisma_migrations WHERE migration_name = $1",
        [projectConsultationMigration],
      )
    },
  })
  assert.equal(await checkSchemaReadiness(), true)
  assert.equal(await checkSchemaReadiness(true), false)
  const client = await prisma.user.create({
    data: {
      email: "staged-release@example.com",
      role: "USER",
      passwordHash: "fixture",
    },
  })
  const project = await prisma.project.create({
    data: {
      clientId: client.id,
      name: "Existing project",
      startDate: new Date(),
      status: "IN_PROGRESS",
    },
  })
  const headers = {
    authorization: `Bearer ${(await issueSession(client)).token}`,
  }
  for (const route of [
    `/project-conversations/${project.id}`,
    "/project-conversations",
    "/projects/calendar",
  ]) {
    const response = await fetch(`${origin}/api${route}`, { headers })
    assert.equal(response.status, 200, await response.text())
  }

  const sql = await readMigration(projectConsultationMigration)
  const checksum = createHash("sha256").update(sql).digest("hex")
  await db.query(
    "INSERT INTO public._prisma_migrations (migration_name, checksum) VALUES ($1, 'unexpected')",
    [projectConsultationMigration],
  )
  assert.equal(await checkSchemaReadiness(), false)
  await db.query(
    "UPDATE public._prisma_migrations SET checksum = $2 WHERE migration_name = $1",
    [projectConsultationMigration, checksum],
  )
  assert.equal(await checkSchemaReadiness(), true)
  assert.equal(await checkSchemaReadiness(true), false)
  await db.exec(sql)
  assert.equal(await checkSchemaReadiness(), true)
  assert.equal(await checkSchemaReadiness(true), false)
  await db.query(
    "UPDATE public._prisma_migrations SET finished_at = now() WHERE migration_name = $1",
    [projectConsultationMigration],
  )
  assert.equal(await checkSchemaReadiness(), true)
  assert.equal(await checkSchemaReadiness(true), true)
  await db.exec(
    'ALTER TABLE public."ProjectConsultation" RENAME COLUMN "startsAt" TO "invalid"',
  )
  assert.equal(await checkSchemaReadiness(), false)
})

test("a staged invoice migration keeps the API ready and enables billing only after its constraints exist", async (t) => {
  const { db, prisma, origin } = await startPgliteApp(t, {
    app: { requireReadyDatabase: true },
    async migrate(database) {
      await applyMigrations(
        database,
        (name) =>
          name !== invoiceSettlementMigration &&
          name !== projectConsultationMigration,
      )
      await recordAppliedMigrations(database)
      await database.query(
        "DELETE FROM public._prisma_migrations WHERE migration_name IN ($1, $2)",
        [invoiceSettlementMigration, projectConsultationMigration],
      )
    },
  })
  assert.equal((await fetch(`${origin}/api/ready`)).status, 200)
  assert.equal(await invoiceSettlementSchemaAvailable(prisma), false)
  const sql = await readMigration(invoiceSettlementMigration)
  await db.query(
    "INSERT INTO public._prisma_migrations (migration_name, checksum) VALUES ($1, $2)",
    [
      invoiceSettlementMigration,
      createHash("sha256").update(sql).digest("hex"),
    ],
  )
  assert.equal(await checkSchemaReadiness(), true)
  await db.exec(sql)
  assert.equal(await invoiceSettlementSchemaAvailable(prisma), true)
  await db.query(
    "UPDATE public._prisma_migrations SET finished_at = now() WHERE migration_name = $1",
    [invoiceSettlementMigration],
  )
  assert.equal(await checkSchemaReadiness(), true)
  assert.equal(await checkSchemaReadiness(true), false)
  await db.exec(
    'ALTER TABLE public."Invoice" DROP CONSTRAINT "Invoice_currency_code"',
  )
  assert.equal(await checkSchemaReadiness(), false)
})

test("core traffic remains ready while the payroll release is applied", async (t) => {
  const staged = (name: string) =>
    payrollReleaseMigrations.has(name) ||
    name === projectConsultationMigration ||
    name === invoiceSettlementMigration
  const { db, prisma, origin } = await startPgliteApp(t, {
    app: { requireReadyDatabase: true },
    async migrate(database) {
      await applyMigrations(database, (name) => !staged(name))
      await recordAppliedMigrations(database)
      await database.query(
        "DELETE FROM public._prisma_migrations WHERE migration_name = ANY($1::text[])",
        [(await migrationNames()).filter(staged)],
      )
    },
  })
  const client = await prisma.user.create({
    data: {
      email: "release-client@example.com",
      role: "USER",
      passwordHash: "fixture",
    },
  })
  const headers = {
    authorization: `Bearer ${(await issueSession(client)).token}`,
  }

  async function assertCoreReady() {
    for (const route of [
      "/ready",
      "/auth/me",
      "/request-workflows/notifications",
      "/project-conversations",
    ]) {
      const response = await fetch(`${origin}/api${route}`, { headers })
      assert.equal(response.status, 200, `${route}: ${await response.text()}`)
    }
  }

  async function assertPayrollPaused() {
    for (const route of [
      "/payroll/overview",
      "/staff/my-payroll/payslips",
      "/billing/overview/payroll-summary",
      "/billing/reports/payroll/dashboard",
      "/billing/reports/cash-planning/export",
      "/webhooks/xendit/payroll-test",
    ]) {
      const response = await fetch(`${origin}/api${route}`, { headers })
      assert.equal(response.status, 503, `${route}: ${await response.text()}`)
    }
  }

  await assertCoreReady()
  await assertPayrollPaused()
  assert.equal(await checkSchemaReadiness(true), false)

  const migrations = (await migrationNames()).filter(staged)
  const first = migrations[0]!
  const sql = await readMigration(first)
  const checksum = createHash("sha256").update(sql).digest("hex")
  await db.query(
    "INSERT INTO public._prisma_migrations (migration_name, checksum) VALUES ($1, 'wrong')",
    [first],
  )
  assert.equal((await fetch(`${origin}/api/ready`)).status, 503)
  await db.query(
    "UPDATE public._prisma_migrations SET checksum = $2 WHERE migration_name = $1",
    [first, checksum],
  )
  await assertCoreReady()
  await assertPayrollPaused()

  for (const name of migrations) {
    const migration = await readMigration(name)
    await db.exec(migration)
    await db.query(
      `INSERT INTO public._prisma_migrations (migration_name, checksum, finished_at) VALUES ($1, $2, now())
       ON CONFLICT (migration_name) DO UPDATE SET finished_at = excluded.finished_at`,
      [name, createHash("sha256").update(migration).digest("hex")],
    )
    if (name === "20261210120000_payroll_employee_destinations") {
      await assertCoreReady()
      await assertPayrollPaused()
    }
  }
  await assertCoreReady()
  assert.equal(await checkSchemaReadiness(true), true)
  assert.equal((await fetch(`${origin}/api/payroll/overview`)).status, 401)
  await db.exec(
    'ALTER TABLE public."PayrollTaxInput" RENAME COLUMN "details" TO "invalid"',
  )
  assert.equal((await fetch(`${origin}/api/ready`)).status, 503)
})
