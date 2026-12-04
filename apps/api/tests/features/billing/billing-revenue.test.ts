import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { billingDashboard } from "../../../src/features/billing/billing-dashboard.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test("Revenue aggregation keeps identity separate from the display label", async (t) => {
  const previousUrl = process.env.DATABASE_URL
  process.env.DATABASE_URL = "postgresql://postgres@127.0.0.1:1/revenue_unit"
  t.after(async () => {
    await disconnectPrisma()
    if (previousUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousUrl
  })
  const invoice = (
    id: string,
    clientId: string,
    fullName: string,
    total: string,
  ) => ({
    id,
    clientId,
    client: { fullName, email: `${clientId}@example.test` },
    total,
    currency: "PHP",
    status: "ISSUED",
    invoiceNumber: id,
    request: { title: "Revenue unit" },
    issueDate: "2026-11-01T00:00:00",
    dueDate: "2099-01-01T00:00:00",
    manualAmount: "0",
    workflowPayment: null,
  })
  const invoices = [
    invoice("first", "a", "Same Name", "0.10"),
    invoice("second", "a", " SAME NAME ", "0.20"),
    invoice("third", "b", "Same Name", "0.30"),
    invoice("fourth", "b", "same name", "0.40"),
    invoice("fifth", "c", "Different Name", "0.50"),
  ]
  // Supply the statement result without opening a database connection.
  const prisma = getPrisma()!
  const query = t.mock.fn(async () => [
    { invoices, manual: [], workflow: [], refunds: [] },
  ])
  prisma.$queryRaw = query as typeof prisma.$queryRaw
  const report = await billingDashboard("revenue", "", "", {})
  assert.equal(query.mock.callCount(), 1)
  assert.deepEqual(report.breakdown, [
    { label: "Same Name", clientId: "b", value: "0.70" },
    { label: "Different Name", clientId: "c", value: "0.50" },
    { label: "Same Name", clientId: "a", value: "0.30" },
  ])
  assert.equal(report.metrics[0].value, "1.50")
})

