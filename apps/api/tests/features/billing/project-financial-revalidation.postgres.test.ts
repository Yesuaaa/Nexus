import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  closeServer,
  listen,
  migrationsDirectory,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"
import { postgresOnly } from "../../support/postgres-only.js"

const migration = "20261204130000_expense_creation_receipts"
const dependentMigration = "20261208000000_invoice_creation_claim_compatibility"
const target = process.env.BILLING_REVALIDATION_TEST_URL

test(
  "native PostgreSQL preserves legacy records and reconciles the independent expense replay",
  {
    skip: postgresOnly(
      "BILLING_REVALIDATION_TEST_URL",
      "its own empty PostgreSQL 16 database at postgresql://postgres:<password>@127.0.0.1:<port above 10000>/billing_test_<hex> with no Prisma migration ledger; the test runs prisma migrate deploy itself, so never reuse the BILLING_TEST_DATABASE_URL database of billing-concurrency.postgres.test.ts",
    ),
    timeout: 120_000,
  },
  async (t) => {
    const url = new URL(target!)
    assert.equal(url.hostname, "127.0.0.1")
    assert.match(url.pathname, /^\/billing_test_[a-f0-9]+$/)
    assert.equal(url.username, "postgres")
    assert.ok(Number(url.port) > 10000)
    const db = new pg.Client({ connectionString: target })
    await db.connect()
    t.after(() => db.end())
    const identity = await db.query(
      "SELECT current_database() AS db, current_setting('server_version') AS version, to_regclass('public._prisma_migrations') AS ledger",
    )
    assert.equal(identity.rows[0].db, url.pathname.slice(1))
    assert.match(identity.rows[0].version, /^16\./)
    assert.equal(identity.rows[0].ledger, null)
    const migrations = await migrationNames()
    assert.ok(migrations.includes(migration))
    const baseline = await mkdtemp(join(tmpdir(), "nexus-prisma-revalidation-"))
    t.after(() => rm(baseline, { recursive: true, force: true }))
    const baselineConfig = join(baseline, "prisma.config.ts")
    const releaseConfig = join(baseline, "release.config.ts")
    await writeFile(
      join(baseline, "schema.prisma"),
      'datasource db {\n  provider = "postgresql"\n}\n',
    )
    await writeFile(
      baselineConfig,
      'export default { schema: "schema.prisma", migrations: { path: "migrations" }, datasource: { url: process.env.DIRECT_URL } }\n',
    )
    const releaseMigrations = JSON.stringify(fileURLToPath(migrationsDirectory))
    await writeFile(
      releaseConfig,
      `export default { schema: "schema.prisma", migrations: { path: ${releaseMigrations} }, datasource: { url: process.env.DIRECT_URL } }\n`,
    )
    for (const name of migrations) {
      if (name === migration || name === dependentMigration) continue
      const folder = join(baseline, "migrations", name)
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, "migration.sql"), await readMigration(name))
    }
    await writeFile(
      join(baseline, "migrations", "migration_lock.toml"),
      'provider = "postgresql"\n',
    )
    const prismaEntry = createRequire(import.meta.url).resolve(
      "prisma/build/index.js",
    )
    const prismaCli = (args: string[]) =>
      execFileSync(process.execPath, [prismaEntry, ...args], {
        encoding: "utf8",
        env: { ...process.env, DIRECT_URL: target },
      })
    prismaCli(["migrate", "deploy", "--config", baselineConfig])
    process.env.DATABASE_URL = target
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    t.after(() => disconnectPrisma())
    const account = (
      role: "ADMIN" | "USER" | "STAFF" | "SUPERADMIN",
      name: string,
    ) =>
      prisma.user.create({
        data: {
          role,
          email: name + "@revalidation.example.test",
          passwordHash: "fixture",
        },
      })
    const admin = await account("ADMIN", "admin")
    const client = await account("USER", "client")
    const otherAdmin = await account("ADMIN", "admin2")
    const staff = await account("STAFF", "staff")
    const project = await prisma.project.create({
      data: { name: "Independent fixture", clientId: client.id },
    })
    const receiptBytes = Buffer.from("%PDF-1.4\n%%EOF\n")
    const legacy = await prisma.expense.create({
      data: {
        description: "Legacy expense",
        projectId: project.id,
        amount: "0.10",
        category: "QA",
        expenseDate: new Date("2026-10-10"),
        createdById: admin.id,
        receipt: {
          create: {
            name: "legacy.pdf",
            mimeType: "application/pdf",
            data: receiptBytes,
          },
        },
      },
    })
    const service = await prisma.service.create({
      data: { name: "QA service", description: "Disposable fixture" },
    })
    const requestRecord = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Legacy request",
      },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "LEGACY-01",
        requestId: requestRecord.id,
        clientId: client.id,
        projectId: project.id,
        description: "Legacy invoice",
        total: "25.00",
        status: "ISSUED",
        issueDate: new Date("2026-09-01"),
        dueDate: new Date("2026-09-30"),
        createdById: admin.id,
      },
    })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "4.25",
        paidAt: new Date("2026-09-03"),
        createdById: admin.id,
        idempotencyKey: randomUUID(),
      },
    })
    await prisma.serviceOperationLog.create({
      data: {
        event: "EXPENSE_CREATED",
        subjectId: legacy.id,
        actorId: admin.id,
        source: "QA",
        outcome: "SUCCESS",
        correlationId: randomUUID(),
      },
    })
    const snapshot = async () => {
      const results = []
      for (const table of [
        "Expense",
        "ExpenseReceipt",
        "Invoice",
        "InvoicePayment",
        "Project",
        "ServiceOperationLog",
      ]) {
        const { rows } = await db.query(
          `SELECT to_jsonb(record) AS value FROM "${table}" record ORDER BY to_jsonb(record)::text`,
        )
        results.push(rows)
      }
      return results
    }
    const beforeMigration = await snapshot()
    assert.equal(
      (
        await db.query(
          "SELECT to_regclass('\"ExpenseCreationReceipt\"') AS table",
        )
      ).rows[0].table,
      null,
    )
    const deployment = prismaCli([
      "migrate",
      "deploy",
      "--config",
      releaseConfig,
    ])
    assert.match(deployment, new RegExp(migration))
    if (migrations.includes(dependentMigration)) {
      assert.ok(deployment.includes(dependentMigration))
    }
    assert.match(
      prismaCli(["migrate", "status", "--config", releaseConfig]),
      /Database schema is up to date/,
    )
    const ledger = await db.query(
      'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
    )
    assert.equal(ledger.rowCount, migrations.length)
    assert.deepEqual(await snapshot(), beforeMigration)
    assert.equal(await prisma.expenseCreationReceipt.count(), 0)
    const { rows: constraints } =
      await db.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conrelid = '"ExpenseCreationReceipt"'::regclass AND contype = 'p'`)
    assert.equal(constraints[0].def, 'PRIMARY KEY ("actorId", key)')
    const { origin, server } = await listen(createApp())
    t.after(() => closeServer(server))
    const { token } = await issueSession(admin)
    const auth = async (user: typeof admin) => (await issueSession(user)).token
    const request = (
      path: string,
      authorization: string | null,
      method = "GET",
      body?: object,
    ) =>
      fetch(origin + "/api/billing" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(authorization
            ? { Authorization: "Bearer " + authorization }
            : {}),
        },
        body: body && JSON.stringify(body),
      })
    const submit = (body: object, authorization: string | null = token) =>
      request("/expenses", authorization, "POST", body)
    const superadmin = await account("SUPERADMIN", "superadmin")
    const superadminToken = await auth(superadmin)
    const reportPath =
      "/reports/project-financial-performance/dashboard?from=2026-10-01&to=2026-10-31"
    const total = async () => {
      const res = await request(reportPath, token)
      assert.equal(res.status, 200)
      return ((await res.json()) as { coverage: { totalExpenses: string } })
        .coverage.totalExpenses
    }
    assert.equal((await request(reportPath, superadminToken)).status, 200)
    assert.equal(
      (await request(reportPath, superadminToken, "POST")).status,
      404,
    )
    await prisma.user.update({
      where: { id: superadmin.id },
      data: { isActive: false },
    })
    assert.equal((await request(reportPath, superadminToken)).status, 401)
    assert.equal(
      (
        await request(
          "/reports/project-financial-performance/export",
          superadminToken,
        )
      ).status,
      401,
    )
    const baseCents = 10n
    const submissionCents = 827n
    const totalCents = () =>
      db.query(
        `SELECT (sum(amount)*100)::bigint AS cents FROM "Expense" WHERE "projectId"=$1`,
        [project.id],
      )
    assert.equal(await total(), "0.10")
    assert.equal(BigInt((await totalCents()).rows[0].cents), baseCents)
    const original = {
      description: "Replayed expense",
      category: "QA",
      amount: "8.27",
      projectId: project.id,
      expenseDate: "2026-10-16",
      receipt: {
        uploadId: randomUUID(),
        name: "original.pdf",
        mimeType: "application/pdf",
        content: receiptBytes.toString("base64"),
      },
    }
    for (let n = 0; n < 2; n++)
      assert.equal((await submit(original)).status, 400)
    assert.equal(await total(), "0.10")
    const payload = { ...original, idempotencyKey: randomUUID() }
    const first = await submit(payload)
    assert.equal(first.status, 201)
    const result = async (response: Response) =>
      ((await response.json()) as { expense: { id: string } }).expense.id
    const expenseId = await result(first)
    assert.equal(await total(), "8.37")
    const retry = await submit(payload)
    assert.equal(retry.status, 200)
    assert.equal(await result(retry), expenseId)
    assert.equal(await total(), "8.37")
    assert.equal(
      BigInt((await totalCents()).rows[0].cents),
      baseCents + submissionCents,
    )
    assert.equal(await prisma.expense.count(), 2)
    assert.equal(await prisma.expenseReceipt.count({ where: { expenseId } }), 1)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: expenseId, event: "EXPENSE_CREATED" },
      }),
      1,
    )
    for (const changed of [
      { amount: "8.28" },
      { projectId: null },
      { receipt: { ...payload.receipt, name: "other.pdf" } },
    ]) {
      assert.equal((await submit({ ...payload, ...changed })).status, 409)
    }
    for (const [identityToken, expected] of [
      [await auth(staff), 403],
      [await auth(client), 403],
      [null, 401],
    ] as const)
      assert.equal((await submit(payload, identityToken)).status, expected)
    const repeated = await submit(payload, await auth(otherAdmin))
    assert.equal(repeated.status, 201)
    assert.notEqual(await result(repeated), expenseId)
    const parallel = { ...payload, idempotencyKey: randomUUID() }
    const pair = await Promise.all([submit(parallel), submit(parallel)])
    assert.deepEqual(pair.map((response) => response.status).sort(), [200, 201])
    const [idA, idB] = await Promise.all(pair.map(result))
    assert.equal(idA, idB)
    assert.notEqual(idA, expenseId)
    assert.equal(await prisma.expense.count(), 4)
    assert.equal(
      await prisma.expenseReceipt.count({ where: { expenseId: idA } }),
      1,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: idA, event: "EXPENSE_CREATED" },
      }),
      1,
    )
    assert.equal(await total(), "24.91")
    t.diagnostic(
      "PostgreSQL " +
        identity.rows[0].version +
        " preserved six legacy tables byte-for-byte at the row JSON level",
    )
    t.diagnostic(
      "Raw replay 400/400; keyed first/retry 201/200; exact total 0.10 → 8.37 → 8.37; one expense, attachment and event",
    )
    t.diagnostic(
      "The same receipt UUID with distinct actor/key identities was counted as separate persisted expenses (24.91)",
    )
  },
)
