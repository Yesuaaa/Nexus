import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { Prisma, Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { serializePdf } from "../../../src/shared/pdf.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"

const target = process.env.BILLING_TEST_DATABASE_URL
const concurrencyDatabase = "converyn_billing_concurrency_qa"

function billingTestTarget(value: string) {
  const url = new URL(value)
  assert.ok(["postgresql:", "postgres:"].includes(url.protocol))
  assert.equal(url.hostname, "127.0.0.1")
  assert.equal(url.username, "postgres")
  assert.ok(
    url.pathname === `/${concurrencyDatabase}` ||
      /^\/billing_test(?:_[a-z0-9]+)?$/.test(url.pathname),
    "Expected a dedicated Billing test database",
  )
  assert.ok(
    [...url.searchParams].every(
      ([key, value]) => key === "sslmode" && value === "disable",
    ),
    "Unexpected database connection options",
  )
  return url
}

function assertBlankBillingDatabase(
  database: string,
  expectedInstance: string,
  actual: unknown,
) {
  assert.deepEqual(actual, {
    database,
    instance: expectedInstance,
    role: "postgres",
    schema: "public",
    writable: true,
    postgres16: true,
    blank: true,
  })
}

async function raceBehindRowLock(
  connectionString: string,
  lockSql: string,
  ids: string[],
  first: () => Promise<Response>,
  second: () => Promise<Response>,
) {
  const control = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 5000,
  })
  await control.connect()
  const requests: Promise<Response>[] = []
  try {
    await control.query("BEGIN")
    await control.query(lockSql, ids.length ? [ids] : [])
    for (const start of [first, second]) {
      requests.push(start())
      const deadline = Date.now() + 1800
      while (true) {
        const {
          rows: [result],
        } = await control.query<{ waiters: number }>(`
          WITH RECURSIVE blocked(pid) AS (
            SELECT pg_backend_pid()
            UNION
            SELECT waiting.pid
            FROM blocked
            JOIN (SELECT DISTINCT pid FROM pg_locks WHERE NOT granted) waiting
              ON blocked.pid = ANY(pg_blocking_pids(waiting.pid))
          )
          SELECT count(*)::int - 1 AS waiters FROM blocked
        `)
        if (result.waiters >= requests.length) break
        assert.ok(
          Date.now() < deadline,
          "Billing requests did not overlap at a PostgreSQL lock",
        )
        await delay(20)
      }
    }
    await control.query("COMMIT")
    return await Promise.all(requests)
  } finally {
    await control.end()
    await Promise.allSettled(requests)
  }
}

test("Billing PostgreSQL guard permits the exact QA name and rejects application targets", () => {
  const endpoint = "postgresql://postgres@127.0.0.1:61228"
  assert.equal(
    billingTestTarget(`${endpoint}/${concurrencyDatabase}?sslmode=disable`)
      .pathname,
    `/${concurrencyDatabase}`,
  )
  assert.equal(
    billingTestTarget(`${endpoint}/billing_test`).pathname,
    "/billing_test",
  )
  for (const target of [
    `${endpoint}/nexus_dev`,
    `${endpoint}/converyn_showcase`,
    `${endpoint}/converyn_billing_migration_qa`,
    `${endpoint}/${concurrencyDatabase}_copy`,
    `${endpoint}/${concurrencyDatabase}?options=-csearch_path%3Dother`,
    `postgresql://postgres@db.example.test/${concurrencyDatabase}`,
    `postgresql://admin@127.0.0.1/${concurrencyDatabase}`,
  ]) {
    assert.throws(() => billingTestTarget(target))
  }
  const identity = {
    database: concurrencyDatabase,
    instance: "123",
    role: "postgres",
    schema: "public",
    writable: true,
    postgres16: true,
    blank: true,
  }
  assertBlankBillingDatabase(concurrencyDatabase, "123", identity)
  assert.throws(() =>
    assertBlankBillingDatabase(concurrencyDatabase, "456", identity),
  )
  assert.throws(() =>
    assertBlankBillingDatabase(concurrencyDatabase, "123", {
      ...identity,
      blank: false,
    }),
  )
})

