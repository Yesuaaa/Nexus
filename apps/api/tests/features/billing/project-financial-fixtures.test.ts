import { randomUUID } from "node:crypto"
import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { invoiceSummary } from "../../../src/features/billing/billing-summary.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { auditProjectFinancialFixture } from "../../support/project-financial-independent-qa.js"
import { startPgliteApp } from "../../support/pglite-app.js"

const prefix = "qa-pf552-"
const projects = [
  { key: "harbor", client: "Harbor & Co.", name: "Brand Launch" },
  { key: "cedar", client: "Cedar Home", name: "Brand Launch" },
  { key: "solstice", client: "Solstice Events", name: "Venue Campaign" },
  { key: "atlas", client: "Atlas Commerce", name: "Commerce Refresh" },
] as const
type ProjectKey = (typeof projects)[number]["key"]

const invoices = [
  {
    key: "harbor-nov",
    project: "harbor",
    date: "2026-11-01",
    amount: "120000.00",
    paid: "45000.00",
  },
  {
    key: "harbor-dec",
    project: "harbor",
    date: "2026-12-01",
    amount: "60000.00",
    paid: "60000.00",
  },
  {
    key: "cedar-nov",
    project: "cedar",
    date: "2026-11-12",
    amount: "90000.00",
  },
  {
    key: "solstice-draft",
    project: "solstice",
    date: "2026-11-30",
    amount: "10000.00",
    status: "DRAFT",
  },
  {
    key: "atlas-dec",
    project: "atlas",
    date: "2026-12-31",
    amount: "40000.00",
  },
  {
    key: "atlas-void",
    project: "atlas",
    date: "2026-12-09",
    amount: "20000.00",
    status: "CANCELLED",
  },
  {
    key: "retainer-nov",
    project: null,
    date: "2026-11-30",
    amount: "25000.00",
  },
  {
    key: "retainer-dec",
    project: null,
    date: "2026-12-12",
    amount: "12000.00",
  },
] satisfies {
  key: string
  project: ProjectKey | null
  date: string
  amount: string
  paid?: string
  status?: "DRAFT" | "CANCELLED"
}[]

const expenses = [
  {
    ref: "harbor-production",
    project: "harbor",
    date: "2026-11-05",
    amount: "35000.00",
    category: "Production",
    classification: "direct",
  },
  {
    ref: "harbor-research",
    project: "harbor",
    date: "2026-11-30",
    amount: "5000.00",
    category: "Research",
    classification: "direct",
  },
  {
    ref: "harbor-campaign",
    project: "harbor",
    date: "2026-12-01",
    amount: "15000.00",
    category: "Production",
    classification: "direct",
  },
  {
    ref: "solstice-preproduction",
    project: "solstice",
    date: "2026-11-01",
    amount: "18000.00",
    category: "Production",
    classification: "direct",
  },
  {
    ref: "atlas-vendor",
    project: "atlas",
    date: "2026-12-31",
    amount: "55000.00",
    category: "Production",
    classification: "direct",
  },
  {
    ref: "cedar-vendor-review",
    project: "cedar",
    date: "2026-11-18",
    amount: "2000.00",
    category: "Production",
    classification: "ambiguous",
  },
  {
    ref: "shared-photo-library",
    project: null,
    date: "2026-12-10",
    amount: "3000.00",
    category: "Production",
    classification: "shared",
  },
  {
    ref: "office",
    project: null,
    date: "2026-11-30",
    amount: "9000.00",
    category: "Office",
    classification: "operational",
  },
  {
    ref: "hosting",
    project: null,
    date: "2026-12-31",
    amount: "6000.00",
    category: "Hosting",
    classification: "operational",
  },
] satisfies {
  ref: string
  project: ProjectKey | null
  date: string
  amount: string
  category: string
  classification: "direct" | "ambiguous" | "shared" | "operational"
}[]

const cents = (rows: { total?: Prisma.Decimal; amount?: Prisma.Decimal }[]) =>
  rows
    .reduce(
      (total, row) => total.plus(row.total ?? row.amount ?? 0),
      new Prisma.Decimal(0),
    )
    .toFixed(2)

