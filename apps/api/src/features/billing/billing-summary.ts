import { Prisma, type InvoiceStatus } from "../../generated/prisma/client.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import {
  isSandboxWorkflowPayment,
  remainingCapturedAmount,
} from "../request-workflow/workflow-payment.js"

export const invoiceWorkflowPaymentSelect = {
  amount: true,
  refundedAmount: true,
  isTest: true,
  status: true,
  currency: true,
  reference: true,
  verifiedById: true,
} satisfies Prisma.WorkflowPaymentSelect

type InvoiceAmounts = {
  total: Prisma.Decimal
  currency: string
  status: InvoiceStatus
  dueDate: Date
  payments: { amount: Prisma.Decimal }[]
  workflowPayment: Prisma.WorkflowPaymentGetPayload<{
    select: typeof invoiceWorkflowPaymentSelect
  }> | null
}
export function recognizedCommencement(invoice: InvoiceAmounts) {
  const payment = invoice.workflowPayment
  return payment?.status === "VERIFIED" &&
    payment.currency === invoice.currency &&
    payment.amount.gt(0) &&
    !isSandboxWorkflowPayment(payment)
    ? payment
    : null
}
export function invoiceSummary(invoice: InvoiceAmounts, now = new Date()) {
  const commencement = recognizedCommencement(invoice)
  const collected = invoice.payments
    .reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0))
    .plus(commencement ? remainingCapturedAmount(commencement) : 0)
  const outstanding = invoice.total.minus(collected)
  const displayStatus =
    invoice.status !== "ISSUED"
      ? invoice.status
      : outstanding.lte(0)
        ? "PAID"
        : invoice.dueDate < manilaCalendarDay(now)
          ? "OVERDUE"
          : collected.gt(0)
            ? "PARTIALLY_PAID"
            : "ISSUED"
  return {
    total: invoice.total.toFixed(2),
    collected: collected.toFixed(2),
    outstanding: outstanding.toFixed(2),
    displayStatus,
  }
}

export function summarizeReceivables<
  T extends Pick<InvoiceAmounts, "status" | "dueDate">,
>(
  invoices: { invoice: T; summary: ReturnType<typeof invoiceSummary> }[],
  today: Date,
  from?: Date,
  to?: Date,
) {
  const zero = () => new Prisma.Decimal(0)
  let outstanding = zero()
  let overdue = zero()
  const aging = [zero(), zero(), zero(), zero()]
  const open = invoices.flatMap(({ invoice, summary }) => {
    const balance = new Prisma.Decimal(summary.outstanding)
    if (invoice.status !== "ISSUED" || balance.lte(0)) return []
    const daysPastDue = Math.max(
      0,
      Math.floor((today.getTime() - invoice.dueDate.getTime()) / 86400000),
    )
    outstanding = outstanding.plus(balance)
    if (daysPastDue > 0) overdue = overdue.plus(balance)
    const bucket =
      daysPastDue <= 30 ? 0 : daysPastDue <= 60 ? 1 : daysPastDue <= 90 ? 2 : 3
    aging[bucket] = aging[bucket].plus(balance)
    return [{ invoice, summary, balance, daysPastDue }]
  })
  const balances =
    from || to
      ? open.filter(
          ({ invoice: { dueDate } }) =>
            (!from || dueDate >= from) && (!to || dueDate <= to),
        )
      : open
  return {
    outstanding,
    overdue,
    aging,
    openCount: open.length,
    balances,
    dueDateOutstanding:
      from || to
        ? balances
            .reduce((total, { balance }) => total.plus(balance), zero())
            .toFixed(2)
        : null,
  }
}
