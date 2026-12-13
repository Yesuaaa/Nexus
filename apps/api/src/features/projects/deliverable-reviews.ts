import type { Prisma } from "../../generated/prisma/client.js"
import { readBookingSettlements } from "../billing/booking-collections.js"

export const sentDeliverableWhere = {
  deliveryStatus: "SENT_TO_CLIENT",
  OR: [
    { workflowFile: { clientVisible: true } },
    { workflowFileId: null, recordSentAt: { not: null } },
  ],
} satisfies Prisma.ProjectMilestoneWhereInput

export const recordReviewSelect = {
  clientId: true,
  status: true,
  note: true,
  createdAt: true,
  recordSentAt: true,
} satisfies Prisma.ProjectDeliverableClientReviewSelect

export function currentRecordReview<
  T extends { clientId: string; recordSentAt: Date | null },
>(recordSentAt: Date | null, clientId: string, reviews: T[]) {
  if (!recordSentAt) return undefined
  return reviews.find(
    (review) =>
      review.clientId === clientId &&
      review.recordSentAt?.getTime() === recordSentAt.getTime(),
  )
}

export async function deliverablePaymentRequired(
  tx: Prisma.TransactionClient,
  requestId: string | null,
) {
  if (!requestId) return false
  const settlement = (await readBookingSettlements(tx, [requestId])).get(
    requestId,
  )
  if (settlement === "BALANCE_DUE" || settlement === "DRAFT_INVOICES")
    return true
  if (settlement !== "AMOUNT_UNKNOWN") return false
  return Boolean(
    await tx.serviceRequest.count({
      where: { id: requestId, status: "ACTIVATED" },
    }),
  )
}

export async function readSentDeliverableReviews(
  tx: Prisma.TransactionClient,
  projectId: string,
  clientId: string,
) {
  const sent = await tx.projectMilestone.findMany({
    where: { projectId, ...sentDeliverableWhere },
    select: {
      recordSentAt: true,
      workflowFileId: true,
      clientReviews: {
        where: { clientId },
        select: { ...recordReviewSelect, workflowFileId: true },
      },
    },
  })
  return sent.map(({ workflowFileId, recordSentAt, clientReviews }) =>
    workflowFileId
      ? clientReviews.find((review) => review.workflowFileId === workflowFileId)
      : currentRecordReview(recordSentAt, clientId, clientReviews),
  )
}
