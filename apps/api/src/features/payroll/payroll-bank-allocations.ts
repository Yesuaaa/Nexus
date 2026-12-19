import { createHash } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import {
  bankInstructionBalance,
  bankResponseEvidenceWhere,
  lockPayrollPaymentRun,
  parseAllocationAmount,
  readPayrollAllocation,
} from "./payroll-payment-allocation.js"

const instructionSelect = {
  id: true,
  bankBatchId: true,
  payoutItemId: true,
  employeeId: true,
  destinationId: true,
  approvedAmount: true,
  amount: true,
  currency: true,
  releasedAmount: true,
} satisfies Prisma.PayrollBankPaymentInstructionSelect

const batchSelect = {
  id: true,
  batchId: true,
  preparedAt: true,
  preparedById: true,
  instructions: { select: instructionSelect, orderBy: { payoutItemId: "asc" } },
} satisfies Prisma.PayrollBankTransferBatchSelect

const releaseReasons = [
  "PREPARATION_CANCELLED",
  "NO_PAYMENT_VERIFIED",
  "RETURN_VERIFIED",
] as const
type ReleaseReason = (typeof releaseReasons)[number]

export async function auditBankAllocation(
  tx: Prisma.TransactionClient,
  auth: AuthContext,
  source: { batchId: string; calculationId: string; runId: string },
  entry: {
    activity:
      | "DISBURSEMENT_BANK_PREPARED"
      | "DISBURSEMENT_BANK_RELEASED"
      | "DISBURSEMENT_BANK_CONSUMED"
      | "DISBURSEMENT_BANK_REOPENED"
    bankBatchId: string
    bankInstructionId: string
    reservedBefore: Prisma.Decimal
    reservedAfter: Prisma.Decimal
    allocationReason?: ReleaseReason
    allocationEvidenceId?: string
    settlementId?: string
  },
) {
  const { runId, ...batch } = source
  await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
    action: "PAYROLL_DOCUMENT_ACTIVITY",
    subjectType: "PAYROLL_RUN",
    subjectId: runId,
    origin: "PAYROLL_MANAGEMENT",
    changedFields: [],
    changes: {
      ...batch,
      ...entry,
      reservedBefore: entry.reservedBefore.toFixed(2),
      reservedAfter: entry.reservedAfter.toFixed(2),
    },
  })
}

