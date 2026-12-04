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
