import { Prisma } from "../../generated/prisma/client.js"

import { fail } from "../../shared/http-error.js"

type PayrollItem = {
  id: string
  netAmount: Prisma.Decimal | null
  status: string
  currency: string
}

export function isPayablePayrollItem(
  item: PayrollItem,
): item is PayrollItem & { netAmount: Prisma.Decimal } {
  return (
    item.netAmount !== null &&
    !item.netAmount.isNegative() &&
    item.status === "CALCULATED" &&
    item.currency.trim() === "PHP"
  )
}

export function approvedPayrollObligations(items: PayrollItem[]) {
  if (!items.every(isPayablePayrollItem))
    fail(409, "The approved snapshot contains invalid payable amounts")
  return items.map(({ id, netAmount }) => ({ id, amount: netAmount }))
}

type VerifiedSettlement = {
  reference: string
  obligationId: string
  settledDay: string
  amount: Prisma.Decimal
}

const zero = new Prisma.Decimal(0)

// The caller must supply verified live settlements with verified obligation links.
export function summarizePayrollSettlements(
  evidence: readonly VerifiedSettlement[],
  from: string,
  to: string,
  asOf: string,
) {
  const byMonth = new Map<string, Prisma.Decimal>()
  const byObligation = new Map<string, Prisma.Decimal>()
  const references = new Map<string, string[]>()
  const seen = new Set<string>()
  let confirmed = zero
  for (const row of evidence) {
    if (seen.has(row.reference) || !row.amount.gt(0)) continue
    seen.add(row.reference)
    if (row.settledDay >= from && row.settledDay <= to) {
      const month = row.settledDay.slice(0, 7)
      byMonth.set(month, (byMonth.get(month) ?? zero).plus(row.amount))
      confirmed = confirmed.plus(row.amount)
    }
    if (row.settledDay <= asOf) {
      byObligation.set(
        row.obligationId,
        (byObligation.get(row.obligationId) ?? zero).plus(row.amount),
      )
      references.set(row.obligationId, [
        ...(references.get(row.obligationId) ?? []),
        row.reference,
      ])
    }
  }
  function balance(obligations: { id: string; amount: Prisma.Decimal }[]) {
    let paid = zero
    let outstanding = zero
    for (const obligation of obligations) {
      const allocated = byObligation.get(obligation.id) ?? zero
      paid = paid.plus(allocated)
      outstanding = outstanding.plus(
        Prisma.Decimal.max(zero, obligation.amount.minus(allocated)),
      )
    }
    return { paid, outstanding }
  }
  return { confirmed, byMonth, references, balance }
}

/** Live settlement evidence is currently unavailable. Sandbox outcomes are excluded. */
export function payrollSettlements(from: string, to: string, asOf: string) {
  return summarizePayrollSettlements([], from, to, asOf)
}

export function payrollSchedulingStatus(
  expectedDay: string | null,
  outstanding: Prisma.Decimal,
  asOf: string,
) {
  if (!outstanding.gt(0)) return "Settled"
  if (!expectedDay) return "Unscheduled"
  return expectedDay < asOf ? "Overdue" : "Scheduled"
}
