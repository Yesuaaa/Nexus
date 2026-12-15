import { Prisma } from "../../generated/prisma/client.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import {
  eligibleResidualPayout,
  providerEvidencePrefix,
} from "./payroll-residual-payout.js"

const zero = new Prisma.Decimal(0)
const paymentAmountPattern = /^\d{1,12}(?:\.\d{1,2})?$/

export function parseAllocationAmount(value: unknown) {
  if (typeof value !== "string" || !paymentAmountPattern.test(value))
    fail(400, "Enter an exact PHP amount")
  return new Prisma.Decimal(value)
}

// Shared with existing approval and Finance operations. When needed, take the
// parent batch lock first, then this lock, then destination or item locks.
export async function lockPayrollPaymentRun(
  tx: Prisma.TransactionClient,
  runId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
}

type LedgerRow = {
  id: string
  reversesId: string | null
  amount: Prisma.Decimal
  bankInstructionId: string | null
}

export function bankResponseEvidenceWhere(
  bankBatchId: string,
  instructionId: string,
): Prisma.PayrollBankResponseRowWhereInput {
  return {
    import: { export: { bankBatchId } },
    OR: [
      { instructionId },
      { reviews: { some: { correctedInstructionId: instructionId } } },
      {
        instructionId: null,
        reviews: { none: { correctedInstructionId: { not: null } } },
      },
    ],
    match: { notIn: ["DUPLICATE", "ALREADY_PROCESSED"] },
    reviews: { none: { decision: "REJECTED" } },
  }
}

export function bankInstructionBalance(
  instruction: {
    id: string
    amount: Prisma.Decimal
    releasedAmount: Prisma.Decimal
  },
  ledger: readonly LedgerRow[],
) {
  const linked = ledger.filter(
    (row) => row.bankInstructionId === instruction.id,
  )
  const balance = verifiedObligationBalance(instruction.amount, linked)
  const reserved = instruction.amount
    .minus(instruction.releasedAmount)
    .minus(balance.paid)
  if (balance.inconsistent || reserved.lt(0))
    fail(409, "Bank allocation evidence requires Finance review")
  return {
    reserved,
    settled: balance.paid,
    reversed: linked.some((row) => row.reversesId !== null),
  }
}

// Provider attempts and bank instructions are the reservation records for
// their own rails. No copied provider allocations or independent paid totals.
export async function readPayrollAllocation(
  tx: Prisma.TransactionClient,
  itemId: string,
  excludeProviderAttemptId?: string,
) {
  const item = await tx.payrollRunItem.findFirst({
    where: {
      id: itemId,
      status: "CALCULATED",
      currency: "PHP",
      calculation: {
        is: { ...approvedSnapshotWhere, run: { status: "APPROVED" } },
      },
    },
    select: {
      netAmount: true,
      verifiedSettlements: {
        select: {
          id: true,
          reversesId: true,
          amount: true,
          evidence: true,
          bankInstructionId: true,
        },
      },
      payout: {
        select: {
          bankInstructions: {
            select: { id: true, amount: true, releasedAmount: true },
          },
          xenditPayout: {
            select: {
              id: true,
              providerId: true,
              attempts: { include: { events: true } },
            },
          },
        },
      },
    },
  })
  if (!item?.netAmount)
    fail(409, "The approved payroll obligation is unavailable")
  const ledger = item.verifiedSettlements
  const balance = verifiedObligationBalance(item.netAmount, ledger)
  if (balance.inconsistent)
    fail(409, "Verified settlement evidence is inconsistent")

  const bankReserved = (item.payout?.bankInstructions ?? []).reduce(
    (total, instruction) =>
      total.plus(bankInstructionBalance(instruction, ledger).reserved),
    zero,
  )
  const provider = item.payout?.xenditPayout
  let providerReserved =
    provider?.providerId && !provider.attempts.length
      ? balance.outstanding
      : zero
  if (provider?.attempts.length) {
    // The existing residual policy knows when independent provider evidence
    // closes a partial payout. Prior attempts otherwise keep their exposure.
    let reviewedRemainder = false
    if (
      balance.paid.gt(0) &&
      balance.outstanding.gt(0) &&
      ledger.some((entry) => entry.evidence.startsWith(providerEvidencePrefix))
    ) {
      try {
        await eligibleResidualPayout(tx, provider.id, excludeProviderAttemptId)
        reviewedRemainder = true
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 409) throw error
      }
    }
    if (!reviewedRemainder) {
      for (const attempt of provider.attempts) {
        if (attempt.id === excludeProviderAttemptId) continue
        const prefix = providerEvidencePrefix + attempt.id + "\n"
        const receipt = ledger.find(
          (row) => !row.reversesId && row.evidence.startsWith(prefix),
        )
        const covered =
          receipt && !ledger.some((row) => row.reversesId === receipt.id)
            ? receipt.amount
            : zero
        if (
          !receipt &&
          attempt.status === "FAILED" &&
          attempt.providerId &&
          attempt.providerUpdatedAt &&
          attempt.currency === "PHP" &&
          !attempt.events.some(
            (event) =>
              event.processingState === "PENDING" ||
              event.processingState.startsWith("INVESTIGATE") ||
              event.event === "v3_payout.succeeded" ||
              event.event === "v3_payout.reversed",
          )
        ) {
          const unsettledEvidence =
            await tx.payrollXenditWebhookEvent.findFirst({
              where: {
                OR: [
                  {
                    processingState: "PENDING",
                    evidence: {
                      path: ["reference_id"],
                      equals: "payroll-test-attempt-" + attempt.id,
                    },
                  },
                  {
                    attemptId: null,
                    event: "v3_payout.succeeded",
                    evidence: {
                      path: ["payout_id"],
                      equals: attempt.providerId,
                    },
                  },
                ],
              },
              select: { id: true },
            })
          if (!unsettledEvidence) continue
        }
        providerReserved = providerReserved.plus(
          Prisma.Decimal.max(zero, attempt.amount.minus(covered)),
        )
      }
    }
  }
  return {
    approved: item.netAmount,
    settled: balance.paid,
    outstanding: balance.outstanding,
    bankReserved,
    providerReserved,
    available: Prisma.Decimal.max(
      zero,
      balance.outstanding.minus(bankReserved).minus(providerReserved),
    ),
  }
}

export async function requirePayrollAllocationCapacity(
  tx: Prisma.TransactionClient,
  itemId: string,
  amount: Prisma.Decimal,
  excludeProviderAttemptId?: string,
) {
  const allocation = await readPayrollAllocation(
    tx,
    itemId,
    excludeProviderAttemptId,
  )
  if (!amount.gt(0) || amount.gt(allocation.available))
    fail(409, "Payment exceeds the unallocated outstanding balance")
  return allocation
}
