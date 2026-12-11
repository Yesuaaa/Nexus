import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { paymentDate } from "../billing/billing-writes.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import type { PayrollEmployeeCalculationResult } from "./payroll-calculator.js"
import { nominalMonthlyPeriod, semiMonthlyCutoff } from "./payroll-periods.js"
import { statutoryTable } from "./payroll-statutory-contributions.js"
import { hasUnresolvedTaxPaymentDiscrepancy } from "./payroll-tax-payment-period.js"
import { finalPayInputs } from "./payroll-final-pay.js"

const zero = new Prisma.Decimal(0)
const day = (date: Date) => date.toISOString().slice(0, 10)
const php = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/
export const taxTableVersion = "BIR-annex-E-2026-v1"
export const annualBenefitCeiling = new Prisma.Decimal(90000)
const annexE =
  "https://bir-cdn.bir.gov.ph/local/pdf/Annex%20E%20RR%2011-2018.pdf"
const monthly = [
  [20833, 33332, "0.00", "0.15"],
  [33333, 66666, "1875.00", "0.20"],
  [66667, 166666, "8541.80", "0.25"],
  [166667, 666666, "33541.80", "0.30"],
  [666667, Infinity, "183541.80", "0.35"],
] as const
const semiMonthly = [
  [10417, 16666, "0.00", "0.15"],
  [16667, 33332, "937.50", "0.20"],
  [33333, 83332, "4270.70", "0.25"],
  [83333, 333332, "16770.70", "0.30"],
  [333333, Infinity, "91770.70", "0.35"],
] as const
const annual = [
  [250000, "0.00", "0.15"],
  [400000, "22500.00", "0.20"],
  [800000, "102500.00", "0.25"],
  [2000000, "402500.00", "0.30"],
  [8000000, "2202500.00", "0.35"],
] as const

const round = (value: Prisma.Decimal) =>
  value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)

export function periodicWithholding(
  taxable: Prisma.Decimal,
  frequency: "MONTHLY" | "SEMI_MONTHLY",
) {
  const brackets = frequency === "MONTHLY" ? monthly : semiMonthly
  if (taxable.lte(brackets[0][0])) return zero
  const bracket = brackets.find(
    ([floor, ceiling]) =>
      taxable.gte(floor) && (ceiling === Infinity || taxable.lte(ceiling)),
  )
  return bracket
    ? round(taxable.minus(bracket[0]).mul(bracket[3]).plus(bracket[2]))
    : null
}

export function annualIncomeTax(taxable: Prisma.Decimal) {
  const bracket = [...annual].reverse().find(([floor]) => taxable.gt(floor))
  return bracket
    ? round(taxable.minus(bracket[0]).mul(bracket[2]).plus(bracket[1]))
    : zero
}

export const fixedDeMinimisLimits = {
  DEPENDENT_MEDICAL_MONTHLY: { cap: 333, monthly: true },
  RICE: { cap: 2500, monthly: true },
  UNIFORM: { cap: 8000, monthly: false },
  MEDICAL_ASSISTANCE: { cap: 12000, monthly: false },
  LAUNDRY: { cap: 400, monthly: true },
  ACHIEVEMENT_AWARD: { cap: 12000, monthly: false },
  HOLIDAY_GIFT: { cap: 6000, monthly: false },
  CBA_PRODUCTIVITY: { cap: 12000, monthly: false },
} as const

type Category = keyof typeof fixedDeMinimisLimits
type AllowanceClass = "REGULAR" | "SUPPLEMENTARY" | "ANNUAL_BENEFIT" | Category
type Classification = { sourceId: string; kind: AllowanceClass }

function object(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function reference(value: unknown, label: string) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > 250 ||
    value.includes("\0")
  )
    fail(400, `Enter a verified ${label} reference.`)
  return value.trim()
}

function money(value: unknown, label: string) {
  if (typeof value !== "string" || !php.test(value))
    fail(400, `Enter an exact PHP amount for ${label}.`)
  return new Prisma.Decimal(value).toFixed(2)
}

