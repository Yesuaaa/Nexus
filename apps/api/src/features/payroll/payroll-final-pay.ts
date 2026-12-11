import { randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import type {
  PayrollCalculationComponent,
  PayrollEmployeeCalculationResult,
} from "./payroll-calculator.js"
import {
  verifiedObligationBalance,
  verifiedSettlementSelect,
} from "../billing/billing-payroll-settlements.js"

type Tx = Prisma.TransactionClient
type Run = {
  id: string
  transitionTargetRunId: string | null
  period: { startDate: Date; endDate: Date }
}
type Cause =
  | "NONE"
  | "REDUNDANCY"
  | "LABOR_SAVING"
  | "RETRENCHMENT"
  | "QUALIFYING_CLOSURE"
  | "QUALIFYING_DISEASE"
type Details = {
  cause: Cause
  serviceMonths: number
  separationBasis: string
  separationTaxExempt: boolean
  evidence: string
  contributionEvidence: string
  offsetEvidence: string | null
  authorizedOffsets: string[]
  thirteenthMonthIneligibilityEvidence?: string
  paymentPolicyDays?: number
  paymentPolicyEvidence?: string
  salaryAccountedEvidence: string | null
  leave: { reference: string; days: string; rate: string; evidence: string }[]
  contractual: { amount: string; evidence: string } | null
}
type Input = {
  id: string
  employeeId: string
  employmentPeriodId: string
  recordedById: string
  details: Details
}
const causes: Cause[] = [
  "NONE",
  "REDUNDANCY",
  "LABOR_SAVING",
  "RETRENCHMENT",
  "QUALIFYING_CLOSURE",
  "QUALIFYING_DISEASE",
]
const zero = new Prisma.Decimal(0)
const dateKey = (date: Date) => date.toISOString().slice(0, 10)

export function finalPayDueDate(lastEmployedDate: Date, days = 30) {
  const due = new Date(lastEmployedDate)
  due.setUTCDate(due.getUTCDate() + days)
  return dateKey(due)
}

export function payrollReleaseDeadline(
  components: readonly { metadata: Prisma.JsonValue }[],
) {
  return components
    .flatMap(({ metadata }) => {
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
        return []
      if (
        typeof metadata.finalPayInputId === "string" &&
        typeof metadata.lastEmployedDate === "string"
      ) {
        const separation = new Date(metadata.lastEmployedDate)
        if (!Number.isFinite(separation.getTime())) return []
        return [
          typeof metadata.paymentDueDate === "string"
            ? metadata.paymentDueDate
            : finalPayDueDate(separation),
        ]
      }
      if (
        metadata.benefitKind === "THIRTEENTH_MONTH" &&
        metadata.installmentReconciliationOnly !== true &&
        typeof metadata.earningYear === "number"
      )
        return [`${metadata.earningYear}-12-24`]
      return []
    })
    .sort()[0]
}

export function minimumSeparationPay(
  cause: Cause,
  months: number,
  basis: Prisma.Decimal,
) {
  if (cause === "NONE") return zero
  const years = Math.floor(months / 12) + Number(months % 12 >= 6)
  const multiplier =
    cause === "REDUNDANCY" || cause === "LABOR_SAVING" ? 1 : 0.5
  return Prisma.Decimal.max(
    basis,
    basis.mul(years).mul(multiplier),
  ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
}

function text(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 1000)
    fail(400, `Provide ${label}.`)
  return value.trim()
}
function decimal(value: unknown, label: string, places = 2) {
  if (
    typeof value !== "string" ||
    !new RegExp(`^(?:0|[1-9]\\d{0,9})(?:\\.\\d{1,${places}})?$`).test(value)
  )
    fail(400, `Enter a valid ${label}.`)
  return value
}
function object(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Invalid final pay evidence.")
  return value as Record<string, unknown>
}

export async function recordFinalPay(
  actorId: string,
  runId: string,
  employeeId: string,
  value: unknown,
) {
  const input = object(value)
  const cause = input.cause as Cause
  const months = input.serviceMonths
  if (
    !causes.includes(cause) ||
    typeof months !== "number" ||
    !Number.isSafeInteger(months) ||
    months < 0 ||
    months > 1200
  )
    fail(
      400,
      "Select a legal ground and enter verified complete service months.",
    )
  const employmentPeriodId = text(
    input.employmentPeriodId,
    "the verified employment period",
  )
  const leave = input.leave ?? []
  const authorizedOffsets = input.authorizedOffsets ?? []
  const paymentPolicyDays = input.paymentPolicyDays ?? 30
  if (
    typeof paymentPolicyDays !== "number" ||
    !Number.isSafeInteger(paymentPolicyDays) ||
    paymentPolicyDays < 0 ||
    paymentPolicyDays > 30
  )
    fail(400, "Enter a final-pay policy of 0 to 30 calendar days.")
  if (!Array.isArray(authorizedOffsets) || authorizedOffsets.length > 40)
    fail(400, "Provide the individual sources for authorized final offsets.")
  if (!Array.isArray(leave) || leave.length > 20)
    fail(400, "Enter up to 20 verified leave balances.")
  const details: Details = {
    cause,
    serviceMonths: months,
    separationBasis: decimal(
      input.separationBasis ?? "0",
      "separation pay base",
    ),
    separationTaxExempt: input.separationTaxExempt === true,
    evidence: text(input.evidence, "the separation basis and service evidence"),
    contributionEvidence: text(
      input.contributionEvidence,
      "reviewed treatment for SSS, PhilHealth and Pag-IBIG",
    ),
    offsetEvidence: input.offsetEvidence
      ? text(
          input.offsetEvidence,
          "lawful deduction authority and confirmed balances",
        )
      : null,
    authorizedOffsets: authorizedOffsets.map((value) =>
      text(value, "an authorized offset source"),
    ),
    ...(input.thirteenthMonthIneligibilityEvidence
      ? {
          thirteenthMonthIneligibilityEvidence: text(
            input.thirteenthMonthIneligibilityEvidence,
            "documented 13th month ineligibility",
          ),
        }
      : {}),
    paymentPolicyDays,
    ...(paymentPolicyDays < 30
      ? {
          paymentPolicyEvidence: text(
            input.paymentPolicyEvidence,
            "the more favorable payment policy",
          ),
        }
      : {}),
    salaryAccountedEvidence: input.salaryAccountedEvidence
      ? text(
          input.salaryAccountedEvidence,
          "evidence that final salary and applicable contribution bases are already accounted for",
        )
      : null,
    leave: leave.map((value) => {
      const line = object(value)
      if (line.taxTreatment !== "VERIFIED_TAXABLE")
        fail(
          409,
          "Leave conversion requires verified taxable treatment in this release. Route other treatments for tax review.",
        )
      return {
        reference: text(
          line.reference,
          "the leave entitlement source",
        ).toUpperCase(),
        days: decimal(line.days, "convertible leave-days balance", 6),
        rate: decimal(line.rate, "leave conversion rate"),
        evidence: text(
          line.evidence,
          "leave eligibility and approved balance evidence",
        ),
      }
    }),
    contractual: input.contractual
      ? (() => {
          const line = object(input.contractual)
          if (line.taxTreatment !== "VERIFIED_TAXABLE")
            fail(
              409,
              "The contractual benefit requires verified taxable treatment or separate tax review.",
            )
          return {
            amount: decimal(line.amount, "contractual amount"),
            evidence: text(
              line.evidence,
              "the applicable contractual entitlement",
            ),
          }
        })()
      : null,
  }
  if (
    new Set(details.leave.map((line) => line.reference)).size !==
    details.leave.length
  )
    fail(400, "Use each leave source once.")
  if (cause !== "NONE" && new Prisma.Decimal(details.separationBasis).lte(0))
    fail(400, "A positive certified separation pay base is required.")
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
    const run = await tx.payrollRun.findUnique({
      where: { id: runId },
      include: { period: true },
    })
    if (!run) fail(404, "Payroll run not found.")
    if (
      run.transitionTargetRunId ||
      run.period.isBenefitRelease ||
      !["DRAFT", "CALCULATED", "REJECTED"].includes(run.status)
    )
      fail(409, "Record separation evidence in an open regular payroll run.")
    await finalEmployment(
      tx,
      run,
      employeeId,
      employmentPeriodId,
      Boolean(details.salaryAccountedEvidence),
    )
    const id = randomUUID()
    await tx.$executeRaw`
      INSERT INTO "PayrollFinalPayInput" (id, "runId", "employeeId", "employmentPeriodId", "recordedById", revision, details)
      SELECT ${id}, ${runId}, ${employeeId}, ${employmentPeriodId}, ${actorId}, COALESCE(MAX(revision), 0) + 1, ${JSON.stringify(details)}::jsonb
      FROM "PayrollFinalPayInput" WHERE "runId" = ${runId} AND "employeeId" = ${employeeId}
    `
    return { id }
  })
}

