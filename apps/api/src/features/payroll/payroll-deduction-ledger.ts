import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isRecordId, isUuidV4 } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { paymentDate } from "../billing/billing-writes.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { nominalMonthlyPeriod } from "./payroll-periods.js"
import { manilaToday } from "./payroll.service.js"
import { parseDeductionRule } from "./payroll-deduction-rules.js"
import type { PayrollEmployeeCalculationResult } from "./payroll-calculator.js"

const money = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/
const day = (value: Date) => value.toISOString().slice(0, 10)

export async function revalidateDeductionApproval(
  tx: Prisma.TransactionClient,
  run: {
    id: string
    period: { id: string; startDate: Date; endDate: Date }
    transitionTargetRunId?: string | null
  },
  revision: { id: string; calculatedAt: Date },
  approve: boolean,
) {
  if (run.transitionTargetRunId) return
  const month = nominalMonthlyPeriod(day(run.period.startDate))
  const nominalMonth = new Date(month.startDate)
  const monthEnd = new Date(month.endDate)
  const scope = { payrollRunItems: { some: { calculationId: revision.id } } }
  const rules = {
    effectiveFrom: { lte: monthEnd },
    components: { some: { deductionLineageId: { not: null } } },
  } satisfies Prisma.EmployeeCompensationWhereInput
  if (
    (await tx.employeeCompensation.findFirst({
      where: {
        ...rules,
        employee: scope,
        updatedAt: { gt: revision.calculatedAt },
      },
      select: { id: true },
    })) ||
    (await tx.payrollEmploymentPeriod.findFirst({
      where: {
        employee: {
          ...scope,
          compensations: {
            some: {
              ...rules,
              OR: [
                { effectiveTo: null },
                { effectiveTo: { gte: nominalMonth } },
              ],
            },
          },
        },
        updatedAt: { gt: revision.calculatedAt },
        startDate: { lte: monthEnd },
      },
      select: { id: true },
    }))
  )
    fail(
      409,
      "Deduction authorization or employment evidence changed. Recalculate the payroll revision.",
    )

  const components = await tx.payrollRunItemComponent.findMany({
    where: { item: { calculationId: revision.id }, componentType: "DEDUCTION" },
    select: {
      id: true,
      amount: true,
      status: true,
      metadata: true,
      item: { select: { employeeId: true } },
    },
  })
  const allocations = await activeCarryForwards(tx, run.id)
  if (
    components.some(
      ({ metadata }) =>
        metadata &&
        typeof metadata === "object" &&
        !Array.isArray(metadata) &&
        Object.hasOwn(metadata, "carryForwardAllocationId") &&
        !allocations.some(({ id }) => id === metadata.carryForwardAllocationId),
    )
  )
    fail(409, "A carry-forward allocation was released. Recalculate payroll.")
  for (const allocation of allocations) {
    await revalidateCarryForward(
      tx,
      allocation.sourceId,
      run.period,
      allocation.amount,
      allocation.id,
    )
    const matches = components.filter(
      ({ metadata }) =>
        metadata &&
        typeof metadata === "object" &&
        !Array.isArray(metadata) &&
        metadata.carryForwardAllocationId === allocation.id,
    )
    const line = matches[0]
    if (
      matches.length !== 1 ||
      !line ||
      line.status !== "CALCULATED" ||
      line.item.employeeId !== allocation.source.component.item.employeeId ||
      !line.amount?.eq(allocation.amount)
    )
      fail(
        409,
        "The carry-forward allocation is missing from this revision. Recalculate payroll.",
      )
    if (approve)
      await tx.payrollDeductionInstallment.create({
        data: {
          componentId: line.id,
          carryForwardId: allocation.id,
          scheduled: allocation.amount,
          approved: allocation.amount,
        },
      })
  }
  for (const component of components) {
    const { metadata, amount, item } = component
    if (
      !metadata ||
      typeof metadata !== "object" ||
      Array.isArray(metadata) ||
      !Object.hasOwn(metadata, "deductionLineageId")
    )
      continue
    const {
      deductionLineageId: lineageId,
      installmentSlots,
      scheduled,
      coverageFrom,
      coverageThrough,
    } = metadata
    if (
      !isUuidV4(lineageId) ||
      component.status !== "CALCULATED" ||
      amount === null ||
      typeof scheduled !== "string" ||
      !money.test(scheduled) ||
      !new Prisma.Decimal(scheduled).gt(0) ||
      amount.lt(0) ||
      amount.gt(scheduled) ||
      metadata.nominalMonth !== month.startDate ||
      metadata.authorizationStatus !== "AUTHORIZED" ||
      (installmentSlots !== "1" &&
        installmentSlots !== "2" &&
        installmentSlots !== "1,2") ||
      typeof coverageFrom !== "string" ||
      typeof coverageThrough !== "string" ||
      coverageFrom < day(run.period.startDate) ||
      coverageThrough > day(run.period.endDate) ||
      coverageFrom > coverageThrough
    )
      fail(409, "The deduction entitlement is invalid. Recalculate payroll.")
    const slots = installmentSlots.split(",").map(Number)
    if (
      await tx.payrollPeriod.findFirst({
        where: {
          id: { not: run.period.id },
          isTransitionAdjustment: false,
          startDate: { lte: new Date(coverageThrough) },
          endDate: { gte: new Date(coverageFrom) },
          run: { is: { status: { not: "REJECTED" } } },
        },
        select: { id: true },
      })
    )
      fail(409, "The deduction entitlement overlaps another payroll run.")
    if (
      await tx.payrollDeductionSlot.findFirst({
        where: {
          employeeId: item.employeeId,
          lineageId,
          nominalMonth,
          slot: { in: slots },
        },
        select: { slot: true },
      })
    )
      fail(
        409,
        "An approved payroll revision already claims this deduction installment.",
      )
    if (!approve) continue
    const installment = await tx.payrollDeductionInstallment.create({
      data: { componentId: component.id, scheduled, approved: amount },
      select: { id: true },
    })
    const inserted = await tx.payrollDeductionSlot.createMany({
      data: slots.map((slot) => ({
        employeeId: item.employeeId,
        lineageId,
        nominalMonth,
        slot,
        installmentId: installment.id,
      })),
      skipDuplicates: true,
    })
    if (inserted.count !== slots.length)
      fail(
        409,
        "An approved payroll revision already claims this deduction installment.",
      )
  }
}

