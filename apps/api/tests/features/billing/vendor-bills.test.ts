import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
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
  startPgliteApp,
} from "../../support/pglite-app.js"

const migration = "20261207020000_billing_vendor_bills"
const target = process.env.VENDOR_BILL_TEST_URL
const today = manilaCalendarDay()
const date = (offset: number) =>
  new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10)
const pdf = () => ({
  uploadId: randomUUID(),
  name: "payment.pdf",
  mimeType: "application/pdf",
  content: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"),
})
type Bill = {
  id: string
  reference: string
  version: number
  outstanding: string
  state: string
  status: string
}
type Plan = {
  rows: { id: string; status: string; included: boolean; cells: string[] }[]
  metrics: { label: string; value: string }[]
}

test(
  "vendor bills apply one expense per verified payment and reverse without deleting history",
  { timeout: 120_000 },
  async (t) => {
    let prisma
    let base
    let native: pg.Client | undefined
    if (target) {
      const url = new URL(target)
      assert.equal(url.hostname, "127.0.0.1")
      assert.equal(url.username, "postgres")
      assert.match(url.pathname, /^\/vendor_bills_qa_[a-f0-9]+$/)
      assert.equal(process.env.PAYROLL_XENDIT_TEST_ENABLED, "false")
      const db = new pg.Client({ connectionString: target })
      native = db
      await db.connect()
      t.after(() => db.end())
      const result = await db.query(
        "SELECT current_database() AS db, current_setting('server_version') AS version, to_regclass('\"Expense\"') AS legacy",
      )
      assert.equal(result.rows[0].db, url.pathname.slice(1))
      assert.match(result.rows[0].version, /^16\./)
      assert.equal(result.rows[0].legacy, null)
      for (const name of await migrationNames())
        if (name !== migration) await db.query(await readMigration(name))
      process.env.DATABASE_URL = target
      process.env.JWT_SECRET = randomBytes(32).toString("base64url")
      prisma = getPrisma()!
      const { origin, server } = await listen(createApp())
      base = origin + "/api"
      t.after(async () => {
        await closeServer(server)
        await disconnectPrisma()
      })
    } else {
      ;({ prisma, base } = await startPgliteApp(t))
    }

    const writer = await account(prisma, "vendor-writer")
    const legacyAdmin = await account(prisma, "vendor-legacy-admin")
    const reportOnly = await account(prisma, "vendor-report-only")
    const expensesOnly = await account(prisma, "vendor-expenses-only")
    const superadmin = await account(prisma, "vendor-super", "SUPERADMIN")
    const staff = await account(prisma, "vendor-staff", "STAFF")
    const client = await account(prisma, "vendor-client", "USER")
    for (const [actor, grants] of [
      [
        writer,
        [
          "billing-vendor-bills:read",
          "billing-vendor-bills:create",
          "billing-vendor-bills:edit",
        ],
      ],
      [reportOnly, ["billing-reports:read", "billing-overview:read"]],
      [
        expensesOnly,
        [
          "billing-expenses:read",
          "billing-expenses:edit",
          "billing-expenses:delete",
        ],
      ],
    ] as const)
      await prisma.user.update({
        where: { id: actor.user.id },
        data: { adminPageAccess: [...grants] },
      })
    const project = await prisma.project.create({
      data: { name: "Supplier project", clientId: client.user.id },
    })
    const legacy = await prisma.expense.create({
      data: {
        description: "Legacy vendor expenditure",
        amount: "2.50",
        category: "QA",
        expenseDate: today,
        projectId: project.id,
        createdById: writer.user.id,
        receipt: {
          create: {
            name: "legacy.pdf",
            mimeType: "application/pdf",
            data: Buffer.from("legacy evidence"),
          },
        },
      },
      include: { receipt: true },
    })
    if (native) {
      await native.query(await readMigration(migration))
      assert.deepEqual(
        await prisma.expense.findUnique({
          where: { id: legacy.id },
          include: { receipt: true },
        }),
        legacy,
      )
      assert.equal(await prisma.vendorBill.count(), 0)
      t.diagnostic(
        "Populated PostgreSQL preserved legacy project-linked Expense and receipt bytes",
      )
    }

    const path = "/billing/vendor-bills"
    const bills = (actor = writer) => request(base, actor, path)
    const send = (
      suffix: string,
      body: Record<string, unknown>,
      actor = writer,
    ) => request(base, actor, path + suffix, "POST", body)
    const billData = {
      vendor: "Supply House",
      invoiceReference: "INV 001",
      description: "Supplier materials",
      category: "Materials",
      projectId: project.id,
      amount: "25000.00",
      billDate: date(-4),
      dueDate: date(4),
    }
    assert.equal((await request(base, undefined, path)).status, 401)
    for (const actor of [staff, client, reportOnly, expensesOnly, legacyAdmin])
      assert.equal((await bills(actor)).status, 403)
    assert.equal((await bills(superadmin)).status, 200)
    assert.equal((await send("", billData, superadmin)).status, 403)
    const draftResponses = await Promise.all([
      send("", { ...billData, document: pdf() }),
      send("", {
        ...billData,
        vendor: "  supply  HOUSE ",
        invoiceReference: " INV   001 ",
      }),
    ])
    assert.deepEqual(
      draftResponses.map((result) => result.status).sort(),
      [201, 409],
    )
    let bill = await json<Bill>(
      draftResponses.find((r) => r.status === 201)!,
      201,
    )
    assert.equal(bill.status, "Draft")
    if (native) {
      const persistedBill = await prisma.vendorBill.findUniqueOrThrow({
        where: { id: bill.id },
      })
      await assert.rejects(
        prisma.vendorBill.create({
          data: {
            ...persistedBill,
            id: "vendor-direct-duplicate",
            reference: "VB-DIRECT-DUPLICATE",
          },
        }),
        /Unique constraint/,
      )
      await assert.rejects(
        prisma.vendorBill.create({
          data: {
            ...persistedBill,
            id: "vendor-direct-nonnormalized",
            reference: "VB-DIRECT-NONNORMALIZED",
            invoiceKey: "INV 001",
          },
        }),
        /check constraint/i,
      )
    }
    const scheduled = await send("", {
      ...billData,
      invoiceReference: "INV 002",
      dueDate: null,
    })
    let unscheduled = await json<Bill>(scheduled, 201)
    unscheduled = await json<Bill>(
      await send("/" + unscheduled.id + "/confirm", { version: 0 }),
    )
    const overdue = await json<Bill>(
      await send("", {
        ...billData,
        invoiceReference: "INV 003",
        dueDate: date(-1),
      }),
      201,
    )
    await json(await send("/" + overdue.id + "/confirm", { version: 0 }))
    const cash = () =>
      request(
        base,
        reportOnly,
        "/billing/reports/cash-planning/dashboard?from=" +
          date(0) +
          "&to=" +
          date(4) +
          "&type=Vendor+bill",
      ).then(json<Plan>)
    const finance = () =>
      request(base, reportOnly, "/billing/overview").then(
        json<{ totals: { expenses: string; netCollections: string } }>,
      )
    const initial = await finance()
    assert.deepEqual(
      [initial.totals.expenses, initial.totals.netCollections],
      ["2.50", "-2.50"],
    )
    assert.equal(
      (await cash()).rows.some((row) => row.id === bill.id),
      false,
    )
    bill = await json<Bill>(
      await send("/" + bill.id + "/confirm", { version: 0 }),
    )
    const unpaid = await cash()
    assert.equal(
      unpaid.rows.find((row) => row.id === bill.id)?.cells[5],
      "25000.00",
    )
    assert.equal(
      unpaid.rows.find((row) => row.id === unscheduled.id)?.status,
      "Unscheduled",
    )
    assert.equal(
      unpaid.rows.find((row) => row.id === overdue.id)?.included,
      false,
    )
    assert.deepEqual((await finance()).totals, initial.totals)
    const payment = {
      amount: "10000.00",
      reference: "Wire 100",
      method: "Bank transfer",
      paidOn: date(0),
      evidence: pdf(),
      verified: true,
      idempotencyKey: randomUUID(),
    }
    const pay = "/" + bill.id + "/payments"
    for (const key of [
      "method",
      "reference",
      "paidOn",
      "evidence",
      "verified",
    ] as const)
      assert.equal(
        (await send(pay, { ...payment, [key]: undefined })).status,
        400,
      )
    const retry = await Promise.all([send(pay, payment), send(pay, payment)])
    assert.deepEqual(retry.map((result) => result.status).sort(), [200, 201])
    const results = await Promise.all(
      retry.map(
        async (r) =>
          (await r.json()) as {
            bill: Bill
            paymentId: string
            expenseId: string
          },
      ),
    )
    const recorded = results[0]!
    assert.equal(recorded.expenseId, results[1]?.expenseId)
    assert.equal(recorded.paymentId, results[1]?.paymentId)
    bill = recorded.bill
    assert.equal(bill.outstanding, "15000.00")
    assert.equal(
      (
        await send("/" + unscheduled.id + "/payments", {
          ...payment,
          idempotencyKey: randomUUID(),
        })
      ).status,
      409,
    )
    assert.equal(
      (await cash()).rows.find((row) => row.id === bill.id)?.cells[5],
      "15000.00",
    )
    assert.equal(
      (await send(pay, { ...payment, amount: "11000.00" })).status,
      409,
    )
    assert.equal(
      (
        await send(pay, {
          ...payment,
          idempotencyKey: randomUUID(),
          reference: "WIRE  100",
        })
      ).status,
      409,
    )
    const expense = await prisma.expense.findUniqueOrThrow({
      where: { id: recorded.expenseId },
      include: { receipt: true },
    })
    assert.equal(
      (
        await request(
          base,
          expensesOnly,
          "/billing/expenses/" + recorded.expenseId,
          "DELETE",
          { version: expense.version },
        )
      ).status,
      409,
    )
    assert.equal(expense.projectId, project.id)
    assert.equal(expense.amount.toFixed(2), "10000.00")
    assert.ok(expense.receipt)
    assert.equal(
      (
        await request(
          base,
          writer,
          path + pay + "/" + recorded.paymentId + "/evidence",
        )
      ).status,
      200,
    )
    assert.equal(
      (
        await request(
          base,
          reportOnly,
          path + pay + "/" + recorded.paymentId + "/evidence",
        )
      ).status,
      403,
    )
    assert.deepEqual(
      [
        (await finance()).totals.expenses,
        (await finance()).totals.netCollections,
      ],
      ["10002.50", "-10002.50"],
    )
    const two = await Promise.all(
      [1, 2].map((index) =>
        send(pay, {
          ...payment,
          idempotencyKey: randomUUID(),
          reference: "Remaining " + index,
          amount: "15000.00",
        }),
      ),
    )
    assert.deepEqual(two.map((result) => result.status).sort(), [201, 409])
    assert.equal(
      (await cash()).rows.some((row) => row.id === bill.id),
      false,
    )
    const settled = await json<{ bill: Bill }>(
      two.find((r) => r.status === 201)!,
      201,
    )
    assert.equal(settled.bill.status, "Paid")
    assert.equal((await finance()).totals.expenses, "25002.50")
    const reverse = pay + "/" + recorded.paymentId + "/reverse"
    const correction = {
      reason: "Duplicate bank entry correction",
      version: settled.bill.version,
    }
    const reopened = await json<Bill>(await send(reverse, correction))
    assert.equal(reopened.outstanding, "10000.00")
    assert.equal(
      (await cash()).rows.find((row) => row.id === bill.id)?.cells[5],
      "10000.00",
    )
    assert.deepEqual(
      [
        (await finance()).totals.expenses,
        (await finance()).totals.netCollections,
      ],
      ["15002.50", "-15002.50"],
    )
    assert.equal((await send(reverse, correction)).status, 200)
    assert.equal(await prisma.vendorBillPaymentReversal.count(), 1)
    assert.deepEqual(
      await prisma.expense.findUnique({
        where: { id: expense.id },
        include: { receipt: true },
      }),
      expense,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "VENDOR_BILL_PAYMENT_REVERSED", subjectId: bill.id },
      }),
      1,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "EXPENSE_CREATED", subjectId: expense.id },
      }),
      1,
    )
    const period = "?from=" + date(-5) + "&to=" + date(4)
    const csv = await request(
      base,
      reportOnly,
      "/billing/reports/expense-summary/export" + period,
    )
    assert.equal(csv.status, 200)
    const text = await csv.text()
    assert.match(text, /15000\.00/)
    assert.doesNotMatch(text, /Wire 100/)
    const performance = await json<{
      coverage: { taggedExpenses: string; totalExpenses: string }
    }>(
      await request(
        base,
        reportOnly,
        "/billing/reports/project-financial-performance/dashboard" + period,
      ),
    )
    assert.deepEqual(
      [performance.coverage.taggedExpenses, performance.coverage.totalExpenses],
      ["15002.50", "15002.50"],
    )
    assert.equal(
      (
        await send("/" + bill.id + "/void", {
          version: reopened.version,
          reason: "Cannot void a paid bill",
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await send("/" + unscheduled.id + "/void", {
          version: unscheduled.version,
          reason: "Supplier voided invoice",
        })
      ).status,
      200,
    )
    assert.equal(
      (await cash()).rows.some((row) => row.id === unscheduled.id),
      false,
    )
  },
)
