import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import {
  account,
  json,
  request,
  seedRun,
  seedSlip,
} from "./pg036-payroll-documents.js"
import { closeServer, listen } from "./pglite-app.js"

const target = process.env.MIGRATION_AUDIT_URL
const mode = process.env.MIGRATION_AUDIT_FIXTURE_MODE
assert.ok(target && (mode === "seed" || mode === "read"))
const url = new URL(target)
assert.equal(url.hostname, "127.0.0.1")
assert.equal(url.username, "postgres")
assert.match(url.pathname, /^\/finance_migration_qa_[a-f0-9]+_pop$/)
const identityDb = new pg.Client({ connectionString: target })
await identityDb.connect()
try {
  const {
    rows: [identity],
  } = await identityDb.query(
    "SELECT current_database() AS name, current_setting('server_version') AS version",
  )
  assert.equal(identity.name, url.pathname.slice(1))
  assert.match(identity.version, /^16\./)
} finally {
  await identityDb.end()
}

process.env.DATABASE_URL = target
process.env.JWT_SECRET = randomBytes(32).toString("base64url")
process.env.PAYROLL_LOCAL_SIMULATOR = "false"
process.env.PAYROLL_XENDIT_TEST_ENABLED = "false"
process.env.WORKFLOW_XENDIT_LIVE_ENABLED = "false"
process.env.WORKFLOW_XENDIT_TEST_ENABLED = "false"
const prisma = getPrisma()!
const { server, origin } = await listen(createApp())
const base = origin + "/api"
try {
  const admin =
    mode === "seed"
      ? await account(prisma, "phase583-admin")
      : await (
          await import("../../src/features/auth/auth.service.js")
        ).issueSession(
          await prisma.user.findUniqueOrThrow({
            where: { id: "pg036-phase583-admin" },
          }),
        )
  if (mode === "seed") {
    assert.ok("user" in admin)
    const client = await account(prisma, "phase583-client", "USER")
    const approver = await account(prisma, "phase583-approver", "SUPERADMIN")
    const service = await prisma.service.create({
      data: { name: "Migration upgrade fixture", description: "Synthetic QA" },
    })
    const booking = await prisma.serviceRequest.create({
      data: {
        clientId: client.user.id,
        serviceId: service.id,
        title: "Upgrade fixture",
      },
    })
    const project = await prisma.project.create({
      data: {
        name: "Upgrade project",
        clientId: client.user.id,
        requestId: booking.id,
      },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "PH583-001",
        description: "Fixture",
        requestId: booking.id,
        clientId: client.user.id,
        projectId: project.id,
        status: "ISSUED",
        total: "100.00",
        createdById: admin.user.id,
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-20"),
      },
    })
    await json(
      await request(
        base,
        admin,
        `/billing/invoices/${invoice.id}/payments`,
        "POST",
        {
          amount: "20.00",
          paidAt: "2026-12-01",
          reference: "PH583-RECEIPT",
          idempotencyKey: randomUUID(),
        },
      ),
      201,
    )
    await prisma.invoiceCollectionSchedule.create({
      data: {
        invoiceId: invoice.id,
        expectedCollectionDate: new Date("2026-12-21"),
        updatedById: admin.user.id,
      },
    })
    const evidence = () => ({
      uploadId: randomUUID(),
      name: "fixture.pdf",
      mimeType: "application/pdf",
      content: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"),
    })
    await json(
      await request(base, admin, "/billing/expenses", "POST", {
        description: "Fixture expense",
        category: "QA",
        amount: "10.01",
        expenseDate: "2026-12-01",
        projectId: project.id,
        receipt: evidence(),
        idempotencyKey: randomUUID(),
      }),
      201,
    )
    const vendorAdmin = await account(prisma, "phase583-vendor")
    await prisma.user.update({
      where: { id: vendorAdmin.user.id },
      data: {
        adminPageAccess: [
          "billing-vendor-bills:read",
          "billing-vendor-bills:create",
          "billing-vendor-bills:edit",
        ],
      },
    })
    const path = "/billing/vendor-bills"
    const bill = await json<{ id: string }>(
      await request(base, vendorAdmin, path, "POST", {
        vendor: "Fixture supplier",
        invoiceReference: "UPGRADE-001",
        description: "Fixture obligation",
        category: "QA",
        amount: "50.00",
        billDate: "2026-12-01",
        dueDate: "2026-12-22",
        projectId: project.id,
      }),
      201,
    )
    await json(
      await request(base, vendorAdmin, `${path}/${bill.id}/confirm`, "POST", {
        version: 0,
      }),
    )
    const paid = await json<{ paymentId: string; bill: { version: number } }>(
      await request(base, vendorAdmin, `${path}/${bill.id}/payments`, "POST", {
        amount: "5.00",
        reference: "UPGRADE-VENDOR-PAYMENT",
        method: "Bank transfer",
        paidOn: "2026-12-01",
        evidence: evidence(),
        verified: true,
        idempotencyKey: randomUUID(),
      }),
      201,
    )
    await json(
      await request(
        base,
        vendorAdmin,
        `${path}/${bill.id}/payments/${paid.paymentId}/reverse`,
        "POST",
        {
          version: paid.bill.version,
          reason: "Synthetic preservation fixture",
        },
      ),
    )
    const payroll = await seedRun(
      prisma,
      admin.user.id,
      approver.user.id,
      "phase583-approved",
      [{ snapshot: "Fixture worker", amount: "30.00" }],
      "draft",
      true,
      2026,
    )
    await prisma.payrollRunCalculation.update({
      where: { id: payroll.calculation.id },
      data: { netTotal: "30.00" },
    })
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: payroll.calculation.id,
        actorId: approver.user.id,
        action: "PAYROLL_APPROVED",
      },
    })
    await prisma.payrollRun.update({
      where: { id: payroll.run.id },
      data: { status: "APPROVED" },
    })
    await seedSlip(
      prisma,
      payroll.items[0]!.id,
      approver.user.id,
      "phase583-slip",
      true,
    )
    await prisma.payrollPaymentSchedule.create({
      data: {
        calculationId: payroll.calculation.id,
        expectedPaymentDate: new Date("2026-12-23"),
        updatedById: admin.user.id,
      },
    })
  }
  const overview = await json<{ totals: Record<string, string> }>(
    await request(base, admin, "/billing/overview"),
  )
  const planning = await json<{ metrics: { value: string }[] }>(
    await request(
      base,
      admin,
      "/billing/reports/cash-planning/dashboard?from=2026-12-07&to=2026-12-31",
    ),
  )
  assert.deepEqual(
    ["invoiced", "collected", "outstanding", "expenses", "netCollections"].map(
      (key) => overview.totals[key],
    ),
    ["100.00", "20.00", "80.00", "10.01", "9.99"],
  )
  assert.deepEqual(
    planning.metrics.map(({ value }) => value),
    ["80.00", "80.00", "0.00"],
  )
  console.log(
    "PHASE583_UPGRADE " +
      JSON.stringify({
        mode,
        overview: overview.totals,
        planning: planning.metrics,
      }),
  )
} finally {
  await closeServer(server)
  await disconnectPrisma()
}
