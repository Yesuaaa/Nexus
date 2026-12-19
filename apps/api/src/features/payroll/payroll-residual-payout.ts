import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject } from "../../shared/validation.js"

export const providerEvidencePrefix = "Payroll provider attempt: "

export function isResidualPayoutAttempt(
  attempt: {
    amount: Prisma.Decimal
    nextDispatchAt?: Date | null
    requestPayload?: string | null
  },
  allocation: Prisma.Decimal,
) {
  return Boolean(
    attempt.nextDispatchAt &&
    attempt.requestPayload &&
    attempt.amount.gt(0) &&
    attempt.amount.lt(allocation),
  )
}

/** The caller holds the batch and run locks, including during a worker claim. */
export async function eligibleResidualPayout(
  tx: Prisma.TransactionClient,
  payoutId: string,
  excludedAttemptId?: string,
) {
  const payout = await tx.payrollXenditPayout.findUniqueOrThrow({
    where: { id: payoutId },
    include: {
      item: {
        include: { payrollItem: { include: { verifiedSettlements: true } } },
      },
      attempts: {
        where: excludedAttemptId ? { id: { not: excludedAttemptId } } : {},
        include: { events: true },
      },
    },
  })
  const item = payout.item.payrollItem
  if (
    !item.netAmount ||
    item.currency !== "PHP" ||
    item.status !== "CALCULATED"
  )
    fail(409, "The approved payroll obligation is unavailable")
  const settlements = item.verifiedSettlements
  const balance = verifiedObligationBalance(item.netAmount, settlements)
  if (
    balance.inconsistent ||
    !balance.paid.gt(0) ||
    !balance.outstanding.gt(0) ||
    !balance.outstanding.lt(payout.item.amount) ||
    !payout.attempts.length
  )
    fail(409, "A positive residual with verified partial payment is required")

  for (const attempt of payout.attempts) {
    const providerId = attempt.providerId
    if (!providerId || !attempt.providerUpdatedAt || attempt.currency !== "PHP")
      fail(409, "A prior payout is unresolved and requires Finance review")
    const unlinked = await tx.payrollXenditWebhookEvent.findFirst({
      where: {
        attemptId: null,
        event: "v3_payout.succeeded",
        evidence: { path: ["payout_id"], equals: providerId },
      },
      select: { id: true },
    })
    if (
      unlinked ||
      attempt.events.some(
        ({ processingState }) => processingState === "PENDING",
      )
    )
      fail(
        409,
        "Unattributed or pending provider evidence requires Finance review",
      )

    const prefix = providerEvidencePrefix + attempt.id + "\n"
    const receipt = settlements.find(
      (row) =>
        !row.reversesId &&
        row.evidence.startsWith(prefix) &&
        !settlements.some(({ reversesId }) => reversesId === row.id),
    )
    const confirmsReceipt = (event: (typeof attempt.events)[number]) => {
      const { evidence, processingState } = event
      return Boolean(
        receipt &&
        event.event === "v3_payout.succeeded" &&
        ["PROCESSED", "INVESTIGATE_AMOUNT"].includes(processingState) &&
        isPlainObject(evidence) &&
        evidence.payout_id === providerId &&
        evidence.reference_id === "payroll-test-attempt-" + attempt.id &&
        evidence.status === "SUCCEEDED" &&
        evidence.destination_currency === "PHP" &&
        typeof evidence.destination_amount === "number" &&
        Number.isSafeInteger(evidence.destination_amount) &&
        receipt.amount.mul(100).eq(evidence.destination_amount) &&
        receipt.amount.lte(attempt.amount) &&
        (evidence.source_currency === undefined ||
          evidence.source_currency === "PHP") &&
        (evidence.source_amount === undefined ||
          evidence.source_amount === evidence.destination_amount),
      )
    }
    const disputed = attempt.events.some(
      (event) =>
        (event.processingState.startsWith("INVESTIGATE") ||
          event.event === "v3_payout.succeeded" ||
          event.event === "v3_payout.reversed") &&
        !confirmsReceipt(event),
    )
    const failedWithoutReceipt = attempt.status === "FAILED" && !receipt
    const terminalReceipt = attempt.events.some(
      (event) =>
        confirmsReceipt(event) &&
        event.providerUpdatedAt >= attempt.providerUpdatedAt! &&
        attempt.events.every(
          (other) =>
            other.providerUpdatedAt <= event.providerUpdatedAt ||
            confirmsReceipt(other),
        ),
    )
    if (
      disputed ||
      (!failedWithoutReceipt &&
        ([
          "REVERSED",
          "FAILED",
          "REJECTED",
          "CANCELLED",
          "EXPIRED",
          "COMPLIANCE_REJECTED",
        ].includes(attempt.status) ||
          !terminalReceipt))
    )
      fail(409, "A prior payout is unresolved and requires Finance review")
  }
  return balance.outstanding
}
