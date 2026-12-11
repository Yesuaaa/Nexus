import { Prisma, type WorkflowPayment } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { remainingCapturedAmount } from "../request-workflow/workflow-payment.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
  recognizedCommencement,
} from "./billing-summary.js"
import {
  appliedCommencementCredit,
  cashInvoicePayment,
  creditedPaymentId,
} from "./commencement-credits.js"
import { invoiceSettlementSchemaAvailable } from "./invoice-settlement-schema.js"
import {
  agreedBookingTerms,
  invoiceBookingTermsSelect,
  invoiceCurrencyOnHold,
} from "./invoice-currency.js"

export const unbillableRequestStatuses = ["CLOSED", "CANCELLED"] as const

export function bookingClosedForBilling(status: string) {
  return unbillableRequestStatuses.some((value) => value === status)
}

export type BookingSettlement =
  "PAID" | "BALANCE_DUE" | "AMOUNT_UNKNOWN" | "DRAFT_INVOICES"

const bookingCollectionSelect = {
  id: true,
  status: true,
  ...invoiceBookingTermsSelect,
  workflow: {
    select: {
      ...invoiceBookingTermsSelect.workflow.select,
      payment: {
        select: {
          ...invoiceWorkflowPaymentSelect,
          id: true,
          mandatory: true,
          verifiedAt: true,
          xenditCheckoutId: true,
          invoice: { select: { id: true } },
        },
      },
    },
  },
  invoices: {
    where: { status: { not: "CANCELLED" } },
    select: {
      currency: true,
      total: true,
      dueDate: true,
      status: true,
      workflowPayment: { select: invoiceWorkflowPaymentSelect },
      payments: { select: { amount: true, xenditReference: true } },
    },
  },
} satisfies Prisma.ServiceRequestSelect

type BookingCollections = Prisma.ServiceRequestGetPayload<{
  select: typeof bookingCollectionSelect
}>

export async function bookedInvoiceCurrency(
  tx: Prisma.TransactionClient,
  requestId: string,
) {
  const booking = await tx.serviceRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: invoiceBookingTermsSelect,
  })
  const currency = agreedBookingTerms(booking).currency ?? "PHP"
  if (currency !== "PHP" && !(await invoiceSettlementSchemaAvailable(tx)))
    fail(503, "Foreign-currency invoicing is temporarily unavailable")
  return currency
}

function collectedInvoicePayments(invoices: BookingCollections["invoices"]) {
  return invoices
    .flatMap(({ payments }) => payments)
    .filter(({ xenditReference }) => !creditedPaymentId(xenditReference))
    .reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0))
}

export async function recordedInvoiceCollections(
  tx: Prisma.TransactionClient,
  requestId: string,
  currency: string,
) {
  const { _sum } = await tx.invoicePayment.aggregate({
    where: {
      ...cashInvoicePayment,
      invoice: { requestId, currency, status: "ISSUED" },
    },
    _sum: { amount: true },
  })
  return _sum.amount ?? new Prisma.Decimal(0)
}

export function pendingCommencementReservation(
  payment:
    | Pick<
        WorkflowPayment,
        "status" | "mandatory" | "xenditCheckoutId" | "isTest" | "amount"
      >
    | null
    | undefined,
) {
  return payment?.status !== "VERIFIED" &&
    payment?.mandatory &&
    (process.env.NODE_ENV === "production" ||
      (payment.xenditCheckoutId && !payment.isTest))
    ? payment.amount
    : new Prisma.Decimal(0)
}

/** Calculate collectible invoice balances while the booking is locked. */
export async function prepareBookingInvoiceIssuance(
  tx: Prisma.TransactionClient,
  invoice: { requestId: string; currency: string; total: Prisma.Decimal },
) {
  const booking = await tx.serviceRequest.findUniqueOrThrow({
    where: { id: invoice.requestId },
    select: bookingCollectionSelect,
  })
  const { total, currency } = agreedBookingTerms(booking)
  if (!total) return null
  if (currency !== invoice.currency || total.lt(0))
    fail(
      409,
      "Reconcile the invoice currency and the agreed booking amount before issuance",
    )

  const issued = booking.invoices.filter(
    (item) => item.status === "ISSUED" && item.currency === invoice.currency,
  )
  const unpaid = issued.reduce(
    (sum, item) =>
      sum.plus(Prisma.Decimal.max(0, invoiceSummary(item).outstanding)),
    new Prisma.Decimal(0),
  )
  const payment = booking.workflow?.payment
  const recognized = recognizedCommencement({
    currency,
    workflowPayment: payment ?? null,
  })
  const captured = recognized
    ? remainingCapturedAmount(recognized)
    : new Prisma.Decimal(0)
  const available = total
    .minus(collectedInvoicePayments(issued))
    .minus(unpaid)
    .minus(captured)
  // Collection reserves a pending deposit. Once verified, its credit can be
  // applied across the issued invoices.
  if (invoice.total.lte(available)) return null
  // Apply an unallocated verified capture in the issuance transaction if it
  // makes this invoice collectible. The remainder is the amount due.
  if (payment && !payment.invoice && captured.gt(0)) {
    const applied = await appliedCommencementCredit(tx, payment.id)
    const credit = Prisma.Decimal.min(captured.minus(applied), invoice.total)
    if (credit.gt(0) && invoice.total.minus(credit).lte(available)) {
      const useFullLink = applied.isZero() && credit.eq(captured)
      if (useFullLink || (await invoiceSettlementSchemaAvailable(tx)))
        return {
          id: payment.id,
          amount: credit,
          date: payment.verifiedAt ?? new Date(),
          useFullLink,
        }
    }
  }
  fail(
    409,
    "This invoice exceeds the collectible booking balance. Reconcile the existing invoices and commencement payment before issuance.",
  )
}

