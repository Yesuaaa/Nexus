import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { seedBilling, proofBytes } from "../../support/pg016-billing-fixture.js"
import {
  account,
  request,
  seedRun,
  seedSlip,
} from "../../support/pg036-payroll-documents.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"
import { postgresOnly } from "../../support/postgres-only.js"

const target = process.env.BILLING_FILE_MATRIX_TEST_URL

test(
  "Protected financial downloads enforce the resource and role matrix",
  {
    skip: postgresOnly(
      "BILLING_FILE_MATRIX_TEST_URL",
      "an empty PostgreSQL 16 database at postgresql://postgres:<password>@127.0.0.1:<port>/billing_file_qa_<hex> (the test applies the migrations)",
    ),
    timeout: 120_000,
  },
  async (t) => {
    const url = new URL(target!)
    assert.equal(url.hostname, "127.0.0.1")
    assert.equal(url.username, "postgres")
    assert.match(url.pathname, /^\/billing_file_qa_[a-f0-9]+$/)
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
    const f = await seedBilling(prisma)
    const [admin, restricted, superadmin, staff, otherStaff] =
      await Promise.all([
        account(prisma, "file-matrix-admin"),
        account(prisma, "file-matrix-restricted"),
        account(prisma, "file-matrix-superadmin", "SUPERADMIN"),
        account(prisma, "file-matrix-staff", "STAFF"),
        account(prisma, "file-matrix-other-staff", "STAFF"),
      ])
    await prisma.user.update({
      where: { id: admin.user.id },
      data: {
        adminPageAccess: [
          "billing-invoices:read",
          "billing-overview:read",
          "billing-expenses:read",
          "billing-vendor-bills:read",
          "billing-reports:read",
          "payroll-payslips:read",
          "payroll-reports:create",
        ],
      },
    })
    await prisma.user.update({
      where: { id: restricted.user.id },
      data: { adminPageAccess: [] },
    })
    const date = new Date("2026-12-01T00:00:00Z")
    const invoice = async (
      scenario: typeof f.own,
      clientId: string,
      invoiceNumber: string,
      status: "ISSUED" | "DRAFT",
    ) =>
      prisma.invoice.create({
        data: {
          invoiceNumber,
          status,
          description: "Synthetic file matrix",
          requestId: scenario.request.id,
          clientId,
          total: "10.00",
          issueDate: date,
          dueDate: date,
          createdById: admin.user.id,
        },
      })
    const issued = await invoice(f.own, f.a.user.id, "QA-PDF-1", "ISSUED")
    const otherIssued = await invoice(
      f.foreign,
      f.b.user.id,
      "QA-PDF-2",
      "ISSUED",
    )
    const draft = await invoice(f.own, f.a.user.id, "QA-PDF-3", "DRAFT")
    const evidence = Buffer.from("%PDF-1.4\nSynthetic attachment\n%%EOF\n")
    const file = {
      name: "synthetic.pdf",
      mimeType: "application/pdf",
      data: evidence,
    }
    const expense = await prisma.expense.create({
      data: {
        description: "Synthetic receipt",
        category: "QA",
        amount: "3.00",
        expenseDate: date,
        createdById: admin.user.id,
        receipt: { create: file },
      },
    })
    const vendor = await prisma.billingVendor.create({
      data: {
        name: "Synthetic vendor",
        normalizedKey: "synthetic vendor",
        createdById: admin.user.id,
      },
    })
    const bill = (key: string) =>
      prisma.vendorBill.create({
        data: {
          reference: "QA-" + key,
          vendorId: vendor.id,
          vendorName: vendor.name,
          invoiceReference: key,
          invoiceKey: key.toLowerCase(),
          description: "Synthetic bill",
          category: "QA",
          amount: "10.00",
          billDate: date,
          createdById: admin.user.id,
          document: { create: file },
        },
      })
    const firstBill = await bill("BILL1")
    const secondBill = await bill("BILL2")
    const payment = await prisma.vendorBillPayment.create({
      data: {
        billId: firstBill.id,
        expenseId: expense.id,
        amount: "3.00",
        paidOn: date,
        method: "Synthetic",
        reference: "QA-PAYMENT",
        actorId: admin.user.id,
        key: randomUUID(),
        payloadHash: "a".repeat(64),
      },
    })

    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "file-matrix",
      [
        { snapshot: "First synthetic employee", amount: "10.00" },
        { snapshot: "Second synthetic employee", amount: "10.00" },
        { snapshot: "Unpublished synthetic employee", amount: "10.00" },
      ],
    )
    await prisma.employee.update({
      where: { id: run.items[0]!.employeeId },
      data: { userId: staff.user.id },
    })
    await prisma.employee.update({
      where: { id: run.items[1]!.employeeId },
      data: { userId: otherStaff.user.id },
    })
    await prisma.employee.update({
      where: { id: run.items[2]!.employeeId },
      data: { userId: restricted.user.id },
    })
    const slip = await seedSlip(
      prisma,
      run.items[0]!.id,
      admin.user.id,
      "file-matrix-first",
      true,
    )
    const otherSlip = await seedSlip(
      prisma,
      run.items[1]!.id,
      admin.user.id,
      "file-matrix-second",
      true,
    )
    const unpublished = await seedSlip(
      prisma,
      run.items[2]!.id,
      admin.user.id,
      "file-matrix-unpublished",
    )

    type Actor = { token: string }
    let checkedResponses = 0
    async function denied(
      path: string,
      actor: Actor | undefined,
      status: number,
    ) {
      checkedResponses++
      const result = await request(base, actor, path)
      assert.equal(result.status, status, path)
      const body = (await result.json()) as Record<string, unknown>
      assert.ok(body && typeof body.error === "string")
      assert.equal("data" in body || "storagePath" in body, false)
      assert.equal(result.headers.get("content-disposition"), null)
    }
    async function allowed(
      path: string,
      actor: Actor,
      disposition: "attachment" | "inline",
      bytes?: Buffer,
    ) {
      checkedResponses++
      const result = await request(base, actor, path)
      assert.equal(result.status, 200, path)
      assert.match(result.headers.get("cache-control") ?? "", /no-store/)
      assert.match(
        result.headers.get("content-disposition") ?? "",
        new RegExp("^" + disposition),
      )
      const body = Buffer.from(await result.arrayBuffer())
      if (bytes) assert.deepEqual(body, bytes)
      else assert.equal(body.subarray(0, 5).toString(), "%PDF-")
    }
    for (const path of [
      "/billing/invoices/" + issued.id + "/pdf",
      "/billing/expenses/" + expense.id + "/receipt",
      "/billing/vendor-bills/" + firstBill.id + "/document",
      "/billing/vendor-bills/" +
        firstBill.id +
        "/payments/" +
        payment.id +
        "/evidence",
    ]) {
      await allowed(path, admin, "attachment")
      await allowed(path, superadmin, "attachment")
      for (const actor of [restricted, staff, f.a])
        await denied(path, actor, 403)
      await denied(path, undefined, 401)
    }
    await denied(
      "/billing/vendor-bills/" +
        secondBill.id +
        "/payments/" +
        payment.id +
        "/evidence",
      admin,
      404,
    )
    const clientPdf = (id: string) =>
      "/request-workflows/billing/invoices/" + id + "/pdf"
    await allowed(clientPdf(issued.id), f.a, "attachment")
    await allowed(clientPdf(otherIssued.id), f.b, "attachment")
    await denied(clientPdf(otherIssued.id), f.a, 404)
    await denied(clientPdf(issued.id), f.b, 404)
    await denied(clientPdf(draft.id), f.a, 404)
    for (const actor of [admin, superadmin, staff])
      await denied(clientPdf(issued.id), actor, 403)
    await denied(clientPdf(issued.id), undefined, 401)

    const proof = (row: typeof f.own) =>
      "/request-workflows/" + row.request.id + "/files/" + row.file.id
    await allowed(proof(f.own), f.a, "attachment", proofBytes)
    await allowed(proof(f.foreign), f.b, "attachment", proofBytes)
    for (const actor of [f.b, admin, superadmin, staff])
      await denied(proof(f.own), actor, 404)
    await denied(proof(f.own), undefined, 401)
    const hidden = await f.payment(f.a.user.id, "file-matrix-hidden", {
      visible: false,
    })
    await denied(proof(hidden), f.a, 404)
    await denied(
      "/request-workflows/" + f.own.request.id + "/files/" + f.foreign.file.id,
      f.a,
      404,
    )
    await prisma.requestWorkflow.update({
      where: { requestId: f.own.request.id },
      data: { paymentVerifierId: superadmin.user.id },
    })
    await allowed(proof(f.own), superadmin, "attachment", proofBytes)
    await denied(proof(f.foreign), superadmin, 404)
    const department = await prisma.department.create({
      data: { name: "QA proof workflow", headId: staff.user.id },
    })
    await prisma.serviceRequest.update({
      where: { id: f.own.request.id },
      data: { acceptedDepartmentId: department.id },
    })
    await allowed(proof(f.own), staff, "attachment", proofBytes)
    await denied(proof(f.foreign), staff, 404)

    for (const [operation, disposition] of [
      ["preview", "inline"],
      ["download", "attachment"],
    ] as const) {
      const path = (id: string) => "/payroll/payslips/" + id + "/" + operation
      const own = (id: string) =>
        "/staff/my-payroll/payslips/" + id + "/" + operation
      await allowed(path(slip.id), admin, disposition)
      await allowed(path(slip.id), superadmin, disposition)
      for (const actor of [restricted, staff, f.a])
        await denied(path(slip.id), actor, 403)
      await denied(path(slip.id), undefined, 401)
      await allowed(own(slip.id), staff, disposition)
      await allowed(own(otherSlip.id), otherStaff, disposition)
      await denied(own(otherSlip.id), staff, 404)
      await denied(own(unpublished.id), restricted, 404)
      for (const actor of [superadmin, f.a])
        await denied(own(slip.id), actor, 403)
      await denied(own(slip.id), undefined, 401)
    }
    for (const path of [
      "/billing/overview/export",
      "/billing/reports/revenue/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/collections/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/receivables/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/expense-summary/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/payroll/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/cash-planning/export?from=2026-12-01&to=2026-12-31",
      "/billing/reports/project-financial-performance/export?from=2026-12-01&to=2026-12-31",
    ]) {
      for (const actor of [admin, superadmin]) {
        const response = await request(base, actor, path)
        assert.equal(response.status, 200)
        assert.match(response.headers.get("content-type") ?? "", /^text\/csv/)
        assert.ok((await response.text()).length > 0)
      }
      for (const actor of [restricted, staff, f.a])
        await denied(path, actor, 403)
      await denied(path, undefined, 401)
    }
    for (const [format, mime] of [
      ["csv", /text\/csv/],
      ["xlsx", /application\/vnd\.openxmlformats/],
    ] as const) {
      const path = `/payroll/reports/export?format=${format}`
      const response = await request(base, admin, path)
      assert.equal(response.status, 200, path)
      assert.match(response.headers.get("content-type") ?? "", mime)
      assert.match(
        response.headers.get("content-disposition") ?? "",
        /^attachment/,
      )
      assert.ok((await response.arrayBuffer()).byteLength > 0)
      for (const actor of [restricted, superadmin, staff, f.a])
        await denied(path, actor, 403)
      await denied(path, undefined, 401)
    }
    t.diagnostic(
      "Verified " +
        checkedResponses +
        " file response status/header/body expectations plus Finance CSV reads.",
    )
  },
)