const evidenceOrder = [
  { paymentDate: "asc" },
  { id: "asc" },
] satisfies Prisma.PayrollDeductionEvidenceOrderByWithRelationInput[]

function activeCarryForwards(
  tx: Prisma.TransactionClient,
  targetRunId: string,
) {
  return tx.payrollDeductionCarryForward.findMany({
    where: { targetRunId, releasedAt: null },
    include: {
      source: { include: { component: { include: { item: true } } } },
    },
    orderBy: { id: "asc" },
  })
}

export async function applyCarryForwardAllocations(
  tx: Prisma.TransactionClient,
  runId: string,
  results: PayrollEmployeeCalculationResult[],
) {
  const allocations = await activeCarryForwards(tx, runId)
  if (
    allocations.some(
      ({ source }) =>
        !results.some(
          ({ employee }) => employee.id === source.component.item.employeeId,
        ),
    )
  )
    fail(409, "A carry-forward employee is missing from this payroll run.")
  for (const result of results) {
    const requests = allocations.filter(
      ({ source }) => source.component.item.employeeId === result.employee.id,
    )
    if (
      !requests.length ||
      result.status !== "CALCULATED" ||
      result.netAmount === null ||
      result.deductionsAmount === null
    )
      continue
    const total = requests.reduce(
      (sum, { amount }) => sum.plus(amount),
      new Prisma.Decimal(0),
    )
    if (total.gt(result.netAmount)) {
      result.status = "BLOCKED"
      result.grossAmount = result.deductionsAmount = result.netAmount = null
      result.blocks.push({
        code: "DEDUCTION_CARRY_FORWARD_INSUFFICIENT_PAY",
        message:
          "Available pay cannot cover the confirmed carry-forward allocations. Reject or review the run.",
      })
      continue
    }
    result.netAmount = new Prisma.Decimal(result.netAmount)
      .minus(total)
      .toFixed(2)
    result.deductionsAmount = new Prisma.Decimal(result.deductionsAmount)
      .plus(total)
      .toFixed(2)
    for (const request of requests)
      result.components.push({
        componentType: "DEDUCTION",
        status: "CALCULATED",
        sourceId: request.source.component.id,
        name: request.source.component.name + " (carry-forward)",
        amount: request.amount.toFixed(2),
        metadata: {
          carryForwardAllocationId: request.id,
          originalInstallmentId: request.sourceId,
          sourcePayrollRevisionId: request.source.component.item.calculationId,
        },
      })
  }
  return allocations.length > 0
}

