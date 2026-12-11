import { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { bookedFixedPrice } from "../request-workflow/workflow-pricing.js"

export const invoiceBookingTermsSelect = {
  agreedPrice: true,
  quotedPrice: true,
  pricingModel: true,
  currency: true,
  workflow: {
    select: { approval: { select: { amount: true, currency: true } } },
  },
} satisfies Prisma.ServiceRequestSelect

type InvoiceBookingTerms = Prisma.ServiceRequestGetPayload<{
  select: typeof invoiceBookingTermsSelect
}>

export function agreedBookingTerms(booking: InvoiceBookingTerms) {
  const approval = booking.workflow?.approval
  const fixedPrice = bookedFixedPrice(booking)
  const total =
    approval?.amount ??
    booking.agreedPrice ??
    (fixedPrice ? new Prisma.Decimal(fixedPrice.amount) : null)
  const currency =
    approval?.currency ?? booking.currency ?? fixedPrice?.currency ?? "PHP"
  return { total, currency }
}

export const invoiceCurrencyHoldMessage =
  "This invoice uses a different currency from the agreed booking price. Billing must reconcile it before collecting payment."

export function invoiceCurrencyOnHold(
  invoiceCurrency: string,
  booking: InvoiceBookingTerms,
) {
  const { total, currency } = agreedBookingTerms(booking)
  return total !== null && Boolean(currency && invoiceCurrency !== currency)
}

export async function hasInvoiceCurrencyHold(
  tx: Prisma.TransactionClient,
  invoice: { requestId: string; currency: string },
) {
  const booking = await tx.serviceRequest.findUniqueOrThrow({
    where: { id: invoice.requestId },
    select: invoiceBookingTermsSelect,
  })
  return invoiceCurrencyOnHold(invoice.currency, booking)
}

/** Called under the booking lock shared by quotation and invoice issuance. */
export async function requireQuotationInvoiceCurrency(
  tx: Prisma.TransactionClient,
  requestId: string,
  currency: string,
) {
  const conflict = await tx.invoice.findFirst({
    where: { requestId, status: "ISSUED", currency: { not: currency } },
    select: { invoiceNumber: true, currency: true },
    orderBy: { invoiceNumber: "asc" },
  })
  if (conflict)
    fail(
      409,
      `Issued invoice ${conflict.invoiceNumber} is in ${conflict.currency}. Ask Billing to reconcile it or request a quotation in the same currency before accepting.`,
    )
}