test(
  "Revenue API keeps same-name clients separate across filtering, paging and CSV",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "revenue-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const [a, b, c] = await Promise.all(
      ["Same Name", "Same Name", "Different Name"].map((fullName, index) =>
        prisma.user.create({
          data: {
            email: `revenue-client-${index}@example.test`,
            fullName,
            passwordHash: "test-only",
          },
        }),
      ),
    )
    const service = await prisma.service.create({
      data: { name: "Revenue grouping", description: "Synthetic test" },
    })
    const batches = [
      { client: a, prefix: "REV-A", count: 6, total: "10.11" },
      { client: b, prefix: "REV-B", count: 6, total: "20.22" },
      { client: c, prefix: "REV-C", count: 1, total: "30.33" },
    ]
    for (const { client, prefix, count, total } of batches) {
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: prefix,
        },
      })
      await prisma.invoice.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          clientId: client.id,
          requestId: request.id,
          createdById: admin.id,
          invoiceNumber: `${prefix}-${index + 1}`,
          status: "ISSUED" as const,
          description: prefix,
          issueDate: new Date("2026-11-01"),
          dueDate: new Date("2099-01-01"),
          total,
        })),
      })
    }
    const invoice = await prisma.invoice.findUniqueOrThrow({
      where: { invoiceNumber: "REV-A-1" },
    })
    const [clientAssociation] = await prisma.$queryRaw<
      { required: boolean; enforced: boolean }[]
    >`
      SELECT attnotnull AS required, EXISTS (
        SELECT FROM pg_constraint
        WHERE conrelid = 'public."Invoice"'::regclass
          AND confrelid = 'public."User"'::regclass
          AND contype = 'f' AND convalidated
          AND conkey = ARRAY[attribute.attnum]
      ) AS enforced
      FROM pg_attribute attribute
      WHERE attrelid = 'public."Invoice"'::regclass AND attname = 'clientId'
    `
    assert.deepEqual(clientAssociation, { required: true, enforced: true })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        createdById: admin.id,
        amount: "2.34",
        paidAt: new Date("2026-12-01"),
        idempotencyKey: randomUUID(),
      },
    })
    const { token } = await issueSession(admin)
    const request = (path: string, authToken = token) =>
      fetch(`${base}/billing/${path}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
    const get = async <T>(path: string): Promise<T> => {
      const response = await request(path)
      assert.equal(response.status, 200)
      return response.json() as Promise<T>
    }
    const query = "from=2026-11-01&to=2026-11-01"
    const dashboard = "reports/revenue/dashboard?"
    const readDashboard = (params: string) =>
      get<Awaited<ReturnType<typeof billingDashboard>>>(dashboard + params)
    const report = await readDashboard(query)
    assert.equal(report.metrics[0].value, "212.31")
    assert.equal(report.metrics[1].value, "0.00")
    assert.deepEqual(report.breakdown, [
      { label: "Same Name", clientId: b.id, value: "121.32" },
      { label: "Same Name", clientId: a.id, value: "60.66" },
      { label: "Different Name", clientId: c.id, value: "30.33" },
    ])
    const search = query + "&search=Same%20Name&sortBy=client&sortOrder=asc"
    const first = await readDashboard(search)
    const second = await readDashboard(search + "&page=2")
    assert.equal(first.total, 12)
    assert.equal(first.rows.length, 10)
    assert.equal(second.rows.length, 2)
    assert.equal(
      new Set([...first.rows, ...second.rows].map((row) => row.id)).size,
      12,
    )
    assert.deepEqual(second.breakdown, report.breakdown)
    assert.equal((await readDashboard(search + "&clientId=" + a.id)).total, 6)
    const sorted = await readDashboard(query + "&sortBy=billed&sortOrder=desc")
    assert.deepEqual(
      sorted.rows.slice(0, 2).map((row) => row.cells[4]),
      ["30.33", "20.22"],
    )
    const csv = await request("reports/revenue/export?" + search + "&page=2")
    assert.equal(csv.status, 200)
    const content = await csv.text()
    assert.match(content, /"REV-A-1","Same Name"/)
    assert.match(content, /"REV-B-1","Same Name"/)
    assert.doesNotMatch(content, /REV-C-/)
    assert.equal(content.trim().split(/\r?\n/).length, 13)
    assert.equal(
      (await get<{ total: string }>("reports/revenue?" + query)).total,
      "212.31",
    )
    const december = "from=2026-12-01&to=2026-12-01"
    const later = await readDashboard(december)
    assert.equal(later.metrics[0].value, "0.00")
    assert.equal(later.metrics[1].value, "2.34")
    assert.equal(
      (await get<{ total: string }>("reports/collections?" + december)).total,
      "2.34",
    )
    const overview = (
      await get<{
        totals: { invoiced: string; collected: string; outstanding: string }
      }>("overview")
    ).totals
    assert.equal(overview.invoiced, "212.31")
    assert.equal(overview.collected, "2.34")
    assert.equal(overview.outstanding, "209.97")
    const clientToken = (await issueSession(a)).token
    assert.equal((await request(dashboard + query, clientToken)).status, 403)
    assert.equal(
      (await request("reports/revenue/export?" + query, clientToken)).status,
      403,
    )
    const traversal = query + "&sortBy=invoiceNumber&sortOrder=asc"
    const initial = await readDashboard(traversal)
    assert.match(initial.revision ?? "", /^[a-f0-9]{64}$/)
    const follow = traversal + "&revision=" + initial.revision
    const next = await readDashboard(follow + "&page=2")
    assert.equal(next.revision, initial.revision)
    assert.equal(
      new Set([...initial.rows, ...next.rows].map((row) => row.id)).size,
      13,
    )
    assert.equal(
      (await request(dashboard + follow + "&clientId=" + a.id)).status,
      409,
    )
    assert.equal(
      (await request(dashboard + traversal + "&revision=bad")).status,
      400,
    )
    await prisma.invoice.create({
      data: {
        clientId: a.id,
        requestId: invoice.requestId,
        createdById: admin.id,
        invoiceNumber: "REV-A-0",
        description: "Invoice entering before the first page boundary",
        status: "ISSUED",
        issueDate: new Date("2026-11-01"),
        dueDate: new Date("2099-01-01"),
        total: "10.10",
      },
    })
    assert.equal((await request(dashboard + follow + "&page=2")).status, 409)
    assert.equal(
      (await request("reports/revenue/export?" + follow)).status,
      409,
    )
    const refreshed = await readDashboard(traversal)
    assert.equal(refreshed.total, 14)
    assert.notEqual(refreshed.revision, initial.revision)
    assert.equal(refreshed.rows[0].cells[0], "REV-A-0")
  },
)
