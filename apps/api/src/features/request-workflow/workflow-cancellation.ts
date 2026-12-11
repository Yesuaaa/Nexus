import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import {
  requireNoHeldInvoiceCapture,
  requireNoLiveInvoiceCheckout,
} from "../billing/billing-writes.js"
import { remainingCapturedAmount } from "./workflow-payment.js"
import { xenditConfig, xenditSession } from "./xendit-client.js"

/**
 * Every path that cancels or closes a request calls this in its transaction
 * while holding the ServiceRequest row locks, even when the request may keep
 * its payments (an active project): a held capture can no longer be applied
 * once its request is closed or cancelled, and a pending checkout may still
 * capture into one.
 */
export async function requireSettledInvoiceCheckouts(
  tx: Prisma.TransactionClient,
  requestIds: string[],
) {
  if (!requestIds.length) return
  const invoices = { invoice: { requestId: { in: requestIds } } }
  // A held capture first, for its booking-specific message.
  await requireNoHeldInvoiceCapture(tx, invoices)
  await requireNoLiveInvoiceCheckout(tx, invoices)
}

/** Call in the cancellation transaction while holding every ServiceRequest row lock. */
export async function requireCancellablePayments(
  tx: Prisma.TransactionClient,
  requestIds: string[],
) {
  if (!requestIds.length) return
  // A held capture must be refunded here, since applying it would leave the
  // booking with a payment.
  await requireSettledInvoiceCheckouts(tx, requestIds)
  const [paidInvoice] = await tx.invoicePayment.groupBy({
    by: ["invoiceId"],
    where: { invoice: { requestId: { in: requestIds } } },
    having: { amount: { _sum: { not: 0 } } },
    orderBy: { invoiceId: "asc" },
    take: 1,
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
  const testConfig = xenditConfig("test")
  const liveConfig = xenditConfig("live")
  const checkouts = payments.flatMap((payment) => {
    if (
      payment.status === "VERIFIED" &&
      remainingCapturedAmount(payment).isZero()
    )
      return []
    if (payment.amount.gt(0) && payment.status !== "PENDING")
      fail(409, "This booking has a recorded payment and cannot be cancelled.")
    const { xenditCheckoutId, isTest } = payment
    if (
      !xenditCheckoutId ||
      (isTest && !testConfig && process.env.NODE_ENV === "production")
    )
      return []
    const config = isTest ? testConfig : liveConfig
    if (!config)
      fail(
        409,
        "Checkout status is unavailable. Try again before cancelling this booking.",
      )
    return [{ xenditCheckoutId, apiKey: config.apiKey }]
  })
  const sessions = await Promise.all(
    checkouts.map(({ xenditCheckoutId, apiKey }) =>
      xenditSession(apiKey, xenditCheckoutId),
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
