import { outstandingVendorBills } from "./vendor-bills.js"
import { Prisma } from "../../generated/prisma/client.js"
import { readTransaction } from "../../lib/database-read.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { invoiceWorkflowPaymentSelect } from "./billing-summary.js"
import { billingPayrollReport } from "./billing-payroll-report.js"
import { invoiceBookingTermsSelect } from "./invoice-currency.js"
import { paymentDate } from "./billing-writes.js"
import {
  allocateInvoiceReceivables,
  readBookingPayableBalances,
} from "./booking-collections.js"
import { payrollRemittanceObligations } from "../payroll/payroll-agency-obligations.js"

const zero = new Prisma.Decimal(0)
const day = (date: Date) => date.toISOString().slice(0, 10)
const dayMs = 86400000
export const planningTypes = [
  "Client invoice",
  "Approved payroll",
  "Payroll remittance",
  "Vendor bill",
]
export const planningDirections = ["Inflow", "Outflow"]
export const planningStatuses = [
  "Upcoming",
  "Due today",
  "Overdue",
  "Unscheduled",
]
export const planningSortKeys = ["expectedDate", "amount", "reference"]
export const planningBasis =
  "Collections use expected dates when set and contractual invoice due dates otherwise. The remaining agreed booking balance is assigned to invoices by earliest collection date. Net payroll uses expected payment dates from approved payroll schedules. Payroll remittances are listed as unscheduled. Vendor bills use outstanding verified balances by due date. Overdue and unscheduled balances are outside the dated projection. Simulator activity is excluded."

type Activity = {
  id: string
  date: string
  reference: string
  description: string
  type: string
  direction: string
  amount: Prisma.Decimal
  verifiedSettlements: string
  status: string
  included: boolean
  cutoff?: string
  schedulingBasis: string
  contractualDueDate?: string
}