test(
  "isolated Project Financial fixtures replay and reconcile by project and period",
  { timeout: 120_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-12-31T08:00:00Z"),
    })
    const { prisma, db, base } = await startPgliteApp(t)
    const target = new URL(process.env.DATABASE_URL!)
    const api = new URL(base)
    assert.equal(target.hostname, "127.0.0.1")
    assert.equal(target.pathname, "/postgres")
    assert.ok(target.port && target.port !== "5432" && target.port !== "5433")
    assert.equal(target.searchParams.get("sslmode"), "disable")
    assert.equal(process.env.DIRECT_URL, undefined)
    assert.equal(api.hostname, "127.0.0.1")
    assert.ok(api.port && api.port !== target.port)
    const identity = await db.query<{ database: string }>(
      "SELECT current_database() AS database",
    )
    assert.equal(identity.rows[0]?.database, "postgres")
    assert.equal(await prisma.invoice.count(), 0)
    assert.equal(await prisma.expense.count(), 0)
    assert.equal(await prisma.invoicePayment.count(), 0)
    t.diagnostic(
      "Database isolated by a new in-memory PGlite instance, a harness-owned ephemeral loopback socket, and an empty financial baseline",
    )

    const admin = await prisma.user.create({
      data: {
        id: prefix + "admin",
        email: "finance-fixture@example.test",
        passwordHash: "fixture",
        role: "ADMIN",
      },
    })
    const { token } = await issueSession(admin)
    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    }
    const post = async <T>(
      path: string,
      body: object,
      status = 201,
    ): Promise<T> => {
      const response = await fetch(base + path, {
        method: "POST",
        headers,
        body: JSON.stringify(
          path === "/billing/expenses"
            ? { idempotencyKey: randomUUID(), ...body }
            : body,
        ),
      })
      const contents = await response.text()
      assert.equal(response.status, status, `${path}: ${contents}`)
      return JSON.parse(contents) as T
    }
    const get = async <T>(path: string): Promise<T> => {
      const response = await fetch(base + path, { headers })
      assert.equal(response.status, 200)
      return (await response.json()) as T
    }
    const service = await prisma.service.create({
      data: {
        id: prefix + "service",
        name: "EXP fixture design services",
        description: "Synthetic QA fixture",
      },
    })
    const subject = async (
      key: string,
      client: string,
      projectName?: string,
    ) => {
      const clientId = prefix + key + "-client"
      await prisma.user.upsert({
        where: { id: clientId },
        update: {},
        create: {
          id: clientId,
          fullName: client,
          email: `${key}@pf552.example.test`,
          passwordHash: "fixture",
          role: "USER",
        },
      })
      const requestId = prefix + key + "-request"
      await prisma.serviceRequest.upsert({
        where: { id: requestId },
        update: {},
        create: {
          id: requestId,
          clientId,
          serviceId: service.id,
          title: projectName ?? client,
          referenceNumber: `PF552-${key.toUpperCase()}`,
        },
      })
      const projectId = projectName ? prefix + key : null
      if (projectId)
        await prisma.project.upsert({
          where: { id: projectId },
          update: {},
          create: { id: projectId, name: projectName!, clientId, requestId },
        })
      return { clientId, requestId, projectId }
    }

    type InvoiceResponse = { invoice: { id: string; version: number } }
    const addInvoice = (
      requestId: string,
      projectId: string | null,
      description: string,
      issueDate: string,
      amount: string,
      status = 201,
    ) =>
      post<InvoiceResponse>(
        "/billing/invoices",
        {
          requestId,
          projectId,
          description,
          issueDate,
          dueDate: "2027-01-31",
          items: [{ description, quantity: 1, unitPrice: amount }],
        },
        status,
      )
    const issue = (invoice: InvoiceResponse["invoice"]) =>
      post<InvoiceResponse>(
        `/billing/invoices/${invoice.id}/issue`,
        { version: invoice.version },
        200,
      )

    // The January controls represent pre-existing, unrelated records in the QA database.
    const control = await subject("control", "QA control")
    const { invoice: controlInvoice } = await addInvoice(
      control.requestId,
      null,
      "QA January control",
      "2026-01-01",
      "11.23",
    )
    await issue(controlInvoice)
    await post(`/billing/invoices/${controlInvoice.id}/payments`, {
      amount: "2.34",
      paidAt: "2026-01-02",
      idempotencyKey: "05520000-0000-4000-8000-000000000009",
    })
    await post("/billing/expenses", {
      description: "QA January control",
      category: "Office",
      amount: "3.45",
      expenseDate: "2026-01-02",
      reference: "QA-CONTROL",
    })
    const snapshot = async (controlsOnly = false) => ({
      invoices: await prisma.invoice.findMany({
        where: controlsOnly ? { id: controlInvoice.id } : {},
        orderBy: { id: "asc" },
        include: { payments: { orderBy: { id: "asc" } } },
      }),
      expenses: await prisma.expense.findMany({
        where: controlsOnly ? { reference: "QA-CONTROL" } : {},
        orderBy: { id: "asc" },
        include: { receipt: true },
      }),
    })
    const before = await snapshot()
    const controls = await snapshot(true)
    const baseline = {
      invoices: before.invoices.length,
      issued: cents(
        before.invoices.filter(({ status }) => status === "ISSUED"),
      ),
      payments: before.invoices.flatMap(({ payments }) => payments).length,
      collected: cents(before.invoices.flatMap(({ payments }) => payments)),
      expenses: before.expenses.length,
      expenseTotal: cents(before.expenses),
    }

    async function seed() {
      const owners = new Map<ProjectKey, Awaited<ReturnType<typeof subject>>>()
      for (const { key, client, name } of projects)
        owners.set(key, await subject(key, client, name))
      const retainer = await subject("retainer", "Northwind Retainer")
      for (const [index, row] of invoices.entries()) {
        const owner = row.project ? owners.get(row.project)! : retainer
        const description = prefix + row.key
        const matches = await prisma.invoice.findMany({
          where: { requestId: owner.requestId, description },
        })
        assert.ok(
          matches.length <= 1,
          `Duplicate invoice fixture ${description}`,
        )
        const current =
          matches[0] ??
          (
            await addInvoice(
              owner.requestId,
              owner.projectId,
              description,
              row.date,
              row.amount,
            )
          ).invoice
        if (
          row.status !== "DRAFT" &&
          (!("status" in current) || current.status === "DRAFT")
        )
          await issue(current)
        if (
          row.status === "CANCELLED" &&
          (!("status" in current) || current.status !== "CANCELLED")
        )
          await post(
            `/billing/invoices/${current.id}/cancel`,
            {
              version: (
                await prisma.invoice.findUniqueOrThrow({
                  where: { id: current.id },
                })
              ).version,
            },
            200,
          )
        if (row.paid)
          await post(
            `/billing/invoices/${current.id}/payments`,
            {
              amount: row.paid,
              paidAt: row.date,
              idempotencyKey: `05520000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
            },
            matches.length ? 200 : 201,
          )
      }
      for (const row of expenses) {
        const reference = prefix + row.ref
        const matches = await prisma.expense.count({ where: { reference } })
        assert.ok(matches <= 1, `Duplicate expense fixture ${reference}`)
        if (matches) continue
        await post("/billing/expenses", {
          projectId: row.project ? prefix + row.project : null,
          description: row.ref.replaceAll("-", " "),
          reference,
          category: row.category,
          amount: row.amount,
          expenseDate: row.date,
          vendor: "Synthetic EXP supplier",
          ...(row.ref === "harbor-production"
            ? {
                receipt: {
                  uploadId: "05520000-0000-4000-8000-000000000020",
                  name: "production-qa.pdf",
                  mimeType: "application/pdf",
                  content: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"),
                },
              }
            : {}),
        })
      }
    }

    await seed()
    const after = await snapshot()
    await seed()
    assert.deepEqual(await snapshot(), after)
    assert.deepEqual(await snapshot(true), controls)
    const harbor = prefix + "harbor"
    await addInvoice(
      prefix + "cedar-request",
      harbor,
      "invalid association",
      "2026-11-01",
      "1.00",
      400,
    )
    await post(
      "/billing/expenses",
      {
        projectId: "missing-project",
        description: "invalid association",
        category: "Production",
        amount: "1.00",
        expenseDate: "2026-11-01",
      },
      400,
    )
    assert.deepEqual(await snapshot(), after)

    const fixtureInvoices = after.invoices.filter(({ description }) =>
      description.startsWith(prefix),
    )
    const fixtureExpenses = after.expenses.filter(({ reference }) =>
      reference?.startsWith(prefix),
    )
    const eligible = fixtureInvoices.filter(({ status }) => status === "ISSUED")
    const settlements = fixtureInvoices.flatMap(({ payments }) => payments)
    assert.deepEqual(
      fixtureInvoices.reduce<Record<string, number>>(
        (counts, { status }) => ({
          ...counts,
          [status]: (counts[status] ?? 0) + 1,
        }),
        {},
      ),
      { DRAFT: 1, ISSUED: 6, CANCELLED: 1 },
    )
    assert.deepEqual(
      [fixtureInvoices.length, fixtureExpenses.length, settlements.length],
      [8, 9, 2],
    )
    assert.equal(
      new Set(fixtureInvoices.map(({ invoiceNumber }) => invoiceNumber)).size,
      8,
    )
    assert.equal(
      fixtureExpenses.find(
        ({ reference }) => reference === prefix + "harbor-production",
      )?.receipt?.name,
      "production-qa.pdf",
    )

    const byRef = new Map(expenses.map((row) => [prefix + row.ref, row]))
    const documentedDirect = fixtureExpenses.filter(
      ({ reference }) =>
        byRef.get(reference ?? "")?.classification === "direct",
    )
    const revenue = eligible.filter(({ projectId }) => projectId)
    const tagged = fixtureExpenses.filter(({ projectId }) => projectId)
    assert.deepEqual(
      [revenue.length, eligible.length, cents(revenue), cents(eligible)],
      [4, 6, "310000.00", "347000.00"],
    )
    assert.deepEqual(
      [
        tagged.length,
        fixtureExpenses.length,
        cents(tagged),
        cents(fixtureExpenses),
      ],
      [6, 9, "130000.00", "148000.00"],
    )
    assert.equal(
      cents(eligible.filter(({ projectId }) => !projectId)),
      "37000.00",
    )
    assert.deepEqual(
      ["direct", "ambiguous", "shared", "operational"].map((kind) =>
        cents(
          fixtureExpenses.filter(
            ({ reference }) =>
              byRef.get(reference ?? "")?.classification === kind,
          ),
        ),
      ),
      ["128000.00", "2000.00", "3000.00", "15000.00"],
    )
    assert.equal(cents(settlements), "105000.00")
    for (const [key, expected] of [
      ["harbor", [2, "180000.00", 3, "55000.00", "125000.00", "69.44"]],
      ["cedar", [1, "90000.00", 0, "0.00", null, null]],
      ["solstice", [0, "0.00", 1, "18000.00", "-18000.00", null]],
      ["atlas", [1, "40000.00", 1, "55000.00", "-15000.00", "-37.50"]],
    ] as const) {
      const bills = revenue.filter(
        ({ projectId }) => projectId === prefix + key,
      )
      const direct = documentedDirect.filter(
        ({ projectId }) => projectId === prefix + key,
      )
      const billed = new Prisma.Decimal(cents(bills))
      const contribution = key === "cedar" ? null : billed.minus(cents(direct))
      assert.deepEqual(
        [
          bills.length,
          billed.toFixed(2),
          direct.length,
          cents(direct),
          contribution?.toFixed(2) ?? null,
          contribution && billed.gt(0)
            ? contribution.div(billed).times(100).toFixed(2)
            : null,
        ],
        [...expected],
      )
    }

    const brandLaunch = await prisma.project.findMany({
      where: { name: "Brand Launch" },
      select: { id: true, clientId: true },
    })
    assert.deepEqual(
      new Set(brandLaunch.map(({ id }) => id)),
      new Set([harbor, prefix + "cedar"]),
    )
    assert.equal(new Set(brandLaunch.map(({ clientId }) => clientId)).size, 2)
    const balance = (key: string) => {
      const row = eligible.find(
        ({ description }) => description === prefix + key,
      )!
      return invoiceSummary({ ...row, workflowPayment: null }).outstanding
    }
    assert.equal(balance("harbor-nov"), "75000.00")
    assert.equal(balance("harbor-dec"), "0.00")

    type Dashboard = { metrics: { value: string }[]; total: number }
    for (const [
      from,
      to,
      expectedBilled,
      expectedCollected,
      expectedExpenses,
    ] of [
      ["2026-11-01", "2026-11-30", "235000.00", "45000.00", "69000.00"],
      ["2026-12-01", "2026-12-31", "112000.00", "60000.00", "79000.00"],
      ["2026-11-01", "2026-12-31", "347000.00", "105000.00", "148000.00"],
      ["2026-11-30", "2026-12-01", "85000.00", "60000.00", "29000.00"],
    ]) {
      const query = `?from=${from}&to=${to}`
      const reports = await Promise.all(
        ["revenue", "collections", "expense-summary"].map((kind) =>
          get<Dashboard>(`/billing/reports/${kind}/dashboard${query}`),
        ),
      )
      assert.deepEqual(
        reports.map(({ metrics }) => metrics[0]?.value),
        [expectedBilled, expectedCollected, expectedExpenses],
      )
    }
    for (const [key, amount] of [
      ["harbor", "55000.00"],
      ["cedar", "2000.00"],
    ]) {
      // Project filtering scopes detail rows. Existing dashboard KPIs remain report-wide.
      const report = await get<{ rows: { cells: string[] }[] }>(
        `/billing/reports/expense-summary/dashboard?from=2026-11-01&to=2026-12-31&projectId=${prefix + key}`,
      )
      assert.equal(
        cents(
          report.rows.map(({ cells }) => ({
            amount: new Prisma.Decimal(cells[3]),
          })),
        ),
        amount,
      )
    }
    const overview = await get<{
      totals: {
        invoiced: string
        collected: string
        outstanding: string
        expenses: string
        netCollections: string
      }
    }>("/billing/overview")
    assert.deepEqual(
      [
        overview.totals.invoiced,
        overview.totals.collected,
        overview.totals.outstanding,
        overview.totals.expenses,
        overview.totals.netCollections,
      ],
      ["347011.23", "105002.34", "242008.89", "148003.45", "-43001.11"],
    )
    const performance = "/billing/reports/project-financial-performance"
    const period = "?from=2026-11-01&to=2026-12-31"
    type Performance = {
      rows: { id: string; cells: string[] }[]
      metrics: { value: string }[]
      coverage: {
        totalRevenue: string
        attributedRevenue: string
        revenueCoverage: string | null
        totalExpenses: string
        taggedExpenses: string
        expenseCoverage: string | null
        invoiceCount: number
        eligibleInvoiceCount: number
        expenseCount: number
        eligibleExpenseCount: number
        invalidRevenue: string
        invalidInvoiceCount: number
      }
      page: number
    }
    const report = await get<Performance>(performance + "/dashboard" + period)
    assert.deepEqual(report.coverage, {
      totalRevenue: "347000.00",
      attributedRevenue: "310000.00",
      revenueCoverage: "89.34",
      totalExpenses: "148000.00",
      taggedExpenses: "130000.00",
      expenseCoverage: "87.84",
      invoiceCount: 4,
      eligibleInvoiceCount: 6,
      expenseCount: 6,
      eligibleExpenseCount: 9,
      invalidRevenue: "0.00",
      invalidInvoiceCount: 0,
    })
    assert.deepEqual(
      Object.fromEntries(
        report.rows.map(({ id, cells }) => [id, cells.slice(2)]),
      ),
      {
        [prefix + "harbor"]: ["2", "180000.00", "3", "55000.00"],
        [prefix + "cedar"]: ["1", "90000.00", "1", "2000.00"],
        [prefix + "solstice"]: ["0", "0.00", "1", "18000.00"],
        [prefix + "atlas"]: ["1", "40000.00", "1", "55000.00"],
      },
    )
    assert.equal(
      report.rows.filter(({ cells }) => cells[0] === "Brand Launch").length,
      2,
    )
    const filtered = await get<Performance>(
      performance +
        "/dashboard" +
        period +
        `&clientId=${prefix}harbor-client&search=PF552-HARBOR&page=999`,
    )
    assert.deepEqual(
      filtered.rows.map(({ id }) => id),
      [prefix + "harbor"],
    )
    assert.equal(filtered.page, 1)
    assert.deepEqual(filtered.coverage, report.coverage)
    const boundary = await get<Performance>(
      performance + "/dashboard?from=2026-11-30&to=2026-12-01",
    )
    assert.equal(boundary.coverage.totalRevenue, "85000.00")
    assert.equal(boundary.coverage.totalExpenses, "29000.00")
    const empty = await get<Performance>(
      performance + "/dashboard?from=2027-01-01&to=2027-01-31",
    )
    assert.deepEqual(
      empty.metrics.map(({ value }) => value),
      ["0.00", "0.00", "—", "—"],
    )
    const detail = await get<{
      invoices: { reference: string }[]
      expenses: { amount: string }[]
    }>(performance + "/projects/" + prefix + "harbor" + period)
    assert.deepEqual(
      detail.invoices.map(({ reference }) => reference),
      ["INV-000002", "INV-000003"],
    )
    assert.equal(detail.expenses.length, 3)
    const csv = await fetch(
      base + performance + "/export" + period + "&search=Brand%20Launch",
      { headers },
    )
    assert.equal(csv.status, 200)
    const csvText = await csv.text()
    assert.equal(csvText.trim().split("\r\n").length, 3)
    assert.match(csvText, /"180000.00","3","55000.00"/)
    assert.match(csvText, /"90000.00","1","2000.00"/)
    assert.doesNotMatch(
      csvText,
      /Atlas Commerce|direct contribution|profit margin/i,
    )
    for (const role of ["ADMIN", "SUPERADMIN", "STAFF", "USER"] as const) {
      const actor = await prisma.user.create({
        data: {
          role,
          email: `visibility-${role.toLowerCase()}@pf552.example.test`,
          passwordHash: "fixture",
          ...(role === "ADMIN"
            ? { adminPageAccess: ["billing-overview:read"] }
            : {}),
        },
      })
      const { token } = await issueSession(actor)
      for (const suffix of [
        "/dashboard",
        "/export",
        "/projects/" + prefix + "harbor",
      ]) {
        assert.equal(
          (
            await fetch(base + performance + suffix + period, {
              headers: { Authorization: `Bearer ${token}` },
            })
          ).status,
          role === "SUPERADMIN" ? 200 : 403,
        )
      }
    }
    assert.deepEqual(await snapshot(), after)
    await auditProjectFinancialFixture({
      t,
      prisma,
      base,
      headers,
      projectPrefix: prefix,
    })
    t.diagnostic(
      JSON.stringify({
        baseline,
        after: {
          invoices: after.invoices.length,
          payments: after.invoices.flatMap(({ payments }) => payments).length,
          expenseCount: after.expenses.length,
          ...overview.totals,
        },
        invoiceReferences: Object.fromEntries(
          fixtureInvoices.map(({ description, invoiceNumber }) => [
            description,
            invoiceNumber,
          ]),
        ),
        expenseReferences: fixtureExpenses
          .map(({ reference }) => reference)
          .sort(),
      }),
    )
  },
)