test(
  "PostgreSQL serializes billing financial races",
  { timeout: 120_000, skip: !target },
  async (t) => {
    const parsed = billingTestTarget(target!)
    const instance = process.env.BILLING_TEST_POSTGRES_SYSTEM_ID ?? ""
    assert.match(
      instance,
      /^\d+$/,
      "Provide the independently verified PostgreSQL system identifier",
    )
    const bootstrap = new pg.Client({
      connectionString: parsed.href,
      connectionTimeoutMillis: 5000,
    })
    await bootstrap.connect()
    try {
      const {
        rows: [lock],
      } = await bootstrap.query(
        "SELECT pg_try_advisory_lock(hashtext(current_database()), hashtext('billing-test-bootstrap')) AS acquired",
      )
      assert.equal(
        lock.acquired,
        true,
        "Billing QA setup is already in progress",
      )
      const {
        rows: [identity],
      } = await bootstrap.query(`
        SELECT current_database() AS database, system_identifier::text AS instance,
          current_user AS role, current_schema() AS schema,
          NOT pg_is_in_recovery() AND current_setting('transaction_read_only') = 'off' AS writable,
          current_setting('server_version_num')::integer / 10000 = 16 AS postgres16,
          NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace) AS blank
        FROM pg_control_system()
      `)
      assertBlankBillingDatabase(parsed.pathname.slice(1), instance, identity)
      for (const name of await migrationNames())
        await bootstrap.query(await readMigration(name))
    } finally {
      await bootstrap.end()
    }
    process.env.DATABASE_URL = parsed.href
    process.env.DIRECT_URL = parsed.href
    process.env.DATABASE_POOL_MAX = "10"
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(async () => {
      await closeServer(server)
      await disconnectPrisma()
    })
    const admin = await prisma.user.create({
      data: {
        email: "race-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "race-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Race Service", description: "Test" },
    })
    const makeRequest = () =>
      prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: "Race",
          workflow: { create: {} },
        },
      })
    const [requestA, requestB, requestC] = await Promise.all([
      makeRequest(),
      makeRequest(),
      makeRequest(),
    ])
    const invoiceData = {
      clientId: client.id,
      description: "Work",
      total: "100.00",
      issueDate: new Date("2026-01-01"),
      dueDate: new Date("2099-01-01"),
      createdById: admin.id,
      status: "ISSUED" as const,
    }
    const first = await prisma.invoice.create({
      data: { ...invoiceData, requestId: requestA.id, invoiceNumber: "RACE-1" },
    })
    const second = await prisma.invoice.create({
      data: { ...invoiceData, requestId: requestB.id, invoiceNumber: "RACE-2" },
    })
    const third = await prisma.invoice.create({
      data: { ...invoiceData, requestId: requestC.id, invoiceNumber: "RACE-3" },
    })
    const fourth = await prisma.invoice.create({
      data: { ...invoiceData, requestId: requestC.id, invoiceNumber: "RACE-4" },
    })
    const fifth = await prisma.invoice.create({
      data: { ...invoiceData, requestId: requestB.id, invoiceNumber: "RACE-5" },
    })
    const workflow = await prisma.workflowPayment.create({
      data: {
        requestId: requestC.id,
        status: "VERIFIED",
        amount: "30.00",
        currency: "PHP",
        verifiedById: admin.id,
      },
    })
    const { token } = await issueSession(admin)
    const read = async <T>(path: string): Promise<T> => {
      const response = await fetch(`${origin}/api/billing/${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      assert.equal(response.status, 200, path)
      return response.json() as Promise<T>
    }
    const overview = async () =>
      (
        await read<{
          totals: { outstanding: string; collected: string; expenses: string }
        }>("overview")
      ).totals
    const report = (name: string) => read<{ total: string }>(`reports/${name}`)
    const dashboard = (name: string, query = "") =>
      read<{
        metrics: { value: string }[]
        dueDateOutstanding: string | null
        rows: unknown[]
      }>(`reports/${name}/dashboard${query}`)
    const post = (
      id: string,
      action: string,
      body: object,
      authToken = token,
    ) =>
      fetch(`${origin}/api/billing/invoices/${id}/${action}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const payment = () => ({
      amount: "80.00",
      paidAt: "2026-11-24",
      reference: randomUUID(),
      idempotencyKey: randomUUID(),
    })
    const payments = await Promise.all([
      post(first.id, "payments", payment()),
      post(first.id, "payments", payment()),
    ])
    assert.deepEqual(
      payments.map((response) => response.status).sort(),
      [201, 409],
    )
    assert.equal(
      await prisma.invoicePayment.count({ where: { invoiceId: first.id } }),
      1,
    )
    const duplicate = payment()
    const replay = await Promise.all([
      post(fifth.id, "payments", duplicate),
      post(fifth.id, "payments", duplicate),
    ])
    assert.deepEqual(
      replay.map((response) => response.status).sort(),
      [200, 201],
    )
    assert.equal(
      await prisma.invoicePayment.count({ where: { invoiceId: fifth.id } }),
      1,
    )
    const race = await Promise.all([
      post(second.id, "payments", payment()),
      post(second.id, "cancel", { version: second.version }),
    ])
    assert.deepEqual(race.map((response) => response.status).sort(), [
      race.some((response) => response.status === 201) ? 201 : 200,
      409,
    ])
    const allocation = await Promise.all([
      post(third.id, "commencement", { workflowPaymentId: workflow.id }),
      post(fourth.id, "commencement", { workflowPaymentId: workflow.id }),
    ])
    assert.deepEqual(
      allocation.map((response) => response.status).sort(),
      [200, 409],
    )
    assert.equal(
      await prisma.invoice.count({ where: { workflowPaymentId: workflow.id } }),
      1,
    )
    const sharedKey = { ...payment(), amount: "1.00" }
    const collision = await Promise.all([
      post(first.id, "payments", sharedKey),
      post(third.id, "payments", sharedKey),
    ])
    assert.deepEqual(
      collision.map((response) => response.status).sort(),
      [201, 409],
    )
    assert.equal(
      await prisma.invoicePayment.count({
        where: {
          createdById: admin.id,
          idempotencyKey: sharedKey.idempotencyKey,
        },
      }),
      1,
    )
    const draft = (
      requestId: string,
      idempotencyKey = randomUUID(),
      description = "Draft",
    ) =>
      fetch(`${origin}/api/billing/invoices`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idempotencyKey,
          requestId,
          description,
          items: [{ description: "Draft", quantity: 1, unitPrice: "100.00" }],
          issueDate: "2026-11-01",
          dueDate: "2026-12-01",
        }),
      })
    const created = await Promise.all([draft(requestA.id), draft(requestB.id)])
    assert.deepEqual(
      created.map((response) => response.status),
      [201, 201],
    )
    const bodies = await Promise.all(
      created.map(
        (response) =>
          response.json() as Promise<{
            invoice: { id: string; version: number; invoiceNumber: string }
          }>,
      ),
    )
    assert.notEqual(
      bodies[0].invoice.invoiceNumber,
      bodies[1].invoice.invoiceNumber,
    )
    const sequence = () =>
      prisma.$queryRaw<
        { last_value: bigint }[]
      >`SELECT last_value FROM "BillingInvoiceNumberSequence"`
    const [beforeReplay] = await sequence()
    const key = randomUUID()
    const draftReplay = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "ServiceRequest" WHERE id = ANY($1) FOR UPDATE',
      [requestA.id],
      () => draft(requestA.id, key),
      () => draft(requestA.id, key),
    )
    assert.deepEqual(
      draftReplay.map(({ status }) => status),
      [201, 200],
    )
    const [createdDraft, repeatedDraft] = await Promise.all(
      draftReplay.map(
        (response) =>
          response.json() as Promise<{
            invoice: { id: string; invoiceNumber: string }
          }>,
      ),
    )
    assert.equal(repeatedDraft.invoice.id, createdDraft.invoice.id)
    assert.equal(
      repeatedDraft.invoice.invoiceNumber,
      createdDraft.invoice.invoiceNumber,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_CREATED", subjectId: createdDraft.invoice.id },
      }),
      1,
    )
    assert.equal((await sequence())[0].last_value - beforeReplay.last_value, 1n)
    assert.equal((await draft(requestB.id, key)).status, 409)
    assert.equal((await sequence())[0].last_value - beforeReplay.last_value, 1n)
    const rollbackKey = randomUUID()
    const rollbackDescription = "Invoice rollback after audit failure"
    const beforeRollback = (await sequence())[0].last_value
    await prisma.$executeRaw`
      CREATE FUNCTION qa_reject_invoice_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.event = 'INVOICE_CREATED' THEN
          RAISE EXCEPTION 'QA audit failure';
        END IF;
        RETURN NEW;
      END
      $$
    `
    await prisma.$executeRaw`
      CREATE TRIGGER qa_reject_invoice_audit
      BEFORE INSERT ON "ServiceOperationLog"
      FOR EACH ROW EXECUTE FUNCTION qa_reject_invoice_audit()
    `
    try {
      assert.equal(
        (await draft(requestA.id, rollbackKey, rollbackDescription)).status,
        500,
      )
      assert.equal(
        await prisma.expenseCreationReceipt.count({
          where: { actorId: admin.id, key: rollbackKey },
        }),
        0,
      )
      assert.equal(
        await prisma.invoice.count({
          where: { description: rollbackDescription },
        }),
        0,
      )
      // PostgreSQL sequences retain an allocated value even when the transaction rolls back.
      assert.equal((await sequence())[0].last_value - beforeRollback, 1n)
    } finally {
      await prisma.$executeRaw`DROP TRIGGER qa_reject_invoice_audit ON "ServiceOperationLog"`
      await prisma.$executeRaw`DROP FUNCTION qa_reject_invoice_audit()`
    }
    const retried = await draft(requestA.id, rollbackKey, rollbackDescription)
    assert.equal(retried.status, 201)
    const { invoice: afterRollback } = (await retried.json()) as {
      invoice: { id: string }
    }
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_CREATED", subjectId: afterRollback.id },
      }),
      1,
    )
    const swap = (id: string, version: number, requestId: string) =>
      fetch(`${origin}/api/billing/invoices/${id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requestId,
          version,
          description: "Draft",
          items: [{ description: "Draft", quantity: 1, unitPrice: "100.00" }],
          issueDate: "2026-11-01",
          dueDate: "2026-12-01",
        }),
      })
    const swaps = await Promise.all([
      swap(bodies[0].invoice.id, bodies[0].invoice.version, requestB.id),
      swap(bodies[1].invoice.id, bodies[1].invoice.version, requestA.id),
    ])
    assert.deepEqual(
      swaps.map((response) => response.status),
      [200, 200],
    )

    const draftToEdit = await prisma.invoice.findUniqueOrThrow({
      where: { id: bodies[1].invoice.id },
    })
    const edits = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "ServiceRequest" WHERE id = ANY($1) FOR UPDATE',
      [draftToEdit.requestId],
      () => swap(draftToEdit.id, draftToEdit.version, draftToEdit.requestId),
      () => swap(draftToEdit.id, draftToEdit.version, draftToEdit.requestId),
    )
    assert.deepEqual(
      edits.map(({ status }) => status),
      [200, 409],
    )
    assert.equal(
      (
        await prisma.invoice.findUniqueOrThrow({
          where: { id: draftToEdit.id },
        })
      ).version,
      draftToEdit.version + 1,
    )
    t.diagnostic(
      "Concurrent same-version draft edits: 200/409, one version increment",
    )

    const otherAdmin = await prisma.user.create({
      data: {
        email: "race-issuer@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const { token: issuerToken } = await issueSession(otherAdmin)
    const reviewed = await prisma.invoice.findUniqueOrThrow({
      where: { id: bodies[0].invoice.id },
    })
    const cancellation = { version: reviewed.version }
    const [issueResult, cancelResult] = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "ServiceRequest" WHERE id = ANY($1) FOR UPDATE',
      [reviewed.requestId],
      () => post(reviewed.id, "issue", cancellation, issuerToken),
      () => post(reviewed.id, "cancel", cancellation),
    )
    assert.deepEqual([issueResult.status, cancelResult.status], [200, 409])
    const final = await prisma.invoice.findUniqueOrThrow({
      where: { id: reviewed.id },
    })
    assert.equal(final.status, "ISSUED")
    assert.equal(final.version, reviewed.version + 1)
    const events = await prisma.serviceOperationLog.findMany({
      where: {
        subjectId: reviewed.id,
        event: { in: ["INVOICE_CANCELLED", "INVOICE_ISSUED"] },
      },
      select: { event: true },
    })
    assert.deepEqual(events, [{ event: "INVOICE_ISSUED" }])
    t.diagnostic(
      "BF-H01: two PostgreSQL lock waiters, issuance 200, stale cancellation 409, one issue event",
    )

    const receipt = { ...payment(), amount: "1.00" }
    const beforeReceipt = await overview()
    const beforeCollections = (await report("collections")).total
    const auditCount = () =>
      prisma.serviceOperationLog.count({
        where: {
          subjectId: { in: [first.id, fourth.id] },
          event: "INVOICE_PAYMENT_RECORDED",
        },
      })
    const beforePaymentAudit = await auditCount()
    // Separate requests and no configured method leave the receipt index as
    // the shared guard. The two invoice locks cannot serialize this pair.
    const receiptRace = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "Invoice" WHERE id = ANY($1) ORDER BY id FOR UPDATE',
      [first.id, fourth.id],
      () => post(first.id, "payments", receipt),
      () =>
        post(
          fourth.id,
          "payments",
          { ...receipt, idempotencyKey: randomUUID() },
          issuerToken,
        ),
    )
    assert.deepEqual(receiptRace.map(({ status }) => status).sort(), [201, 409])
    assert.equal(
      await prisma.invoicePayment.count({
        where: { reference: receipt.reference },
      }),
      1,
    )

    assert.equal(await auditCount(), beforePaymentAudit + 1)
    const afterReceipt = await overview()
    assert.equal(
      afterReceipt.collected,
      new Prisma.Decimal(beforeReceipt.collected).plus(1).toFixed(2),
    )
    assert.equal(
      afterReceipt.outstanding,
      new Prisma.Decimal(beforeReceipt.outstanding).minus(1).toFixed(2),
    )
    assert.equal(
      (await report("collections")).total,
      new Prisma.Decimal(beforeCollections).plus(1).toFixed(2),
    )
    const receiptPayment = await prisma.invoicePayment.findFirstOrThrow({
      where: { reference: receipt.reference },
    })
    assert.equal(receiptPayment.amount.toFixed(2), "1.00")
    const control = new pg.Client({
      connectionString: parsed.href,
      connectionTimeoutMillis: 5000,
    })
    await control.connect()
    try {
      await control.query("BEGIN")
      await control.query(
        'UPDATE "Invoice" SET description = $1 WHERE id = $2',
        ["Rollback sentinel", final.id],
      )
      await assert.rejects(
        control.query(
          `
          INSERT INTO "InvoicePayment" (id, "invoiceId", amount, "paidAt", reference, "createdById", "idempotencyKey")
          VALUES ($1, $2, 1.00, $3, $4, $5, $6)
        `,
          [
            randomUUID(),
            first.id,
            receiptPayment.paidAt,
            ` ${receipt.reference} `,
            otherAdmin.id,
            randomUUID(),
          ],
        ),
        { code: "23505", constraint: "InvoicePayment_offline_receipt_key" },
      )
    } finally {
      try {
        await control.query("ROLLBACK")
      } finally {
        await control.end()
      }
    }
    assert.equal(
      (await prisma.invoice.findUniqueOrThrow({ where: { id: final.id } }))
        .description,
      final.description,
    )
    assert.deepEqual(await overview(), afterReceipt)
    t.diagnostic(
      "BF-H02: one PHP 1.00 recognized receipt, 23505 from the exact index, rollback retained invoice state and totals",
    )

    const expenseData = {
      description: "Expense race",
      category: "Software",
      amount: "25.00",
      expenseDate: "2026-11-24",
    }
    const expenseRaceReceipt = await prisma.expense.create({
      data: {
        ...expenseData,
        expenseDate: new Date(expenseData.expenseDate),
        createdById: admin.id,
        receipt: {
          create: {
            name: "original.pdf",
            mimeType: "application/pdf",
            data: serializePdf(["q\nQ\n"]),
          },
        },
      },
    })
    const sendExpense = (
      method: "PATCH" | "DELETE",
      body: object,
      authToken: string,
    ) =>
      fetch(`${origin}/api/billing/expenses/${expenseRaceReceipt.id}`, {
        method,
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const replacement = Buffer.from(serializePdf(["q\nQ\n", "q\nQ\n"]))
    const beforeExpense = await overview()
    const [editedExpense, deletedExpense] = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "Expense" WHERE id = ANY($1) FOR UPDATE',
      [expenseRaceReceipt.id],
      () =>
        sendExpense(
          "PATCH",
          {
            ...expenseData,
            amount: "30.00",
            version: expenseRaceReceipt.version,
            receipt: {
              name: "updated.pdf",
              mimeType: "application/pdf",
              uploadId: randomUUID(),
              content: replacement.toString("base64"),
            },
          },
          issuerToken,
        ),
      () =>
        sendExpense("DELETE", { version: expenseRaceReceipt.version }, token),
    )
    const [storedExpense, storedReceipt, expenseEvents] = await Promise.all([
      prisma.expense.findUnique({ where: { id: expenseRaceReceipt.id } }),
      prisma.expenseReceipt.findUnique({
        where: { expenseId: expenseRaceReceipt.id },
      }),
      prisma.serviceOperationLog.findMany({
        where: {
          subjectId: expenseRaceReceipt.id,
          event: { in: ["EXPENSE_EDITED", "EXPENSE_DELETED"] },
        },
        select: { event: true },
      }),
    ])
    assert.deepEqual([editedExpense.status, deletedExpense.status], [200, 409])
    assert.equal(storedExpense?.version, expenseRaceReceipt.version + 1)
    assert.equal(storedExpense?.amount.toFixed(2), "30.00")
    assert.equal(storedReceipt?.name, "updated.pdf")
    assert.deepEqual(storedReceipt?.data, Uint8Array.from(replacement))
    assert.deepEqual(expenseEvents, [{ event: "EXPENSE_EDITED" }])
    const download = await fetch(
      `${origin}/api/billing/expenses/${expenseRaceReceipt.id}/receipt`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    assert.equal(download.status, 200)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), replacement)
    assert.equal(beforeExpense.expenses, "25.00")
    assert.equal((await overview()).expenses, "30.00")
    assert.equal((await report("expense-summary")).total, "30.00")
    t.diagnostic(
      "BF-H04: edit 200, stale delete 409, updated receipt downloaded, PHP 30.00 expense and one edit event",
    )

    const overdue = await prisma.invoice.create({
      data: {
        ...invoiceData,
        requestId: requestA.id,
        invoiceNumber: "RACE-OVERDUE",
        total: "7.05",
        dueDate: new Date("2026-01-02"),
      },
    })
    const centInvoice = await prisma.invoice.create({
      data: {
        ...invoiceData,
        requestId: requestA.id,
        invoiceNumber: "RACE-CENTS",
        total: "0.30",
        dueDate: new Date("2099-02-01"),
      },
    })
    for (const amount of ["0.10", "0.20"]) {
      assert.equal(
        (await post(centInvoice.id, "payments", { ...payment(), amount }))
          .status,
        201,
      )
    }
    const paid = await read<{
      rows: { status: string; displayStatus: string; outstanding: string }[]
    }>(`invoices?id=${centInvoice.id}`)
    assert.equal(paid.rows.length, 1)
    assert.equal(paid.rows[0].status, "ISSUED")
    assert.equal(paid.rows[0].displayStatus, "PAID")
    assert.equal(paid.rows[0].outstanding, "0.00")
    const beforeSandbox = await overview()
    const sandboxRequest = await makeRequest()
    const sandboxPayment = await prisma.workflowPayment.create({
      data: {
        requestId: sandboxRequest.id,
        status: "VERIFIED",
        currency: "PHP",
        amount: "19.99",
        verifiedById: admin.id,
        verifiedAt: new Date("2026-11-24T00:00:00Z"),
        isTest: true,
      },
    })
    const register = (status: string) =>
      read<{ rows: { status: string; sandbox: boolean }[] }>(
        `payments?id=${sandboxPayment.id}&status=${status}`,
      )
    assert.deepEqual((await register("VERIFIED")).rows, [])
    const sandboxRows = (await register("TEST")).rows
    assert.equal(sandboxRows.length, 1)
    assert.equal(sandboxRows[0].status, "VERIFIED")
    assert.equal(sandboxRows[0].sandbox, true)
    const totals = await overview()
    assert.deepEqual(totals, beforeSandbox)
    const receivables = await dashboard("receivables")
    assert.equal(receivables.metrics[0].value, totals.outstanding)
    assert.equal((await report("receivables")).total, totals.outstanding)
    assert.equal((await report("collections")).total, totals.collected)
    assert.equal(
      (await dashboard("collections")).metrics[0].value,
      totals.collected,
    )
    assert.equal(
      totals.collected,
      new Prisma.Decimal(afterReceipt.collected).plus("0.30").toFixed(2),
    )
    const filtered = await dashboard(
      "receivables",
      "?from=2026-01-02&to=2026-01-02",
    )
    assert.equal(filtered.metrics[0].value, totals.outstanding)
    assert.equal(filtered.dueDateOutstanding, overdue.total.toFixed(2))
    assert.equal(filtered.rows.length, 1)
    t.diagnostic(
      `Native reconciliation: outstanding ${totals.outstanding}, collected ${totals.collected}, expense ${totals.expenses}, filtered outstanding ${filtered.dueDateOutstanding}, 19.99 test payment excluded`,
    )

    const [freshDelete, lateEdit] = await raceBehindRowLock(
      parsed.href,
      'SELECT id FROM "Expense" WHERE id = ANY($1) FOR UPDATE',
      [expenseRaceReceipt.id],
      () => sendExpense("DELETE", { version: storedExpense.version }, token),
      () =>
        sendExpense(
          "PATCH",
          { ...expenseData, version: storedExpense.version },
          issuerToken,
        ),
    )
    assert.deepEqual([freshDelete.status, lateEdit.status], [200, 404])
    assert.equal(
      await prisma.expense.findUnique({ where: { id: expenseRaceReceipt.id } }),
      null,
    )
    assert.equal(
      await prisma.expenseReceipt.findUnique({
        where: { expenseId: expenseRaceReceipt.id },
      }),
      null,
    )
    assert.equal((await report("expense-summary")).total, "0.00")
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: expenseRaceReceipt.id, event: "EXPENSE_DELETED" },
      }),
      1,
    )
    t.diagnostic(
      "Expense delete-first control: 200/404, receipt cascaded, one deletion event",
    )

    const submitExpense = (body: object) =>
      fetch(`${origin}/api/billing/expenses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const submission = {
      ...expenseData,
      description: "Native idempotent expense",
      amount: "4.23",
      idempotencyKey: randomUUID(),
      receipt: {
        uploadId: randomUUID(),
        name: "idempotent.pdf",
        mimeType: "application/pdf",
        content: replacement.toString("base64"),
      },
    }
    const concurrent = await raceBehindRowLock(
      parsed.href,
      'LOCK TABLE "ExpenseCreationReceipt" IN SHARE MODE',
      [],
      () => submitExpense(submission),
      () => submitExpense(submission),
    )
    assert.deepEqual(concurrent.map(({ status }) => status).sort(), [200, 201])
    const responses = await Promise.all(
      concurrent.map(
        (response) =>
          response.json() as Promise<{
            expense: { id: string; version: number }
          }>,
      ),
    )
    const original = responses[0].expense
    assert.equal(responses[1].expense.id, original.id)
    assert.equal(await prisma.expense.count(), 1)
    assert.equal(
      await prisma.expenseReceipt.count({ where: { expenseId: original.id } }),
      1,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: original.id, event: "EXPENSE_CREATED" },
      }),
      1,
    )
    assert.equal((await overview()).expenses, "4.23")
    assert.equal(
      (await submitExpense({ ...submission, amount: "5.00" })).status,
      409,
    )
    const fresh = await submitExpense({
      ...submission,
      idempotencyKey: randomUUID(),
    })
    assert.equal(fresh.status, 201)
    assert.notEqual(
      ((await fresh.json()) as (typeof responses)[number]).expense.id,
      original.id,
    )
    assert.equal((await report("expense-summary")).total, "8.46")

    // Inject an audit insert failure after the fixture expense and its attachment are staged.
    await prisma.$executeRawUnsafe(`
      CREATE FUNCTION fail_native_expense_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.event = 'EXPENSE_CREATED' THEN RAISE EXCEPTION 'Synthetic audit failure'; END IF;
        RETURN NEW;
      END;
      $$
    `)
    const rollbackSubmission = { ...submission, idempotencyKey: randomUUID() }
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER fail_native_expense_audit BEFORE INSERT ON "ServiceOperationLog"
        FOR EACH ROW EXECUTE FUNCTION fail_native_expense_audit()
      `)
      const rejected = await submitExpense(rollbackSubmission)
      assert.equal(rejected.status, 500)
      assert.equal(
        await prisma.expenseCreationReceipt.count({
          where: { key: rollbackSubmission.idempotencyKey },
        }),
        0,
      )
      assert.equal(await prisma.expense.count(), 2)
      assert.equal(await prisma.expenseReceipt.count(), 2)
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: { event: "EXPENSE_CREATED" },
        }),
        2,
      )
      assert.equal((await report("expense-summary")).total, "8.46")
    } finally {
      await prisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS fail_native_expense_audit ON "ServiceOperationLog"',
      )
      await prisma.$executeRawUnsafe(
        "DROP FUNCTION fail_native_expense_audit()",
      )
    }
    assert.equal((await submitExpense(rollbackSubmission)).status, 201)
    assert.equal((await overview()).expenses, "12.69")
    await prisma.expense.delete({ where: { id: original.id } })
    assert.equal((await submitExpense(submission)).status, 409)
    assert.equal(await prisma.expense.count(), 2)
    t.diagnostic(
      "Expense creation: two PostgreSQL waiters, one receipt and audit, distinct fresh key, atomic audit rollback, deletion replay rejected",
    )
  },
)
