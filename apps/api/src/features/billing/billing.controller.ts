import {
  changeVendorBill,
  findBillingVendors,
  listVendorBills,
  recordVendorBillPayment,
  reverseVendorBillPayment,
  saveVendorBill,
  vendorBillDocument,
  vendorPaymentEvidence,
} from "./vendor-bills.js"
import { Router, type Request } from "express"
import { isRecordId } from "../../shared/validation.js"
import {
  readInvoiceCollectionSchedule,
  updateInvoiceCollectionSchedule,
} from "./invoice-collection-schedule.js"
import { readInvoiceDocument } from "./invoice-document.js"
import { renderInvoicePdf } from "./invoice-pdf.js"
import { Prisma } from "../../generated/prisma/client.js"
import { requireAuth } from "../auth/auth.middleware.js"
import {
  BillingCapability,
  hasBillingCapability,
} from "../auth/auth.capabilities.js"
import { fail } from "../../shared/http-error.js"
import { paginate, parsePage } from "../../shared/query/pagination.js"
import { parseQueryString } from "../../shared/query-helpers.js"
import {
  creditedPaymentId,
  hasNetInvoiceCollections,
  hasPostedInvoiceCollections,
} from "./commencement-credits.js"
import {
  bookingClosedForBilling,
  invoicePayableBalance,
  readBookingPayableBalances,
  unbillableRequestStatuses,
} from "./booking-collections.js"
import {
  invoiceBookingTermsSelect,
  invoiceCurrencyOnHold,
} from "./invoice-currency.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
} from "./billing-summary.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { listCollections, paymentEvidence } from "./billing-collections.js"
import {
  invoicePaymentAcknowledgment,
  paymentAcknowledgment,
} from "./payment-acknowledgment.js"
import {
  billingCashPlanning,
  planningBasis,
  planningTypes,
  planningDirections,
  planningStatuses,
  planningSortKeys,
} from "./billing-cash-planning.js"
import { billingOverview } from "./billing-overview.js"
import {
  billingProjectFinancial,
  projectFinancialBasis,
  projectFinancialSortKeys,
} from "./billing-project-financial.js"
import {
  billingProjectLabel,
  billingProjectLabelSelect,
} from "./billing-project-label.js"
import { reportCsv } from "../../shared/report-csv.js"
import { billingReport } from "./billing-reports.js"
import { allowsAdminPage } from "../auth/auth.permissions.js"
import {
  billingPayrollReport,
  isPayrollSortKey,
  payrollReportStatuses,
} from "./billing-payroll-report.js"
import {
  billingDashboard,
  isRevenueSortKey,
  isExpenseSortKey,
  type ExpenseSort,
  type RevenueSort,
} from "./billing-dashboard.js"
import {
  getBillingSettings,
  updateBillingSettings,
  createPaymentMethod,
  deletePaymentMethod,
} from "./billing-settings.js"
import {
  listExpenses,
  readExpenseReceipt,
  createExpense,
  editExpense,
  deleteExpense,
} from "./billing-expenses.js"
import {
  allocateCommencement,
  cancelInvoice,
  issueInvoice,
  eligibleCommencement,
  createInvoiceDraft,
  editInvoice,
  recordInvoicePayment,
} from "./billing-writes.js"

import { listInvoiceCheckouts } from "./invoice-checkout.js"
import {
  applyHeldInvoiceCapture,
  heldCaptureArgs,
  heldCaptureSummary,
} from "./invoice-xendit.js"

import {
  invoiceDeliveryHistory,
  sendInvoiceLocally,
} from "./invoice-delivery.js"

import {
  listRecurringSchedules,
  listRecurringCycles,
  saveRecurringSchedule,
  changeRecurringStatus,
  generateRecurringCycle,
} from "./recurring-invoices.js"

export const billingRouter = Router()
billingRouter.use(requireAuth, guardAdminPages(billingPageGrants))
billingRouter.use((request, _response, next) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.READ))
    fail(403, "Billing access is required")
  next()
})

for (const route of [
  "/payments/:paymentId/invoice-acknowledgment",
  "/invoices/:invoiceId/payments/:paymentId/acknowledgment",
]) {
  billingRouter.get(route, async (request, response) => {
    const pdf = await invoicePaymentAcknowledgment({
      paymentId: String(request.params.paymentId),
      ...(request.params.invoiceId
        ? { invoiceId: String(request.params.invoiceId) }
        : {}),
    })
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
    response
      .attachment("payment-acknowledgment.pdf")
      .type("application/pdf")
      .send(Buffer.from(pdf))
  })
}

for (const [route, key] of [
  ["/payments/:id/evidence", "paymentId"],
  ["/invoices/:id/payment-evidence", "invoiceId"],
] as const) {
  billingRouter.get(route, async (request, response) => {
    const { file, sandbox, quotation } = await paymentEvidence({
      [key]: String(request.params.id),
    })
    response.set("Cache-Control", "private, no-store")
    response.json({
      file: file ? { name: file.name, mimeType: file.mimeType } : null,
      sandbox,
      quotation,
    })
  })
  billingRouter.get(route + "/file", async (request, response) => {
    const { file } = await paymentEvidence({ [key]: String(request.params.id) })
    if (!file) fail(404, "Payment evidence not found")
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
    })
    response
      .attachment(file.name)
      .type(file.mimeType)
      .send(Buffer.from(file.data))
  })
  billingRouter.get(route + "/acknowledgment", async (request, response) => {
    const pdf = await paymentAcknowledgment({
      [key]: String(request.params.id),
    })
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
    response
      .attachment("payment-acknowledgment.pdf")
      .type("application/pdf")
      .send(Buffer.from(pdf))
  })
}

