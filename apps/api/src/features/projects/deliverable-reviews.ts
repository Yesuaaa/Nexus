import type { Prisma } from "../../generated/prisma/client.js"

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