/** Read while holding the ServiceRequest locks when making a lifecycle decision. */
export async function readBookingSettlements(
  tx: Prisma.TransactionClient,
  requestIds: string[],
) {
  const settlements = new Map<string, BookingSettlement>()
  if (!requestIds.length) return settlements
  const bookings = await tx.serviceRequest.findMany({
    where: { id: { in: requestIds } },
    select: bookingCollectionSelect,
  })
  for (const booking of bookings) {
    const { total, currency } = agreedBookingTerms(booking)
    const issued = booking.invoices.filter(
      (invoice) =>
        invoice.status === "ISSUED" &&
        !invoiceCurrencyOnHold(invoice.currency, booking),
    )
    const unpaid = issued.some(
      (invoice) => invoiceSummary(invoice).displayStatus !== "PAID",
    )
    if (!total && !booking.workflow?.approval) {
      // Older bookings use their issued invoices as the record of what was charged.
      // Only allocated commencement payments satisfy an invoice balance.
      const drafts = booking.invoices.some(({ status }) => status === "DRAFT")
      settlements.set(
        booking.id,
        unpaid
          ? "BALANCE_DUE"
          : drafts
            ? "DRAFT_INVOICES"
            : issued.length
              ? "PAID"
              : "AMOUNT_UNKNOWN",
      )
      continue
    }
    if (!total || !currency || total.lt(0)) {
      settlements.set(booking.id, "AMOUNT_UNKNOWN")
      continue
    }
    const commencement = recognizedCommencement({
      currency,
      workflowPayment: booking.workflow?.payment ?? null,
    })
    // Commencement is recorded on the booking even when allocated to an invoice.
    // InvoicePayment contains only additional collections and their reversals.
    const captured = commencement
      ? remainingCapturedAmount(commencement)
      : new Prisma.Decimal(0)
    const collected = collectedInvoicePayments(
      issued.filter((invoice) => invoice.currency === currency),
    ).plus(captured)
    settlements.set(booking.id, collected.lt(total) ? "BALANCE_DUE" : "PAID")
  }
  return settlements
}

export async function bookingCollectionCapacity(
  tx: Prisma.TransactionClient,
  requestId: string,
  currency: string,
  quoteTotal: Prisma.Decimal,
  excludedCheckoutId?: string,
) {
  const collected = await recordedInvoiceCollections(tx, requestId, currency)
  const live = {
    invoice: { requestId, currency },
    isTest: false,
    ...(excludedCheckoutId ? { id: { not: excludedCheckoutId } } : {}),
  }
  // Pending checkouts may still capture. A capture held in EXCEPTION is real
  // money until its refunds (recorded per checkout) return it.
  const reserved = await tx.invoiceCheckout.aggregate({
    where: { ...live, status: { in: ["PENDING", "EXCEPTION"] } },
    _sum: { amount: true },
  })
  const returned = await tx.invoiceCheckoutRefund.aggregate({
    where: { checkout: { ...live, status: "EXCEPTION" } },
    _sum: { amount: true },
  })
  return quoteTotal
    .minus(collected)
    .minus(reserved._sum.amount ?? 0)
    .plus(returned._sum.amount ?? 0)
}

export const bookingCollectionLimitMessage =
  "Recorded and reserved payments would exceed the agreed booking total. Review the booking collections and resolve any outstanding checkout or refund."

/** Call while holding the shared ServiceRequest lock. */
export async function requireBookingCollectionCapacity(
  tx: Prisma.TransactionClient,
  requestId: string,
  currency: string,
  quoteTotal: Prisma.Decimal,
  amountIncludingCommencement = new Prisma.Decimal(0),
) {
  const remaining = await bookingCollectionCapacity(
    tx,
    requestId,
    currency,
    quoteTotal,
  )
  if (remaining.lt(amountIncludingCommencement))
    fail(409, bookingCollectionLimitMessage)
}

