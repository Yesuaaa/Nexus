import type { Prisma } from "../../generated/prisma/client.js"

export const LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX = "XENDIT-SANDBOX-"

export function isSandboxWorkflowPayment(payment: {
  status: string
  verifiedById: string | null
  reference: string | null
  isTest?: boolean
}): boolean {
  return (
    payment.status === "VERIFIED" &&
    (payment.isTest === true ||
      (payment.verifiedById === null &&
        Boolean(
          payment.reference?.startsWith(LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX),
        )))
  )
}
export function remainingCapturedAmount(payment: {
  amount: Prisma.Decimal
  refundedAmount: Prisma.Decimal
}) {
  return payment.amount.minus(payment.refundedAmount)
}
export function workflowPaymentSatisfied(
  payment: { status: string; refundedAmount: Prisma.Decimal } | null,
) {
  return payment?.status === "VERIFIED" && payment.refundedAmount.isZero()
}