export function unallocatedDeductionBalance(
  scheduled: Prisma.Decimal,
  approved: Prisma.Decimal,
  allocations: { amount: Prisma.Decimal; id: string }[] = [],
  excludingId?: string,
) {
  return allocations.reduce(
    (balance, allocation) =>
      allocation.id === excludingId
        ? balance
        : balance.minus(allocation.amount),
    scheduled.minus(approved),
  )
}

async function revalidateCarryForward(
  tx: Prisma.TransactionClient,
  sourceId: string,
  period: { startDate: Date; endDate: Date },
  amount: Prisma.Decimal,
  currentId?: string,
) {
  const source = await tx.payrollDeductionInstallment.findFirst({
    where: {
      id: sourceId,
      carryForwardId: null,
      component: {
        item: {
          calculation: {
            ...approvedSnapshotWhere,
            run: {
              status: "APPROVED",
              period: { endDate: { lt: period.startDate } },
            },
          },
        },
      },
    },
    include: {
      slots: true,
      component: { include: { item: true } },
      carryForwards: { where: { releasedAt: null } },
    },
  })
  if (!source)
    fail(409, "Select a prior approved recurring deduction installment.")
  const slot = source.slots[0]
  const metadata = source.component.metadata
  const original = source.component.sourceId
    ? await tx.compensationComponent.findUnique({
        where: { id: source.component.sourceId },
        select: { deductionRule: true },
      })
    : null
  const originalRule = parseDeductionRule(original?.deductionRule)
  if (
    !slot ||
    slot.employeeId !== source.component.item.employeeId ||
    !originalRule?.allowCarryForward ||
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata) ||
    metadata.carryForwardEligible !== true
  )
    fail(
      409,
      "The original installment did not authorize carry-forward. Review the outstanding balance.",
    )
  const current = await tx.compensationComponent.findFirst({
    where: {
      type: "RECURRING_DEDUCTION",
      deductionLineageId: slot.lineageId,
      compensation: {
        employeeId: slot.employeeId,
        effectiveFrom: { lte: period.startDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: period.endDate } }],
      },
    },
    select: { deductionRule: true },
  })
  const rule = parseDeductionRule(current?.deductionRule)
  if (
    !rule ||
    rule.authorizationStatus !== "AUTHORIZED" ||
    !rule.allowCarryForward ||
    rule.authorizedFrom > day(period.startDate) ||
    (rule.authorizedThrough !== null &&
      rule.authorizedThrough < day(period.endDate)) ||
    rule.recipient !== originalRule.recipient ||
    rule.legalBasis !== originalRule.legalBasis ||
    rule.authorizationReference !== originalRule.authorizationReference
  )
    fail(
      409,
      "Current authorization does not permit this carry-forward. Review the outstanding balance.",
    )
  if (
    !(await tx.payrollEmploymentPeriod.findFirst({
      where: {
        employeeId: slot.employeeId,
        verifiedAt: { not: null },
        verifiedById: { not: null },
        startDate: { lte: period.startDate },
        OR: [
          { lastEmployedDate: null },
          { lastEmployedDate: { gte: period.endDate } },
        ],
      },
      select: { id: true },
    }))
  )
    fail(409, "Verify employment for the target payroll period.")
  const remaining = unallocatedDeductionBalance(
    source.scheduled,
    source.approved,
    source.carryForwards,
    currentId,
  )
  if (amount.gt(remaining))
    fail(409, "The requested amount exceeds the unallocated prior balance.")
  if (
    amount.lt(remaining) &&
    (!rule.allowPartial || !originalRule.allowPartial)
  )
    fail(409, "Authorization does not permit partial carry-forward allocation.")
  return source
}