billingRouter.get("/payments/reconciliation", async (request, response) => {
  const page = parsePage(request.query.page)
  const filter = parseQueryString(request.query.filter)
  if (page === null || filter === null || (filter && filter !== "exceptions"))
    fail(400, "Invalid reconciliation filter")
  response.set("Cache-Control", "private, no-store")
  return response.json({
    enabled: true,
    ...(await listInvoiceCheckouts(page, filter === "exceptions")),
  })
})

billingRouter.get("/recurring", async (request, response) => {
  const id = parseQueryString(request.query.id)
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  const status = parseQueryString(request.query.status)
  const sort = parseQueryString(request.query.sort)
  if (
    id === null ||
    id.length > 200 ||
    page === null ||
    search === null ||
    search.length > 200 ||
    status === null ||
    !["", "ACTIVE", "PAUSED", "ENDED"].includes(status) ||
    sort === null ||
    !["", "next", "name"].includes(sort)
  ) {
    fail(400, "Invalid recurring schedule filters")
  }
  response.set("Cache-Control", "private, no-store")
  response.json(await listRecurringSchedules(page, search, status, sort, id))
})
billingRouter.get("/recurring/:id/cycles", async (request, response) => {
  const id = String(request.params.id)
  const page = parsePage(request.query.page)
  if (!isRecordId(id) || page === null)
    fail(400, "Invalid recurring cycle query")
  response.set("Cache-Control", "private, no-store")
  response.json(await listRecurringCycles(id, page))
})
billingRouter.post("/recurring", async (request, response) => {
  const actor = request.auth!.user
  if (!hasBillingCapability(actor, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  response
    .status(201)
    .json(await saveRecurringSchedule(actor.id, request.body ?? {}))
})
billingRouter.patch("/recurring/:id", async (request, response) => {
  const actor = request.auth!.user
  if (!hasBillingCapability(actor, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  const id = String(request.params.id)
  if (!isRecordId(id)) fail(400, "Invalid recurring schedule")
  response.json(await saveRecurringSchedule(actor.id, request.body ?? {}, id))
})
billingRouter.post("/recurring/:id/:action", async (request, response) => {
  const actor = request.auth!.user
  if (!hasBillingCapability(actor, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  const id = String(request.params.id)
  if (!isRecordId(id)) fail(400, "Invalid recurring schedule")
  if (request.params.action === "status")
    return response.json(
      await changeRecurringStatus(id, actor.id, request.body ?? {}),
    )
  if (request.params.action !== "retry") fail(404, "Recurring action not found")
  const version = request.body?.version
  if (!Number.isSafeInteger(version) || version < 0)
    fail(400, "Invalid schedule version")
  const invoice = await generateRecurringCycle(id, new Date(), version)
  if (!invoice)
    fail(
      409,
      "This cycle is no longer waiting to run. Review the latest schedule.",
    )
  return response.json({ invoice })
})

billingRouter.get("/requests", async (request, response) => {
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  if (page === null || search === null || search.length > 200)
    fail(400, "Invalid request search")
  const where: Prisma.ServiceRequestWhereInput = {
    status: { notIn: [...unbillableRequestStatuses] },
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { referenceNumber: { contains: search, mode: "insensitive" } },
            {
              client: { fullName: { contains: search, mode: "insensitive" } },
            },
          ],
        }
      : {}),
  }
  const result = await paginate(page, {
    rows: (db, window) =>
      db.serviceRequest.findMany({
        where,
        ...window,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          title: true,
          referenceNumber: true,
          currency: true,
          client: { select: { fullName: true, email: true } },
          project: { select: { id: true, name: true } },
          workflow: {
            select: {
              quotations: {
                where: { status: "ACCEPTED" },
                select: { id: true, total: true, currency: true },
                orderBy: { version: "desc" },
                take: 1,
              },
            },
          },
        },
      }),
    count: (db) => db.serviceRequest.count({ where }),
  })
  response.set("Cache-Control", "private, no-store")
  response.json(result)
})

billingRouter.get("/payments", async (request, response) => {
  const id = parseQueryString(request.query.id)
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  const source = parseQueryString(request.query.source)
  const allocation = parseQueryString(request.query.allocation)
  const status = parseQueryString(request.query.status)
  if (
    id === null ||
    id.length > 200 ||
    page === null ||
    search === null ||
    search.length > 200 ||
    source === null ||
    !["", "COMMENCEMENT", "INVOICE"].includes(source) ||
    allocation === null ||
    !["", "ALLOCATED", "UNALLOCATED"].includes(allocation) ||
    status === null ||
    ![
      "",
      "PENDING",
      "SUBMITTED",
      "VERIFIED",
      "RECORDED",
      "TEST",
      "REFUNDED",
      "PARTIALLY_REFUNDED",
    ].includes(status)
  )
    fail(400, "Invalid payment filters")
  response.set("Cache-Control", "private, no-store")
  response.json(
    await listCollections(page, search, source, allocation, status, id),
  )
})

billingRouter.get("/payments/summary", async (_request, response) => {
  const { totals } = await billingOverview()
  response.set("Cache-Control", "private, no-store")
  response.json({
    collected: totals.collected,
    unallocated: totals.unallocated,
    allocated: new Prisma.Decimal(totals.collected)
      .minus(totals.unallocated)
      .toFixed(2),
  })
})

billingRouter.get("/overview", async (_request, response) => {
  response.set("Cache-Control", "private, no-store")
  response.json(await billingOverview())
})

billingRouter.get("/overview/export", async (request, response) => {
  const months = request.query.months ?? "6"
  if (months !== "3" && months !== "6") fail(400, "Invalid chart period")
  const { totals, performance, topClients, outstandingInvoices, activity } =
    await billingOverview()
  const rows = [
    ...[
      ["Total billed", totals.invoiced],
      ["Total collected", totals.collected],
      ["Outstanding receivables", totals.outstanding],
      ["Current receivables", totals.current],
      ["Overdue receivables", totals.overdue],
      ["Unallocated collections", totals.unallocated],
      ["Total expenses", totals.expenses],
      ["Net collections", totals.netCollections],
      ["Monthly expenses", totals.monthlyExpenses],
    ].map(([label, amount]) => ["Overview", "", "", label, "", amount]),
    ...performance.slice(-Number(months)).flatMap((row) => [
      [
        "Financial performance",
        row.month,
        "",
        "Collections",
        "",
        row.collections,
      ],
      ["Financial performance", row.month, "", "Expenses", "", row.expenses],
    ]),
    ...topClients.map((row) => [
      "Top client balances",
      "",
      "",
      row.clientName,
      "",
      row.balance,
    ]),
    ...outstandingInvoices.map((row) => [
      "Outstanding invoices",
      row.dueDate.toISOString().slice(0, 10),
      row.invoiceNumber,
      row.clientName,
      row.status,
      row.outstanding,
    ]),
    ...activity.map((row) => [
      "Recent activity",
      row.date.toISOString(),
      row.reference,
      row.description,
      row.status,
      row.amount,
    ]),
  ]
  response
    .set("Cache-Control", "private, no-store")
    .attachment("converyn-billing-overview.csv")
    .type("text/csv; charset=utf-8")
    .send(
      reportCsv(
        [
          "Section",
          "Date / period",
          "Reference",
          "Description",
          "Status",
          "Amount (PHP)",
        ],
        rows.map((cells) => ({ cells })),
      ),
    )
})

billingRouter.get("/settings", async (_request, response) => {
  response.set("Cache-Control", "private, no-store")
  response.json(await getBillingSettings())
})
billingRouter.patch("/settings", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid configuration")
  response.json({
    configuration: await updateBillingSettings(
      request.auth!.user.id,
      request.body as Record<string, unknown>,
    ),
  })
})
billingRouter.post("/payment-methods", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  response.status(201).json({
    method: await createPaymentMethod(
      request.auth!.user.id,
      request.body?.label,
    ),
  })
})
billingRouter.delete("/payment-methods/:id", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  await deletePaymentMethod(request.auth!.user.id, String(request.params.id))
  response.json({ ok: true })
})