function validateDetails(input: Record<string, unknown>) {
  if (input.confirmed !== true)
    fail(
      400,
      "Confirm that the tax classification and payment information were verified.",
    )
  if (
    !Array.isArray(input.classifications) ||
    input.classifications.length > 100
  )
    fail(400, "Classify each allowance in the payroll calculation.")
  const classifications = input.classifications.map(
    (entry: unknown): Classification => {
      const { sourceId, kind } = object(entry)
      if (
        typeof kind !== "string" ||
        (kind !== "REGULAR" &&
          kind !== "SUPPLEMENTARY" &&
          kind !== "ANNUAL_BENEFIT" &&
          !Object.hasOwn(fixedDeMinimisLimits, kind))
      )
        fail(400, "Select a supported compensation classification.")
      return {
        sourceId: reference(sourceId, "compensation component"),
        kind: kind as AllowanceClass,
      }
    },
  )
  if (
    new Set(classifications.map(({ sourceId }) => sourceId)).size !==
    classifications.length
  )
    fail(400, "Classify each compensation component only once.")
  if (
    input.mode !== "PERIODIC" &&
    input.mode !== "YEAR_END" &&
    input.mode !== "TERMINATION"
  )
    fail(400, "Select a periodic, year-end or termination tax calculation.")
  if (input.wageStatus !== "REGULAR" && input.wageStatus !== "VERIFIED_MWE")
    fail(400, "Record the verified wage classification.")
  if (!Object.hasOwn(input, "previousEmployer"))
    fail(
      400,
      "Confirm whether a previous employer paid compensation this year.",
    )
  const previous = object(input.previousEmployer)
  const previousEmployer =
    input.previousEmployer === null
      ? null
      : {
          reference: reference(previous.reference, "BIR Form 2316"),
          taxable: money(
            previous.taxable,
            "previous-employer taxable compensation",
          ),
          withheld: money(previous.withheld, "previous-employer withholding"),
          exemptBenefits: money(
            previous.exemptBenefits,
            "previous-employer exempt annual benefits",
          ),
        }
  const yearEnd = object(input.yearEnd)
  return {
    mode: input.mode,
    wageStatus: input.wageStatus,
    wageOrderReference:
      input.wageStatus === "VERIFIED_MWE"
        ? reference(
            input.wageOrderReference,
            "minimum wage order and eligibility",
          )
        : null,
    minimumWageForPeriod:
      input.wageStatus === "VERIFIED_MWE"
        ? money(
            input.minimumWageForPeriod,
            "verified statutory minimum wage for this payroll period",
          )
        : null,
    openingBenefitExemption: money(
      input.openingBenefitExemption,
      "verified annual benefits exemption already used outside this ledger",
    ),
    verifiedDeMinimisHistory: input.verifiedDeMinimisHistory === true,
    classifications,
    previousEmployer,
    yearEnd:
      input.mode !== "PERIODIC"
        ? {
            taxable: money(
              yearEnd.taxable,
              "verified prior taxable compensation from this employer",
            ),
            withheld: money(
              yearEnd.withheld,
              "verified prior withholding from this employer",
            ),
            reference: reference(
              yearEnd.reference,
              "year-to-date payroll and withholding evidence",
            ),
          }
        : null,
  }
}

type TaxDetails = ReturnType<typeof validateDetails>