export function listFinalPay(runId: string, employeeId: string) {
  return getPrisma()!.$queryRaw`
    SELECT f.*, p."lastEmployedDate" FROM "PayrollFinalPayInput" f
    JOIN "PayrollEmploymentPeriod" p ON p.id = f."employmentPeriodId"
    WHERE f."runId" = ${runId} AND f."employeeId" = ${employeeId} ORDER BY f.revision DESC
  `
}
export function finalPayInputs(tx: Tx, runId: string) {
  return tx.$queryRaw<Input[]>`
    SELECT DISTINCT ON ("employeeId") id, "employeeId", "employmentPeriodId", "recordedById", details
    FROM "PayrollFinalPayInput" WHERE "runId" = ${runId} ORDER BY "employeeId", revision DESC
  `
}
async function finalEmployment(
  tx: Tx,
  run: Run,
  employeeId: string,
  id: string,
  benefitOnly: boolean,
) {
  const period = await tx.payrollEmploymentPeriod.findFirst({
    where: {
      id,
      employeeId,
      verifiedAt: { not: null },
      verifiedById: { not: null },
      lastEmployedDate: benefitOnly
        ? { lt: run.period.startDate }
        : { gte: run.period.startDate, lte: run.period.endDate },
    },
  })
  if (!period?.lastEmployedDate)
    fail(
      409,
      "Select the verified separation matching this salary or benefit-only calculation.",
    )
  if (
    benefitOnly &&
    !(await tx.payrollRunItem.findFirst({
      where: {
        employeeId,
        calculation: {
          ...approvedSnapshotWhere,
          run: {
            status: "APPROVED",
            period: {
              startDate: { lte: period.lastEmployedDate },
              endDate: {
                gte: period.lastEmployedDate,
                lt: run.period.startDate,
              },
            },
          },
        },
        components: {
          some: { componentType: "BASE_EARNING", status: "CALCULATED" },
        },
      },
      select: { id: true },
    }))
  )
    fail(
      409,
      "Benefit-only final pay requires an approved earlier salary revision covering the last employed day.",
    )
  if (
    await tx.payrollEmploymentPeriod.findFirst({
      where: {
        employeeId,
        startDate: { gt: period.lastEmployedDate, lte: run.period.endDate },
      },
    })
  )
    fail(409, "A rehire in this same payroll period requires review.")
  return { ...period, lastEmployedDate: period.lastEmployedDate }
}