const detailFilters: Record<string, Record<string, readonly string[]>> = {
  revenue: {
    clientId: [],
    status: ["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"],
  },
  collections: {
    source: [
      "Invoice payment",
      "Invoice refund",
      "Commencement",
      "Commencement refund",
    ],
    allocation: ["Allocated", "Unallocated"],
  },
  receivables: { clientId: [], status: ["CURRENT", "OVERDUE"] },
  "expense-summary": { category: [], projectId: [] },
}

function payrollReportQuery(request: Request) {
  const from = parseQueryString(request.query.from)
  const to = parseQueryString(request.query.to)
  const asOf = parseQueryString(request.query.asOf)
  const search = parseQueryString(request.query.search)
  const status = parseQueryString(request.query.status)
  const sortBy = parseQueryString(request.query.sortBy)
  const sortOrder = parseQueryString(request.query.sortOrder)
  if (
    from === null ||
    to === null ||
    asOf === null ||
    search === null ||
    search.length > 200 ||
    status === null ||
    (status && !payrollReportStatuses.includes(status)) ||
    sortBy === null ||
    sortOrder === null ||
    ((sortBy || sortOrder) &&
      (!isPayrollSortKey(sortBy) || !["asc", "desc"].includes(sortOrder)))
  )
    fail(400, "Invalid payroll report parameters")
  const sort =
    isPayrollSortKey(sortBy) && (sortOrder === "asc" || sortOrder === "desc")
      ? ({ key: sortBy, direction: sortOrder } as const)
      : undefined
  return { from, to, asOf, search, status, sort }
}