export async function requestDeductionCarryForward(
  auth: AuthContext,
  sourceRunId: string,
  value: unknown,
) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Enter a carry-forward allocation.")
  const input = value as Record<string, unknown>
  const { installmentId, targetRunId } = input
  if (
    !isRecordId(installmentId) ||
    !isRecordId(targetRunId) ||
    typeof input.amount !== "string" ||
    !money.test(input.amount) ||
    input.confirmed !== true
  )
    fail(400, "Confirm the carry-forward authorization and amount.")
  const amount = new Prisma.Decimal(input.amount)
  if (!amount.gt(0)) fail(400, "Carry-forward amount must be positive.")
  const reason = text(input.reason, "allocation reason", 500)
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${targetRunId}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
    const target = await tx.payrollRun.findFirst({
      where: {
        id: targetRunId,
        status: "CALCULATED",
        transitionTargetRunId: null,
      },
      include: { period: true },
    })
    if (!target)
      fail(409, "Select a calculated payroll run that is open for revision.")
    if (
      !(await tx.payrollDeductionInstallment.findFirst({
        where: { id: installmentId, ...installmentScope(sourceRunId) },
        select: { id: true },
      }))
    )
      fail(404, "Approved deduction installment not found.")
    const source = await revalidateCarryForward(
      tx,
      installmentId,
      target.period,
      amount,
    )
    if (source.carryForwards.some(({ targetRunId: id }) => id === targetRunId))
      fail(
        409,
        "This installment already has an allocation for the target run.",
      )
    const item = await tx.payrollRunItem.findFirst({
      where: {
        employeeId: source.component.item.employeeId,
        status: "CALCULATED",
        calculation: {
          runId: targetRunId,
          revision: target.calculationCount,
          status: "COMPLETE",
        },
      },
      include: { components: { select: { metadata: true } } },
    })
    if (!item || item.netAmount === null)
      fail(
        409,
        "The target revision has no completed calculation for this employee.",
      )
    const prior = (await activeCarryForwards(tx, targetRunId)).filter(
      ({ source: entry }) =>
        entry.component.item.employeeId === item.employeeId,
    )
    if (
      prior.some(
        ({ id }) =>
          !item.components.some(
            ({ metadata }) =>
              metadata &&
              typeof metadata === "object" &&
              !Array.isArray(metadata) &&
              metadata.carryForwardAllocationId === id,
          ),
      )
    )
      fail(
        409,
        "Recalculate the target payroll before adding another carry-forward allocation.",
      )
    if (amount.gt(item.netAmount))
      fail(
        409,
        "The allocation exceeds available net pay on the target revision.",
      )
    const allocation = await tx.payrollDeductionCarryForward.create({
      data: {
        sourceId: installmentId,
        targetRunId,
        amount,
        reason,
        requestedById: auth.user.id,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
      subjectId: source.component.itemId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: { previousVersionId: null, versionId: allocation.id, reason },
    })
    return allocation
  })
}