export async function billingCashPlanning({
  from,
  to,
  search,
  type,
  direction,
  status,
  sortBy,
  sortOrder,
  page,
}: {
  from: string
  to: string
  search: string
  type: string
  direction: string
  status: string
  sortBy: string
  sortOrder: string
  page?: number
}) {
  const now = new Date()
  const today = manilaCalendarDay(now)
  const observedOn = day(today)
  const start = from ? paymentDate(from, "start date") : today
  const end = to
    ? paymentDate(to, "end date")
    : new Date(today.getTime() + 29 * dayMs)
  if (start > end) fail(400, "Invalid planning date range")
  const effectiveFrom = day(start < today ? today : start)
  const effectiveTo = day(end)
  const cutoff = end < today ? today : end
  const [{ invoices, bookingBalances }, payroll, vendorBills, remittances] =
    await Promise.all([
      readTransaction(async (tx) => {
        const invoices = await tx.invoice.findMany({
          where: {
            status: "ISSUED",
            currency: "PHP",
            OR: [
              {
                collectionSchedule: {
                  is: { expectedCollectionDate: { lte: cutoff } },
                },
              },
              {
                dueDate: { lt: new Date(cutoff.getTime() + dayMs) },
                OR: [
                  { collectionSchedule: { is: null } },
                  {
                    collectionSchedule: {
                      is: { expectedCollectionDate: null },
                    },
                  },
                ],
              },
            ],
          },
          select: {
            id: true,
            requestId: true,
            invoiceNumber: true,
            dueDate: true,
            collectionSchedule: { select: { expectedCollectionDate: true } },
            status: true,
            currency: true,
            total: true,
            payments: { select: { amount: true } },
            workflowPayment: { select: invoiceWorkflowPaymentSelect },
            client: { select: { fullName: true } },
            request: { select: invoiceBookingTermsSelect },
          },
        })
        const bookingBalances = await readBookingPayableBalances(
          tx,
          invoices.map(({ requestId }) => requestId),
        )
        return { invoices, bookingBalances }
      }),
      billingPayrollReport({
        from: "0001-01-01",
        to: "9999-12-31",
        asOf: observedOn,
      }),
      outstandingVendorBills(),
      readTransaction((tx) =>
        payrollRemittanceObligations(tx, { asOf: today }),
      ),
    ])
  const records: Activity[] = []
  let expected = zero
  let overdue = zero
  let unscheduled = zero
  let scheduled = zero
  let payrollOverdue = zero
  let remittanceUnscheduled = zero
  let vendorScheduled = zero
  let vendorOverdue = zero
  let vendorUnscheduled = zero
  const outflowBuckets = new Map<string, Prisma.Decimal>()
  const buckets = new Map<string, Prisma.Decimal>()
  const monthly =
    (end.getTime() - Math.max(today.getTime(), start.getTime())) / dayMs > 30
  const collectionDate = (invoice: (typeof invoices)[number]) =>
    invoice.collectionSchedule?.expectedCollectionDate ?? invoice.dueDate
  for (const {
    invoice,
    summary,
    receivable: amount,
  } of allocateInvoiceReceivables(
    invoices,
    bookingBalances,
    now,
    collectionDate,
  )) {
    if (amount.lte(0)) continue
    const date = day(collectionDate(invoice))
    const pastDue = date < observedOn
    const included = date >= effectiveFrom && date <= effectiveTo
    if (!pastDue && !included) continue
    const scheduledDate = invoice.collectionSchedule?.expectedCollectionDate
    if (pastDue) overdue = overdue.plus(amount)
    else {
      expected = expected.plus(amount)
      const key = monthly ? date.slice(0, 7) : date
      buckets.set(key, (buckets.get(key) ?? zero).plus(amount))
    }
    records.push({
      id: invoice.id,
      date,
      reference: invoice.invoiceNumber,
      description: invoice.client.fullName || "Client invoice",
      type: "Client invoice",
      direction: "Inflow",
      amount,
      verifiedSettlements: summary.collected,
      schedulingBasis: scheduledDate
        ? "Manually scheduled"
        : "Invoice due date",
      contractualDueDate: day(invoice.dueDate),
      status: pastDue
        ? "Overdue"
        : date === observedOn
          ? "Due today"
          : "Upcoming",
      included,
    })
  }
  for (const { id, payroll: obligation } of payroll.rows) {
    const amount = new Prisma.Decimal(obligation.outstanding)
    if (!amount.gt(0)) continue
    const date = obligation.expectedPaymentDate ?? ""
    const included = date !== "" && date >= effectiveFrom && date <= effectiveTo
    const { schedulingStatus } = obligation
    if (schedulingStatus === "Scheduled" && !included) continue
    if (schedulingStatus === "Unscheduled")
      unscheduled = unscheduled.plus(amount)
    if (schedulingStatus === "Overdue")
      payrollOverdue = payrollOverdue.plus(amount)
    if (included) {
      scheduled = scheduled.plus(amount)
      const key = monthly ? date.slice(0, 7) : date
      outflowBuckets.set(key, (outflowBuckets.get(key) ?? zero).plus(amount))
    }
    records.push({
      id,
      date,
      reference: obligation.reference,
      description: obligation.cutoffLabel,
      type: "Approved payroll",
      direction: "Outflow",
      amount,
      status:
        schedulingStatus === "Scheduled"
          ? date === observedOn
            ? "Due today"
            : "Upcoming"
          : schedulingStatus,
      verifiedSettlements: obligation.confirmed,
      included,
      cutoff: obligation.cutoffTo,
      schedulingBasis: date
        ? "Payroll payment schedule"
        : "No expected payment date",
    })
  }

  for (const entry of remittances) {
    if (!entry.outstanding.gt(0)) continue
    remittanceUnscheduled = remittanceUnscheduled.plus(entry.outstanding)
    records.push({
      id: entry.id,
      date: "",
      reference: entry.run.reference,
      description:
        entry.category === "EXTERNAL_LOAN"
          ? `${entry.recipient} (external loan)`
          : entry.recipient,
      type: "Payroll remittance",
      direction: "Outflow",
      amount: entry.outstanding,
      verifiedSettlements: entry.paid.toFixed(2),
      status: "Unscheduled",
      included: false,
      cutoff: day(entry.run.period.endDate),
      schedulingBasis: "No verified remittance schedule",
    })
  }

  for (const bill of vendorBills) {
    const date = bill.dueDate ? day(bill.dueDate) : ""
    const pastDue = date !== "" && date < observedOn
    const included = date !== "" && date >= effectiveFrom && date <= effectiveTo
    if (date && !pastDue && !included) continue
    if (!date) vendorUnscheduled = vendorUnscheduled.plus(bill.outstanding)
    else if (pastDue) vendorOverdue = vendorOverdue.plus(bill.outstanding)
    else if (included) {
      vendorScheduled = vendorScheduled.plus(bill.outstanding)
      const key = monthly ? date.slice(0, 7) : date
      outflowBuckets.set(
        key,
        (outflowBuckets.get(key) ?? zero).plus(bill.outstanding),
      )
    }
    records.push({
      id: bill.id,
      date,
      reference: bill.reference,
      description: bill.vendorName,
      type: "Vendor bill",
      direction: "Outflow",
      amount: bill.outstanding,
      verifiedSettlements: bill.paid.toFixed(2),
      schedulingBasis: date
        ? "Vendor bill due date"
        : "No vendor bill due date",
      status: !date
        ? "Unscheduled"
        : pastDue
          ? "Overdue"
          : date === observedOn
            ? "Due today"
            : "Upcoming",
      included,
    })
  }

  const term = search.trim().toLowerCase()
  const matching = records.filter(
    (row) =>
      (!type || row.type === type) &&
      (!direction || row.direction === direction) &&
      (!status || row.status === status) &&
      (!term ||
        [row.reference, row.description].some((value) =>
          value.toLowerCase().includes(term),
        )),
  )
  const group = (row: Activity) => (row.included ? 0 : row.date ? 1 : 2)
  matching.sort((a, b) => {
    const comparison =
      sortBy === "amount"
        ? a.amount.comparedTo(b.amount)
        : sortBy === "reference"
          ? a.reference.localeCompare(b.reference)
          : a.date.localeCompare(b.date)
    return (
      group(a) - group(b) ||
      (sortOrder === "desc" ? -comparison : comparison) ||
      a.reference.localeCompare(b.reference) ||
      a.id.localeCompare(b.id)
    )
  })
  const safePage = Math.min(
    page ?? 1,
    Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
  )
  const { skip, take } = pageWindow(safePage)
  const columns = [
    "Expected Date",
    "Reference",
    "Description",
    "Type",
    "Direction",
    "Outstanding Amount",
    "Planning Status",
    "Scheduling Basis",
  ]
  const expectedOutflows = scheduled.plus(vendorScheduled)
  return {
    reporting: {
      from: day(start),
      to: day(end),
      asOf: observedOn,
      effectiveFrom,
      effectiveTo,
      aggregation: monthly ? "monthly" : "daily",
    },
    columns,
    total: matching.length,
    page: safePage,
    pageSize: PAGE_SIZE,
    facets: {},
    rows: (page === undefined
      ? matching
      : matching.slice(skip, skip + take)
    ).map((row) => ({
      id: row.id,
      status: row.status,
      included: row.included,
      cutoff: row.cutoff,
      collectionBasis:
        row.direction === "Inflow" ? row.schedulingBasis : undefined,
      contractualDueDate: row.contractualDueDate,
      verifiedSettlements: row.verifiedSettlements,
      cells: [
        row.date,
        row.reference,
        row.description,
        row.type,
        row.direction,
        row.amount.toFixed(2),
        row.status,
        row.schedulingBasis,
      ],
    })),
    metrics: [
      {
        label: "Expected Inflows",
        value: expected.toFixed(2),
        money: true,
        description:
          "Collectible invoice balances by expected date or invoice due date",
      },
      {
        label: "Expected Outflows",
        value: expectedOutflows.toFixed(2),
        money: true,
        description: "Scheduled payroll and vendor balances in this window",
      },
      {
        label: "Projected Net Movement",
        value: expected.minus(expectedOutflows).toFixed(2),
        money: true,
        description: "Expected inflows minus expected outflows",
      },
    ],
    chartTitle: "Cash Flow Projection",
    breakdownTitle: "Financial obligations breakdown",
    series: ["Expected inflows", "Expected outflows"] as [string, string],
    chart: [...new Set([...buckets.keys(), ...outflowBuckets.keys()])]
      .sort()
      .map((label) => ({
        label,
        first: (buckets.get(label) ?? zero).toFixed(2),
        second: (outflowBuckets.get(label) ?? zero).toFixed(2),
      })),
    aging: [],
    breakdown: [
      {
        label: "Scheduled vendor obligations",
        value: vendorScheduled.toFixed(2),
      },
      { label: "Overdue vendor obligations", value: vendorOverdue.toFixed(2) },
      {
        label: "Unscheduled vendor obligations",
        value: vendorUnscheduled.toFixed(2),
      },
      { label: "Upcoming client collections", value: expected.toFixed(2) },
      { label: "Overdue client collections", value: overdue.toFixed(2) },
      { label: "Scheduled payroll outflows", value: scheduled.toFixed(2) },
      {
        label: "Overdue payroll obligations",
        value: payrollOverdue.toFixed(2),
      },
      {
        label: "Unscheduled payroll obligations",
        value: unscheduled.toFixed(2),
      },
      ...(remittances.length
        ? [
            {
              label: "Unscheduled payroll remittances",
              value: remittanceUnscheduled.toFixed(2),
            },
          ]
        : []),
    ],
  }
}
