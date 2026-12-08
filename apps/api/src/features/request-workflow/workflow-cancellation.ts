import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { requireNoLiveInvoiceCheckout } from "../billing/billing-writes.js"
import { remainingCapturedAmount } from "./workflow-payment.js"
import { xenditConfig, xenditSession } from "./xendit-client.js"

/** Call in the cancellation transaction while holding every ServiceRequest row lock. */
export async function requireCancellablePayments(
  tx: Prisma.TransactionClient,
  requestIds: string[],
) {
  if (!requestIds.length) return
  await requireNoLiveInvoiceCheckout(tx, {
    invoice: { requestId: { in: requestIds } },
  })
  const paidInvoice = await tx.invoice.findFirst({
    where: {
      requestId: { in: requestIds },
      payments: { some: { amount: { gt: 0 } } },
    },
    select: { id: true },
  })
  if (paidInvoice)
    fail(409, "This booking has an invoice payment and cannot be cancelled.")

  const payments = await tx.workflowPayment.findMany({
    where: { requestId: { in: requestIds } },
    select: {
      amount: true,
      refundedAmount: true,
      status: true,
      xenditCheckoutId: true,
      isTest: true,
    },
  })
  const checkouts = payments.flatMap((payment) => {
    if (
      payment.status === "VERIFIED" &&
      remainingCapturedAmount(payment).isZero()
    )
      return []
    if (payment.amount.gt(0) && payment.status !== "PENDING")
      fail(409, "This booking has a recorded payment and cannot be cancelled.")
    const { xenditCheckoutId, isTest } = payment
    if (!xenditCheckoutId || (isTest && process.env.NODE_ENV === "production"))
      return []
    return [{ xenditCheckoutId, isTest }]
  })
  if (!checkouts.length) return

  const config = xenditConfig()
  if (!config || checkouts.some(({ isTest }) => isTest !== config.isTest))
    fail(
      409,
      "Checkout status is unavailable. Try again before cancelling this booking.",
    )
  const sessions = await Promise.all(
    checkouts.map(({ xenditCheckoutId }) =>
      xenditSession(config.apiKey, xenditCheckoutId),
    ),
  )
  if (
    sessions.some(({ status }) => status !== "EXPIRED" && status !== "CANCELED")
  )
    fail(
      409,
      "This booking has a checkout in progress or a completed payment and cannot be cancelled.",
    )
}
