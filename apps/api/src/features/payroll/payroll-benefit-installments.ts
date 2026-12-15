import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { unresolvedTaxPaymentIds } from "./payroll-tax-payment-period.js"

export function approvedBenefitPayment(
  net: Prisma.Decimal | null,
  entries: Parameters<typeof verifiedObligationBalance>[1],
  heldPaymentIds: ReadonlySet<string> = new Set(),
) {
  if (!net?.gt(0))
    return {
      state: "REVIEW_REQUIRED",
      attributed: false,
      netPaid: "0.00",
      netOutstanding: null,
    }
  const balance = verifiedObligationBalance(net, entries)
  const held = entries.some(
    ({ id }) => id !== undefined && heldPaymentIds.has(id),
  )
  return {
    state: held ? "REVIEW_REQUIRED" : balance.state,
    attributed: !held && balance.state === "SETTLED",
    netPaid: balance.paid.toFixed(2),
    netOutstanding: balance.outstanding.toFixed(2),
  }
}

export function listBenefitInstallments(employeeId: string) {
  return getPrisma()!.$transaction(
    async (tx) => {
      const claims = await tx.$queryRaw<
        { componentId: string; earningYear: number; reference: string }[]
      >`
      SELECT "componentId", "earningYear", reference FROM "PayrollBenefitClaim"
      WHERE "employeeId" = ${employeeId} AND kind = 'THIRTEENTH_MONTH'
      ORDER BY "earningYear" DESC, reference
    `
      const components = await tx.payrollRunItemComponent.findMany({
        where: { id: { in: claims.map((claim) => claim.componentId) } },
        select: {
          id: true,
          amount: true,
          item: {
            select: {
              netAmount: true,
              verifiedSettlements: {
                select: {
                  id: true,
                  amount: true,
                  reversesId: true,
                  paymentDate: true,
                },
              },
            },
          },
        },
      })
      const byId = new Map(
        components.map((component) => [component.id, component]),
      )
      const held = await unresolvedTaxPaymentIds(tx, { employeeId })
      return claims.flatMap((claim) => {
        const component = byId.get(claim.componentId)
        if (!component?.amount) return []
        const { netAmount, verifiedSettlements } = component.item
        const balance = approvedBenefitPayment(
          netAmount,
          verifiedSettlements,
          held,
        )
        const reversed = new Set(
          verifiedSettlements.map((entry) => entry.reversesId),
        )
        const paymentDate = balance.attributed
          ? (verifiedSettlements
              .filter((entry) => !entry.reversesId && !reversed.has(entry.id))
              .map((entry) => entry.paymentDate.toISOString().slice(0, 10))
              .sort()
              .at(-1) ?? null)
          : null
        return [
          {
            ...claim,
            ...balance,
            paymentDate,
            grossAmount: component.amount.toFixed(2),
            verifiedGross: balance.attributed
              ? component.amount.toFixed(2)
              : "0.00",
          },
        ]
      })
    },
    { isolationLevel: "RepeatableRead" },
  )
}
