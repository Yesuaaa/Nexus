import type { Prisma } from "../../generated/prisma/client.js"

/** A reversed vendor payment keeps its Expense and evidence for audit. */
export const recordedExpenseWhere = {
  OR: [
    { vendorBillPayment: { is: null } },
    { vendorBillPayment: { is: { reversal: { is: null } } } },
  ],
} satisfies Prisma.ExpenseWhereInput
