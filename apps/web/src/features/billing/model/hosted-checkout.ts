export type InvoiceCheckoutAttempt = {
  reference: string
  amount: string
  status: string
  exception: string | null
  hosted?: boolean
  isTest?: boolean
}

/** What a client sees about Xendit-hosted card checkouts on an invoice. */
export function hostedCheckoutState(
  checkouts: readonly InvoiceCheckoutAttempt[] | undefined,
  isTest: boolean,
) {
  const latest = checkouts?.find(
    (attempt) => attempt.hosted && attempt.isTest === isTest,
  )
  // Any captured card payment still held, not only the latest checkout.
  const underReview = Boolean(
    checkouts?.some(
      (attempt) => attempt.hosted && attempt.status === "EXCEPTION",
    ),
  )
  return {
    latest,
    underReview,
    /** The latest card payment, refunded in full, once none is held. */
    refundedAmount:
      !underReview && latest?.status === "REFUNDED" ? latest.amount : null,
  }
}

/** The client message for a Xendit checkout start or status check. */
export function hostedCheckoutMessage(status: string, isTest: boolean) {
  const messages: Record<string, string> = {
    checkout: "Xendit is still waiting for payment.",
    confirming: "Xendit is confirming the payment. Check again in a moment.",
    verified: isTest
      ? "Xendit confirmed your test payment."
      : "Xendit confirmed your payment.",
    review: "Your payment is under review.",
    refunded: "Your card payment was refunded.",
    expired: "This checkout has expired.",
  }
  return Object.hasOwn(messages, status) ? messages[status] : ""
}