async function plan(tx: Tx, run: Run, input: Input) {
  const period = await finalEmployment(
    tx,
    run,
    input.employeeId,
    input.employmentPeriodId,
    Boolean(input.details.salaryAccountedEvidence),
  )
  const history = await tx.payrollEmploymentPeriod.findMany({
    where: {
      employeeId: input.employeeId,
      startDate: { lte: period.lastEmployedDate },
    },
    orderBy: { startDate: "asc" },
  })
  if (
    history.some(
      (span, index) =>
        !span.verifiedAt ||
        !span.verifiedById ||
        (index > 0 &&
          (!history[index - 1]!.lastEmployedDate ||
            history[index - 1]!.lastEmployedDate! >= span.startDate)),
    )
  )
    fail(409, "Verify nonoverlapping employment history for final pay.")
  const earliest = history[0]!.startDate
  const last = period.lastEmployedDate
  const maximumMonths =
    (last.getUTCFullYear() - earliest.getUTCFullYear()) * 12 +
    last.getUTCMonth() -
    earliest.getUTCMonth() +
    Number(last.getUTCDate() >= earliest.getUTCDate())
  if (input.details.serviceMonths > maximumMonths)
    fail(409, "Certified service exceeds the employment history.")
  const keys = [
    "EMPLOYMENT:" + period.id,
    ...input.details.leave.map((line) => "LEAVE:" + line.reference),
  ]
  const claimed = await tx.$queryRaw<{ key: string }[]>`
    SELECT key FROM "PayrollFinalPayClaim"
    WHERE "employeeId" = ${input.employeeId} AND key IN (${Prisma.join(keys)})
  `
  if (claimed.length)
    fail(409, "This separation or leave entitlement is already approved.")
  const earlier = await tx.payrollRunItem.findMany({
    where: {
      employeeId: input.employeeId,
      calculation: {
        ...approvedSnapshotWhere,
        run: {
          id: { not: run.id },
          status: "APPROVED",
          period: {
            endDate: { gte: period.startDate, lt: run.period.startDate },
          },
        },
      },
    },
    select: {
      id: true,
      netAmount: true,
      verifiedSettlements: { select: verifiedSettlementSelect },
    },
    orderBy: { id: "asc" },
  })
  const outstanding = earlier.reduce(
    (total, item) =>
      total.plus(
        item.netAmount
          ? verifiedObligationBalance(item.netAmount, item.verifiedSettlements)
              .outstanding
          : zero,
      ),
    zero,
  )
  const details = input.details
  const separation = minimumSeparationPay(
    details.cause,
    details.serviceMonths,
    new Prisma.Decimal(details.separationBasis),
  )
  const lines: PayrollCalculationComponent[] = [
    {
      componentType: "DEDUCTION",
      status: "CALCULATED",
      sourceId: input.id,
      name: "Final pay review",
      amount: "0.00",
      metadata: {
        finalPayInputId: input.id,
        benefitOnlyFinalPay: Boolean(details.salaryAccountedEvidence),
        salaryAccountedEvidence: details.salaryAccountedEvidence,
        lastEmployedDate: dateKey(period.lastEmployedDate),
        paymentDueDate: finalPayDueDate(
          period.lastEmployedDate,
          details.paymentPolicyDays,
        ),
        paymentPolicyEvidence: details.paymentPolicyEvidence ?? null,
        thirteenthMonthIneligibilityEvidence:
          details.thirteenthMonthIneligibilityEvidence ?? null,
        existingUnpaidPayrollNet: outstanding.toFixed(2),
        legalGround: details.cause,
        serviceMonths: details.serviceMonths,
        evidence: details.evidence,
        contributionEvidence: details.contributionEvidence,
        employmentHistory: JSON.stringify(
          history.map((span) => [
            span.id,
            span.startDate,
            span.lastEmployedDate,
            span.verifiedAt,
          ]),
        ),
      },
    },
  ]
  const earning = (
    name: string,
    amount: Prisma.Decimal,
    evidence: string,
    tax: string,
  ) => {
    if (amount.gt(0))
      lines.push({
        componentType: "ALLOWANCE",
        status: "CALCULATED",
        sourceId: input.id,
        name,
        amount: amount.toFixed(2, Prisma.Decimal.ROUND_HALF_UP),
        metadata: {
          finalPayInputId: input.id,
          finalPayTaxClass: tax,
          evidence,
        },
      })
  }
  earning(
    "Separation pay",
    separation,
    details.evidence,
    details.separationTaxExempt
      ? "VERIFIED_SEPARATION_EXEMPT"
      : "SUPPLEMENTARY",
  )
  for (const entry of details.leave)
    earning(
      "Leave conversion · " + entry.reference,
      new Prisma.Decimal(entry.days).mul(entry.rate),
      entry.evidence,
      "SUPPLEMENTARY",
    )
  if (details.contractual)
    earning(
      "Contractual final benefit",
      new Prisma.Decimal(details.contractual.amount),
      details.contractual.evidence,
      "SUPPLEMENTARY",
    )
  return { keys, lines, earningYear: last.getUTCFullYear() }
}