export async function recordWithholdingInputs(
  auth: AuthContext,
  runId: string,
  employeeId: string,
  value: unknown,
) {
  const input = object(value)
  const details = validateDetails(input)
  if (
    new Prisma.Decimal(details.openingBenefitExemption).gt(annualBenefitCeiling)
  )
    fail(400, "The opening benefit exemption cannot exceed PHP 90,000.")
  const evidenceReference = reference(
    input.evidenceReference,
    "payroll tax evidence",
  )
  const payDate = paymentDate(input.payDate, "pay date")
  if (payDate.getUTCFullYear() !== 2026)
    fail(400, "Select a pay date in the verified 2026 tax year.")
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
    const run = await tx.payrollRun.findUnique({
      where: { id: runId },
      include: { period: true },
    })
    if (!run) fail(404, "Payroll run not found.")
    if (
      !["DRAFT", "CALCULATED", "REJECTED"].includes(run.status) ||
      run.transitionTargetRunId
    )
      fail(409, "Record tax inputs for an open regular payroll run.")
    let earliest = run.period.endDate
    if (details.mode === "TERMINATION") {
      const final = (await finalPayInputs(tx, runId)).find(
        (row) => row.employeeId === employeeId,
      )
      const employment =
        final &&
        (await tx.payrollEmploymentPeriod.findUnique({
          where: { id: final.employmentPeriodId },
        }))
      if (
        !employment?.lastEmployedDate ||
        !employment.verifiedAt ||
        employment.employeeId !== employeeId
      )
        fail(
          409,
          "Record verified final-pay evidence before termination tax inputs.",
        )
      earliest =
        employment.lastEmployedDate > run.period.startDate
          ? employment.lastEmployedDate
          : run.period.startDate
    }
    if (payDate < earliest || run.period.startDate.getUTCFullYear() !== 2026)
      fail(
        400,
        "The verified pay date must be on or after the applicable 2026 payroll cutoff.",
      )
    if (
      !(await tx.employee.findUnique({
        where: { id: employeeId },
        select: { id: true },
      }))
    )
      fail(404, "Employee not found.")
    const prior = await tx.payrollTaxInput.findFirst({
      where: { runId, employeeId },
      orderBy: { revision: "desc" },
      select: { id: true, revision: true },
    })
    const recorded = await tx.payrollTaxInput.create({
      data: {
        runId,
        employeeId,
        payDate,
        evidenceReference,
        createdById: auth.user.id,
        revision: (prior?.revision ?? 0) + 1,
        details,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "COMPENSATION",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: prior?.id ?? null,
        versionId: recorded.id,
        reason: "Recorded verified withholding tax inputs",
      },
    })
    return recorded
  })
}

export function listWithholdingInputs(runId: string, employeeId: string) {
  return getPrisma()!.payrollTaxInput.findMany({
    where: { runId, employeeId },
    orderBy: { revision: "desc" },
  })
}

type Run = {
  id: string
  transitionTargetRunId: string | null
  period: {
    startDate: Date
    endDate: Date
    isBenefitRelease?: boolean
    configuration: {
      frequency: "MONTHLY" | "SEMI_MONTHLY"
      firstCutoffDay: number | null
    }
  }
}
type TaxComponent = {
  componentType: string
  status: string
  sourceId: string | null
  amount: Prisma.Decimal | string | null
  metadata: unknown
}
type TaxInput = Prisma.PayrollTaxInputGetPayload<object>

async function inputsFor(
  tx: Prisma.TransactionClient,
  run: Run,
  ids: string[],
) {
  const rows = await tx.payrollTaxInput.findMany({
    where: {
      employeeId: { in: ids },
      run: { period: { startDate: { lte: run.period.startDate } } },
    },
    orderBy: [{ revision: "desc" }, { id: "desc" }],
  })
  const active = new Map<string, TaxInput | null>()
  for (const row of rows) {
    if (!active.has(row.employeeId)) active.set(row.employeeId, null)
    if (row.runId === run.id && !active.get(row.employeeId))
      active.set(row.employeeId, row)
  }
  return active
}

export function remainingAnnualBenefitExemption(
  opening: Prisma.Decimal,
  used: Prisma.Decimal,
) {
  return Prisma.Decimal.max(
    zero,
    annualBenefitCeiling.minus(opening).minus(used),
  )
}