/** Current collectible amounts for bookings with a known price or closed bookings. */
export async function readBookingPayableBalances(
  tx: Prisma.TransactionClient,
  requestIds: string[],
) {
  const balances = new Map<string, Prisma.Decimal>()
  if (!requestIds.length) return balances
  const bookings = await tx.serviceRequest.findMany({
    where: {
      id: { in: requestIds },
      OR: [
        { status: { in: [...unbillableRequestStatuses] } },
        { workflow: { approval: { isNot: null } } },
        { agreedPrice: { not: null } },
        { pricingModel: "FIXED", quotedPrice: { not: null } },
      ],
    },
    select: bookingCollectionSelect,
  })
  for (const booking of bookings) {
    if (bookingClosedForBilling(booking.status)) {
      balances.set(booking.id, new Prisma.Decimal(0))
      continue
    }
    const { total, currency } = agreedBookingTerms(booking)
    if (total === null || !currency) continue
    const commencement = recognizedCommencement({
      currency,
      workflowPayment: booking.workflow?.payment ?? null,
    })
    const collected = collectedInvoicePayments(
      booking.invoices.filter(
        (invoice) =>
          invoice.status === "ISSUED" && invoice.currency === currency,
      ),
    ).plus(commencement ? remainingCapturedAmount(commencement) : 0)
    balances.set(booking.id, Prisma.Decimal.max(0, total.minus(collected)))
  }
  return balances
}

export function invoicePayableBalance(
  outstanding: string,
  bookingBalance: Prisma.Decimal | undefined,
  collectionOnHold: boolean,
) {
  if (collectionOnHold) return "0.00"
  return Prisma.Decimal.max(
    0,
    Prisma.Decimal.min(outstanding, bookingBalance ?? outstanding),
  ).toFixed(2)
}

type ReceivableInvoice = Parameters<typeof invoiceSummary>[0] & {
  id: string
  requestId: string
  request: Prisma.ServiceRequestGetPayload<{
    select: typeof invoiceBookingTermsSelect
  }>
}

/** Attribute each shared booking balance once, before a report filters its rows. */
export function allocateInvoiceReceivables<T extends ReceivableInvoice>(
  invoices: T[],
  bookingBalances: ReadonlyMap<string, Prisma.Decimal>,
  now: Date,
  collectionDate: (invoice: T) => Date = (invoice) => invoice.dueDate,
) {
  const remaining = new Map(bookingBalances)
  const rows = invoices.map((invoice) => ({
    invoice,
    summary: invoiceSummary(invoice, now),
    receivable: new Prisma.Decimal(0),
  }))
  const chronological = [...rows].sort(
    (a, b) =>
      collectionDate(a.invoice).getTime() -
        collectionDate(b.invoice).getTime() ||
      a.invoice.id.localeCompare(b.invoice.id),
  )
  for (const row of chronological) {
    const { invoice, summary } = row
    const bookingBalance = remaining.get(invoice.requestId)
    const onHold = invoiceCurrencyOnHold(invoice.currency, invoice.request)
    row.receivable = new Prisma.Decimal(
      invoicePayableBalance(summary.outstanding, bookingBalance, onHold),
    )
    if (bookingBalance !== undefined)
      remaining.set(invoice.requestId, bookingBalance.minus(row.receivable))
  }
  return rows
}

/** Cap every invoice at the shared booking balance before posting a payment request. */
export async function readProjectBalanceInvoices(
  tx: Prisma.TransactionClient,
  requestId: string,
  clientId: string,
) {
  const [invoices, balances] = await Promise.all([
    tx.invoice.findMany({
      where: { requestId, clientId, status: "ISSUED" },
      select: {
        id: true,
        invoiceNumber: true,
        requestId: true,
        currency: true,
        total: true,
        dueDate: true,
        status: true,
        request: { select: invoiceBookingTermsSelect },
        payments: { select: { amount: true } },
        workflowPayment: { select: invoiceWorkflowPaymentSelect },
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    }),
    readBookingPayableBalances(tx, [requestId]),
  ])
  const payable = allocateInvoiceReceivables(invoices, balances, new Date())
    .filter(({ receivable }) => receivable.gt(0))
    .map(({ invoice, receivable }) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      currency: invoice.currency,
      amount: receivable.toFixed(2),
    }))
  const invoiced = payable.reduce(
    (sum, invoice) => sum.plus(invoice.amount),
    new Prisma.Decimal(0),
  )
  const remaining = balances.get(requestId)?.minus(invoiced)
  return { payable, remaining }
}