billingRouter.get("/overview/payroll-summary", async (request, response) => {
  if (!allowsAdminPage(request.auth!.user, "billing-reports", "read"))
    fail(403, "Billing Reports access is required")
  const { from, to, asOf } = payrollReportQuery(request)
  const { metrics, reporting, hasConfirmedPayouts, total } =
    await billingPayrollReport({ from, to, asOf })
  response.set("Cache-Control", "private, no-store")
  response.json({ metrics, reporting, hasConfirmedPayouts, total })
})

billingRouter.get("/reports/payroll/dashboard", async (request, response) => {
  const page = parsePage(request.query.page)
  if (page === null) fail(400, "Invalid report page")
  response.set("Cache-Control", "private, no-store")
  response.json(
    await billingPayrollReport({ ...payrollReportQuery(request), page }),
  )
})

billingRouter.get("/reports/payroll/export", async (request, response) => {
  const report = await billingPayrollReport(payrollReportQuery(request))
  const { from, to, asOf } = report.reporting
  const fields = [
    ...report.columns,
    "Approved revision",
    "Cutoff start",
    "Batch reference",
    "Verified settlement references",
    "Simulated successes",
    "Simulated pending",
    "Simulated failures",
    "Simulated successful amount",
    "Current discrepancies",
    "Report from",
    "Report to",
    "As-of date",
    "Approved payroll basis",
    "Confirmed run payouts basis",
    "Simulator basis",
  ]
  const rows = report.rows.map(({ id, cells, payroll }) => ({
    id,
    cells: [
      ...cells,
      payroll.revisionId,
      payroll.cutoffFrom,
      payroll.batchId ?? "",
      payroll.paymentReferences.join(", "),
      String(payroll.simulated.succeeded),
      String(payroll.simulated.pending),
      String(payroll.simulated.failed),
      payroll.simulatedAmount,
      String(payroll.discrepancies),
      from,
      to,
      asOf,
      "Payroll cutoff end date",
      "Linked verified settlements through as-of",
      "Test activity date within reporting period",
    ],
  }))
  response.set("Cache-Control", "private, no-store")
  response
    .attachment("converyn-payroll.csv")
    .type("text/csv; charset=utf-8")
    .send(reportCsv(fields, rows))
})

function cashPlanningQuery(request: Request) {
  const read = (key: string, allowed?: string[]) => {
    const value = parseQueryString(request.query[key])
    if (
      value === null ||
      value.length > 200 ||
      (value && allowed && !allowed.includes(value))
    )
      fail(400, "Invalid planning " + key)
    return value
  }
  return {
    from: read("from"),
    to: read("to"),
    search: read("search"),
    type: read("type", planningTypes),
    direction: read("direction", planningDirections),
    status: read("status", planningStatuses),
    sortBy: read("sortBy", planningSortKeys),
    sortOrder: read("sortOrder", ["asc", "desc"]),
  }
}

billingRouter.get(
  "/reports/cash-planning/dashboard",
  async (request, response) => {
    const page = parsePage(request.query.page)
    if (page === null) fail(400, "Invalid report page")
    response.set("Cache-Control", "private, no-store")
    response.json(
      await billingCashPlanning({ ...cashPlanningQuery(request), page }),
    )
  },
)

billingRouter.get(
  "/reports/cash-planning/export",
  async (request, response) => {
    const report = await billingCashPlanning(cashPlanningQuery(request))
    const { from, to, asOf, effectiveFrom, effectiveTo } = report.reporting
    const columns = [
      ...report.columns,
      "Included in projection",
      "Selected From",
      "Selected To",
      "Effective From",
      "Effective To",
      "Observed On",
      "Expected-date basis and limitations",
      "Contractual invoice due date",
    ]
    const rows = report.rows.map((row) => ({
      cells: [
        ...row.cells,
        row.included ? "Yes" : "No",
        from,
        to,
        effectiveFrom,
        effectiveTo,
        asOf,
        planningBasis,
        row.contractualDueDate ?? "",
      ],
    }))
    response.set("Cache-Control", "private, no-store")
    response
      .attachment("converyn-cash-planning.csv")
      .type("text/csv; charset=utf-8")
      .send(reportCsv(columns, rows))
  },
)
function projectFinancialQuery(request: Request) {
  const read = (key: string, allowed?: string[]) => {
    const value = parseQueryString(request.query[key])
    if (
      value === null ||
      value.length > 200 ||
      (value && allowed && !allowed.includes(value))
    )
      fail(400, "Invalid project report " + key)
    return value
  }
  const clientId = read("clientId")
  if (clientId && !isRecordId(clientId)) fail(400, "Invalid client")
  return {
    from: read("from"),
    to: read("to"),
    clientId,
    search: read("search"),
    sortBy: read("sortBy", projectFinancialSortKeys),
    sortOrder: read("sortOrder", ["asc", "desc"]),
  }
}

