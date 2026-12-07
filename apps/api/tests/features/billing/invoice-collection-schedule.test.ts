import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import { readInvoiceDocument } from "../../../src/features/billing/invoice-document.js"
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

const migration = "20261207030000_invoice_collection_schedule"
const target = process.env.INVOICE_COLLECTION_TEST_URL
const today = manilaCalendarDay()
const dayAt = (offset: number) => new Date(today.getTime() + offset * 86400000)
const stamp = (offset: number) => dayAt(offset).toISOString().slice(0, 10)

test(
  "invoice collection schedules reconcile on migrated PostgreSQL",
  {
    skip: target ? false : "Requires a fresh disposable PostgreSQL 16 database",
    timeout: 120_000,
  },
  async (t) => {
    const url = new URL(target!)
    assert.equal(url.hostname, "127.0.0.1")
    assert.equal(url.username, "postgres")
    assert.match(url.pathname, /^\/invoice_collection_qa_[a-f0-9]+$/)
    assert.equal(process.env.PAYROLL_XENDIT_TEST_ENABLED, "false")
    const db = new pg.Client({ connectionString: target })
    await db.connect()
    t.after(() => db.end())
    const identity = await db.query(
      "SELECT current_database() AS db, current_setting('server_version') AS version, to_regclass('\"Invoice\"') AS legacy",
    )
    assert.equal(identity.rows[0].db, url.pathname.slice(1))
    assert.match(identity.rows[0].version, /^16\./)
    assert.equal(identity.rows[0].legacy, null)
    for (const name of await migrationNames()) {
      if (name === migration) break
      await db.query(await readMigration(name))
    }
    process.env.DATABASE_URL = target
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { origin, server } = await listen(createApp())
    const base = origin + "/api"
    t.after(async () => {
      await closeServer(server)
      await disconnectPrisma()
    })
    const admin = await account(prisma, "collections-admin")
    const denied = await account(prisma, "collections-denied")
    const superadmin = await account(prisma, "collections-super", "SUPERADMIN")
    const staff = await account(prisma, "collections-staff", "STAFF")
    const client = await account(prisma, "collections-client", "USER")
    await prisma.user.update({
      where: { id: denied.user.id },
      data: { adminPageAccess: ["billing-reports:read"] },
    })
    const service = await prisma.service.create({
      data: { name: "QA collection service", description: "Isolated fixture" },
    })
    const work = await prisma.serviceRequest.create({
      data: {
        clientId: client.user.id,
        serviceId: service.id,
        title: "QA collection request",
      },
    })
    const send = (
      path: string,
      method?: string,
      body?: Record<string, unknown>,
    ) => request(base, admin, "/billing" + path, method, body)
    const created = await json<{ invoice: { id: string; version: number } }>(
      await send("/invoices", "POST", {
        requestId: work.id,
        description: "Collection fixture",
        items: [{ description: "Work", quantity: 1, unitPrice: "50000.00" }],
        issueDate: stamp(-10),
        dueDate: stamp(3),
      }),
      201,
    )
    const id = created.invoice.id
    const invoicePath = "/invoices/" + id
    await json(
      await send(invoicePath + "/issue", "POST", {
        version: created.invoice.version,
      }),
      200,
    )
    const pay = async (amount: string) =>
      json(
        await send(invoicePath + "/payments", "POST", {
          amount,
          paidAt: stamp(0),
          idempotencyKey: randomUUID(),
          reference: "QA verified record",
        }),
        201,
      )
    await pay("20000.00")
    const readInvoice = () =>
      prisma.invoice.findUniqueOrThrow({
        where: { id },
        include: { payments: true },
      })
    const beforeMigration = await readInvoice()
    const beforeLogs = await prisma.serviceOperationLog.count()
    await db.query(await readMigration(migration))
    assert.deepEqual(await readInvoice(), beforeMigration)
    assert.equal(await prisma.serviceOperationLog.count(), beforeLogs)
    assert.equal(await prisma.invoiceCollectionSchedule.count(), 0)

    const path = invoicePath + "/collection-schedule"
    const patch = (expectedCollectionDate: string | null, version: number) =>
      send(path, "PATCH", { expectedCollectionDate, version })
    const getSchedule = async () =>
      json<{ expectedCollectionDate: string | null; version: number }>(
        await send(path),
        200,
      )
    const report = async (from = stamp(0), to = stamp(30)) =>
      json<Awaited<ReturnType<typeof billingCashPlanning>>>(
        await send(
          "/reports/cash-planning/dashboard?" +
            new URLSearchParams({ from, to }),
        ),
        200,
      )
    const expectProjection = async (
      date: string,
      amount: string,
      basis: string,
    ) => {
      const plan = await report()
      const [row] = plan.rows
      assert.equal(plan.rows.length, 1)
      assert.equal(row.id, id)
      assert.equal(row.cells[0], date)
      assert.equal(row.cells[5], amount)
      assert.equal(row.collectionBasis, basis)
      assert.equal(row.contractualDueDate, stamp(3))
      assert.equal(row.included, true)
      assert.equal(
        plan.metrics.find(({ label }) => label === "Expected Collections")
          ?.value,
        amount,
      )
      assert.equal(
        plan.chart.reduce((sum, entry) => sum + Number(entry.first), 0),
        Number(amount),
      )
    }
    const dueReports = async () =>
      Promise.all(
        [
          "/reports/receivables/dashboard",
          "/reports/revenue/dashboard",
          "/reports/collections/dashboard",
          "/overview",
        ].map(async (route) => json(await send(route), 200)),
      )
    const clientPath = "/request-workflows/billing/invoices/" + id
    const clientDocument = () => request(base, client, clientPath + "/pdf")
    const originalPdf = await clientDocument()
    assert.equal(originalPdf.status, 200)
    const pdfBytes = Buffer.from(await originalPdf.arrayBuffer())
    const reportsBefore = await dueReports()
    const documentBefore = await readInvoiceDocument(id, client.user.id)
    await expectProjection(stamp(3), "30000.00", "Invoice due date")
    assert.deepEqual(await getSchedule(), {
      expectedCollectionDate: null,
      version: 0,
    })
    assert.equal((await patch(stamp(-1), 0)).status, 400)
    assert.equal((await patch("2026-02-30", 0)).status, 400)
    for (const actor of [denied, staff, client, undefined]) {
      const expected = actor ? 403 : 401
      assert.equal(
        (await request(base, actor, "/billing" + path)).status,
        expected,
      )
      assert.equal(
        (
          await request(base, actor, "/billing" + path, "PATCH", {
            expectedCollectionDate: stamp(3),
            version: 0,
          })
        ).status,
        expected,
      )
    }
    assert.equal(
      (await request(base, superadmin, "/billing" + path)).status,
      200,
    )
    assert.equal(
      (
        await request(base, superadmin, "/billing" + path, "PATCH", {
          expectedCollectionDate: stamp(3),
          version: 0,
        })
      ).status,
      403,
    )
    assert.equal((await patch(stamp(13), 0)).status, 200)
    await expectProjection(stamp(13), "30000.00", "Manually scheduled")
    assert.equal((await report(stamp(0), stamp(12))).rows.length, 0)
    assert.equal((await report(stamp(13), stamp(13))).rows.length, 1)
    assert.deepEqual(await readInvoice(), beforeMigration)
    assert.deepEqual(await dueReports(), reportsBefore)
    assert.deepEqual(
      await readInvoiceDocument(id, client.user.id),
      documentBefore,
    )
    const currentPdf = await clientDocument()
    assert.equal(currentPdf.status, 200)
    assert.deepEqual(Buffer.from(await currentPdf.arrayBuffer()), pdfBytes)
    const publicInvoice = await json(await request(base, client, clientPath))
    assert.doesNotMatch(
      JSON.stringify(publicInvoice),
      /expectedCollectionDate|collectionSchedule/,
    )
    const csv = await send(
      "/reports/cash-planning/export?from=" + stamp(13) + "&to=" + stamp(13),
    )
    assert.equal(csv.status, 200)
    const text = await csv.text()
    assert.match(text, /Manually scheduled/)
    assert.match(text, /30000\.00/)
    const responses = await Promise.all([
      patch(stamp(14), 1),
      patch(stamp(15), 1),
    ])
    assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409])
    const winner = await getSchedule()
    assert.equal(winner.version, 2)
    assert.equal((await patch(winner.expectedCollectionDate, 2)).status, 200)
    assert.equal((await patch(null, 2)).status, 200)
    await expectProjection(stamp(3), "30000.00", "Invoice due date")
    assert.equal((await patch(stamp(13), 2)).status, 409)
    assert.equal((await patch(stamp(13), 3)).status, 200)
    await pay("10000.00")
    await expectProjection(stamp(13), "20000.00", "Manually scheduled")
    await pay("20000.00")
    assert.equal((await report()).rows.length, 0)
    assert.equal((await patch(null, 4)).status, 409)
    assert.deepEqual(await getSchedule(), {
      expectedCollectionDate: stamp(13),
      version: 4,
    })

    const audit = await prisma.serviceOperationLog.findMany({
      where: { subjectId: id, event: "INVOICE_COLLECTION_SCHEDULE_CHANGED" },
      orderBy: { createdAt: "asc" },
    })
    assert.equal(audit.length, 4)
    assert.ok(audit.every((row) => row.actorId === admin.user.id))
    assert.match(
      JSON.stringify(audit[2]),
      new RegExp(winner.expectedCollectionDate!),
    )
    assert.equal(await prisma.invoiceCollectionSchedule.count(), 1)
    await assert.rejects(
      db.query(
        'INSERT INTO "InvoiceCollectionSchedule" ("invoiceId","version","updatedById","updatedAt") VALUES ($1,1,$2,now())',
        [id, admin.user.id],
      ),
      { code: "23505" },
    )

    const overdue = await prisma.invoice.create({
      data: {
        invoiceNumber: "QA-OVERDUE",
        requestId: work.id,
        clientId: client.user.id,
        description: "Overdue fixture",
        total: "5.00",
        issueDate: dayAt(-10),
        dueDate: dayAt(-1),
        createdById: admin.user.id,
        status: "ISSUED",
      },
    })
    const overduePath = "/invoices/" + overdue.id + "/collection-schedule"
    const agingBefore = await json(await send("/reports/receivables/dashboard"))
    await prisma.invoiceCollectionSchedule.create({
      data: {
        invoiceId: overdue.id,
        expectedCollectionDate: dayAt(-2),
        updatedById: admin.user.id,
      },
    })
    assert.equal((await report()).rows[0].cells[0], stamp(-2))
    assert.equal((await report()).rows[0].status, "Overdue")
    assert.equal(
      (
        await send(overduePath, "PATCH", {
          expectedCollectionDate: stamp(0),
          version: 1,
        })
      ).status,
      200,
    )
    assert.equal((await report()).rows[0].status, "Due today")
    assert.deepEqual(
      await json(await send("/reports/receivables/dashboard")),
      agingBefore,
    )
    assert.equal(
      (
        await send(overduePath, "PATCH", {
          expectedCollectionDate: null,
          version: 2,
        })
      ).status,
      200,
    )
    assert.equal((await report()).rows[0].status, "Overdue")
    await json(
      await send("/invoices/" + overdue.id + "/cancel", "POST", {
        version: overdue.version,
      }),
      200,
    )
    assert.equal((await report()).rows.length, 0)
    assert.equal(
      (
        await send(overduePath, "PATCH", {
          expectedCollectionDate: stamp(0),
          version: 3,
        })
      ).status,
      409,
    )

    const workflow = await prisma.requestWorkflow.create({
      data: { requestId: work.id },
    })
    const deposit = await prisma.workflowPayment.create({
      data: {
        requestId: workflow.requestId,
        currency: "PHP",
        status: "SUBMITTED",
        amount: "10.00",
      },
    })
    const unsettled = await prisma.invoice.create({
      data: {
        invoiceNumber: "QA-UNVERIFIED",
        requestId: work.id,
        clientId: client.user.id,
        description: "Unverified payment fixture",
        total: "10.00",
        workflowPaymentId: deposit.id,
        issueDate: dayAt(-10),
        dueDate: new Date(dayAt(3).getTime() + 3600000),
        createdById: admin.user.id,
        status: "ISSUED",
      },
    })
    assert.equal((await report(stamp(3), stamp(3))).rows[0].cells[5], "10.00")
    await prisma.workflowPayment.update({
      where: { id: deposit.id },
      data: { status: "VERIFIED", isTest: true },
    })
    assert.equal((await report()).rows[0].cells[5], "10.00")
    await prisma.workflowPayment.update({
      where: { id: deposit.id },
      data: { status: "VERIFIED", isTest: false, verifiedById: admin.user.id },
    })
    assert.equal((await report()).rows.length, 0)
    assert.equal(
      (
        await send(
          "/invoices/" + unsettled.id + "/collection-schedule",
          "PATCH",
          {
            expectedCollectionDate: stamp(3),
            version: 0,
          },
        )
      ).status,
      409,
    )

    const boundaryInvoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "QA-MANILA",
        requestId: work.id,
        clientId: client.user.id,
        description: "Manila midnight fixture",
        total: "5.00",
        issueDate: dayAt(-10),
        dueDate: dayAt(20),
        createdById: admin.user.id,
        status: "ISSUED",
      },
    })
    const boundaryPath = "/invoices/" + boundaryInvoice.id
    assert.equal(
      (
        await send(boundaryPath + "/collection-schedule", "PATCH", {
          expectedCollectionDate: stamp(1),
          version: 0,
        })
      ).status,
      200,
    )

    t.mock.timers.enable({
      apis: ["Date"],
      now: dayAt(2).getTime() - 8 * 3600000 - 1,
    })
    try {
      const observe = () =>
        billingCashPlanning({
          from: "",
          to: "",
          search: "",
          type: "",
          direction: "",
          status: "",
          sortBy: "",
          sortOrder: "",
        })
      const justBeforeMidnight = await observe()
      assert.equal(justBeforeMidnight.reporting.asOf, stamp(1))
      assert.equal(justBeforeMidnight.rows[0].status, "Due today")
      t.mock.timers.tick(1)
      const justAfterMidnight = await observe()
      assert.equal(justAfterMidnight.reporting.asOf, stamp(2))
      assert.equal(justAfterMidnight.rows[0].status, "Overdue")
      assert.equal(justAfterMidnight.rows[0].included, false)
    } finally {
      t.mock.timers.reset()
    }

    const [scheduleRace, settlementRace] = await Promise.all([
      send(boundaryPath + "/collection-schedule", "PATCH", {
        expectedCollectionDate: stamp(4),
        version: 1,
      }),
      send(boundaryPath + "/payments", "POST", {
        amount: "5.00",
        paidAt: stamp(0),
        idempotencyKey: randomUUID(),
      }),
    ])
    assert.equal(settlementRace.status, 201)
    assert.ok([200, 409].includes(scheduleRace.status))
    assert.equal((await report()).rows.length, 0)
    assert.equal(
      await prisma.invoiceCollectionSchedule.count({
        where: { invoiceId: boundaryInvoice.id },
      }),
      1,
    )
  },
)
