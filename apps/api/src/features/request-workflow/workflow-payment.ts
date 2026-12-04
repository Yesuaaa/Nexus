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
        Boolean(payment.reference?.startsWith("XENDIT-SANDBOX-"))))
  )
}