const projectFinancialPath = "/reports/project-financial-performance"
billingRouter.get(
  projectFinancialPath + "/dashboard",
  async (request, response) => {
    const page = parsePage(request.query.page)
    if (page === null) fail(400, "Invalid report page")
    response.set("Cache-Control", "private, no-store")
    response.json(
      await billingProjectFinancial({
        ...projectFinancialQuery(request),
        page,
      }),
    )
  },
)
billingRouter.get(
  projectFinancialPath + "/projects/:projectId",
  async (request, response) => {
    const projectId = String(request.params.projectId)
    if (!isRecordId(projectId)) fail(400, "Invalid project")
    const result = await billingProjectFinancial({
      ...projectFinancialQuery(request),
      search: "",
      clientId: "",
      projectId,
    })
    if (!result.detail)
      fail(404, "No attributed financial activity for this project")
    response.set("Cache-Control", "private, no-store")
    response.json(result.detail)
  },
)
billingRouter.get(
  projectFinancialPath + "/export",
  async (request, response) => {
    const query = projectFinancialQuery(request)
    const report = await billingProjectFinancial(query)
    const columns = [
      "Project ID",
      "Project Reference",
      ...report.columns,
      "From",
      "To",
      "Reporting Basis and Limitations",
    ]
    const rows = report.rows.map(({ id, reference, cells }) => ({
      cells: [
        id,
        reference,
        ...cells,
        query.from,
        query.to,
        projectFinancialBasis,
      ],
    }))
    response.set("Cache-Control", "private, no-store")
    response
      .attachment("converyn-project-financial-performance.csv")
      .type("text/csv; charset=utf-8")
      .send(reportCsv(columns, rows))
  },
)

function reportQuery(request: Request) {
  const kind = String(request.params.kind)
  if (!Object.hasOwn(detailFilters, kind)) fail(404, "Report not found")
  const from = parseQueryString(request.query.from)
  const to = parseQueryString(request.query.to)
  if (from === null || to === null) fail(400, "Invalid report date range")
  const filters: Record<string, string> = {}
  for (const key of [
    "search",
    "clientId",
    "status",
    "source",
    "allocation",
    "category",
    "projectId",
  ]) {
    const value = parseQueryString(request.query[key])
    const allowed = key === "search" ? [] : detailFilters[kind][key]
    if (
      value === null ||
      value.length > 200 ||
      (value && (!allowed || (allowed.length && !allowed.includes(value))))
    )
      fail(400, "Invalid report filter")
    filters[key] = value
  }
  const sortBy = parseQueryString(request.query.sortBy)
  const sortOrder = parseQueryString(request.query.sortOrder)
  let sort: RevenueSort | ExpenseSort | undefined
  if (sortBy !== "" || sortOrder !== "") {
    if (!sortBy || (sortOrder !== "asc" && sortOrder !== "desc"))
      fail(400, "Invalid report sort")
    if (kind === "revenue" && isRevenueSortKey(sortBy))
      sort = { key: sortBy, direction: sortOrder }
    else if (kind === "expense-summary" && isExpenseSortKey(sortBy))
      sort = { key: sortBy, direction: sortOrder }
    else fail(400, "Invalid report sort")
  }
  return { kind, from, to, filters, sort }
}

billingRouter.get("/reports/:kind/dashboard", async (request, response) => {
  const { kind, from, to, filters, sort } = reportQuery(request)
  const page = parsePage(request.query.page)
  if (page === null) fail(400, "Invalid report page")
  response.set("Cache-Control", "private, no-store")
  response.json(await billingDashboard(kind, from, to, filters, page, sort))
})

billingRouter.get("/reports/:kind/export", async (request, response) => {
  const { kind, from, to, filters, sort } = reportQuery(request)
  const report = await billingDashboard(
    kind,
    from,
    to,
    filters,
    undefined,
    sort,
  )
  response.set("Cache-Control", "private, no-store")
  response
    .attachment(`converyn-${kind}.csv`)
    .type("text/csv; charset=utf-8")
    .send(reportCsv(report.columns, report.rows))
})

billingRouter.get("/reports/:kind", async (request, response) => {
  const from = parseQueryString(request.query.from)
  const to = parseQueryString(request.query.to)
  if (from === null || to === null) fail(400, "Invalid report date range")
  response.set("Cache-Control", "private, no-store")
  response.json(await billingReport(String(request.params.kind), from, to))
})

const vendorBillId = (value: unknown) => {
  if (!isRecordId(value)) fail(400, "Invalid vendor bill reference")
  return value
}

function vendorBillWriter(request: Request) {
  const actor = request.auth!.user
  if (
    actor.role !== "ADMIN" ||
    !hasBillingCapability(actor, BillingCapability.MANAGE)
  )
    fail(403, "Vendor bill management access is required")
  return actor.id
}

billingRouter.use("/vendor-bills", (request, response, next) => {
  const actor = request.auth!.user
  const action = ["GET", "HEAD"].includes(request.method)
    ? "read"
    : request.method === "POST" && request.path === "/"
      ? "create"
      : "edit"
  if (
    !["ADMIN", "SUPERADMIN"].includes(actor.role) ||
    !allowsAdminPage(actor, "billing-vendor-bills", action, false)
  )
    fail(403, "Vendor bill access is required")
  response.set("Cache-Control", "private, no-store")
  next()
})