async function withholdingPlan(
  tx: Prisma.TransactionClient,
  run: Run,
  employeeId: string,
  input: TaxInput | null | undefined,
  components: TaxComponent[],
  gross: Prisma.Decimal,
) {
  const hasBenefits = components.some(
    ({ metadata }) => typeof object(metadata).benefitInputId === "string",
  )
  const finalPayLine = components.find(
    ({ metadata }) =>
      typeof object(metadata).lastEmployedDate === "string" &&
      typeof object(metadata).finalPayInputId === "string",
  )
  const hasFinalPay = Boolean(finalPayLine)
  const hasPremium = components.some(
    ({ componentType }) => componentType === "PREMIUM_EARNING",
  )
  if (input === undefined && !hasBenefits && !hasFinalPay && !hasPremium)
    return { inactive: true } as const
  const blocked = (issue: string) => ({ issue })
  if (run.transitionTargetRunId || !input)
    return blocked(
      "Record verified withholding inputs for this regular payroll run.",
    )
  const start = day(run.period.startDate)
  const end = day(run.period.endDate)
  const month = nominalMonthlyPeriod(start)
  const { frequency, firstCutoffDay } = run.period.configuration
  const period =
    frequency === "SEMI_MONTHLY" && firstCutoffDay !== null
      ? semiMonthlyCutoff(start, firstCutoffDay)
      : month
  if (
    !run.period.isBenefitRelease &&
    (start !== period.startDate || end !== period.endDate)
  )
    return blocked("Withholding on a shortened payroll period requires review.")
  const payDate = day(input.payDate)
  if (
    components.some(({ metadata }) => {
      const earnedThrough = object(metadata).decemberEarnedThrough
      return typeof earnedThrough === "string" && payDate < earnedThrough
    })
  )
    return blocked(
      "Use a payment date on or after the verified December earnings date.",
    )
  if (
    payDate.slice(0, 4) !== "2026" ||
    start.slice(0, 4) !== "2026" ||
    payDate <
      (finalPayLine
        ? String(object(finalPayLine.metadata).lastEmployedDate)
        : end)
  )
    return blocked(
      "The payment date is outside the verified withholding table coverage.",
    )
  const details = input.details as unknown as TaxDetails
  if (
    run.period.isBenefitRelease &&
    (details.mode !== "PERIODIC" || payDate > `${start.slice(0, 4)}-12-24`)
  )
    return blocked(
      "Use the supported December benefit payment date and verified periodic tax evidence.",
    )
  if (hasFinalPay !== (details.mode === "TERMINATION"))
    return blocked(
      "Verified termination tax inputs require a final-pay calculation.",
    )
  if (
    details.mode === "YEAR_END" &&
    (!payDate.startsWith("2026-12") || end !== "2026-12-31")
  )
    return blocked(
      "Year-end reconciliation requires the verified last regular December payroll.",
    )
  if (details.mode === "PERIODIC" && end === "2026-12-31")
    return blocked(
      "The last December payroll requires verified annual reconciliation inputs.",
    )
  if (details.previousEmployer && details.mode === "PERIODIC")
    return blocked(
      "Previous-employer compensation requires the cumulative average method during the year. Review this payroll.",
    )
  const mandatory = components.filter(
    ({ metadata, status, componentType }) =>
      componentType === "DEDUCTION" &&
      status === "CALCULATED" &&
      typeof object(metadata).statutoryAgency === "string" &&
      object(metadata).statutoryTable === statutoryTable.version,
  )
  const agencies = new Set(
    mandatory.map(({ metadata }) => object(metadata).statutoryAgency),
  )
  const benefitOnly =
    finalPayLine && object(finalPayLine.metadata).benefitOnlyFinalPay === true
  if (
    !benefitOnly &&
    !run.period.isBenefitRelease &&
    (mandatory.length !== 3 ||
      !["SSS", "PHILHEALTH", "PAGIBIG"].every((agency) =>
        agencies.has(agency),
      ) ||
      mandatory.some(({ amount }) => amount === null))
  )
    return blocked(
      "Complete the verified SSS, PhilHealth, and Pag-IBIG calculation before withholding tax.",
    )
  const mandatoryEmployee = mandatory.reduce(
    (sum, { amount }) => sum.plus(amount!),
    zero,
  )
  const earnings = components.filter(
    ({ componentType, metadata }) =>
      (componentType === "BASE_EARNING" ||
        componentType === "ALLOWANCE" ||
        componentType === "PREMIUM_EARNING") &&
      object(metadata).terminationTaxRefund !== true,
  )
  if (
    !earnings.length ||
    earnings.some(
      ({ status, amount }) => status !== "CALCULATED" || amount === null,
    ) ||
    !earnings.reduce((sum, { amount }) => sum.plus(amount!), zero).eq(gross)
  )
    return blocked("The classified earnings do not reconcile to payroll gross.")
  const allowances = earnings.filter(
    ({ componentType }) => componentType === "ALLOWANCE",
  )
  const premiums = earnings.filter(
    ({ componentType }) => componentType === "PREMIUM_EARNING",
  )
  if (
    premiums.some(({ metadata }) => {
      const evidence = object(metadata)
      return (
        evidence.premiumWithholding !== "INCLUDED" ||
        evidence.premiumTaxClass !== "SUPPLEMENTARY" ||
        evidence.premiumMwe !== "EXCLUDED" ||
        typeof evidence.premiumBasisReviewId !== "string" ||
        typeof evidence.premiumEvidenceFingerprint !== "string" ||
        mandatory.length !== 3 ||
        mandatory.some(
          ({ metadata: agency }) =>
            object(agency).premiumBasisReviewId !==
              evidence.premiumBasisReviewId ||
            object(agency).premiumEvidenceFingerprint !==
              evidence.premiumEvidenceFingerprint,
        )
      )
    })
  )
    return blocked(
      "Premium withholding requires matching reviewed financial treatment and contribution evidence.",
    )
  const classifications = new Map(
    details.classifications.map(({ sourceId, kind }) => [sourceId, kind]),
  )
  const manualAllowances = allowances.filter(
    ({ metadata }) =>
      typeof object(metadata).benefitInputId !== "string" &&
      typeof object(metadata).finalPayTaxClass !== "string",
  )
  if (
    manualAllowances.some(
      ({ sourceId }) => !sourceId || !classifications.has(sourceId),
    ) ||
    classifications.size !==
      new Set(manualAllowances.map(({ sourceId }) => sourceId)).size
  )
    return blocked("Classify all allowances in the current payroll revision.")

  const opening = new Prisma.Decimal(details.openingBenefitExemption)
  if (
    details.previousEmployer &&
    new Prisma.Decimal(details.previousEmployer.exemptBenefits).gt(opening)
  )
    return blocked(
      "Include the exempt benefits from the verified BIR Form 2316 in the opening annual balance.",
    )
  const history = await tx.payrollTaxSnapshot.findMany({
    where: { employeeId, year: 2026 },
  })
  if (
    history.some(
      (row) =>
        row.annualized ||
        row.payDate >= input.payDate ||
        !row.openingBenefitExemption.eq(opening),
    )
  )
    return blocked(
      "Review the annual opening balance or payment sequence before approving withholding.",
    )
  const used = history.reduce(
    (sum, row) => sum.plus(row.benefitExemption),
    zero,
  )
  const categoryExemptions: Partial<Record<Category, string>> = {}
  const categoryAmounts = new Map<Category, Prisma.Decimal>()
  const mwe = details.wageStatus === "VERIFIED_MWE"
  const base = earnings
    .filter(({ componentType }) => componentType === "BASE_EARNING")
    .reduce((sum, { amount }) => sum.plus(amount!), zero)
  if (
    mwe &&
    (!details.minimumWageForPeriod ||
      !base.gt(0) ||
      !base.eq(details.minimumWageForPeriod))
  )
    return blocked(
      "The base earnings do not match the verified minimum wage amount for this pay period.",
    )
  let regular = mwe ? zero : base
  let supplementary = premiums.reduce(
    (sum, { amount }) => sum.plus(amount!),
    zero,
  )
  let annualBenefits = zero
  for (const { sourceId, amount, metadata } of allowances) {
    const finalPayClass = object(metadata).finalPayTaxClass
    if (finalPayClass === "VERIFIED_SEPARATION_EXEMPT") continue
    if (finalPayClass === "SUPPLEMENTARY") {
      supplementary = supplementary.plus(amount!)
      continue
    }
    const benefitClass = object(metadata).benefitTaxClass
    const kind =
      benefitClass === "ANNUAL_BENEFIT" || benefitClass === "SUPPLEMENTARY"
        ? benefitClass
        : classifications.get(sourceId!)!
    if (kind === "REGULAR") regular = regular.plus(amount!)
    else if (kind === "SUPPLEMENTARY")
      supplementary = supplementary.plus(amount!)
    else if (kind === "ANNUAL_BENEFIT")
      annualBenefits = annualBenefits.plus(amount!)
    else
      categoryAmounts.set(
        kind,
        (categoryAmounts.get(kind) ?? zero).plus(amount!),
      )
  }
  if (categoryAmounts.size && payDate < "2026-01-06")
    return blocked(
      "The updated de minimis limits do not cover this payment date.",
    )
  if (
    categoryAmounts.size &&
    (!details.verifiedDeMinimisHistory ||
      !opening.isZero() ||
      details.previousEmployer)
  )
    return blocked(
      "Verify prior category usage before applying a de minimis cap to imported history.",
    )
  for (const [category, amount] of categoryAmounts) {
    const rule = fixedDeMinimisLimits[category]
    const claimed = history.reduce((sum, row) => {
      if (rule.monthly && day(row.payDate).slice(0, 7) !== payDate.slice(0, 7))
        return sum
      const entry = object(object(row.details).categoryExemptions)[category]
      return sum.plus(typeof entry === "string" ? entry : 0)
    }, zero)
    const exempt = Prisma.Decimal.min(
      amount,
      Prisma.Decimal.max(zero, new Prisma.Decimal(rule.cap).minus(claimed)),
    )
    categoryExemptions[category] = exempt.toFixed(2)
    annualBenefits = annualBenefits.plus(amount.minus(exempt))
  }
  const benefitExemption = Prisma.Decimal.min(
    annualBenefits,
    remainingAnnualBenefitExemption(opening, used),
  )
  supplementary = supplementary.plus(annualBenefits.minus(benefitExemption))
  const classifiedBenefits = allowances
    .filter(
      ({ metadata }) => typeof object(metadata).benefitInputId === "string",
    )
    .sort((left, right) => left.sourceId!.localeCompare(right.sourceId!))
  const phaseFourAnnual = classifiedBenefits.reduce(
    (total, line) =>
      object(line.metadata).benefitTaxClass === "ANNUAL_BENEFIT"
        ? total.plus(line.amount!)
        : total,
    zero,
  )
  let availableForBenefits = Prisma.Decimal.max(
    zero,
    benefitExemption.minus(annualBenefits.minus(phaseFourAnnual)),
  )
  const benefitAllocations = classifiedBenefits.map((line) => {
    const amount = new Prisma.Decimal(line.amount!)
    const exempt =
      object(line.metadata).benefitTaxClass === "ANNUAL_BENEFIT"
        ? Prisma.Decimal.min(amount, availableForBenefits)
        : zero
    availableForBenefits = availableForBenefits.minus(exempt)
    return {
      inputId: line.sourceId,
      exempt: exempt.toFixed(2),
      taxable: amount.minus(exempt).toFixed(2),
    }
  })
  if (mwe && (regular.gt(0) || supplementary.gt(0) || details.previousEmployer))
    return blocked(
      "Mixed taxable compensation for a minimum wage earner requires review.",
    )
  const taxableRegular = mwe
    ? zero
    : Prisma.Decimal.max(zero, regular.minus(mandatoryEmployee))
  const taxable = mwe
    ? zero
    : Prisma.Decimal.max(
        zero,
        regular.plus(supplementary).minus(mandatoryEmployee),
      )
  let tax
  let annualTaxable: string | null = null
  let annualTaxDue: string | null = null
  if (details.yearEnd) {
    const yearStart = new Date("2026-01-01")
    const employment = await tx.payrollEmploymentPeriod.findMany({
      where: {
        employeeId,
        startDate: { lt: run.period.startDate },
        OR: [
          { lastEmployedDate: null },
          { lastEmployedDate: { gte: yearStart } },
        ],
      },
      select: { startDate: true, lastEmployedDate: true },
    })
    if (
      await tx.payrollRun.findFirst({
        where: {
          status: { not: "APPROVED" },
          period: { endDate: { gte: yearStart, lt: run.period.startDate } },
          OR: [
            { calculations: { some: { items: { some: { employeeId } } } } },
            { taxInputs: { some: { employeeId } } },
            ...employment.map(({ startDate, lastEmployedDate }) => ({
              period: {
                endDate: { gte: startDate },
                ...(lastEmployedDate
                  ? { startDate: { lte: lastEmployedDate } }
                  : {}),
              },
            })),
          ],
        },
        select: { id: true },
      })
    )
      return blocked(
        "Resolve earlier open withholding runs before year-end reconciliation.",
      )
    if (
      await hasUnresolvedTaxPaymentDiscrepancy(tx, {
        employeeId,
        year: input.payDate.getUTCFullYear(),
      })
    )
      return blocked(
        "Resolve verified tax payment-period discrepancies before year-end reconciliation.",
      )
    const confirmedTaxable = new Prisma.Decimal(details.yearEnd.taxable)
    const confirmedWithheld = new Prisma.Decimal(details.yearEnd.withheld)
    const approvedTaxable = history.reduce(
      (sum, row) => sum.plus(String(object(row.details).taxable)),
      zero,
    )
    const approvedWithheld = history.reduce(
      (sum, row) => sum.plus(String(object(row.details).withholding)),
      zero,
    )
    if (
      confirmedTaxable.lt(approvedTaxable) ||
      confirmedWithheld.lt(approvedWithheld)
    )
      return blocked(
        "Verified year-to-date amounts are below the recorded approved payroll totals.",
      )
    const combined = confirmedTaxable
      .plus(taxable)
      .plus(details.previousEmployer?.taxable ?? 0)
    const liability = annualIncomeTax(combined)
    tax = liability
      .minus(confirmedWithheld)
      .minus(details.previousEmployer?.withheld ?? 0)
    if (tax.lt(0) && details.mode !== "TERMINATION")
      return blocked(
        "Annual reconciliation is due a tax refund. Review it outside automatic payroll withholding.",
      )
    annualTaxable = combined.toFixed(2)
    annualTaxDue = liability.toFixed(2)
  } else {
    const baseline = periodicWithholding(taxableRegular, frequency)
    if (
      supplementary.gt(0) &&
      (!baseline?.gt(0) || supplementary.gte(taxableRegular))
    )
      return blocked(
        "This supplementary compensation requires the cumulative average method.",
      )
    tax = periodicWithholding(taxable, frequency)
    if (tax === null)
      return blocked(
        "The taxable amount falls between printed Annex E brackets. Review the centavo treatment.",
      )
  }
  const withholding = tax.toFixed(2)
  const metadata = {
    withholdingTable: taxTableVersion,
    ...(tax.lt(0) ? { terminationTaxRefund: true } : {}),
    ...(benefitAllocations.length
      ? { benefitAllocations: JSON.stringify(benefitAllocations) }
      : {}),
    withholdingSource: annexE,
    taxInputId: input.id,
    payDate,
    taxable: taxable.toFixed(2),
    taxableRegular: taxableRegular.toFixed(2),
    taxableSupplementary: supplementary.toFixed(2),
    mandatoryEmployee: mandatoryEmployee.toFixed(2),
    withholding,
    annualTaxable,
    annualTaxDue,
    benefitExemption: benefitExemption.toFixed(2),
    annualBenefitUsed: opening.plus(used).plus(benefitExemption).toFixed(2),
    taxMethod: details.mode,
    wageStatus: details.wageStatus,
    wageOrderReference: details.wageOrderReference,
    minimumWageForPeriod: details.minimumWageForPeriod,
  }
  return { tax, opening, benefitExemption, metadata, categoryExemptions }
}

