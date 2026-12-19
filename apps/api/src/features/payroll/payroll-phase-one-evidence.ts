import { lockPayrollPremiumSources } from "../../shared/db/locks.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { paymentDate } from "../billing/billing-writes.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
export { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import { Prisma } from "../../generated/prisma/client.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { payrollReleaseDeadline } from "./payroll-final-pay.js"
import { manilaToday } from "./payroll.service.js"
import { requireUnusedPayrollEvidenceReference } from "./payroll-settlement-references.js"
import { parseWorkflowUpload } from "../request-workflow/workflow.files.js"
import { payrollPaymentDateIssues } from "./payroll-tax-payment-period.js"
import { auditBankAllocation } from "./payroll-bank-allocations.js"
import { isLocalPayrollDevelopmentDatabase } from "./payroll-simulator.js"
import { requireBankResponseSettlement } from "./payroll-bank-responses.js"
import {
  bankInstructionBalance,
  bankResponseEvidenceWhere,
  lockPayrollPaymentRun,
  readPayrollAllocation,
} from "./payroll-payment-allocation.js"
import { payrollWebhookReviewStates } from "./payroll-xendit-payout.js"

import { providerEvidencePrefix } from "./payroll-residual-payout.js"

function bodyObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Enter a valid evidence record")
  return value as Record<string, unknown>
}

function requiredText(value: unknown, label: string, max: number) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    value.includes("\0")
  )
    fail(400, `Enter a valid ${label}`)
  return value.trim()
}

export function listEmploymentPeriods(employeeId: string) {
  return getPrisma()!.payrollEmploymentPeriod.findMany({
    where: { employeeId },
    orderBy: { startDate: "asc" },
  })
}

export function listVerifiedPayrollSettlements(runId: string) {
  return getPrisma()!.payrollVerifiedSettlement.findMany({
    where: { item: { calculation: { runId } } },
    orderBy: [{ paymentDate: "asc" }, { id: "asc" }],
  })
}

export async function readPayrollSettlementEvidence(
  runId: string,
  settlementId: string,
) {
  if (!isRecordId(settlementId)) fail(400, "Invalid settlement reference")
  const file = await getPrisma()!.payrollSettlementEvidenceFile.findFirst({
    where: { settlementId, settlement: { item: { calculation: { runId } } } },
    select: { name: true, mimeType: true, data: true },
  })
  if (!file) fail(404, "Supporting evidence file was not found.")
  return file
}

