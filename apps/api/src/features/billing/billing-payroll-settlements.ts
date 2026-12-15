import { Prisma } from "../../generated/prisma/client.js"

import { fail } from "../../shared/http-error.js"
import { approvedSnapshotWhere } from "../payroll/payroll-approved-snapshot.js"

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
  id?: string
  reversesId?: string | null
  reference: string
  obligationId: string
  settledDay: string
  amount: Prisma.Decimal
}

const zero = new Prisma.Decimal(0)

export function verifiedObligationBalance(
  approved: Prisma.Decimal,
  entries: readonly {
    id?: string
    amount: Prisma.Decimal
    reversesId: string | null
  }[],
  activeAllocation = zero,
) {
  const originals = new Map(
    entries.filter((row) => !row.reversesId).map((row) => [row.id, row]),
  )
  const reversed = new Set<string>()
  let paid = zero
  let inconsistent = false
  for (const row of entries) {
    if (!row.amount.gt(0)) {
      inconsistent = true
      continue
    }
    if (row.reversesId) {
      const original = originals.get(row.reversesId)
      if (
        !original ||
        reversed.has(row.reversesId) ||
        !row.amount.eq(original.amount)
      ) {
        inconsistent = true
        continue
      }
      reversed.add(row.reversesId)
      paid = paid.minus(row.amount)
    } else paid = paid.plus(row.amount)
  }
  inconsistent ||= paid.lt(0) || paid.gt(approved) || approved.lt(0)
  const outstanding = Prisma.Decimal.max(zero, approved.minus(paid))
  return {
    approved,
    paid,
    outstanding,
    activeAllocation,
    inconsistent,
    available: inconsistent
      ? zero
      : Prisma.Decimal.max(zero, outstanding.minus(activeAllocation)),
    state: inconsistent
      ? ("REVIEW_REQUIRED" as const)
      : outstanding.isZero()
        ? ("SETTLED" as const)
        : paid.gt(0)
          ? ("PARTIALLY_PAID" as const)
          : reversed.size
            ? ("REVERSED" as const)
            : ("OUTSTANDING" as const),
  }
}

export const verifiedSettlementSelect = {
  id: true,
  amount: true,
  reversesId: true,
} as const

// The caller must supply verified live settlements with verified obligation links.
export function summarizePayrollSettlements(
  evidence: readonly VerifiedSettlement[],
  from: string,
  to: string,
  asOf: string,
) {
  const byMonth = new Map<string, Prisma.Decimal>()
  const byObligation = new Map<
    string,
    { id?: string; amount: Prisma.Decimal; reversesId: string | null }[]
  >()
  const references = new Map<string, string[]>()
  const seen = new Set<string>()
  const originals = new Map(
    evidence.filter((row) => !row.reversesId).map((row) => [row.id, row]),
  )
  const reversed = new Set<string>()
  let confirmed = zero
  for (const row of evidence) {
    if (row.settledDay > asOf || seen.has(row.reference)) continue
    seen.add(row.reference)
    const original = row.reversesId ? originals.get(row.reversesId) : undefined
    const valid =
      row.amount.gt(0) &&
      (!row.reversesId ||
        (original?.obligationId === row.obligationId &&
          original.settledDay <= row.settledDay &&
          row.amount.eq(original.amount) &&
          !reversed.has(row.reversesId)))
    if (valid && row.reversesId) reversed.add(row.reversesId)
    if (valid && row.settledDay >= from && row.settledDay <= to) {
      const month = row.settledDay.slice(0, 7)
      const change = row.reversesId ? row.amount.negated() : row.amount
      byMonth.set(month, (byMonth.get(month) ?? zero).plus(change))
      confirmed = confirmed.plus(change)
    }
    byObligation.set(row.obligationId, [
      ...(byObligation.get(row.obligationId) ?? []),
      {
        id: row.id,
        amount: valid ? row.amount : zero,
        reversesId: row.reversesId ?? null,
      },
    ])
    if (valid) {
      references.set(row.obligationId, [
        ...(references.get(row.obligationId) ?? []),
        row.reference,
      ])
    }
  }
  function balance(obligations: { id: string; amount: Prisma.Decimal }[]) {
    let paid = zero
    let outstanding = zero
    let inconsistent = false
    for (const obligation of obligations) {
      const balance = verifiedObligationBalance(
        obligation.amount,
        byObligation.get(obligation.id) ?? [],
      )
      paid = paid.plus(balance.paid)
      outstanding = outstanding.plus(balance.outstanding)
      inconsistent ||= balance.inconsistent
    }
    return { paid, outstanding, inconsistent }
  }
  return { confirmed, byMonth, references, balance }
}

export async function payrollSettlements(
  tx: Prisma.TransactionClient,
  from: string,
  to: string,
  asOf: string,
) {
  const rows = await tx.payrollVerifiedSettlement.findMany({
    where: {
      paymentDate: { lte: new Date(`${asOf}T00:00:00.000Z`) },
      item: {
        status: "CALCULATED",
        currency: "PHP",
        calculation: {
          is: { ...approvedSnapshotWhere, run: { status: "APPROVED" } },
        },
      },
    },
    orderBy: [{ paymentDate: "asc" }, { verifiedAt: "asc" }, { id: "asc" }],
    select: {
      ...verifiedSettlementSelect,
      itemId: true,
      paymentDate: true,
      reference: true,
    },
  })
  return summarizePayrollSettlements(
    rows.map((row) => ({
      ...row,
      obligationId: row.itemId,
      settledDay: row.paymentDate.toISOString().slice(0, 10),
    })),
    from,
    to,
    asOf,
  )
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
