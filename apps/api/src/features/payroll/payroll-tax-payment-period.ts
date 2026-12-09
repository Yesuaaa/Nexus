import type { Prisma } from "../../generated/prisma/client.js"

export const taxPaymentPeriodCategory = "TAX_PAYMENT_PERIOD_MISMATCH"

const day = (value: Date) => value.toISOString().slice(0, 10)

export function taxPaymentPeriod(value: Date, firstCutoffDay: number | null) {
  const date = day(value)
  return [
    date.slice(0, 7),
    firstCutoffDay === null
      ? ""
      : value.getUTCDate() <= firstCutoffDay
        ? "first"
        : "second",
    date >= "2026-01-06" ? "updated-de-minimis" : "prior-de-minimis",
  ].join("/")
}

export async function taxPaymentDiscrepancies(
  tx: Prisma.TransactionClient,
  scope: { calculationId?: string; employeeId?: string; year?: number },
) {
  const snapshots = await tx.payrollTaxSnapshot.findMany({
    where: {
      ...(scope.employeeId ? { employeeId: scope.employeeId } : {}),
      ...(scope.year ? { year: scope.year } : {}),
      component: {
        item: {
          ...(scope.calculationId
            ? { calculationId: scope.calculationId }
            : {}),
          verifiedSettlements: { some: { reversesId: null, reversal: null } },
        },
      },
    },
    select: {
      payDate: true,
      run: {
        select: {
          period: {
            select: { configuration: { select: { firstCutoffDay: true } } },
          },
        },
      },
      component: {
        select: {
          item: {
            select: {
              id: true,
              calculationId: true,
              verifiedSettlements: {
                where: { reversesId: null, reversal: null },
                select: { id: true, paymentDate: true, verifiedById: true },
              },
            },
          },
        },
      },
    },
  })
  return snapshots.flatMap((snapshot) => {
    const item = snapshot.component.item
    const cutoff = snapshot.run.period.configuration.firstCutoffDay
    return item.verifiedSettlements.flatMap((settlement) =>
      taxPaymentPeriod(settlement.paymentDate, cutoff) ===
      taxPaymentPeriod(snapshot.payDate, cutoff)
        ? []
        : [
            {
              calculationId: item.calculationId,
              category: taxPaymentPeriodCategory,
              subjectId: settlement.id,
              payrollItemId: item.id,
              payoutId: null,
              batchId: null,
              attemptId: null,
              expected: null,
              observed: null,
              approvedPayDate: day(snapshot.payDate),
              actualPayDate: day(settlement.paymentDate),
              verifiedById: settlement.verifiedById,
            },
          ],
    )
  })
}

export async function hasUnresolvedTaxPaymentDiscrepancy(
  tx: Prisma.TransactionClient,
  scope: Parameters<typeof taxPaymentDiscrepancies>[1],
) {
  const differences = await taxPaymentDiscrepancies(tx, scope)
  if (!differences.length) return false
  const completed = await tx.payrollReconciliationException.findMany({
    where: {
      category: taxPaymentPeriodCategory,
      status: "RESOLVED",
      OR: differences.map(({ calculationId, subjectId }) => ({
        calculationId,
        subjectId,
      })),
    },
    select: { subjectId: true },
  })
  const reconciled = new Set(completed.map(({ subjectId }) => subjectId))
  return differences.some(({ subjectId }) => !reconciled.has(subjectId))
}