export async function verifyEmploymentPeriod(
  auth: AuthContext,
  employeeId: string,
  body: unknown,
) {
  const input = bodyObject(body)
  const useProfileStart = input.useProfileStart === true
  const startDate = paymentDate(input.startDate, "employment start date")
  const lastEmployedDate =
    input.lastEmployedDate === null
      ? null
      : paymentDate(input.lastEmployedDate, "last employed date")
  if (lastEmployedDate && lastEmployedDate < startDate)
    fail(400, "Last employed date cannot precede the start date")
  const separationReason = lastEmployedDate
    ? requiredText(input.separationReason, "separation reason", 500)
    : null
  const reason = requiredText(input.reason, "verification reason", 500)
  if (reason.length < 3)
    fail(400, "Enter a verification reason of at least three characters")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848231, hashtext(${employeeId}))`
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
      select: { status: true, startDate: true },
    })
    if (!employee) fail(404, "Employee not found")
    if (useProfileStart) {
      if (
        (!lastEmployedDate && employee.status === "INACTIVE") ||
        (lastEmployedDate ?? startDate) > manilaToday()
      )
        fail(
          409,
          "Use dates through today and enter an end date for inactive employment",
        )
      const profileStart =
        input.profileStartDate === undefined
          ? startDate
          : paymentDate(input.profileStartDate, "profile start date")
      if (employee.startDate?.getTime() !== profileStart.getTime())
        fail(
          409,
          "The profile start date changed. Reopen verification and review the latest date.",
        )
    }
    const current = await tx.payrollEmploymentPeriod.findUnique({
      where: { employeeId_startDate: { employeeId, startDate } },
    })
    if (useProfileStart && current?.lastEmployedDate)
      fail(409, "This start date belongs to a closed employment period")
    const overlap = await tx.payrollEmploymentPeriod.findFirst({
      where: {
        employeeId,
        ...(current ? { id: { not: current.id } } : {}),
        ...(lastEmployedDate ? { startDate: { lte: lastEmployedDate } } : {}),
        OR: [
          { lastEmployedDate: null },
          { lastEmployedDate: { gte: startDate } },
        ],
      },
    })
    if (overlap) fail(409, "Employment periods cannot overlap")
    if (useProfileStart && current?.verifiedAt && current.verifiedById)
      return current
    if (current?.lastEmployedDate && current.verifiedAt)
      fail(409, "This verified closed employment period already exists")
    const data = {
      lastEmployedDate,
      separationReason,
      verifiedById: auth.user.id,
      verifiedAt: new Date(),
    }
    const record = current
      ? await tx.payrollEmploymentPeriod.update({
          where: { id: current.id },
          data,
        })
      : await tx.payrollEmploymentPeriod.create({
          data: { employeeId, startDate, ...data },
        })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_EMPLOYMENT_PERIOD",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: current?.id ?? null,
        versionId: record.id,
        reason,
      },
    })
    return record
  })
}

export async function verifyPayrollSettlement(
  auth: AuthContext,
  runId: string,
  body: unknown,
) {
  const input = bodyObject(body)
  const itemId = input.itemId
  const reversesId = input.reversesId ?? null
  const providerAttemptId = input.providerAttemptId ?? null
  const bankInstructionId = input.bankInstructionId ?? null
  const bankResponseRowId = input.bankResponseRowId ?? null
  if (
    bankResponseRowId !== null &&
    (!isRecordId(bankResponseRowId) ||
      (!bankInstructionId && !reversesId) ||
      providerAttemptId ||
      input.currency !== "PHP")
  )
    fail(400, "Enter valid bank response evidence and confirm PHP")
  if (
    bankInstructionId !== null &&
    (!isRecordId(bankInstructionId) ||
      reversesId ||
      providerAttemptId ||
      input.currency !== "PHP")
  )
    fail(400, "Enter a valid bank instruction and confirm PHP payment evidence")
  if (!isRecordId(itemId) || (reversesId !== null && !isRecordId(reversesId)))
    fail(400, "Enter valid payroll obligation and reversal references")
  if (
    providerAttemptId !== null &&
    (!isUuidV4(providerAttemptId) || reversesId || input.currency !== "PHP")
  )
    fail(400, "Enter a valid provider attempt and confirm PHP payment evidence")
  if (
    typeof input.amount !== "string" ||
    !/^\d{1,12}(\.\d{1,2})?$/.test(input.amount)
  )
    fail(400, "Enter an exact PHP amount")
  const amount = new Prisma.Decimal(input.amount)
  if (!amount.gt(0)) fail(400, "Settlement must be positive")
  const paymentDay = paymentDate(input.paymentDate, "payment date")
  if (paymentDay > manilaToday())
    fail(400, "Verification requires an actual payment date")
  const method = requiredText(input.method, "payment method", 80)
  if (bankInstructionId && method !== "BANK_TRANSFER")
    fail(400, "Bank instruction settlement requires the bank transfer method")
  if (!["BANK_TRANSFER", "CASH", "CHECK", "OTHER_LIVE"].includes(method))
    fail(400, "Choose a supported live payment method")
  const reference = requiredText(
    input.reference,
    "external transaction reference",
    160,
  )
  let evidenceFile:
    Prisma.PayrollSettlementEvidenceFileCreateWithoutSettlementInput | undefined
  if (input.evidenceFile !== undefined) {
    if (!bankResponseRowId)
      fail(400, "Attachments require a linked bank response")
    const { name, mimeType, data } = parseWorkflowUpload(input.evidenceFile)
    if (!["application/pdf", "image/png", "image/jpeg"].includes(mimeType))
      fail(400, "Choose a PDF, PNG, or JPEG receipt")
    evidenceFile = { name, mimeType, data: Uint8Array.from(data) }
  }
  const evidence = requiredText(
    input.evidence ?? evidenceFile?.name,
    "supporting evidence",
    2000,
  )
  if (evidence.startsWith(providerEvidencePrefix))
    fail(400, "Enter supporting evidence separately from the provider attempt")
  const reason = requiredText(input.reason, "verification reason", 500)
  if (reason.length < 3 || input.confirmedLive !== true)
    fail(400, "Confirm that the supporting evidence is for a real payment")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPaymentRun(tx, runId)
    await requireUnusedPayrollEvidenceReference(tx, reference)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848232, hashtext(${itemId}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
    const item = await tx.payrollRunItem.findFirst({
      where: {
        id: itemId,
        status: "CALCULATED",
        currency: "PHP",
        calculation: {
          is: { ...approvedSnapshotWhere, runId, run: { status: "APPROVED" } },
        },
      },
      select: {
        netAmount: true,
        verifiedSettlements: true,
        calculation: {
          select: {
            run: {
              select: {
                period: {
                  select: {
                    configuration: { select: { firstCutoffDay: true } },
                  },
                },
              },
            },
          },
        },
        components: {
          select: {
            metadata: true,
            taxSnapshot: { select: { payDate: true } },
          },
        },
      },
    })
    if (!item?.netAmount) fail(404, "Approved payroll obligation not found")
    const providerAttempts = reversesId
      ? []
      : await tx.payrollXenditAttempt.findMany({
          where: {
            payout: {
              item: {
                payrollItemId: itemId,
                batch: { calculation: { runId } },
              },
            },
          },
          select: {
            id: true,
            requestedBy: true,
            currency: true,
            amount: true,
            events: {
              where: {
                event: "v3_payout.succeeded",
                processingState: {
                  in: ["PROCESSED", ...payrollWebhookReviewStates],
                },
              },
              select: { id: true },
              take: 1,
            },
          },
        })
    const linkedAttempt = providerAttempts.find(
      ({ id }) => id === providerAttemptId,
    )
    let settlementEvidence = evidence
    if (providerAttemptId) {
      if (
        !linkedAttempt ||
        linkedAttempt.currency !== "PHP" ||
        !linkedAttempt.events.length
      )
        fail(
          409,
          "Provider payment evidence does not match this payroll obligation",
        )
      if (linkedAttempt.requestedBy === auth.user.id)
        fail(403, "An independent reviewer must verify the provider payment")
      if (amount.gt(linkedAttempt.amount))
        fail(409, "Payment exceeds the dispatched residual amount")
      const prefix = providerEvidencePrefix + linkedAttempt.id + "\n"
      if (
        item.verifiedSettlements.some((entry) =>
          entry.evidence.startsWith(prefix),
        )
      )
        fail(409, "This provider attempt already has a verified settlement")
      settlementEvidence = requiredText(
        prefix + evidence,
        "linked supporting evidence",
        2000,
      )
    }
    const original = item.verifiedSettlements.find(
      (entry) => entry.id === reversesId,
    )
    if (
      reversesId &&
      (!original ||
        original.reversesId ||
        paymentDay < original.paymentDate ||
        !amount.eq(original.amount) ||
        item.verifiedSettlements.some(
          (entry) => entry.reversesId === reversesId,
        ))
    )
      fail(
        409,
        "Reversal must match an unreversed verified payment on this obligation",
      )
    const linkedBankId =
      typeof bankInstructionId === "string"
        ? bankInstructionId
        : original?.bankInstructionId
    const bankInstruction = linkedBankId
      ? await tx.payrollBankPaymentInstruction.findFirst({
          where: { id: linkedBankId, payoutItem: { payrollItemId: itemId } },
          select: {
            id: true,
            amount: true,
            releasedAmount: true,
            bankBatchId: true,
            destinationSnapshot: true,
            bankBatch: {
              select: {
                preparedById: true,
                batchId: true,
                batch: { select: { calculationId: true } },
              },
            },
          },
        })
      : null
    if (linkedBankId && !bankInstruction)
      fail(409, "Bank instruction does not match this payroll obligation")
    let testBankResponse = false
    if (typeof bankResponseRowId === "string") {
      if (!bankInstruction)
        fail(409, "Bank response requires the original bank instruction")
      if (bankInstruction.bankBatch.preparedById === auth.user.id)
        fail(403, "An independent reviewer must verify this bank response")
      testBankResponse = await requireBankResponseSettlement(tx, auth.user.id, {
        rowId: bankResponseRowId,
        runId,
        itemId,
        instructionId: bankInstruction.id,
        amount,
        reference,
        paymentDate: paymentDay,
        reversalId: typeof reversesId === "string" ? reversesId : null,
      })
    } else if (
      bankInstruction &&
      (await tx.payrollBankResponseRow.findFirst({
        where: {
          ...bankResponseEvidenceWhere(
            bankInstruction.bankBatchId,
            bankInstruction.id,
          ),
          ...(original && {
            classification: "RETURNED",
            settlement: { is: null },
            AND: [
              {
                OR: [
                  { priorSettlementId: null },
                  { priorSettlementId: original.id },
                ],
              },
            ],
          }),
        },
        select: { id: true },
      }))
    ) {
      fail(
        409,
        "Review and link the imported bank response before recording this payment or reversal",
      )
    }
    const destination = bankInstruction?.destinationSnapshot
    const localTestBank =
      testBankResponse &&
      isLocalPayrollDevelopmentDatabase() &&
      isPlainObject(destination) &&
      destination.environment === "XENDIT_TEST" &&
      destination.channel === "PH_BPI"
    if (testBankResponse && !localTestBank)
      fail(
        409,
        "Test bank responses can only be confirmed in local development",
      )
    const bankBalance =
      bankInstruction &&
      bankInstructionBalance(bankInstruction, item.verifiedSettlements)
    if (bankInstruction && bankBalance && !reversesId) {
      if (bankInstruction.bankBatch.preparedById === auth.user.id)
        fail(403, "An independent reviewer must verify this bank payment")
      if (
        !localTestBank &&
        (!isPlainObject(destination) ||
          destination.environment !== "REAL" ||
          destination.channel !== "BANK_TRANSFER")
      )
        fail(409, "Finance confirmation requires a live bank destination")
      if (bankBalance.reversed)
        fail(
          409,
          "Resolve the returned bank instruction before another payment",
        )
      if (amount.gt(bankBalance.reserved))
        fail(409, "Payment exceeds the remaining bank allocation")
    }
    const { paid, inconsistent } = verifiedObligationBalance(
      item.netAmount,
      item.verifiedSettlements,
    )
    if (!reversesId && inconsistent)
      fail(409, "Verified settlement evidence is inconsistent")
    if (!reversesId && paid.plus(amount).gt(item.netAmount))
      fail(409, "Payment exceeds the outstanding obligation")
    if (!reversesId && !bankInstruction) {
      const allocation = await readPayrollAllocation(
        tx,
        itemId,
        linkedAttempt?.id,
      )
      // Late provider evidence can arrive after a failed attempt freed capacity
      // for a bank instruction. Resolve that reservation before recognizing it.
      if (
        linkedAttempt &&
        amount.gt(allocation.outstanding.minus(allocation.bankReserved))
      )
        fail(
          409,
          "Resolve the conflicting bank allocation before confirming this provider payment",
        )
      if (!linkedAttempt && amount.gt(allocation.available))
        fail(
          409,
          allocation.providerReserved.gt(0) && providerAttempts.length
            ? "Identify the original provider attempt before confirming this payment"
            : "Payment exceeds the unallocated outstanding balance",
        )
    }
    if (
      reversesId &&
      (await tx.payrollDeductionEvidence.findFirst({
        where: {
          kind: "COLLECTION",
          reversesId: null,
          reversal: { is: null },
          installment: { component: { itemId } },
        },
        select: { id: true },
      }))
    )
      fail(
        409,
        "Reverse the verified deduction collections before reversing salary settlement",
      )
    const record = await tx.payrollVerifiedSettlement.create({
      data: {
        itemId,
        amount,
        paymentDate: paymentDay,
        method,
        reference,
        evidence: settlementEvidence,
        verifiedById: auth.user.id,
        reversesId,
        ...(bankInstruction ? { bankInstructionId: bankInstruction.id } : {}),
        ...(typeof bankResponseRowId === "string" ? { bankResponseRowId } : {}),
      },
    })
    if (evidenceFile)
      await tx.payrollSettlementEvidenceFile.create({
        data: { settlementId: record.id, ...evidenceFile },
      })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
      subjectId: itemId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: { previousVersionId: reversesId, versionId: record.id, reason },
    })
    if (bankInstruction && bankBalance) {
      await auditBankAllocation(
        tx,
        auth,
        {
          runId,
          batchId: bankInstruction.bankBatch.batchId,
          calculationId: bankInstruction.bankBatch.batch.calculationId,
        },
        {
          activity: reversesId
            ? "DISBURSEMENT_BANK_REOPENED"
            : "DISBURSEMENT_BANK_CONSUMED",
          bankBatchId: bankInstruction.bankBatchId,
          bankInstructionId: bankInstruction.id,
          settlementId: record.id,
          reservedBefore: bankBalance.reserved,
          reservedAfter: reversesId
            ? bankBalance.reserved.plus(amount)
            : bankBalance.reserved.minus(amount),
        },
      )
    }
    const approvedPayDate = item.components.find((line) => line.taxSnapshot)
      ?.taxSnapshot?.payDate
    const deadline = !reversesId
      ? payrollReleaseDeadline(item.components)
      : undefined
    const actualDate = paymentDay.toISOString().slice(0, 10)
    const cutoff = item.calculation.run.period.configuration.firstCutoffDay
    const issues =
      !reversesId && approvedPayDate
        ? payrollPaymentDateIssues(
            paymentDay,
            approvedPayDate,
            cutoff,
            item.components,
          )
        : null
    return {
      ...record,
      ...(deadline && actualDate > deadline
        ? { missedReleaseDeadline: deadline }
        : {}),
      ...(issues?.beforeVerifiedEarnings
        ? { paymentBeforeVerifiedEarnings: true }
        : {}),
      ...(issues?.taxPeriodMismatch && approvedPayDate
        ? {
            taxPaymentPeriodMismatch: {
              approvedPayDate,
              actualPayDate: paymentDay,
            },
          }
        : {}),
    }
  })
}