export async function lockBankParent(
  tx: Prisma.TransactionClient,
  batchId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${batchId}))`
  const batch = await tx.payrollDisbursementBatch.findUnique({
    where: { id: batchId },
    select: {
      id: true,
      status: true,
      currency: true,
      calculationId: true,
      calculation: { select: { runId: true } },
    },
  })
  if (!batch) fail(404, "Disbursement batch not found")
  await lockPayrollPaymentRun(tx, batch.calculation.runId)
  return batch
}

function bankDestinationWhere(): Prisma.PayrollEmployeeDestinationWhereInput {
  return {
    status: "APPROVED",
    OR: [
      { environment: "REAL", channel: "BANK_TRANSFER" },
      ...(["development", "test"].includes(process.env.NODE_ENV ?? "")
        ? [{ environment: "XENDIT_TEST" as const, channel: "PH_BPI" }]
        : []),
    ],
  }
}

export async function listPayrollBankCandidates(batchId: string) {
  return getPrisma()!.$transaction(async (tx) => {
    const batch = await lockBankParent(tx, batchId)
    if (batch.status !== "BLOCKED" || batch.currency !== "PHP") return []
    const payouts = await tx.payrollDisbursementItem.findMany({
      where: {
        batchId,
        amount: { gt: 0 },
        payrollItem: { status: "CALCULATED" },
      },
      select: {
        id: true,
        payrollItem: {
          select: { id: true, employeeId: true, employeeNameSnapshot: true },
        },
      },
      orderBy: { id: "asc" },
    })
    const destinations = await tx.payrollEmployeeDestination.findMany({
      where: {
        ...bankDestinationWhere(),
        employeeId: {
          in: payouts.map(({ payrollItem }) => payrollItem.employeeId),
        },
      },
      select: { id: true, employeeId: true, masked: true, channel: true },
    })
    const rows = []
    for (const { id, payrollItem } of payouts) {
      const matches = destinations.filter(
        (destination) => destination.employeeId === payrollItem.employeeId,
      )
      if (!matches.length) continue
      const allocation = await readPayrollAllocation(tx, payrollItem.id)
      if (allocation.available.gt(0))
        rows.push({
          payoutItemId: id,
          employeeName: payrollItem.employeeNameSnapshot,
          available: allocation.available.toFixed(2),
          destinations: matches.map(({ id, masked, channel }) => ({
            id,
            masked,
            channel,
          })),
        })
    }
    return rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName))
  })
}

export async function preparePayrollBankBatch(
  auth: AuthContext,
  batchId: string,
  body: unknown,
) {
  if (
    !isPlainObject(body) ||
    !isUuidV4(body.requestId) ||
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 100
  )
    fail(400, "Provide a request ID and 1 to 100 reviewed payout items")
  const requestId = body.requestId.toLowerCase()
  const items = (body.items as unknown[])
    .map((entry) => {
      if (
        !isPlainObject(entry) ||
        !isRecordId(entry.payoutItemId) ||
        !isRecordId(entry.destinationId)
      )
        fail(400, "Provide valid payout item and destination references")
      const amount = parseAllocationAmount(entry.amount)
      const expectedAvailable = parseAllocationAmount(entry.expectedAvailable)
      if (!amount.gt(0)) fail(400, "Bank allocation must be positive")
      return {
        payoutItemId: entry.payoutItemId,
        destinationId: entry.destinationId,
        amount,
        expectedAvailable,
      }
    })
    .sort((first, second) =>
      first.payoutItemId.localeCompare(second.payoutItemId),
    )
  const payoutIds = items.map(({ payoutItemId }) => payoutItemId)
  if (new Set(payoutIds).size !== items.length)
    fail(400, "Each payout item can appear only once per bank batch")
  const requestHash = createHash("sha256")
    .update(JSON.stringify(items))
    .digest("hex")

  return getPrisma()!.$transaction(
    async (tx) => {
      const batch = await lockBankParent(tx, batchId)
      const replay = await tx.payrollBankTransferBatch.findUnique({
        where: { batchId_requestId: { batchId, requestId } },
        select: { ...batchSelect, requestHash: true },
      })
      if (replay) {
        const { requestHash: originalHash, ...prepared } = replay
        if (
          prepared.preparedById !== auth.user.id ||
          originalHash !== requestHash
        )
          fail(409, "This bank preparation request ID was already used")
        return { replayed: true, batch: prepared }
      }
      const runId = batch.calculation.runId
      const revision = await tx.payrollRunCalculation.findFirst({
        where: {
          id: batch.calculationId,
          ...approvedSnapshotWhere,
          run: { id: runId, status: "APPROVED" },
        },
        select: { revision: true, run: { select: { calculationCount: true } } },
      })
      if (
        batch.status !== "BLOCKED" ||
        batch.currency !== "PHP" ||
        !revision ||
        revision.revision !== revision.run.calculationCount
      )
        fail(
          409,
          "Validate the batch against the approved PHP payroll before bank preparation",
        )

      const payouts = await tx.payrollDisbursementItem.findMany({
        where: {
          batchId,
          id: { in: payoutIds },
          payrollItem: { calculationId: batch.calculationId },
        },
        select: {
          id: true,
          payrollItemId: true,
          payrollItem: { select: { employeeId: true } },
        },
      })
      if (payouts.length !== items.length)
        fail(404, "A payout item does not belong to this batch")
      const byId = new Map(payouts.map((payout) => [payout.id, payout]))
      for (const employeeId of [
        ...new Set(payouts.map((payout) => payout.payrollItem.employeeId)),
      ].sort())
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${employeeId}))`

      const instructions = []
      for (const item of items) {
        const payout = byId.get(item.payoutItemId)!
        const allocation = await readPayrollAllocation(tx, payout.payrollItemId)
        if (!allocation.available.eq(item.expectedAvailable))
          fail(409, "Available payroll changed since review")
        if (item.amount.gt(allocation.available))
          fail(409, "Payment exceeds the unallocated outstanding balance")
        const employeeId = payout.payrollItem.employeeId
        const destination = await tx.payrollEmployeeDestination.findFirst({
          where: {
            ...bankDestinationWhere(),
            id: item.destinationId,
            employeeId,
          },
          select: {
            environment: true,
            channel: true,
            holderName: true,
            masked: true,
            ciphertext: true,
            nonce: true,
            tag: true,
            keyVersion: true,
          },
        })
        const synthetic =
          ["development", "test"].includes(process.env.NODE_ENV ?? "") &&
          destination?.environment === "XENDIT_TEST" &&
          destination.channel === "PH_BPI"
        const liveBank =
          destination?.environment === "REAL" &&
          destination.channel === "BANK_TRANSFER"
        if (!destination || (!synthetic && !liveBank))
          fail(
            409,
            "An approved bank destination owned by the employee is required",
          )
        instructions.push({
          payoutItemId: item.payoutItemId,
          destinationId: item.destinationId,
          employeeId,
          approvedAmount: allocation.approved,
          amount: item.amount,
          destinationSnapshot: destination,
        })
      }
      const prepared = await tx.payrollBankTransferBatch.create({
        data: {
          batchId,
          requestId,
          requestHash,
          preparedById: auth.user.id,
          instructions: { create: instructions },
        },
        select: batchSelect,
      })
      for (const instruction of prepared.instructions) {
        await auditBankAllocation(
          tx,
          auth,
          { batchId, runId, calculationId: batch.calculationId },
          {
            activity: "DISBURSEMENT_BANK_PREPARED",
            bankBatchId: prepared.id,
            bankInstructionId: instruction.id,
            reservedBefore: new Prisma.Decimal(0),
            reservedAfter: instruction.amount,
          },
        )
      }
      return { replayed: false, batch: prepared }
    },
    { timeout: 20_000 },
  )
}