export async function applyWithholdingTax(
  tx: Prisma.TransactionClient,
  run: Run,
  results: PayrollEmployeeCalculationResult[],
) {
  const inputs = await inputsFor(
    tx,
    run,
    results.map(({ employee }) => employee.id),
  )
  for (const item of results) {
    const reviewedPremium =
      item.status === "REVIEW_REQUIRED" &&
      item.blocks.length === 0 &&
      item.warnings.length === 1 &&
      item.warnings[0]?.code === "PREMIUM_FINANCIAL_INTEGRATION_REQUIRED" &&
      item.components.some(
        ({ componentType }) => componentType === "PREMIUM_EARNING",
      )
    if (
      (item.status !== "CALCULATED" && !reviewedPremium) ||
      item.grossAmount === null ||
      item.netAmount === null ||
      item.deductionsAmount === null
    )
      continue
    if (reviewedPremium && !inputs.get(item.employee.id)) continue
    const plan = await withholdingPlan(
      tx,
      run,
      item.employee.id,
      inputs.get(item.employee.id),
      item.components,
      new Prisma.Decimal(item.grossAmount),
    )
    if ("inactive" in plan) continue
    if (reviewedPremium && "issue" in plan) {
      item.warnings.push({
        code: "WITHHOLDING_REVIEW_REQUIRED",
        message: plan.issue!,
      })
      item.netAmount = null
      continue
    }
    if ("issue" in plan || plan.tax.gt(item.netAmount)) {
      item.status = "BLOCKED"
      item.grossAmount = item.netAmount = item.deductionsAmount = null
      item.blocks.push({
        code: "WITHHOLDING_REVIEW_REQUIRED",
        message:
          "issue" in plan
            ? plan.issue!
            : "Available pay does not cover the required withholding.",
      })
      continue
    }
    item.netAmount = new Prisma.Decimal(item.netAmount)
      .minus(plan.tax)
      .toFixed(2)
    if (plan.tax.lt(0))
      item.grossAmount = new Prisma.Decimal(item.grossAmount)
        .minus(plan.tax)
        .toFixed(2)
    else
      item.deductionsAmount = new Prisma.Decimal(item.deductionsAmount)
        .plus(plan.tax)
        .toFixed(2)
    item.components.push({
      componentType: plan.tax.lt(0) ? "ALLOWANCE" : "DEDUCTION",
      status: "CALCULATED",
      sourceId: plan.metadata.taxInputId,
      name: plan.tax.lt(0)
        ? "BIR termination tax refund"
        : "BIR withholding tax",
      amount: plan.tax.abs().toFixed(2),
      metadata: plan.metadata,
    })
  }
}

