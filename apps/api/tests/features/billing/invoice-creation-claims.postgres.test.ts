import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  account,
  json,
  request,
} from "../../support/pg036-payroll-documents.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"
import { postgresOnly } from "../../support/postgres-only.js"

const target = process.env.INVOICE_CREATION_TEST_URL

test(
  "PostgreSQL invoice creation claims serialize retries and preserve financial state",
  {
    skip: postgresOnly(
      "INVOICE_CREATION_TEST_URL",
      "an empty PostgreSQL 16 database at postgresql://postgres:<password>@127.0.0.1:<port>/invoice_creation_qa_<hex> (the test applies the migrations)",
    ),
    timeout: 120_000,
  },
  async (t) => {
    const url = new URL(target!)
    assert.equal(url.hostname, "127.0.0.1")
    assert.equal(url.username, "postgres")
    assert.match(url.pathname, /^\/invoice_creation_qa_[a-f0-9]+$/)
    const db = new pg.Client({ connectionString: target })
    await db.connect()
    t.after(() => db.end())
    const {
      rows: [identity],
    } = await db.query(
      "SELECT current_database() AS name, current_setting('server_version') AS version, to_regclass('public.\"Invoice\"') AS existing",
    )
    assert.equal(identity.name, url.pathname.slice(1))
    assert.match(identity.version, /^16\./)
    assert.equal(identity.existing, null)
    for (const name of await migrationNames())
      await db.query(await readMigration(name))

    process.env.DATABASE_URL = target
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(async () => {
      await closeServer(server)
      await disconnectPrisma()
    })
    const base = origin + "/api"
    const [admin, otherAdmin, client, superadmin, staff] = await Promise.all([
      account(prisma, "invoice-claim-admin"),
      account(prisma, "invoice-claim-other-admin"),
      account(prisma, "invoice-claim-client", "USER"),
      account(prisma, "invoice-claim-superadmin", "SUPERADMIN"),
      account(prisma, "invoice-claim-staff", "STAFF"),
    ])
    const service = await prisma.service.create({
      data: { name: "Invoice claims", description: "Synthetic QA" },
    })
    const booking = await prisma.serviceRequest.create({
      data: {
        clientId: client.user.id,
        serviceId: service.id,
        title: "Invoice claims",
      },
    })
    const payload = {
      idempotencyKey: randomUUID(),
      requestId: booking.id,
      description: "Invoice claim fixture",
      items: [{ description: "Fixture", quantity: 1, unitPrice: "100.00" }],
      issueDate: "2026-12-01",
      dueDate: "2026-12-20",
    }
    const send = (
      body: Record<string, unknown>,
      actor: typeof admin | undefined = admin,
    ) => request(base, actor, "/billing/invoices", "POST", body)
    const overview = async () =>
      json(await request(base, admin, "/billing/overview"))
    const snapshot = async () => ({
      invoices: await prisma.invoice.findMany({ orderBy: { id: "asc" } }),
      audit: await prisma.serviceOperationLog.findMany({
        where: { event: "INVOICE_CREATED" },
        orderBy: { id: "asc" },
      }),
      sequence: (
        await db.query(
          'SELECT last_value::text FROM "BillingInvoiceNumberSequence"',
        )
      ).rows[0],
      totals: await overview(),
    })
    const first = await send(payload)
    assert.equal(first.status, 201)
    await first.body?.cancel()
    const before = await snapshot()
    assert.equal(before.invoices.length, 1)
    assert.equal(before.audit.length, 1)
    const replay = await json<{ invoice: { id: string } }>(
      await send(payload),
      200,
    )
    assert.equal(replay.invoice.id, before.invoices[0]?.id)
    assert.equal(
      (await send({ ...payload, description: "Different draft" })).status,
      409,
    )
    assert.equal((await send(payload, superadmin)).status, 403)
    assert.equal((await send(payload, staff)).status, 403)
    assert.equal((await send(payload, client)).status, 403)
    assert.equal(
      (await request(base, undefined, "/billing/invoices", "POST", payload))
        .status,
      401,
    )
    assert.deepEqual(await snapshot(), before)

    const races = {
      ...payload,
      idempotencyKey: randomUUID(),
      description: "Concurrent invoice",
    }
    const identical = await Promise.all([send(races), send(races)])
    assert.deepEqual(identical.map((r) => r.status).sort(), [200, 201])
    const created = (await Promise.all(identical.map((r) => r.json()))) as {
      invoice: { id: string }
    }[]
    assert.equal(created[0]?.invoice.id, created[1]?.invoice.id)
    const competing = { ...payload, idempotencyKey: randomUUID() }
    const conflicting = await Promise.all([
      send(competing),
      send({ ...competing, description: "Competing invoice" }),
    ])
    assert.deepEqual(conflicting.map((r) => r.status).sort(), [201, 409])

    // A corrupt or unresolved claim must return a conflict before allocating a reference.
    const invalid = { ...payload, idempotencyKey: randomUUID() }
    const unavailable = { ...payload, idempotencyKey: randomUUID() }
    const otherActor = await json<{ invoice: { id: string } }>(
      await send(unavailable, otherAdmin),
      201,
    )
    const foreignLink = { ...payload, idempotencyKey: randomUUID() }
    const claim = await prisma.expenseCreationReceipt.findUniqueOrThrow({
      where: {
        actorId_key: { actorId: admin.user.id, key: payload.idempotencyKey },
      },
    })
    // Unlink the synthetic foreign actor's claim to exercise the authorization check on a malformed association.
    await prisma.expenseCreationReceipt.update({
      where: {
        actorId_key: {
          actorId: otherAdmin.user.id,
          key: unavailable.idempotencyKey,
        },
      },
      data: { invoiceId: null },
    })
    await prisma.expenseCreationReceipt.createMany({
      data: [
        {
          actorId: admin.user.id,
          key: invalid.idempotencyKey,
          operation: "INVOICE",
          payloadHash: "invalid",
        },
        {
          actorId: admin.user.id,
          key: unavailable.idempotencyKey,
          operation: "INVOICE",
          payloadHash: claim.payloadHash,
        },
        {
          actorId: admin.user.id,
          key: foreignLink.idempotencyKey,
          operation: "INVOICE",
          payloadHash: claim.payloadHash,
          invoiceId: otherActor.invoice.id,
        },
      ],
    })
    const safe = await snapshot()
    for (const input of [invalid, unavailable, foreignLink])
      assert.equal((await send(input)).status, 409)
    assert.deepEqual(await snapshot(), safe)

    const retry = {
      ...payload,
      idempotencyKey: randomUUID(),
      description: "Rollback retry",
    }
    await db.query(`
    CREATE FUNCTION reject_invoice_claim_qa_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.event = 'INVOICE_CREATED' THEN RAISE EXCEPTION 'Synthetic audit failure'; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER reject_invoice_claim_qa_audit BEFORE INSERT ON "ServiceOperationLog"
      FOR EACH ROW EXECUTE FUNCTION reject_invoice_claim_qa_audit()
  `)
    try {
      assert.equal((await send(retry)).status, 500)
      assert.equal(
        await prisma.expenseCreationReceipt.count({
          where: { key: retry.idempotencyKey },
        }),
        0,
      )
      const rolledBack = await snapshot()
      assert.deepEqual(rolledBack.invoices, safe.invoices)
      assert.deepEqual(rolledBack.audit, safe.audit)
      assert.deepEqual(rolledBack.totals, safe.totals)
    } finally {
      await db.query(
        'DROP TRIGGER reject_invoice_claim_qa_audit ON "ServiceOperationLog"; DROP FUNCTION reject_invoice_claim_qa_audit()',
      )
    }
    assert.equal((await send(retry)).status, 201)
    assert.equal((await send(retry)).status, 200)
    const after = await snapshot()
    assert.equal(after.invoices.length, safe.invoices.length + 1)
    assert.equal(after.audit.length, safe.audit.length + 1)
    assert.deepEqual(after.totals, safe.totals)
    t.diagnostic(
      "Replay preserved invoice IDs, numbering state, audit rows and Finance totals; audit failure rolled back the invoice and its claim.",
    )
  },
)