export async function listCarryForwardTargets(
  sourceRunId: string,
  installmentId: string,
) {
  const prisma = getPrisma()!
  const source = await prisma.payrollDeductionInstallment.findFirst({
    where: {
      id: installmentId,
      carryForwardId: null,
      ...installmentScope(sourceRunId),
    },
    include: {
      component: {
        include: {
          item: {
            include: {
              calculation: { include: { run: { include: { period: true } } } },
            },
          },
        },
      },
      carryForwards: { where: { releasedAt: null } },
    },
  })
  if (!source) fail(404, "Approved deduction installment not found.")
  const former = source.component.item
  const remaining = source.carryForwards.reduce(
    (sum, entry) => sum.minus(entry.amount),
    source.scheduled.minus(source.approved),
  )
  if (!remaining.gt(0)) return []
  const candidates = await prisma.payrollRun.findMany({
    where: {
      status: "CALCULATED",
      transitionTargetRunId: null,
      id: { notIn: source.carryForwards.map(({ targetRunId }) => targetRunId) },
      period: { startDate: { gt: former.calculation.run.period.endDate } },
    },
    select: {
      id: true,
      reference: true,
      period: true,
      calculations: {
        orderBy: { revision: "desc" },
        take: 1,
        select: {
          status: true,
          items: {
            where: { employeeId: former.employeeId, status: "CALCULATED" },
            select: { netAmount: true },
          },
        },
      },
    },
    orderBy: [{ period: { startDate: "asc" } }, { id: "asc" }],
    take: 50,
  })
  const viable = []
  for (const target of candidates) {
    const revision = target.calculations[0]
    const net = revision?.items[0]?.netAmount
    if (revision?.status !== "COMPLETE" || !net?.gt(0)) continue
    const available = net.lt(remaining) ? net : remaining
    try {
      await revalidateCarryForward(
        prisma,
        installmentId,
        target.period,
        available,
      )
      viable.push({
        id: target.id,
        reference: target.reference,
        period: target.period.cutoffLabel,
        available: available.toFixed(2),
      })
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 409) throw error
    }
  }
  return viable
}

export async function releaseDeductionCarryForward(
  auth: AuthContext,
  sourceRunId: string,
  id: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const allocation = await tx.payrollDeductionCarryForward.findFirst({
      where: { id, source: installmentScope(sourceRunId) },
      select: {
        targetRunId: true,
        source: { select: { component: { select: { itemId: true } } } },
      },
    })
    if (!allocation) fail(404, "Carry-forward allocation not found.")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${allocation.targetRunId}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
    const released = await tx.payrollDeductionCarryForward.updateMany({
      where: {
        id,
        releasedAt: null,
        applied: null,
        targetRun: { status: "CALCULATED" },
      },
      data: { releasedAt: new Date() },
    })
    if (!released.count)
      fail(409, "Only an open, unapplied allocation can be released.")
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
      subjectId: allocation.source.component.itemId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: id,
        versionId: id,
        reason: "Released unapplied carry-forward allocation",
      },
    })
    return { id }
  })
}

export function deductionBalances(
  installment: {
    approved: Prisma.Decimal
    scheduled: Prisma.Decimal
    evidence: {
      kind: "COLLECTION" | "REMITTANCE"
      amount: Prisma.Decimal
      reversesId: string | null
    }[]
  },
  retainedAmount?: Prisma.Decimal,
) {
  let collected = new Prisma.Decimal(0)
  let remitted = new Prisma.Decimal(0)
  for (const event of installment.evidence) {
    const amount = event.reversesId ? event.amount.negated() : event.amount
    if (event.kind === "COLLECTION") collected = collected.plus(amount)
    else remitted = remitted.plus(amount)
  }
  return {
    collected,
    remitted,
    outstanding: (retainedAmount ?? installment.scheduled).minus(collected),
    pendingWithholding: (retainedAmount ?? installment.approved).minus(
      collected,
    ),
    pendingRemittance: collected.minus(remitted),
  }
}

const installmentScope = (runId: string) => ({
  component: {
    item: {
      calculation: {
        ...approvedSnapshotWhere,
        runId,
        run: { status: "APPROVED" as const },
      },
    },
  },
})

