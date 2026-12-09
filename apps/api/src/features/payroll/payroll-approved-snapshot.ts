import type { Prisma } from "../../generated/prisma/client.js"

export const approvedSnapshotWhere = {
  status: "COMPLETE",
  approvalEvents: { some: { action: "PAYROLL_APPROVED" } },
  items: { some: {} },
} satisfies Prisma.PayrollRunCalculationWhereInput
