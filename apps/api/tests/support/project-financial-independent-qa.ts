import { randomUUID } from "node:crypto"
import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

type Coverage = {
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
type Report = {
  coverage: Coverage
  rows: { id: string; cells: string[] }[]
  page: number
  total: number
  chart: { first: string; second: string }[]
  breakdown: { label: string; value: string }[]
}
type IndependentRow = { id: string; project: string | null; amount: string }
const cents = (value: string) => {
  assert.match(value, /^-?\d+\.\d{2}$/)
  return BigInt(value.replace(".", ""))
}
const amount = (value: bigint) =>
  `${value / 100n}.${String(value % 100n).padStart(2, "0")}`
const sum = (rows: IndependentRow[]) =>
  rows.reduce((total, row) => total + cents(row.amount), 0n)
const percentage = (part: bigint, total: bigint) =>
  total === 0n ? null : amount((part * 10000n + total / 2n) / total)
const parseCsv = (text: string) =>
  text
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split("\r\n")
    .map((line) =>
      [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(([, cell]) =>
        cell.replaceAll('""', '"'),
      ),
    )

/**
 * Additional observations for the 5.5.2 disposable fixture. The raw record
 * arithmetic below does not import Finance report calculations or Decimal.
 */
export async function auditProjectFinancialFixture({
  t,
  prisma,
  base,
  headers,
  projectPrefix,
}: {
  t: TestContext
  prisma: PrismaClient
  base: string
  headers: { Authorization: string; "Content-Type": string }
  projectPrefix: string
}) {
  const path = "/billing/reports/project-financial-performance"
  const period = "?from=2026-11-01&to=2026-12-31"
  const request = (route: string, init?: RequestInit) =>
    fetch(base + route, { headers, ...init })
  const get = async <T>(route: string) => {
    const response = await request(route)
    assert.equal(response.status, 200, route)
    return response.json() as Promise<T>
  }
  const post = async <T>(
    route: string,
    body: object,
    status: number,
    method = "POST",
  ) => {
    const response = await request(route, {
      method,
      body: JSON.stringify(
        route === "/billing/expenses" && method === "POST"
          ? { idempotencyKey: randomUUID(), ...body }
          : body,
      ),
    })
    const text = await response.text()
    assert.equal(response.status, status, `${route}: ${text}`)
    return JSON.parse(text) as T
  }

  const rawInvoices = await prisma.$queryRaw<IndependentRow[]>`
    SELECT i.id, i."projectId" AS project, i.total::text AS amount
    FROM "Invoice" i WHERE i.status = 'ISSUED'
    AND i."issueDate" >= DATE '2026-11-01' AND i."issueDate" < DATE '2027-01-01'
  `
  const rawExpenses = await prisma.$queryRaw<IndependentRow[]>`
    SELECT e.id, e."projectId" AS project, e.amount::text AS amount
    FROM "Expense" e WHERE e."expenseDate" >= DATE '2026-11-01' AND e."expenseDate" < DATE '2027-01-01'
  `
  const [billed, recorded] = [sum(rawInvoices), sum(rawExpenses)]
  const tagInvoices = rawInvoices.filter(({ project }) => project)
  const tagExpenses = rawExpenses.filter(({ project }) => project)
  const attributed = sum(tagInvoices)
  const tagged = sum(tagExpenses)
  assert.deepEqual(
    [amount(billed), amount(attributed), amount(recorded), amount(tagged)],
    ["347000.00", "310000.00", "148000.00", "130000.00"],
  )
  for (const rows of [rawInvoices, rawExpenses])
    assert.equal(rows.length, new Set(rows.map(({ id }) => id)).size)

  const baseline = await get<Report>(path + "/dashboard" + period)
  assert.deepEqual(baseline.coverage, {
    totalRevenue: amount(billed),
    attributedRevenue: amount(attributed),
    revenueCoverage: percentage(attributed, billed),
    totalExpenses: amount(recorded),
    taggedExpenses: amount(tagged),
    expenseCoverage: percentage(tagged, recorded),
    invoiceCount: tagInvoices.length,
    eligibleInvoiceCount: rawInvoices.length,
    expenseCount: tagExpenses.length,
    eligibleExpenseCount: rawExpenses.length,
    invalidRevenue: "0.00",
    invalidInvoiceCount: 0,
  })
  assert.deepEqual(
    baseline.breakdown.map(({ value }) => value),
    [
      amount(attributed),
      amount(billed - attributed),
      amount(tagged),
      amount(recorded - tagged),
    ],
  )
  assert.equal(new Set(baseline.rows.map(({ id }) => id)).size, 4)
  for (const { id, cells } of baseline.rows) {
    const invoices = tagInvoices.filter(({ project }) => project === id)
    const expenses = tagExpenses.filter(({ project }) => project === id)
    assert.deepEqual(cells.slice(2), [
      String(invoices.length),
      amount(sum(invoices)),
      String(expenses.length),
      amount(sum(expenses)),
    ])
  }
  for (const [search, ids] of [
    ["Brand Launch", ["harbor", "cedar"]],
    ["PF552-HARBOR", ["harbor"]],
    ["Solstice Events", ["solstice"]],
    ["no matching project", []],
  ] as const) {
    const report = await get<Report>(
      path + "/dashboard" + period + "&search=" + encodeURIComponent(search),
    )
    assert.deepEqual(report.coverage, baseline.coverage)
    assert.deepEqual(
      new Set(report.rows.map(({ id }) => id)),
      new Set(ids.map((id) => projectPrefix + id)),
    )
  }
  const sorted = await get<Report>(
    path + "/dashboard" + period + "&sortBy=revenue&sortOrder=desc",
  )
  assert.deepEqual(
    sorted.rows.map(({ cells }) => cells[3]),
    ["180000.00", "90000.00", "40000.00", "0.00"],
  )
  assert.equal(
    (await request(path + "/dashboard?from=2026-12-31&to=2026-11-01")).status,
    400,
  )
  assert.equal((await request(path + "/dashboard?sortBy=profit")).status, 400)
  assert.equal(
    (await request(path + "/projects/unknown-project" + period)).status,
    404,
  )
  assert.equal(
    (await request(path + "/dashboard?clientId=unknown-client")).status,
    200,
  )
  const emptyCsv = await request(
    path + "/export" + period + "&search=unknown-project",
  )
  assert.equal(emptyCsv.status, 200)
  assert.equal(parseCsv(await emptyCsv.text()).length, 1)
  const revenueOnly = await get<Report>(
    path + "/dashboard?from=2026-11-12&to=2026-11-12",
  )
  assert.deepEqual(
    revenueOnly.rows.map(({ cells }) => cells.slice(2)),
    [["1", "90000.00", "0", "0.00"]],
  )
  assert.equal(revenueOnly.coverage.expenseCoverage, null)

  const receivables = await get<{ metrics: { value: string }[] }>(
    "/billing/reports/receivables/dashboard" + period,
  )
  // Receivables uses due date. Fixture invoice dues fall in January 2027.
  assert.equal(receivables.metrics[0]?.value, "0.00")
  const payments = await get<{ total: number }>("/billing/payments" + period)
  assert.equal(payments.total, 3) // payment list uses its own filters; includes the January control
  const periodExpenses = await get<{ total: number }>(
    "/billing/expenses" + period,
  )
  assert.equal(periodExpenses.total, 9)
  const cash = await get<{ metrics: { value: string }[] }>(
    "/billing/reports/cash-planning/dashboard?from=2027-01-01&to=2027-01-31",
  )
  assert.equal(cash.metrics[0]?.value, "242008.89")
  const payroll = await get<{ total: number }>(
    "/billing/reports/payroll/dashboard" + period,
  )
  assert.equal(payroll.total, 0)

  const reportsOnly = await prisma.user.create({
    data: {
      email: "pf554-reports@example.test",
      passwordHash: "fixture",
      role: "ADMIN",
      adminPageAccess: ["billing-reports:read"],
    },
  })
  const superadmin = await prisma.user.create({
    data: {
      email: "pf554-superadmin@example.test",
      passwordHash: "fixture",
      role: "SUPERADMIN",
      adminPageAccess: [],
    },
  })
  for (const suffix of [
    "/dashboard",
    "/export",
    "/projects/" + projectPrefix + "harbor",
  ]) {
    assert.equal((await fetch(base + path + suffix + period)).status, 401)
    for (const actor of [reportsOnly, superadmin]) {
      const { token } = await issueSession(actor)
      assert.equal(
        (
          await request(path + suffix + period, {
            headers: { Authorization: `Bearer ${token}` },
          })
        ).status,
        200,
      )
    }
  }
  const { token } = await issueSession(reportsOnly)
  for (const source of ["/billing/invoices", "/billing/expenses"]) {
    assert.equal(
      (await request(source, { headers: { Authorization: `Bearer ${token}` } }))
        .status,
      403,
    )
  }
  const projectInspection = await get<Record<string, unknown>>(
    path + "/projects/" + projectPrefix + "harbor" + period,
  )
  assert.doesNotMatch(
    JSON.stringify(projectInspection),
    /employee|compensation|payroll/i,
  )
  assert.equal(
    (await request(path + "/dashboard", { method: "POST" })).status,
    404,
  )

  // Create a separate disposable October cohort, leaving the reconciled November/December rows alone.
  const clientId = projectPrefix + "harbor-client"
  for (let index = 0; index < 11; index++) {
    const id = `qa-pf554-project-${String(index).padStart(2, "0")}`
    await prisma.project.create({
      data: {
        id,
        clientId,
        name: index === 0 ? "=QA header" : `QA project ${index}`,
        status: index === 1 ? "COMPLETED" : "PLANNED",
      },
    })
    await post(
      "/billing/expenses",
      {
        description: "QA pagination expense",
        expenseDate: "2026-10-15",
        amount: "0.01",
        category: "QA",
        projectId: id,
        reference: `QA554-${index}`,
      },
      201,
    )
  }
  const october = "?from=2026-10-01&to=2026-10-31"
  const first = await get<Report>(path + "/dashboard" + october + "&page=1")
  const second = await get<Report>(path + "/dashboard" + october + "&page=2")
  assert.deepEqual(
    [first.rows.length, second.rows.length, first.total],
    [10, 1, 11],
  )
  assert.equal(first.coverage.revenueCoverage, null)
  assert.equal(first.coverage.expenseCoverage, "100.00")
  assert.equal(first.coverage.taggedExpenses, "0.11")
  const csv = await request(path + "/export" + october + "&page=2")
  const [csvHeader, ...csvRows] = parseCsv(await csv.text())
  assert.equal(csvRows.length, 11)
  assert.equal(new Set(csvRows.map(([id]) => id)).size, 11)
  assert.equal(
    csvRows.reduce((total, row) => total + cents(row[7]), 0n),
    11n,
  )
  assert.ok(csvRows.some((row) => row[2] === "'=QA header"))
  assert.match(csvRows[0][10], /issue date/i)
  assert.doesNotMatch(csvHeader.join(" "), /margin|profit|contribution/i)

  const before = await prisma.expense.findFirstOrThrow({
    where: { reference: "QA554-0" },
  })
  await post(
    `/billing/expenses/${before.id}`,
    {
      description: before.description,
      amount: "0.01",
      category: before.category,
      expenseDate: "2026-10-15",
      projectId: null,
      version: before.version,
    },
    200,
    "PATCH",
  )
  const reassigned = await get<Report>(path + "/dashboard" + october)
  assert.equal(reassigned.coverage.expenseCoverage, "90.91")
  assert.equal(reassigned.coverage.totalExpenses, "0.11")
  assert.equal(
    (
      await request(`/billing/expenses/${before.id}`, {
        method: "DELETE",
        body: JSON.stringify({ version: before.version + 1 }),
      })
    ).status,
    200,
  )
  const deleted = await get<Report>(path + "/dashboard" + october)
  assert.deepEqual(
    [deleted.coverage.totalExpenses, deleted.coverage.expenseCoverage],
    ["0.10", "100.00"],
  )
  assert.deepEqual(
    (await get<Report>(path + "/dashboard" + period)).coverage,
    baseline.coverage,
  )

  const replay = {
    description: "QA repeated expense submission",
    amount: "8.27",
    category: "QA",
    expenseDate: "2026-10-16",
    projectId: "qa-pf554-project-01",
    reference: "QA554-REPLAY",
    receipt: {
      uploadId: "05540000-0000-4000-8000-000000000010",
      name: "qa-replay.pdf",
      mimeType: "application/pdf",
      content: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"),
    },
  }
  const financeOverview = () =>
    get<{
      totals: { collected: string; expenses: string; netCollections: string }
    }>("/billing/overview")
  const financeBeforeReplay = await financeOverview()
  const key = randomUUID()
  const submit = (payload: object) =>
    request("/billing/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  assert.equal((await submit(replay)).status, 400)
  assert.equal(
    (await submit({ ...replay, idempotencyKey: "invalid" })).status,
    400,
  )
  const payload = { ...replay, idempotencyKey: key }
  const responses = [await submit(payload), await submit(payload)]
  const statuses = responses.map(({ status }) => status).sort()
  assert.deepEqual(statuses, [200, 201])
  const results = await Promise.all(
    responses.map(
      (response) => response.json() as Promise<{ expense: { id: string } }>,
    ),
  )
  assert.equal(results[0]?.expense.id, results[1]?.expense.id)
  assert.equal((await submit({ ...payload, amount: "8.28" })).status, 409)
  assert.equal(
    (await submit({ ...payload, projectId: "qa-pf554-project-02" })).status,
    409,
  )
  assert.equal(
    (
      await submit({
        ...payload,
        receipt: { ...replay.receipt, name: "changed.pdf" },
      })
    ).status,
    409,
  )
  const repeated = await prisma.expense.findMany({
    where: { reference: replay.reference },
    select: { id: true, amount: true },
  })
  assert.equal(repeated.length, 1)
  const expenseId = repeated[0]!.id
  assert.equal(await prisma.expenseReceipt.count({ where: { expenseId } }), 1)
  assert.equal(
    await prisma.serviceOperationLog.count({
      where: { subjectId: expenseId, event: "EXPENSE_CREATED" },
    }),
    1,
  )
  const afterReplay = await get<Report>(path + "/dashboard" + october)
  assert.equal(afterReplay.coverage.totalExpenses, "8.37")
  const records = await get<{ total: number; summary: { amount: string } }>(
    "/billing/expenses" + october + "&search=QA554-REPLAY",
  )
  assert.equal(records.total, 1)
  assert.equal(records.summary.amount, "8.27")
  const expensesOverview = await get<{ metrics: { value: string }[] }>(
    "/billing/reports/expense-summary/dashboard" + october,
  )
  assert.equal(expensesOverview.metrics[0]?.value, "8.37")
  const financeAfterReplay = await financeOverview()
  assert.equal(
    cents(financeAfterReplay.totals.expenses) -
      cents(financeBeforeReplay.totals.expenses),
    827n,
  )
  assert.equal(
    cents(financeAfterReplay.totals.netCollections),
    cents(financeAfterReplay.totals.collected) -
      cents(financeAfterReplay.totals.expenses),
  )
  const expenseExport = await request(
    "/billing/reports/expense-summary/export" + october,
  )
  assert.equal(expenseExport.status, 200)
  const [expenseHeader, ...expenseRows] = parseCsv(await expenseExport.text())
  assert.equal(expenseHeader[3], "Amount")
  assert.equal(
    expenseRows.filter(([ref]) => ref === replay.reference).length,
    1,
  )
  assert.equal(
    expenseRows.reduce((total, row) => total + cents(row[3]), 0n),
    837n,
  )
  const detail = await get<{ expenses: { id: string; amount: string }[] }>(
    path + "/projects/" + replay.projectId + october,
  )
  assert.deepEqual(
    detail.expenses
      .filter(({ id }) => id === expenseId)
      .map(({ amount }) => amount),
    ["8.27"],
  )
  const cashAfterReplay = await get<typeof cash>(
    "/billing/reports/cash-planning/dashboard?from=2027-01-01&to=2027-01-31",
  )
  assert.deepEqual(cashAfterReplay.metrics, cash.metrics)
  const [replayHeader, ...replayRows] = parseCsv(
    await (await request(path + "/export" + october)).text(),
  )
  assert.deepEqual(replayHeader, csvHeader)
  assert.equal(
    replayRows.reduce((total, row) => total + cents(row[7]), 0n),
    837n,
  )
  const separateKey = randomUUID()
  assert.equal(
    (
      await submit({
        ...payload,
        idempotencyKey: separateKey,
        projectId: "qa-pf554-no-project",
      })
    ).status,
    400,
  )
  assert.equal(
    await prisma.expenseCreationReceipt.count({ where: { key: separateKey } }),
    0,
  )
  const separate = await submit({ ...payload, idempotencyKey: separateKey })
  assert.equal(separate.status, 201)
  const separateBody = (await separate.json()) as {
    expense: { id: string; version: number }
  }
  assert.notEqual(separateBody.expense.id, expenseId)
  assert.equal(
    (
      await request(`/billing/expenses/${separateBody.expense.id}`, {
        method: "DELETE",
        body: JSON.stringify({ version: separateBody.expense.version }),
      })
    ).status,
    200,
  )
  assert.equal(
    (await get<Report>(path + "/dashboard" + october)).coverage.totalExpenses,
    "8.37",
  )
  t.diagnostic(
    JSON.stringify({
      replayObservation: {
        statuses,
        distinctExpenseIds: new Set(repeated.map(({ id }) => id)).size,
        submittedAmount: replay.amount,
        reportTotalBefore: deleted.coverage.totalExpenses,
        reportTotalAfter: afterReplay.coverage.totalExpenses,
      },
    }),
  )

  const originalInvoice = await prisma.invoice.findFirstOrThrow({
    where: { invoiceNumber: "INV-000002" },
  })
  await prisma.invoice.create({
    data: {
      invoiceNumber: "QA554-INCONSISTENT",
      clientId: originalInvoice.clientId,
      requestId: originalInvoice.requestId,
      projectId: originalInvoice.projectId,
      createdById: originalInvoice.createdById,
      description: "Disposable legacy snapshot mismatch",
      status: "ISSUED",
      total: "0.07",
      issueDate: new Date("2026-10-30"),
      dueDate: new Date("2026-11-30"),
      issuedSnapshot: { projectId: projectPrefix + "cedar" },
    },
  })
  const ambiguous = await get<Report>(path + "/dashboard" + october)
  assert.deepEqual(
    [
      ambiguous.coverage.totalRevenue,
      ambiguous.coverage.attributedRevenue,
      ambiguous.coverage.revenueCoverage,
      ambiguous.coverage.invalidRevenue,
      ambiguous.coverage.invalidInvoiceCount,
    ],
    ["0.07", "0.00", "0.00", "0.07", 1],
  )
  const harbor = projectPrefix + "harbor"
  await prisma.project.update({
    where: { id: harbor },
    data: { name: "Renamed QA Brand Launch", status: "COMPLETED" },
  })
  const renamed = await get<Report>(path + "/dashboard" + period)
  assert.equal(
    renamed.rows.find(({ id }) => id === harbor)?.cells[0],
    "Renamed QA Brand Launch",
  )
  assert.deepEqual(renamed.coverage, baseline.coverage)
  assert.deepEqual(
    (
      await prisma.invoice.findUniqueOrThrow({
        where: { id: originalInvoice.id },
      })
    ).issuedSnapshot,
    originalInvoice.issuedSnapshot,
  )
  await prisma.project.update({
    where: { id: harbor },
    data: { name: "Brand Launch", status: "PLANNED" },
  })

  t.diagnostic(
    JSON.stringify({
      independent: {
        billed: amount(billed),
        attributed: amount(attributed),
        recorded: amount(recorded),
        tagged: amount(tagged),
        invoiceCountCoverage: percentage(
          BigInt(tagInvoices.length),
          BigInt(rawInvoices.length),
        ),
        expenseCountCoverage: percentage(
          BigInt(tagExpenses.length),
          BigInt(rawExpenses.length),
        ),
      },
      pagination: {
        pageOne: first.rows.length,
        pageTwo: second.rows.length,
        exported: csvRows.length,
        expenseTotal: first.coverage.totalExpenses,
      },
    }),
  )
}
