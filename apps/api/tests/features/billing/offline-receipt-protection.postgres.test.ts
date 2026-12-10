import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"
import { postgresOnly } from "../../support/postgres-only.js"

const target = process.env.BILLING_RECEIPT_TEST_URL

test(
  "PostgreSQL measures offline receipt replay and cross-key collisions",
  {
    skip: postgresOnly(
      "BILLING_RECEIPT_TEST_URL",
      "an empty PostgreSQL 16 database at postgresql://postgres:<password>@127.0.0.1:<port>/billing_receipt_qa_<hex> (the test applies the migrations)",
    ),
    timeout: 120_000,
  },
  async (t) => {
    const url = new URL(target!)
    assert.equal(url.hostname, "127.0.0.1")
    assert.equal(url.username, "postgres")
    assert.match(url.pathname, /^\/billing_receipt_qa_[a-f0-9]+$/)
    const db = new pg.Client({ connectionString: target })
    await db.connect()
    t.after(() => db.end())
    const {
      rows: [identity],
    } = await db.query(
      "SELECT current_database() AS name, current_setting('server_version') AS version, to_regclass('\"InvoicePayment\"') AS existing",
    )
    assert.equal(identity.name, url.pathname.slice(1))
    assert.match(identity.version, /^16\./)
    assert.equal(identity.existing, null)
    for (const migration of await migrationNames())
      await db.query(await readMigration(migration))
    const {
      rows: [index],
    } = await db.query(
      `SELECT indisunique AS is_unique, indisvalid AS valid, pg_get_indexdef(indexrelid) AS definition
     FROM pg_index WHERE indexrelid=to_regclass('public."InvoicePayment_offline_receipt_key"')`,
    )
    assert.equal(index?.is_unique, true)
    assert.equal(index?.valid, true)
    assert.match(
      index.definition,
      /COALESCE.*methodLabel.*btrim.*reference.*WHERE.*NULLIF/i,
    )
    process.env.DATABASE_URL = target
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(async () => {
      await closeServer(server)
      await disconnectPrisma()
    })
    const [admin, otherAdmin, client] = await Promise.all(
      [Role.ADMIN, Role.ADMIN, Role.USER].map((role, i) =>
        prisma.user.create({
          data: {
            email: `receipt-${i}@example.test`,
            passwordHash: "fixture",
            role,
          },
        }),
      ),
    )
    const [a, b] = await Promise.all([
      issueSession(admin),
      issueSession(otherAdmin),
    ])
    const service = await prisma.service.create({
      data: { name: "Receipt QA", description: "Disposable fixture" },
    })
    const [first, second] = await Promise.all(
      [1, 2].map(async (n) => {
        const request = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: `Fixture ${n}`,
          },
        })
        return prisma.invoice.create({
          data: {
            requestId: request.id,
            clientId: client.id,
            createdById: admin.id,
            invoiceNumber: `RECEIPT-QA-${n}`,
            description: "Receipt fixture",
            issueDate: new Date("2026-01-01"),
            dueDate: new Date("2026-12-31"),
            total: "100.00",
            status: "ISSUED",
          },
        })
      }),
    )
    const [cash, bank] = await Promise.all(
      ["Cash QA", "Bank QA"].map((label) =>
        prisma.billingPaymentMethod.create({ data: { label } }),
      ),
    )
    const send = (invoiceId: string, token: string, data: object) =>
      fetch(`${origin}/api/billing/invoices/${invoiceId}/payments`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      })
    const payment = {
      amount: "8.27",
      paidAt: "2026-01-02",
      reference: "RECEIPT-QA-0001",
      methodId: cash.id,
      idempotencyKey: randomUUID(),
    }
    const summary = async () => {
      const response = await fetch(`${origin}/api/billing/overview`, {
        headers: { Authorization: `Bearer ${a.token}` },
      })
      assert.equal(response.status, 200)
      return (
        (await response.json()) as {
          totals: { collected: string; outstanding: string }
        }
      ).totals
    }
    const before = await summary()
    assert.equal(before.collected, "0.00")
    assert.equal(before.outstanding, "200.00")
    const firstResponse = await send(first.id, a.token, payment)
    assert.equal(firstResponse.status, 201)
    // Discard the original result before resending the same logical operation.
    await firstResponse.body?.cancel()
    const exact = await send(first.id, a.token, payment)
    assert.equal(exact.status, 200)
    assert.equal(await prisma.invoicePayment.count(), 1)
    assert.equal(
      (await send(first.id, a.token, { ...payment, amount: "8.28" })).status,
      409,
    )
    const statuses: Record<string, number | number[]> = {
      differentKeySameInvoice: (
        await send(first.id, a.token, {
          ...payment,
          idempotencyKey: randomUUID(),
        })
      ).status,
      differentAdminSameInvoice: (
        await send(first.id, b.token, {
          ...payment,
          amount: "8.28",
          idempotencyKey: randomUUID(),
        })
      ).status,
      differentInvoiceSameAdmin: (
        await send(second.id, a.token, {
          ...payment,
          idempotencyKey: randomUUID(),
        })
      ).status,
      differentAdminAndInvoice: (
        await send(second.id, b.token, {
          ...payment,
          reference: " RECEIPT-QA-0001 ",
          amount: "8.28",
          idempotencyKey: randomUUID(),
        })
      ).status,
      differentMethod: (
        await send(second.id, b.token, {
          ...payment,
          methodId: bank.id,
          idempotencyKey: randomUUID(),
        })
      ).status,
    }
    // Staff are told how to record one transfer that pays several invoices.
    assert.deepEqual(
      await (
        await send(second.id, b.token, {
          ...payment,
          idempotencyKey: randomUUID(),
        })
      ).json(),
      {
        error:
          "This receipt reference is already recorded. If one transfer pays several invoices, record each part with its own reference suffix (for example BDO-555-A and BDO-555-B).",
      },
    )
    const race = { ...payment, reference: "RACE-RECEIPT" }
    statuses.concurrent = (
      await Promise.all([
        send(first.id, a.token, { ...race, idempotencyKey: randomUUID() }),
        send(second.id, b.token, {
          ...race,
          amount: "8.28",
          idempotencyKey: randomUUID(),
        }),
      ])
    )
      .map(({ status }) => status)
      .sort()
    const persisted = await prisma.invoicePayment.aggregate({
      _count: true,
      _sum: { amount: true },
    })
    const events = await prisma.serviceOperationLog.count({
      where: { event: "INVOICE_PAYMENT_RECORDED" },
    })
    const outcome = {
      index: index.definition,
      statuses,
      records: persisted._count,
      collections: persisted._sum.amount?.toFixed(2),
      events,
    }
    t.diagnostic(JSON.stringify(outcome))
    assert.equal(statuses.differentMethod, 201)
    assert.equal(events, persisted._count)
    assert.equal(statuses.differentKeySameInvoice, 200)
    assert.equal(statuses.differentAdminSameInvoice, 409)
    assert.equal(statuses.differentInvoiceSameAdmin, 409)
    assert.equal(statuses.differentAdminAndInvoice, 409)
    assert.deepEqual(statuses.concurrent, [201, 409])
    assert.equal(persisted._count, 3)
    assert.ok(["24.81", "24.82"].includes(outcome.collections ?? ""))
    const after = await summary()
    assert.equal(after.collected, outcome.collections)
    assert.equal(
      after.outstanding,
      outcome.collections === "24.81" ? "175.19" : "175.18",
    )

    await db.query(`
    CREATE FUNCTION reject_receipt_qa_audit() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'synthetic receipt QA audit failure'; END; $$;
    CREATE TRIGGER reject_receipt_qa_audit BEFORE INSERT ON "ServiceOperationLog"
    FOR EACH ROW WHEN (NEW.event = 'INVOICE_PAYMENT_RECORDED')
    EXECUTE FUNCTION reject_receipt_qa_audit();
  `)
    try {
      const rollback = await send(first.id, a.token, {
        ...payment,
        reference: "ROLLBACK-QA",
        idempotencyKey: randomUUID(),
      })
      assert.equal(rollback.status, 500)
      assert.equal(await prisma.invoicePayment.count(), 3)
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: { event: "INVOICE_PAYMENT_RECORDED" },
        }),
        3,
      )
      assert.deepEqual(await summary(), after)
    } finally {
      await db.query(
        'DROP TRIGGER reject_receipt_qa_audit ON "ServiceOperationLog"; DROP FUNCTION reject_receipt_qa_audit()',
      )
    }

    const migration = await readMigration(
      "20261207040000_restore_unique_offline_receipt",
    )
    const paymentRows = async () =>
      (
        await db.query(
          'SELECT to_jsonb(p) AS row FROM "InvoicePayment" p ORDER BY id',
        )
      ).rows
    const sessionSettings = async () =>
      (
        await db.query(
          "SELECT current_setting('search_path') AS search_path, current_setting('lock_timeout') AS lock_timeout",
        )
      ).rows
    const originalSettings = await sessionSettings()
    const originalRows = await paymentRows()
    await db.query("BEGIN")
    try {
      await db.query('DROP INDEX "InvoicePayment_offline_receipt_key"')
      await db.query(migration)
      assert.deepEqual(await paymentRows(), originalRows)
      assert.deepEqual(await sessionSettings(), originalSettings)
      await db.query(migration)
      assert.deepEqual(await sessionSettings(), originalSettings)
    } finally {
      await db.query("ROLLBACK")
    }

    // Simulate two historical rows on a disposable snapshot without the index.
    await db.query("BEGIN")
    try {
      await db.query('DROP INDEX "InvoicePayment_offline_receipt_key"')
      await db.query(`
      INSERT INTO "InvoicePayment" (id, "invoiceId", amount, "paidAt", reference, "methodLabel", "createdById", "idempotencyKey")
      SELECT 'dirty-upgrade-fixture', "invoiceId", amount, "paidAt", reference, "methodLabel", "createdById", 'dirty-upgrade-key'
      FROM "InvoicePayment" WHERE reference='RECEIPT-QA-0001' AND "methodLabel"='Cash QA'
    `)
      await db.query("SAVEPOINT before_receipt_migration")
      await assert.rejects(db.query(migration), {
        code: "P0001",
        message:
          "Offline receipt index blocked by 1 duplicate identity group(s)",
      })
      await db.query("ROLLBACK TO SAVEPOINT before_receipt_migration")
      const {
        rows: [dirty],
      } = await db.query('SELECT count(*)::int AS count FROM "InvoicePayment"')
      assert.equal(dirty.count, 4)
    } finally {
      await db.query("ROLLBACK")
    }
    assert.equal(await prisma.invoicePayment.count(), 3)
    t.diagnostic(
      "Audit failure rolled back payment and totals. Populated upgrade preserved payment rows. Dirty upgrade rejected the duplicate and preserved all pre-index payment rows.",
    )
  },
)