export async function listDeductionInstallments(runId: string) {
  const rows = await getPrisma()!.payrollDeductionInstallment.findMany({
    where: installmentScope(runId),
    include: {
      component: {
        select: {
          id: true,
          name: true,
          metadata: true,
          sourceId: true,
          item: {
            select: {
              id: true,
              employeeNameSnapshot: true,
              calculationId: true,
              netAmount: true,
            },
          },
        },
      },
      slots: { orderBy: { slot: "asc" } },
      evidence: { orderBy: evidenceOrder },
      loanInstallment: {
        select: {
          loan: { select: { kind: true } },
          replacement: { select: { retainedAmount: true } },
        },
      },
      carryForward: {
        include: {
          source: {
            select: {
              component: {
                select: { item: { select: { calculationId: true } } },
              },
            },
          },
        },
      },
      carryForwards: {
        orderBy: { requestedAt: "asc" },
        include: {
          targetRun: { select: { reference: true, status: true } },
          applied: {
            include: {
              evidence: { orderBy: evidenceOrder },
              component: {
                select: { item: { select: { calculationId: true } } },
              },
            },
          },
        },
      },
    },
    orderBy: { id: "asc" },
  })
  const rules = await getPrisma()!.compensationComponent.findMany({
    where: {
      id: {
        in: rows.flatMap(({ component }) =>
          component.sourceId ? [component.sourceId] : [],
        ),
      },
    },
    select: { id: true, deductionRule: true },
  })
  const byId = new Map(
    rules.map(({ id, deductionRule }) => [
      id,
      parseDeductionRule(deductionRule),
    ]),
  )
  return rows.map((row) => {
    const balances = deductionBalances(
      row,
      row.loanInstallment?.replacement?.retainedAmount,
    )
    const carried = row.carryForwards.reduce(
      (sum, { applied }) =>
        sum.plus(applied ? deductionBalances(applied).collected : 0),
      new Prisma.Decimal(0),
    )
    const allocatable = row.carryForwards.reduce(
      (sum, { amount, releasedAt }) => (releasedAt ? sum : sum.minus(amount)),
      row.scheduled.minus(row.approved),
    )
    const metadata = row.component.metadata
    const eligible = Boolean(
      !row.carryForwardId &&
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      metadata.carryForwardEligible === true,
    )
    return {
      ...row,
      ...balances,
      outstanding: balances.outstanding.minus(carried),
      carryForwardCollected: carried,
      ...(row.loanInstallment?.loan.kind === "COMPANY_ISSUED"
        ? { pendingRemittance: null }
        : {}),
      carryForwardEligible: eligible,
      carryForwardAvailable: eligible ? allocatable : new Prisma.Decimal(0),
      authorization: row.component.sourceId
        ? (byId.get(row.component.sourceId) ?? null)
        : null,
    }
  })
}

function text(input: unknown, label: string, max: number) {
  if (
    typeof input !== "string" ||
    !input.trim() ||
    input.trim().length > max ||
    input.includes("\0")
  )
    fail(400, `Enter a valid ${label}`)
  return input.trim()
}