export async function readPayrollBankAllocations(
  batchId: string,
  payoutItemId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await lockBankParent(tx, batchId)
    const payout = await tx.payrollDisbursementItem.findFirst({
      where: { id: payoutItemId, batchId },
      select: {
        payrollItemId: true,
        payrollItem: {
          select: {
            verifiedSettlements: {
              select: {
                id: true,
                reversesId: true,
                amount: true,
                bankInstructionId: true,
              },
            },
          },
        },
        bankInstructions: {
          orderBy: { id: "desc" },
          select: {
            ...instructionSelect,
            bankBatch: { select: { preparedAt: true, preparedById: true } },
          },
        },
      },
    })
    if (!payout) fail(404, "Payout item not found")
    const allocation = await readPayrollAllocation(tx, payout.payrollItemId)
    return {
      allocation,
      instructions: payout.bankInstructions.map((instruction) => {
        const balance = bankInstructionBalance(
          instruction,
          payout.payrollItem.verifiedSettlements,
        )
        const status = balance.reserved.isZero()
          ? instruction.releasedAmount.gt(0)
            ? "RELEASED"
            : "CONSUMED"
          : balance.reversed
            ? "UNCERTAIN"
            : balance.settled.gt(0)
              ? "PARTIALLY_SETTLED"
              : "PREPARED"
        return { ...instruction, ...balance, status }
      }),
    }
  })
}

export async function releasePayrollBankAllocation(
  auth: AuthContext,
  batchId: string,
  instructionId: string,
  body: unknown,
) {
  if (
    !isPlainObject(body) ||
    body.confirmedNoOutstandingTransfer !== true ||
    !isUuidV4(body.evidenceId) ||
    !releaseReasons.some((reason) => reason === body.reason)
  )
    fail(
      400,
      "Confirm there is no outstanding bank transfer and provide a release reason and evidence ID",
    )
  const reason = body.reason as ReleaseReason
  const evidenceId = body.evidenceId.toLowerCase()
  const expected = parseAllocationAmount(body.expectedReserved)
  return getPrisma()!.$transaction(async (tx) => {
    const batch = await lockBankParent(tx, batchId)
    const instruction = await tx.payrollBankPaymentInstruction.findFirst({
      where: { id: instructionId, bankBatch: { batchId } },
      select: {
        ...instructionSelect,
        bankBatch: { select: { preparedById: true } },
        settlements: {
          select: {
            id: true,
            reversesId: true,
            amount: true,
            bankInstructionId: true,
          },
        },
      },
    })
    if (!instruction) fail(404, "Bank instruction not found")
    if (instruction.bankBatch.preparedById === auth.user.id)
      fail(403, "An independent reviewer must release this bank instruction")
    const balance = bankInstructionBalance(instruction, instruction.settlements)
    if (!balance.reserved.gt(0) || !balance.reserved.eq(expected))
      fail(409, "Bank reservation changed since review")
    const responses = await tx.payrollBankResponseRow.findMany({
      where: bankResponseEvidenceWhere(instruction.bankBatchId, instructionId),
      select: {
        bankReference: true,
        classification: true,
        match: true,
        settlement: { select: { id: true } },
        reviews: {
          where: { decision: "CLOSED_NO_TRANSFER" },
          select: { id: true },
          take: 1,
        },
      },
    })
    const resolvedReferences = new Set(
      responses
        .filter((row) => row.settlement || row.reviews.length)
        .flatMap((row) => (row.bankReference ? [row.bankReference] : [])),
    )
    if (
      responses.some(
        (row) =>
          !row.settlement &&
          !row.reviews.length &&
          !(
            row.classification === "PENDING" &&
            row.match === "EXACT_MATCH" &&
            row.bankReference &&
            resolvedReferences.has(row.bankReference)
          ),
      )
    )
      fail(
        409,
        "Resolve outstanding bank response evidence before releasing this allocation",
      )
    if (
      (balance.reversed && reason !== "RETURN_VERIFIED") ||
      (!balance.reversed && reason === "RETURN_VERIFIED") ||
      (instruction.settlements.length && reason === "PREPARATION_CANCELLED")
    )
      fail(
        409,
        "The release reason does not match the bank instruction history",
      )
    const released = await tx.payrollBankPaymentInstruction.update({
      where: { id: instructionId },
      data: { releasedAmount: { increment: balance.reserved } },
      select: instructionSelect,
    })
    await auditBankAllocation(
      tx,
      auth,
      {
        batchId,
        runId: batch.calculation.runId,
        calculationId: batch.calculationId,
      },
      {
        activity: "DISBURSEMENT_BANK_RELEASED",
        bankBatchId: instruction.bankBatchId,
        bankInstructionId: instructionId,
        reservedBefore: balance.reserved,
        reservedAfter: new Prisma.Decimal(0),
        allocationReason: reason,
        allocationEvidenceId: evidenceId,
      },
    )
    return released
  })
}
