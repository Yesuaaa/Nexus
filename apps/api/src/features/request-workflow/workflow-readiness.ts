import type { WorkflowPayment } from "../../generated/prisma/client.js"
import { recordedInvoiceCollections } from "../billing/booking-collections.js"
import { appendEvent, type WorkflowTx } from "./workflow.access.js"
import {
  closedRequestStatuses,
  terminalWorkflowStates,
} from "./workflow.eligibility.js"
import { remainingCapturedAmount } from "./workflow-payment.js"

export async function commencementSatisfied(
  tx: WorkflowTx,
  requestId: string,
  quotationId: string,
  payment: Pick<
    WorkflowPayment,
    "amount" | "status" | "refundedAmount" | "currency"
  > | null,
) {
  if (!payment || (payment.amount.gt(0) && payment.status !== "VERIFIED"))
    return false
  const quote = await tx.workflowQuotation.findUniqueOrThrow({
    where: { id: quotationId },
    select: { currency: true, paymentDue: true },
  })
  const invoiceCreditRequired = quote.paymentDue.minus(
    payment.currency === quote.currency ? remainingCapturedAmount(payment) : 0,
  )
  if (invoiceCreditRequired.lte(0)) return true
  const collected = await recordedInvoiceCollections(
    tx,
    requestId,
    quote.currency,
  )
  return collected.gte(invoiceCreditRequired)
}

/** Reevaluate while holding the ServiceRequest lock. */
export async function refreshReadiness(
  tx: WorkflowTx,
  requestId: string,
  actorId: string | null,
) {
  const workflow = await tx.requestWorkflow.findUnique({
    where: { requestId },
    include: {
      approval: true,
      payment: true,
      request: { select: { status: true } },
    },
  })
  if (
    !workflow?.approval ||
    closedRequestStatuses.some(
      (status) => status === workflow.request.status,
    ) ||
    workflow.state === "ON_HOLD" ||
    terminalWorkflowStates.some((state) => state === workflow.state)
  )
    return
  const outstanding = await tx.workflowRequirement.count({
    where: { requestId, mandatory: true, status: { not: "COMPLETED" } },
  })
  const ready =
    !outstanding &&
    (!workflow.paymentRequired ||
      (await commencementSatisfied(
        tx,
        requestId,
        workflow.approval.quotationId,
        workflow.payment,
      )))
  const nextState = ready ? "READY_FOR_ACTIVATION" : "AGREEMENT_PAYMENT_PENDING"
  if (workflow.state === nextState) return
  await tx.requestWorkflow.update({
    where: { requestId },
    data: { state: nextState },
  })
  if (ready)
    await appendEvent(
      tx,
      requestId,
      actorId,
      "COMMENCEMENT_READY",
      "All mandatory commencement requirements are complete. The department head can approve staffing and activate the project.",
    )
}
