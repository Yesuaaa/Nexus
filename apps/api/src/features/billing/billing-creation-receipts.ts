import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"

export async function claimBillingCreation(
  tx: Prisma.TransactionClient,
  identity: { actorId: string; key: string },
  operation: "EXPENSE" | "INVOICE",
  payloadHash: string,
) {
  const claim = await tx.expenseCreationReceipt.createMany({
    data: { ...identity, operation, payloadHash },
    skipDuplicates: true,
  })
  if (claim.count) return null

  const existing = await tx.expenseCreationReceipt.findUniqueOrThrow({
    where: { actorId_key: identity },
  })
  if (existing.operation !== operation || existing.payloadHash !== payloadHash)
    fail(
      409,
      `${operation === "EXPENSE" ? "Expense" : "Invoice"} submission key was already used for different input`,
    )
  return existing
}
