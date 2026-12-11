import { recordedExpenseWhere } from "./recorded-expense.js"
import { Prisma } from "../../generated/prisma/client.js"
import { readTransaction } from "../../lib/database-read.js"
import {
  isSandboxWorkflowPayment,
  remainingCapturedAmount,
} from "../request-workflow/workflow-payment.js"
import { invoiceWorkflowPaymentSelect } from "./billing-summary.js"
import { invoiceBookingTermsSelect } from "./invoice-currency.js"
import {
  allocateInvoiceReceivables,
  readBookingPayableBalances,
} from "./booking-collections.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import {
  cashInvoicePayment,
  creditedPaymentId,
} from "./commencement-credits.js"

export async function billingOverview() {
  const {
    invoices,
    candidates,
    recentWorkflow,
    recentManual,
    expenses,
    bookingBalances,
  } = await readTransaction(async (prisma) => {
    const [invoices, candidates, recentWorkflow, recentManual, expenses] =
      await Promise.all([
        prisma.invoice.findMany({
          where: { status: "ISSUED", currency: "PHP" },
          include: {
            client: { select: { fullName: true, email: true } },
            request: { select: invoiceBookingTermsSelect },
            payments: { select: { amount: true, xenditReference: true } },
            workflowPayment: { select: invoiceWorkflowPaymentSelect },
          },
          orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        }),
        prisma.workflowPayment.findMany({
          where: {
            status: "VERIFIED",
            currency: "PHP",
            amount: { gt: prisma.workflowPayment.fields.refundedAmount },
            invoice: null,
          },
          include: {
            workflow: {
              select: {
                request: {
                  select: {
                    title: true,
                    client: { select: { fullName: true, email: true } },
                  },
                },
              },
            },
          },
          orderBy: [
            { verifiedAt: { sort: "desc", nulls: "last" } },
            { id: "desc" },
          ],
        }),
        prisma.workflowPayment.findMany({
          where: {
            status: "VERIFIED",
            currency: "PHP",
            amount: { gt: 0 },
            OR: [
              { invoice: null },
              { invoice: { status: "ISSUED" } },
              { invoice: { status: "CANCELLED" }, refundedAmount: { gt: 0 } },
            ],
          },
          include: {
            refunds: true,
            workflow: {
              select: {
                request: {
                  select: {
                    client: { select: { fullName: true, email: true } },
                  },
                },
              },
            },
          },
          orderBy: [
            { verifiedAt: { sort: "desc", nulls: "last" } },
            { id: "desc" },
          ],
        }),
        prisma.invoicePayment.findMany({
          where: {
            ...cashInvoicePayment,
            invoice: {
              status: { in: ["ISSUED", "CANCELLED"] },
              currency: "PHP",
            },
          },
          include: {
            invoice: {
              select: { client: { select: { fullName: true, email: true } } },
            },
          },
          orderBy: [{ paidAt: "desc" }, { id: "desc" }],
        }),
        prisma.expense.findMany({
          where: recordedExpenseWhere,
          orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
        }),
      ])
    const bookingBalances = await readBookingPayableBalances(
      prisma,
      invoices.map(({ requestId }) => requestId),
    )
    return {
      invoices,
      candidates,
      recentWorkflow,
      recentManual,
      expenses,
      bookingBalances,
    }
  })
  const credits = new Map<string, Prisma.Decimal>()
  for (const { payments } of invoices)
    for (const payment of payments) {
      const id = creditedPaymentId(payment.xenditReference)
      if (id) credits.set(id, payment.amount.plus(credits.get(id) ?? 0))
    }
  const unallocated = candidates
    .filter((payment) => !isSandboxWorkflowPayment(payment))
    .map((payment) => ({
      ...payment,
      available: remainingCapturedAmount(payment).minus(
        credits.get(payment.id) ?? 0,
      ),
    }))
    .filter(({ available }) => available.gt(0))
  const now = new Date()
  const today = manilaCalendarDay(now)
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1),
    )
    return {
      month: date.toISOString().slice(0, 7),
      billed: new Prisma.Decimal(0),
      collections: new Prisma.Decimal(0),
      expenses: new Prisma.Decimal(0),
    }
  })
  const addMonth = (
    date: Date | null,
    value: Prisma.Decimal,
    kind: "billed" | "collections" | "expenses",
    timestamp = false,
  ) => {
    if (!date) return
    const key = new Date(date.getTime() + (timestamp ? 8 * 3600000 : 0))
      .toISOString()
      .slice(0, 7)
    const month = months.find((entry) => entry.month === key)
    if (month) month[kind] = month[kind].plus(value)
  }
  let invoiced = new Prisma.Decimal(0),
    collected = new Prisma.Decimal(0),
    outstanding = new Prisma.Decimal(0),
    overdue = new Prisma.Decimal(0)
  const open = []
  const balancesByClient = new Map<
    string,
    { clientName: string; balance: Prisma.Decimal }
  >()
  const aging = [0, 1, 2, 3].map(() => new Prisma.Decimal(0))
  for (const {
    invoice,
    summary,
    receivable: balance,
  } of allocateInvoiceReceivables(invoices, bookingBalances, now)) {
    invoiced = invoiced.plus(invoice.total)
    addMonth(invoice.issueDate, invoice.total, "billed")
    collected = collected.plus(summary.collected)
    outstanding = outstanding.plus(balance)
    if (summary.displayStatus === "OVERDUE") overdue = overdue.plus(balance)
    if (balance.gt(0)) {
      const clientName = invoice.client.fullName || invoice.client.email
      const daysLate = Math.max(
        0,
        Math.floor((today.getTime() - invoice.dueDate.getTime()) / 86400000),
      )
      open.push({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        clientName,
        dueDate: invoice.dueDate,
        daysLate,
        total: invoice.total.toFixed(2),
        outstanding: balance.toFixed(2),
        status: summary.displayStatus,
      })
      const previousBalance = balancesByClient.get(invoice.clientId)?.balance
      balancesByClient.set(invoice.clientId, {
        clientName,
        balance: previousBalance ? previousBalance.plus(balance) : balance,
      })
      const bucket =
        daysLate <= 30 ? 0 : daysLate <= 60 ? 1 : daysLate <= 90 ? 2 : 3
      aging[bucket] = aging[bucket].plus(balance)
    }
  }
  for (const payment of unallocated)
    collected = collected.plus(payment.available)
  const recent = [
    ...recentWorkflow
      .filter(
        (payment) =>
          !isSandboxWorkflowPayment(payment) &&
          remainingCapturedAmount(payment).gt(0),
      )
      .slice(0, 5)
      .map((payment) => ({
        id: payment.id,
        source: "COMMENCEMENT",
        clientName:
          payment.workflow.request.client.fullName ||
          payment.workflow.request.client.email,
        amount: remainingCapturedAmount(payment).toFixed(2),
        paidAt: payment.verifiedAt,
        sandbox: false,
      })),
    ...recentManual.slice(0, 5).map((payment) => ({
      id: payment.id,
      source: "INVOICE",
      clientName:
        payment.invoice.client.fullName || payment.invoice.client.email,
      amount: payment.amount.toFixed(2),
      paidAt: payment.paidAt,
      sandbox: false,
    })),
  ]
    .sort(
      (a, b) =>
        (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0) ||
        b.id.localeCompare(a.id),
    )
    .slice(0, 5)
  const realWorkflow = recentWorkflow.filter(
    (payment) => !isSandboxWorkflowPayment(payment),
  )
  const totalExpenses = expenses.reduce(
    (sum, expense) => sum.plus(expense.amount),
    new Prisma.Decimal(0),
  )
  for (const row of realWorkflow) {
    addMonth(row.verifiedAt, row.amount, "collections", true)
    for (const refund of row.refunds)
      addMonth(refund.refundedAt, refund.amount.negated(), "collections", true)
  }
  for (const row of recentManual)
    addMonth(row.paidAt, row.amount, "collections")
  for (const row of expenses) addMonth(row.expenseDate, row.amount, "expenses")
  const activity = [
    ...invoices.map((row) => ({
      id: row.id,
      reference: row.invoiceNumber,
      description: row.client.fullName || row.client.email,
      type: "Invoice",
      amount: row.total.toFixed(2),
      status: "Issued",
      date: row.issueDate,
    })),
    ...recentManual.map((row) => ({
      id: row.id,
      reference: row.reference || row.id,
      description: row.invoice.client.fullName || row.invoice.client.email,
      // Xendit invoice refunds are stored as negative payments.
      type: row.amount.isNegative() ? "Refund" : "Payment",
      amount: row.amount.toFixed(2),
      status: row.amount.isNegative() ? "Refunded" : "Received",
      date: row.paidAt,
    })),
    ...realWorkflow
      .filter((row) => row.verifiedAt)
      .map((row) => ({
        id: row.id,
        reference: row.reference || row.id,
        description:
          row.workflow.request.client.fullName ||
          row.workflow.request.client.email,
        type: "Commencement",
        amount: row.amount.toFixed(2),
        status: "Verified",
        date: row.verifiedAt!,
      })),
    ...realWorkflow.flatMap((row) =>
      row.refunds.map((refund) => ({
        id: refund.id,
        reference: refund.id,
        description:
          row.workflow.request.client.fullName ||
          row.workflow.request.client.email,
        type: "Refund",
        amount: refund.amount.negated().toFixed(2),
        status: "Refunded",
        date: refund.refundedAt,
      })),
    ),
    ...expenses.map((row) => ({
      id: row.id,
      reference: row.reference || row.id,
      description: row.description,
      type: "Expense",
      amount: row.amount.toFixed(2),
      status: "Recorded",
      date: row.expenseDate,
    })),
  ]
    .sort(
      (a, b) => b.date.getTime() - a.date.getTime() || b.id.localeCompare(a.id),
    )
    .slice(0, 30)
  return {
    totals: {
      invoiced: invoiced.toFixed(2),
      collected: collected.toFixed(2),
      outstanding: outstanding.toFixed(2),
      overdue: overdue.toFixed(2),
      current: outstanding.minus(overdue).toFixed(2),
      unallocated: unallocated
        .reduce((sum, row) => sum.plus(row.available), new Prisma.Decimal(0))
        .toFixed(2),
      expenses: totalExpenses.toFixed(2),
      netCollections: collected.minus(totalExpenses).toFixed(2),
      monthlyExpenses: months[5].expenses.toFixed(2),
    },
    aging: aging.map((value) => value.toFixed(2)),
    performance: months.map((row) => ({
      month: row.month,
      billed: row.billed.toFixed(2),
      collections: row.collections.toFixed(2),
      expenses: row.expenses.toFixed(2),
      netCollections: row.collections.minus(row.expenses).toFixed(2),
    })),
    topClients: [...balancesByClient]
      .sort(
        ([idA, a], [idB, b]) =>
          b.balance.comparedTo(a.balance) || idA.localeCompare(idB),
      )
      .slice(0, 5)
      .map(([id, { clientName, balance }]) => ({
        id,
        clientName,
        balance: balance.toFixed(2),
      })),
    activity,
    outstandingInvoices: open.slice(0, 5),
    unallocated: unallocated.slice(0, 5).map((payment) => ({
      id: payment.id,
      amount: payment.available.toFixed(2),
      reference: payment.reference,
      clientName:
        payment.workflow.request.client.fullName ||
        payment.workflow.request.client.email,
      requestTitle: payment.workflow.request.title,
    })),
    recentPayments: recent,
  }
}
