import type { Prisma } from "../../generated/prisma/client.js"

export const payrollApprovedOvertimeWhere = {
  type: "OVERTIME",
  status: "APPROVED",
  verifiedById: { not: null },
  verifiedAt: { not: null },
  reviewedById: { not: null },
  reviewedAt: { not: null },
  verifiedBy: { is: { role: "STAFF" } },
  reviewedBy: { is: { role: "ADMIN" } },
} satisfies Prisma.AttendanceAdjustmentWhereInput

export function hasTwoStageOvertimeApproval(record: {
  requestedById: string
  verifiedById: string | null
  verifiedAt: Date | null
  reviewedById: string | null
  reviewedAt: Date | null
}) {
  return Boolean(
    record.verifiedById &&
    record.reviewedById &&
    record.verifiedAt &&
    record.reviewedAt &&
    record.verifiedById !== record.requestedById &&
    record.reviewedById !== record.requestedById &&
    record.verifiedById !== record.reviewedById &&
    record.verifiedAt.getTime() <= record.reviewedAt.getTime(),
  )
}
