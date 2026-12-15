import { randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"

// InvoicePayment stores the credit on the invoice. The original cash receipt
// remains the WorkflowPayment, so cash and booking totals exclude these rows.
export const commencementCreditPrefix = "commencement-credit:"
export const cashInvoicePayment = {
  OR: [
    { xenditReference: null },
    { NOT: { xenditReference: { startsWith: commencementCreditPrefix } } },
  ],
} satisfies Prisma.InvoicePaymentWhereInput

export function creditedPaymentId(reference: string | null) {
  return reference?.startsWith(commencementCreditPrefix)
    ? reference.slice(commencementCreditPrefix.length).split(":", 1)[0]
    : undefined
}

export function hasPostedInvoiceCollections(
  payments: { amount: Prisma.Decimal; xenditReference: string | null }[],
) {
  return (
    payments.some(
      ({ xenditReference }) => !creditedPaymentId(xenditReference),
    ) ||
    payments
      .reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0))
      .gt(0)
  )
}

export function hasNetInvoiceCollections(
  payments: { amount: Prisma.Decimal }[],
) {
  return !payments
    .reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0))
    .isZero()
}

function creditWhere(paymentId: string) {
  return {
    xenditReference: { startsWith: `${commencementCreditPrefix}${paymentId}:` },
  }
}

export async function appliedCommencementCredit(
  tx: Prisma.TransactionClient,
  paymentId: string,
) {
  const { _sum } = await tx.invoicePayment.aggregate({
    where: creditWhere(paymentId),
    _sum: { amount: true },
  })
  return _sum.amount ?? new Prisma.Decimal(0)
}

export async function postCommencementCredit(
  tx: Prisma.TransactionClient,
  {
    invoiceId,
    paymentId,
    actorId,
    amount,
    date,
    reversal,
  }: {
    invoiceId: string
    paymentId: string
    actorId: string
    amount: Prisma.Decimal
    date: Date
    reversal?: string
  },
) {
  const key = randomUUID()
  await tx.invoicePayment.create({
    data: {
      invoiceId,
      amount,
      paidAt: manilaCalendarDay(date),
      createdById: actorId,
      idempotencyKey: key,
      xenditReference: `${commencementCreditPrefix}${paymentId}:${invoiceId}:${reversal ? `refund:${reversal}` : key}`,
      methodLabel: reversal
        ? "Commencement credit reversal"
        : "Commencement credit",
    },
  })
}

/** Refunds consume unallocated funds first, then reverse the newest credits. */
export async function reverseRefundedCommencementCredits(
  tx: Prisma.TransactionClient,
  paymentId: string,
  netCapture: Prisma.Decimal,
  refund: { id: string; refundedAt: Date },
) {
  const entries = await tx.invoicePayment.findMany({
    where: creditWhere(paymentId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { invoiceId: true, amount: true, createdById: true },
  })
  let excess = entries.reduce(
    (sum, entry) => sum.plus(entry.amount),
    netCapture.negated(),
  )
  const balances = new Map<string, Prisma.Decimal>()
  for (const entry of entries)
    balances.set(
      entry.invoiceId,
      (balances.get(entry.invoiceId) ?? new Prisma.Decimal(0)).plus(
        entry.amount,
      ),
    )
  for (const entry of entries) {
    if (excess.lte(0)) break
    if (entry.amount.lte(0)) continue
    const available = balances.get(entry.invoiceId)
    if (!available?.gt(0)) continue
    const amount = Prisma.Decimal.min(available, excess)
    await postCommencementCredit(tx, {
      invoiceId: entry.invoiceId,
      paymentId,
      actorId: entry.createdById,
      amount: amount.negated(),
      date: refund.refundedAt,
      reversal: refund.id,
    })
    await tx.invoice.update({
      where: { id: entry.invoiceId },
      data: { version: { increment: 1 } },
    })
    balances.delete(entry.invoiceId)
    excess = excess.minus(amount)
  }
}