billingRouter.get("/vendor-bills", async (request, response) => {
  const id = parseQueryString(request.query.id)
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  const state = parseQueryString(request.query.state)
  if (
    id === null ||
    id.length > 200 ||
    page === null ||
    search === null ||
    search.length > 200 ||
    (state !== "" &&
      state !== "DRAFT" &&
      state !== "OPEN" &&
      state !== "VOIDED")
  )
    fail(400, "Invalid vendor bill filters")
  response.json(await listVendorBills(page, search, state, id))
})
billingRouter.get("/vendor-bills/vendors", async (request, response) => {
  const search = parseQueryString(request.query.search)
  if (search === null || search.length > 200) fail(400, "Invalid vendor search")
  response.json(await findBillingVendors(search))
})
billingRouter.get("/vendor-bills/:id/document", async (request, response) => {
  const file = await vendorBillDocument(vendorBillId(request.params.id))
  response
    .set("X-Content-Type-Options", "nosniff")
    .attachment(file.name)
    .type(file.mimeType)
    .send(Buffer.from(file.data))
})
billingRouter.get(
  "/vendor-bills/:id/payments/:paymentId/evidence",
  async (request, response) => {
    const file = await vendorPaymentEvidence(
      vendorBillId(request.params.id),
      vendorBillId(request.params.paymentId),
    )
    response
      .set("X-Content-Type-Options", "nosniff")
      .attachment(file.name)
      .type(file.mimeType)
      .send(Buffer.from(file.data))
  },
)
billingRouter.post("/vendor-bills", async (request, response) => {
  response
    .status(201)
    .json(await saveVendorBill(vendorBillWriter(request), request.body ?? {}))
})
billingRouter.patch("/vendor-bills/:id", async (request, response) => {
  response.json(
    await saveVendorBill(
      vendorBillWriter(request),
      request.body ?? {},
      vendorBillId(request.params.id),
    ),
  )
})
for (const action of ["confirm", "void", "due-date"] as const) {
  billingRouter.post(
    "/vendor-bills/:id/" + action,
    async (request, response) => {
      response.json(
        await changeVendorBill(
          vendorBillWriter(request),
          vendorBillId(request.params.id),
          action,
          request.body ?? {},
        ),
      )
    },
  )
}
billingRouter.post("/vendor-bills/:id/payments", async (request, response) => {
  const result = await recordVendorBillPayment(
    vendorBillWriter(request),
    vendorBillId(request.params.id),
    request.body ?? {},
  )
  response.status(result.created ? 201 : 200).json(result)
})
billingRouter.post(
  "/vendor-bills/:id/payments/:paymentId/reverse",
  async (request, response) => {
    response.json(
      await reverseVendorBillPayment(
        vendorBillWriter(request),
        vendorBillId(request.params.id),
        vendorBillId(request.params.paymentId),
        request.body ?? {},
      ),
    )
  },
)

billingRouter.get(
  ["/expense-projects", "/vendor-bills/projects"],
  async (request, response) => {
    const search = parseQueryString(request.query.search)
    if (search === null || search.length > 100)
      fail(400, "Invalid project search")
    response.set("Cache-Control", "private, no-store")
    const projects = await getPrisma()!.project.findMany({
      where: { name: { contains: search, mode: "insensitive" } },
      select: billingProjectLabelSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 25,
    })
    response.json(
      projects.map((project) => ({
        id: project.id,
        name: project.name,
        label: billingProjectLabel(project),
      })),
    )
  },
)

billingRouter.get("/expenses/:id/receipt", async (request, response) => {
  const receipt = await readExpenseReceipt(String(request.params.id))
  response.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  })
  response
    .attachment(receipt.name)
    .type(receipt.mimeType)
    .send(Buffer.from(receipt.data))
})

billingRouter.get("/expenses", async (request, response) => {
  const id = parseQueryString(request.query.id)
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  const category = parseQueryString(request.query.category)
  const projectId = parseQueryString(request.query.projectId)
  const from = parseQueryString(request.query.from)
  const to = parseQueryString(request.query.to)
  if (
    id === null ||
    id.length > 200 ||
    page === null ||
    search === null ||
    category === null ||
    projectId === null ||
    (projectId !== "" && !isRecordId(projectId)) ||
    from === null ||
    to === null ||
    search.length > 200 ||
    category.length > 100
  )
    fail(400, "Invalid expense filters")
  response.set("Cache-Control", "private, no-store")
  response.json(
    await listExpenses(page, search, category, from, to, projectId, id),
  )
})
billingRouter.post("/expenses", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid expense")
  const { expense, created } = await createExpense(
    request.auth!.user.id,
    request.body as Record<string, unknown>,
  )
  response.status(created ? 201 : 200).json({ expense })
})
billingRouter.patch("/expenses/:id", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid expense")
  response.json({
    expense: await editExpense(
      String(request.params.id),
      request.auth!.user.id,
      request.body as Record<string, unknown>,
    ),
  })
})
billingRouter.delete("/expenses/:id", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  await deleteExpense(
    String(request.params.id),
    request.auth!.user.id,
    request.body?.version,
  )
  response.json({ ok: true })
})