export async function revalidateWithholdingApproval(
  tx: Prisma.TransactionClient,
  run: Run,
  calculationId: string,
  approve: boolean,
) {
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId },
    include: { components: true },
  })
  const inputs = await inputsFor(
    tx,
    run,
    items.map(({ employeeId }) => employeeId),
  )
  for (const item of items) {
    const input = inputs.get(item.employeeId)
    const lines = item.components.filter(
      ({ metadata }) => typeof object(metadata).withholdingTable === "string",
    )
    if (
      input === undefined &&
      !lines.length &&
      !item.components.some(
        ({ metadata }) =>
          typeof object(metadata).benefitInputId === "string" ||
          typeof object(metadata).finalPayInputId === "string",
      )
    )
      continue
    const plan =
      item.grossAmount === null
        ? null
        : await withholdingPlan(
            tx,
            run,
            item.employeeId,
            input,
            item.components,
            item.grossAmount.minus(
              lines
                .filter(
                  ({ metadata }) =>
                    object(metadata).terminationTaxRefund === true,
                )
                .reduce((sum, row) => sum.plus(row.amount ?? 0), zero),
            ),
          )
    const [line] = lines
    if (
      !plan ||
      "inactive" in plan ||
      "issue" in plan ||
      !input ||
      lines.length !== 1 ||
      !line?.amount?.eq(plan.tax.abs()) ||
      line.status !== "CALCULATED" ||
      Object.entries(plan.metadata).some(
        ([key, value]) => object(line.metadata)[key] !== value,
      )
    )
      fail(
        409,
        plan && "issue" in plan
          ? plan.issue!
          : "Withholding tax inputs changed. Recalculate payroll.",
      )
    if (approve)
      await tx.payrollTaxSnapshot.create({
        data: {
          employeeId: item.employeeId,
          runId: run.id,
          inputId: input.id,
          componentId: line.id,
          year: 2026,
          payDate: input.payDate,
          annualized: plan.metadata.taxMethod !== "PERIODIC",
          openingBenefitExemption: plan.opening,
          benefitExemption: plan.benefitExemption,
          details: {
            ...plan.metadata,
            categoryExemptions: plan.categoryExemptions,
          },
        },
      })
  }
}