export async function recordDeductionEvidence(
  auth: AuthContext,
  runId: string,
  value: unknown,
) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    fail(400, "Enter deduction evidence")
  const input = value as Record<string, unknown>
  const { installmentId, kind } = input
  const settlementId = input.settlementId ?? null
  const reversesId = input.reversesId ?? null
  if (
    !isRecordId(installmentId) ||
    (settlementId !== null && !isRecordId(settlementId)) ||
    (reversesId !== null && !isRecordId(reversesId)) ||
    (kind !== "COLLECTION" && kind !== "REMITTANCE") ||
    typeof input.amount !== "string" ||
    !money.test(input.amount) ||
    input.confirmedLive !== true
  )
    fail(400, "Enter an exact amount and confirm actual deduction evidence")
  const amount = new Prisma.Decimal(input.amount)
  const date = paymentDate(input.paymentDate, "deduction event date")
  if (!amount.gt(0) || date > manilaToday())
    fail(
      400,
      "Deduction evidence requires a positive amount and an actual date",
    )
  const reference = text(input.reference, "evidence reference", 160)
  const evidence = text(input.evidence, "supporting evidence", 2000)
  const reason = text(input.reason, "verification reason", 500)

  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848235, hashtext(${reference}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
    const installment = await tx.payrollDeductionInstallment.findFirst({
      where: { id: installmentId, ...installmentScope(runId) },
      include: {
        component: {
          select: {
            item: {
              select: { id: true, netAmount: true, verifiedSettlements: true },
            },
          },
        },
        evidence: { orderBy: evidenceOrder },
        loanInstallment: {
          select: {
            loan: { select: { kind: true } },
            replacement: { select: { retainedAmount: true } },
          },
        },
      },
    })
    if (!installment) fail(404, "Approved deduction installment not found")
    if (
      kind === "REMITTANCE" &&
      installment.loanInstallment?.loan.kind === "COMPANY_ISSUED"
    )
      fail(409, "A company loan repayment has no external remittance.")
    if (
      await tx.payrollDeductionEvidence.findUnique({
        where: { reference },
        select: { id: true },
      })
    )
      fail(409, "This deduction evidence reference is already registered")
    if (installment.evidence.some(({ paymentDate }) => paymentDate > date))
      fail(409, "Evidence must follow the existing deduction event dates")
    const item = installment.component.item
    const { collected, remitted, pendingWithholding, pendingRemittance } =
      deductionBalances(
        installment,
        installment.loanInstallment?.replacement?.retainedAmount,
      )
    let linkedSettlementId = settlementId
    if (reversesId) {
      const original = installment.evidence.find(({ id }) => id === reversesId)
      if (
        !original ||
        original.reversesId ||
        original.kind !== kind ||
        !original.amount.eq(amount) ||
        settlementId !== null ||
        installment.evidence.some((entry) => entry.reversesId === reversesId)
      )
        fail(
          409,
          "Reverse an unreversed event with its original kind and full amount",
        )
      if (kind === "COLLECTION" && collected.minus(amount).lt(remitted))
        fail(409, "Reverse the remittance before reversing this collection")
      linkedSettlementId = original.settlementId
    } else if (kind === "COLLECTION") {
      if (amount.gt(pendingWithholding))
        fail(409, "Collection exceeds the approved amount")
      if (item.netAmount?.gt(0)) {
        const settlement = item.verifiedSettlements.find(
          ({ id }) => id === settlementId,
        )
        if (
          !settlement ||
          settlement.reversesId ||
          date < settlement.paymentDate ||
          item.verifiedSettlements.some(
            (entry) => entry.reversesId === settlementId,
          ) ||
          !verifiedObligationBalance(
            item.netAmount,
            item.verifiedSettlements.filter(
              ({ paymentDate }) => paymentDate <= date,
            ),
          ).outstanding.isZero()
        )
          fail(
            409,
            "Verify the full employee net payment and link its settlement before recording a collection",
          )
      } else if (!item.netAmount?.isZero() || settlementId !== null) {
        fail(
          409,
          "Use verified withholding evidence for an exact zero-net revision",
        )
      }
    } else if (settlementId !== null || amount.gt(pendingRemittance)) {
      fail(
        409,
        "Remittance must be supported by an outstanding verified collection",
      )
    }
    const row = await tx.payrollDeductionEvidence.create({
      data: {
        kind,
        amount,
        paymentDate: date,
        reference,
        evidence,
        reason,
        installmentId,
        reversesId,
        settlementId: linkedSettlementId,
        verifiedById: auth.user.id,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
      subjectId: item.id,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: { previousVersionId: reversesId, versionId: row.id, reason },
    })
    return row
  })
}