billingRouter.get("/invoice-clients", async (_request, response) => {
  const rows = await getPrisma()!.invoice.findMany({
    distinct: ["clientId"],
    select: {
      clientId: true,
      client: { select: { fullName: true, email: true } },
    },
    orderBy: { clientId: "asc" },
  })
  response.set("Cache-Control", "private, no-store")
  response.json(
    rows
      .map(({ clientId, client }) => ({
        id: clientId,
        label: client.fullName || client.email,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  )
})

billingRouter.get("/invoices", async (request, response) => {
  const id = parseQueryString(request.query.id)
  const page = parsePage(request.query.page)
  const search = parseQueryString(request.query.search)
  const status = parseQueryString(request.query.status)
  const clientId = parseQueryString(request.query.clientId)
  const due = parseQueryString(request.query.due)
  if (
    id === null ||
    id.length > 200 ||
    page === null ||
    search === null ||
    search.length > 200 ||
    status === null ||
    ![
      "",
      "DRAFT",
      "ISSUED",
      "CANCELLED",
      "PAID",
      "PARTIALLY_PAID",
      "OVERDUE",
    ].includes(status) ||
    clientId === null ||
    clientId.length > 200 ||
    due === null ||
    !["", "PAST", "NEXT_30"].includes(due)
  )
    fail(400, "Invalid invoice search")
  const today = manilaCalendarDay()
  const end = new Date(today.getTime() + 30 * 86400000)
  const derived = ["PAID", "PARTIALLY_PAID", "OVERDUE"].includes(status)
  const where: Prisma.InvoiceWhereInput = {
    ...(id ? { id } : {}),
    ...(status
      ? {
          status: (derived ? "ISSUED" : status) as
            "DRAFT" | "ISSUED" | "CANCELLED",
        }
      : {}),
    ...(clientId ? { clientId } : {}),
    ...(due === "PAST"
      ? { dueDate: { lt: today } }
      : due === "NEXT_30"
        ? { dueDate: { gte: today, lte: end } }
        : {}),
    ...(search
      ? {
          OR: [
            { invoiceNumber: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            {
              client: { fullName: { contains: search, mode: "insensitive" } },
            },
            { client: { email: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  }
  if (derived) {
    const matches = await getPrisma()!.invoice.findMany({
      where,
      select: {
        id: true,
        total: true,
        currency: true,
        status: true,
        dueDate: true,
        payments: { select: { amount: true } },
        workflowPayment: { select: invoiceWorkflowPaymentSelect },
      },
    })
    where.id = {
      in: matches
        .filter((invoice) => invoiceSummary(invoice).displayStatus === status)
        .map((invoice) => invoice.id),
    }
  }
  const result = await paginate(page, {
    rows: (db, window) =>
      db.invoice.findMany({
        where,
        ...window,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          client: {
            select: { id: true, email: true, fullName: true },
          },
          request: {
            select: {
              id: true,
              title: true,
              referenceNumber: true,
              service: { select: { name: true } },
              status: true,
              ...invoiceBookingTermsSelect,
              project: { select: { id: true, name: true } },
            },
          },
          payments: true,
          workflowPayment: true,
          project: { select: { name: true } },
          checkouts: heldCaptureArgs,
          _count: {
            select: {
              checkouts: { where: { isTest: false, status: "PENDING" } },
            },
          },
        },
      }),
    count: (db) => db.invoice.count({ where }),
  })
  const balances = await readBookingPayableBalances(
    getPrisma()!,
    result.rows.map(({ requestId }) => requestId),
  )
  response.set("Cache-Control", "private, no-store")
  response.json({
    ...result,
    rows: result.rows.map(({ checkouts, _count, ...invoice }) => {
      const { request } = invoice
      const snapshot =
        invoice.status === "ISSUED" &&
        invoice.issuedSnapshot &&
        typeof invoice.issuedSnapshot === "object" &&
        !Array.isArray(invoice.issuedSnapshot)
          ? invoice.issuedSnapshot
          : null
      const snapshotValue = (key: string) =>
        snapshot && typeof snapshot[key] === "string"
          ? (snapshot[key] as string)
          : null
      const clientName =
        snapshot &&
        Object.hasOwn(snapshot, "clientName") &&
        snapshot.clientName === null
          ? null
          : (snapshotValue("clientName") ?? invoice.client.fullName)
      const currencyOnHold =
        invoice.status === "ISSUED" &&
        invoiceCurrencyOnHold(invoice.currency, invoice.request)
      const summary = invoiceSummary(invoice)
      return {
        ...invoice,
        bookingClosed: bookingClosedForBilling(request.status),
        currencyOnHold,
        payableBalance: invoicePayableBalance(
          summary.outstanding,
          balances.get(invoice.requestId),
          currencyOnHold || invoice.status === "CANCELLED",
        ),
        projectName: invoice.projectId
          ? (snapshotValue("projectName") ?? invoice.project?.name ?? null)
          : null,
        itemization:
          snapshot && Object.hasOwn(snapshot, "itemization")
            ? snapshot.itemization
            : invoice.itemization,
        client: {
          ...invoice.client,
          fullName: clientName,
          email: snapshotValue("clientEmail") ?? invoice.client.email,
        },
        request: {
          id: request.id,
          referenceNumber: request.referenceNumber,
          status: request.status,
          currency: request.currency,
          title: snapshotValue("requestTitle") ?? invoice.request.title,
          service: {
            name: snapshotValue("serviceName") ?? invoice.request.service.name,
          },
          project: invoice.request.project
            ? {
                ...invoice.request.project,
                name:
                  snapshotValue("projectName") ?? invoice.request.project.name,
              }
            : null,
        },
        heldCaptures: checkouts.map(heldCaptureSummary),
        payments: invoice.payments.map((payment) => ({
          ...payment,
          commencementCredit: Boolean(
            creditedPaymentId(payment.xenditReference),
          ),
        })),
        hasPostedCollections: hasPostedInvoiceCollections(invoice.payments),
        hasNetCollections: hasNetInvoiceCollections(invoice.payments),
        /** A live checkout may still capture; held captures wait for it. */
        checkoutPending: _count.checkouts > 0,
        ...summary,
      }
    }),
  })
})

billingRouter.get(
  "/invoices/:id/collection-schedule",
  async (request, response) => {
    const actor = request.auth!.user
    if (actor.role !== "ADMIN" && actor.role !== "SUPERADMIN")
      fail(403, "Invoice collection schedule access is required")
    response.set("Cache-Control", "private, no-store")
    response.json(
      await readInvoiceCollectionSchedule(String(request.params.id)),
    )
  },
)

billingRouter.patch(
  "/invoices/:id/collection-schedule",
  async (request, response) => {
    const actor = request.auth!.user
    if (
      actor.role !== "ADMIN" ||
      !hasBillingCapability(actor, BillingCapability.MANAGE)
    )
      fail(403, "Invoice collection schedule management access is required")
    response.set("Cache-Control", "private, no-store")
    response.json(
      await updateInvoiceCollectionSchedule(
        String(request.params.id),
        actor.id,
        request.body,
      ),
    )
  },
)

billingRouter.get("/invoices/:id/delivery", async (request, response) => {
  const id = String(request.params.id)
  const page = parsePage(request.query.page)
  if (!isRecordId(id) || page === null)
    fail(400, "Invalid invoice delivery query")
  response.set("Cache-Control", "private, no-store")
  response.json(await invoiceDeliveryHistory(id, page))
})
billingRouter.post("/invoices/:id/delivery", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  response.set("Cache-Control", "private, no-store")
  const result = await sendInvoiceLocally(
    String(request.params.id),
    request.auth!.user.id,
    request.body?.key,
    request.body?.recipient,
  )
  response.json({ outcome: result?.outcome, failure: result?.failure })
})

billingRouter.get("/invoices/:id/pdf", async (request, response) => {
  const invoice = await readInvoiceDocument(String(request.params.id))
  response.set("Cache-Control", "private, no-store")
  response
    .attachment(invoice.invoiceNumber + ".pdf")
    .type("application/pdf")
    .send(Buffer.from(renderInvoicePdf(invoice)))
})

billingRouter.post("/invoices", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid invoice")
  const { invoice, created } = await createInvoiceDraft(
    request.auth!.user.id,
    request.body as Record<string, unknown>,
  )
  response.status(created ? 201 : 200).json({ invoice })
})

billingRouter.patch("/invoices/:id", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid invoice")
  response.json({
    invoice: await editInvoice(
      String(request.params.id),
      request.auth!.user.id,
      request.body as Record<string, unknown>,
    ),
  })
})

billingRouter.post("/invoices/:id/payments", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  )
    fail(400, "Invalid payment")
  const result = await recordInvoicePayment(
    String(request.params.id),
    request.auth!.user.id,
    request.body as Record<string, unknown>,
  )
  response.status(result.created ? 201 : 200).json(result)
})

billingRouter.post("/invoices/:id/commencement", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  const result = await allocateCommencement(
    String(request.params.id),
    request.auth!.user.id,
    request.body?.workflowPaymentId,
  )
  response.json(result)
})

billingRouter.get("/invoices/:id/commencement", async (request, response) => {
  response.set("Cache-Control", "private, no-store")
  response.json({
    payment: await eligibleCommencement(String(request.params.id)),
  })
})

billingRouter.post(
  "/invoices/:id/checkouts/:checkoutId/apply",
  async (request, response) => {
    if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
      fail(403, "Billing management access is required")
    response.json(
      await applyHeldInvoiceCapture(
        String(request.params.id),
        String(request.params.checkoutId),
        request.auth!.user.id,
      ),
    )
  },
)

billingRouter.post("/invoices/:id/cancel", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  response.json({
    invoice: await cancelInvoice(
      String(request.params.id),
      request.auth!.user.id,
      request.body?.version,
    ),
  })
})

billingRouter.post("/invoices/:id/issue", async (request, response) => {
  if (!hasBillingCapability(request.auth!.user, BillingCapability.MANAGE))
    fail(403, "Billing management access is required")
  response.json({
    invoice: await issueInvoice(
      String(request.params.id),
      request.auth!.user.id,
      request.body?.version,
    ),
  })
})
import { guardAdminPages } from "../auth/admin-page.middleware.js"
import { billingPageGrants } from "../auth/finance-page-access.js"