async function verifyFinalPayBenefit(
  tx: Tx,
  input: Input,
  earningYear: number,
  components: { metadata: unknown }[],
) {
  if (
    components.some(({ metadata }) => {
      const benefit = metadata as {
        benefitKind?: string
        earningYear?: number
      } | null
      return (
        benefit?.benefitKind === "THIRTEENTH_MONTH" &&
        benefit.earningYear === earningYear
      )
    })
  )
    return
  if (input.details.thirteenthMonthIneligibilityEvidence) {
    const [prior] = await tx.$queryRaw<{ claimed: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM "PayrollBenefitClaim"
        WHERE "employeeId" = ${input.employeeId} AND "earningYear" = ${earningYear}
        AND kind = 'THIRTEENTH_MONTH') AS claimed
    `
    if (!prior?.claimed) return
  }
  fail(
    409,
    "Calculate the separation-year 13th month entitlement or document ineligibility. Reconcile any prior approved installment.",
  )
}

export async function applyFinalPay(
  tx: Tx,
  run: Run,
  evidence: Input[],
  results: PayrollEmployeeCalculationResult[],
) {
  for (const input of evidence) {
    const item = results.find(
      (result) => result.employee.id === input.employeeId,
    )
    if (!item)
      fail(
        409,
        "Final pay requires a calculation for the employee in this regular run.",
      )
    if (
      item.status !== "CALCULATED" ||
      item.grossAmount === null ||
      item.netAmount === null
    )
      continue
    try {
      const proposed = await plan(tx, run, input)
      await verifyFinalPayBenefit(
        tx,
        input,
        proposed.earningYear,
        item.components,
      )
      const extra = proposed.lines.reduce(
        (total, line) =>
          line.componentType === "ALLOWANCE" ? total.plus(line.amount!) : total,
        zero,
      )
      if (
        input.details.salaryAccountedEvidence &&
        extra.plus(item.grossAmount).lte(0)
      )
        fail(
          409,
          "Record a positive payable benefit for the benefit-only statement.",
        )
      item.grossAmount = new Prisma.Decimal(item.grossAmount)
        .plus(extra)
        .toFixed(2)
      item.netAmount = new Prisma.Decimal(item.netAmount).plus(extra).toFixed(2)
      item.components.push(...proposed.lines)
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("status" in error) ||
        error.status !== 409
      )
        throw error
      item.status = "BLOCKED"
      item.grossAmount = item.deductionsAmount = item.netAmount = null
      item.blocks.push({
        code: "FINAL_PAY_REVIEW_REQUIRED",
        message: error.message,
      })
    }
  }
}

export async function revalidateFinalPay(
  tx: Tx,
  run: Run,
  calculationId: string,
  approver: string | null,
) {
  const evidence = await finalPayInputs(tx, run.id)
  if (!evidence.length) return
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId },
    include: { components: true },
  })
  for (const input of evidence) {
    if (approver === input.recordedById)
      fail(403, "Final pay evidence requires independent approval.")
    const proposed = await plan(tx, run, input)
    const item = items.find((row) => row.employeeId === input.employeeId)
    await verifyFinalPayBenefit(
      tx,
      input,
      proposed.earningYear,
      item?.components ?? [],
    )
    const lines =
      item?.components.filter((line) => line.sourceId === input.id) ?? []
    if (
      lines.length !== proposed.lines.length ||
      proposed.lines.some(
        (expected) =>
          !lines.some(
            (actual) =>
              actual.name === expected.name &&
              actual.amount?.eq(expected.amount!) &&
              Object.entries(expected.metadata).every(
                ([key, value]) =>
                  (actual.metadata as Record<string, unknown>)[key] === value,
              ),
          ),
      )
    )
      fail(409, "Final pay evidence changed. Recalculate before approval.")
    checkFinalOffsets(item!.components, input.details)
    if (approver)
      for (const key of proposed.keys) {
        const inserted = await tx.$executeRaw`
          INSERT INTO "PayrollFinalPayClaim" ("employeeId", key, "inputId", "calculationId")
          VALUES (${input.employeeId}, ${key}, ${input.id}, ${calculationId}) ON CONFLICT DO NOTHING
        `
        if (inserted !== 1)
          fail(409, "A final pay entitlement has already been claimed.")
      }
  }
}

function checkFinalOffsets(
  components: {
    componentType: string
    sourceId: string | null
    amount: Prisma.Decimal | string | null
    metadata: unknown
  }[],
  details: Details,
) {
  const voluntary = components.filter((line) => {
    const metadata = line.metadata as Record<string, unknown>
    return (
      line.componentType === "DEDUCTION" &&
      line.amount &&
      new Prisma.Decimal(line.amount).gt(0) &&
      !metadata.statutoryAgency &&
      !metadata.withholdingTable
    )
  })
  if (
    voluntary.some(
      (line) =>
        !details.offsetEvidence ||
        !line.sourceId ||
        !details.authorizedOffsets.includes(line.sourceId),
    )
  )
    fail(
      409,
      "Verify lawful authorization and balances for every final deduction and scheduled loan offset.",
    )
  if (
    voluntary.some((line) => {
      const metadata = line.metadata as {
        loanInstallmentId?: string
        scheduled?: string
      }
      return (
        metadata.loanInstallmentId &&
        metadata.scheduled &&
        new Prisma.Decimal(line.amount!).lt(metadata.scheduled)
      )
    })
  )
    fail(
      409,
      "The authorized loan installment exceeds available final pay. Resolve the offset before approval.",
    )
}

export function validateFinalPayOffsets(
  evidence: Input[],
  results: PayrollEmployeeCalculationResult[],
) {
  for (const item of results) {
    const input = evidence.find((row) => row.employeeId === item.employee.id)
    if (!input || item.status !== "CALCULATED") continue
    try {
      checkFinalOffsets(item.components, input.details)
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("status" in error) ||
        error.status !== 409
      )
        throw error
      item.status = "BLOCKED"
      item.grossAmount = item.deductionsAmount = item.netAmount = null
      item.blocks.push({
        code: "FINAL_PAY_OFFSET_REVIEW_REQUIRED",
        message: error.message,
      })
    }
  }
}
