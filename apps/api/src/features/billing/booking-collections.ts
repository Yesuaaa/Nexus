import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"

/** Call while holding the shared ServiceRequest lock. */
export async function requireBookingCollectionCapacity(
  tx: Prisma.TransactionClient,
  requestId: string,
  currency: string,
  quoteTotal: Prisma.Decimal,
  amountIncludingCommencement: Prisma.Decimal,
) {
  const manual = await tx.invoicePayment.aggregate({
    where: { invoice: { requestId, currency } },
    _sum: { amount: true },
  })
  const live = { invoice: { requestId, currency }, isTest: false }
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
  const remaining = quoteTotal
    .minus(manual._sum.amount ?? 0)
    .minus(reserved._sum.amount ?? 0)
    .plus(returned._sum.amount ?? 0)
  if (remaining.lt(amountIncludingCommencement))
    fail(
      409,
      "Recorded payments and the commencement amount would exceed the agreed booking total. Review the booking collections.",
    )
}
