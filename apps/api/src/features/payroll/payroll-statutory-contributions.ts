import { lockPayrollPremiumSources } from "../../shared/db/locks.js"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { paymentDate } from "../billing/billing-writes.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import type { PayrollEmployeeCalculationResult } from "./payroll-calculator.js"
import { nominalMonthlyPeriod, semiMonthlyCutoff } from "./payroll-periods.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { isRecordId } from "../../shared/validation.js"
import { assertPremiumSnapshotsFresh } from "./payroll-premium-snapshot.js"

const zero = new Prisma.Decimal(0)
const php = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/
const day = (value: Date) => value.toISOString().slice(0, 10)

export const statutoryTable = {
  version: "PH-private-employees-2026-v1",
  effectiveFrom: "2026-01-01",
  effectiveThrough: "2026-12-31",
  sources: {
    SSS: "https://www.sss.gov.ph/wp-content/uploads/2024/12/2025-SSS-Contribution-Table-rev.pdf",
    PHILHEALTH:
      "https://pia.gov.ph/news/philhealth-sets-5-premium-contribution-rate-for-2026/",
    PAGIBIG:
      "https://www.pagcor.ph/pagcor-bidding/pdf/2025/may/itb-CB25-05-035COR-4542.pdf#page=51",
  },
} as const

type MonthlyBases = {
  sss: Prisma.Decimal
  philhealth: Prisma.Decimal
  pagibig: Prisma.Decimal
}
type StatutoryAgency = keyof typeof statutoryTable.sources

export function monthlyStatutoryShares(bases: MonthlyBases) {
  const credit = Prisma.Decimal.min(
    35000,
    Prisma.Decimal.max(5000, bases.sss.plus(250).div(500).floor().mul(500)),
  )
  const regularCredit = Prisma.Decimal.min(20000, credit)
  const providentCredit = credit.minus(regularCredit)
  const ec = new Prisma.Decimal(credit.gte(15000) ? 30 : 10)
  const healthBase = Prisma.Decimal.min(
    100000,
    Prisma.Decimal.max(10000, bases.philhealth),
  )
  const healthPremium = healthBase
    .mul("0.05")
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
  const healthEmployee = healthPremium
    .div(2)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
  const fundSalary = Prisma.Decimal.min(10000, bases.pagibig)
  return [
    {
      agency: "SSS" as const,
      basis: bases.sss,
      assessmentBasis: credit,
      employee: credit.mul("0.05"),
      employer: credit.mul("0.10").plus(ec),
      employeeRegular: regularCredit.mul("0.05").toFixed(2),
      employerRegular: regularCredit.mul("0.10").toFixed(2),
      employeeMPF: providentCredit.mul("0.05").toFixed(2),
      employerMPF: providentCredit.mul("0.10").toFixed(2),
      employerEC: ec.toFixed(2),
    },
    {
      agency: "PHILHEALTH" as const,
      basis: bases.philhealth,
      assessmentBasis: healthBase,
      employee: healthEmployee,
      employer: healthPremium.minus(healthEmployee),
    },
    {
      agency: "PAGIBIG" as const,
      basis: bases.pagibig,
      assessmentBasis: fundSalary,
      employee: fundSalary
        .mul(fundSalary.lte(1500) ? "0.01" : "0.02")
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
      employer: fundSalary
        .mul("0.02")
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    },
  ]
}

export function statutoryAllocation(
  employee: Prisma.Decimal,
  employer: Prisma.Decimal,
  slot: number,
) {
  const first = employee.div(2).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
  return {
    employee:
      slot === 0 ? employee : slot === 1 ? first : employee.minus(first),
    employer: slot === 1 ? zero : employer,
  }
}

export async function listStatutoryBases(employeeId: string) {
  return getPrisma()!.payrollStatutoryBasis.findMany({
    where: { employeeId },
    orderBy: [{ month: "desc" }, { revision: "desc" }],
  })
}

export async function recordStatutoryBasis(
  auth: AuthContext,
  employeeId: string,
  value: unknown,
) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Enter the verified statutory bases.")
  const input = value as Record<string, unknown>
  const date = paymentDate(input.month, "statutory contribution month")
  const start = day(date)
  const nominal = nominalMonthlyPeriod(start)
  if (
    start !== nominal.startDate ||
    start < statutoryTable.effectiveFrom ||
    nominal.endDate > statutoryTable.effectiveThrough
  )
    fail(400, "Select the first day of a verified 2026 contribution month.")
  const evidenceReference =
    typeof input.evidenceReference === "string"
      ? input.evidenceReference.trim()
      : ""
  if (
    input.confirmedStandardPrivateEmployee !== true ||
    !evidenceReference ||
    evidenceReference.length > 250 ||
    evidenceReference.includes("\0")
  )
    fail(
      400,
      "Confirm standard private-sector eligibility and record the evidence reference.",
    )
  function verifiedAmount(key: string) {
    const amount = input[key]
    if (
      typeof amount !== "string" ||
      !php.test(amount) ||
      new Prisma.Decimal(amount).lte(0)
    )
      fail(
        400,
        "Enter each verified contribution basis as a positive PHP amount.",
      )
    return new Prisma.Decimal(amount)
  }
  const amounts = {
    sss: verifiedAmount("sss"),
    philhealth: verifiedAmount("philhealth"),
    pagibig: verifiedAmount("pagibig"),
  }
  const hourlyInput = input.hourlyEvidence
  let hourlyCompensationId: string | null = null
  let hourlyBasisEvidence: string | null = null
  if (hourlyInput !== undefined) {
    if (
      !hourlyInput ||
      typeof hourlyInput !== "object" ||
      Array.isArray(hourlyInput)
    )
      fail(400, "Enter the reviewed hourly contribution evidence.")
    const reviewed = hourlyInput as Record<string, unknown>
    const reference =
      typeof reviewed.reference === "string" ? reviewed.reference.trim() : ""
    if (
      !isRecordId(reviewed.compensationId) ||
      reference.length < 5 ||
      reference.length > 500 ||
      reference.includes("\0") ||
      reviewed.confirmedPhilhealthBasicExcludesPremiums !== true ||
      reviewed.confirmedSssActualRemuneration !== true ||
      reviewed.confirmedPagibigFundSalary !== true
    )
      fail(
        400,
        "Confirm each hourly agency basis and provide its evidence reference.",
      )
    if (new Date(nominal.endDate) >= manilaCalendarDay())
      fail(
        409,
        "Hourly contribution bases require a completed contribution month.",
      )
    hourlyCompensationId = reviewed.compensationId
    hourlyBasisEvidence = reference
  }
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
      select: { employmentType: true },
    })
    if (!employee) fail(404, "Employee not found.")
    if (employee.employmentType !== "FULL_TIME")
      fail(
        409,
        "This statutory profile requires a standard full-time employee.",
      )
    if (hourlyCompensationId) {
      const hourly = await tx.employeeCompensation.findFirst({
        where: {
          id: hourlyCompensationId,
          employeeId,
          payType: "HOURLY",
          currency: "PHP",
          effectiveFrom: { lte: date },
          OR: [
            { effectiveTo: null },
            { effectiveTo: { gte: new Date(nominal.endDate) } },
          ],
        },
        select: { id: true },
      })
      if (!hourly)
        fail(
          409,
          "Hourly evidence must identify a compensation version covering the full month.",
        )
    }
    if (
      await tx.payrollRunItem.findFirst({
        where: {
          employeeId,
          calculation: {
            run: {
              status: "APPROVED",
              period: {
                isBenefitRelease: false,
                startDate: { lte: new Date(nominal.endDate) },
                endDate: { gte: date },
              },
            },
          },
        },
        select: { id: true },
      })
    )
      fail(
        409,
        "An approved payroll already covers this employee and contribution month.",
      )
    const previous = await tx.payrollStatutoryBasis.findFirst({
      where: { employeeId, month: date },
      orderBy: { revision: "desc" },
      select: { id: true, revision: true },
    })
    const basis = await tx.payrollStatutoryBasis.create({
      data: {
        ...amounts,
        employeeId,
        month: date,
        revision: (previous?.revision ?? 0) + 1,
        evidenceReference,
        hourlyCompensationId,
        hourlyBasisEvidence,
        createdById: auth.user.id,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "COMPENSATION",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: previous?.id ?? null,
        versionId: basis.id,
        reason: "Recorded verified statutory contribution bases",
      },
    })
    return basis
  })
}

type Run = {
  transitionTargetRunId: string | null
  period: {
    startDate: Date
    endDate: Date
    configuration: {
      id: string
      frequency: "MONTHLY" | "SEMI_MONTHLY"
      firstCutoffDay: number | null
      effectiveFrom: Date
      effectiveTo: Date | null
    }
  }
}

function contributionBases(
  tx: Prisma.TransactionClient,
  run: Run,
  employeeIds: string[],
) {
  return tx.payrollStatutoryBasis
    .findMany({
      where: {
        employeeId: { in: employeeIds },
        month: {
          lte: new Date(
            nominalMonthlyPeriod(day(run.period.startDate)).startDate,
          ),
        },
      },
      orderBy: [{ month: "desc" }, { revision: "desc" }],
      distinct: ["employeeId"],
    })
    .then((rows) => new Map(rows.map((row) => [row.employeeId, row])))
}

type StatutoryBasis = Prisma.PayrollStatutoryBasisGetPayload<object>

async function validateHourlyPremiumBasisEvidence(
  tx: Prisma.TransactionClient,
  basis: StatutoryBasis,
  evidenceId: string,
  fingerprint?: string,
  duringCalculation = false,
  duringApproval = false,
) {
  let record = await tx.payrollPremiumEvidence.findUnique({
    where: { id: evidenceId },
    include: {
      item: {
        include: {
          calculation: {
            include: {
              run: {
                include: { period: { include: { configuration: true } } },
              },
            },
          },
        },
      },
    },
  })
  if (
    !record ||
    !basis.hourlyCompensationId ||
    !basis.hourlyBasisEvidence ||
    record.item.employeeId !== basis.employeeId
  )
    fail(409, "The hourly premium evidence does not match this basis.")
  if (fingerprint) {
    const run = record.item.calculation.run
    const current = await tx.payrollPremiumEvidence.findFirst({
      where: {
        item: {
          employeeId: basis.employeeId,
          calculation: {
            runId: run.id,
            revision: run.calculationCount - (duringCalculation ? 1 : 0),
          },
        },
      },
      include: {
        item: {
          include: {
            calculation: {
              include: {
                run: {
                  include: { period: { include: { configuration: true } } },
                },
              },
            },
          },
        },
      },
    })
    if (!current)
      fail(
        409,
        "Review the current premium calculation before using this basis.",
      )
    record = current
  }
  const calculation = record.item.calculation,
    run = calculation.run,
    period = run.period
  const month = nominalMonthlyPeriod(day(basis.month))
  if (
    (run.status !== "CALCULATED" &&
      !(duringApproval && run.status === "PENDING_APPROVAL")) ||
    calculation.revision !==
      run.calculationCount - (duringCalculation ? 1 : 0) ||
    day(period.startDate) !== month.startDate ||
    day(period.endDate) !== month.endDate ||
    period.configuration.frequency !== "MONTHLY" ||
    period.isBenefitRelease ||
    run.transitionTargetRunId
  )
    fail(409, "Review the current full-month hourly premium calculation.")
  const evidence = record.evidence
  if (
    !evidence ||
    typeof evidence !== "object" ||
    Array.isArray(evidence) ||
    evidence.status !== "CALCULATED" ||
    typeof evidence.financialBasisFingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(evidence.financialBasisFingerprint) ||
    (fingerprint && evidence.financialBasisFingerprint !== fingerprint) ||
    !Array.isArray(evidence.classifiedEarnings)
  )
    fail(409, "Premium financial evidence is incomplete or changed.")
  const totals = evidence.totals
  if (
    !totals ||
    typeof totals !== "object" ||
    Array.isArray(totals) ||
    totals.unpricedApprovedRemainderMilliseconds !== 0 ||
    typeof totals.totalAdditional !== "string" ||
    !php.test(totals.totalAdditional)
  )
    fail(409, "Premium financial evidence is incomplete.")
  const rows = evidence.classifiedEarnings
  if (
    !rows.every(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        typeof row.amount === "string" &&
        php.test(row.amount),
    )
  )
    fail(409, "Premium financial evidence is incomplete.")
  const positives = rows.filter((row) =>
    new Prisma.Decimal((row as { amount: string }).amount).gt(0),
  )
  if (
    !positives.length ||
    !positives.some(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        row.identity === "OVERTIME",
    ) ||
    !rows
      .reduce((sum, row) => sum.plus((row as { amount: string }).amount), zero)
      .eq(totals.totalAdditional) ||
    !positives.every(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        ["OVERTIME", "ADDITIONAL_BASIC_COMPENSATION"].includes(
          String(row.identity),
        ) &&
        row.workClassification === "ORDINARY" &&
        row.compensationId === basis.hourlyCompensationId &&
        row.status === "REVIEWED" &&
        Array.isArray(row.unresolvedReasons) &&
        row.unresolvedReasons.length === 0 &&
        row.financialTreatmentEvidence &&
        typeof row.financialTreatmentEvidence === "object" &&
        !Array.isArray(row.financialTreatmentEvidence) &&
        row.financialTreatmentEvidence.payBasis === "HOURLY",
    )
  )
    fail(
      409,
      "Review the hourly overtime financial treatments before binding this basis.",
    )
  await assertPremiumSnapshotsFresh(tx, {
    runId: run.id,
    calculationId: calculation.id,
    revision: calculation.revision,
    startDate: month.startDate,
    endDate: month.endDate,
  })
  return evidence.financialBasisFingerprint
}

export async function reviewHourlyPremiumBasis(
  auth: AuthContext,
  employeeId: string,
  basisId: string,
  value: unknown,
) {
  if (
    !isRecordId(employeeId) ||
    !isRecordId(basisId) ||
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !isRecordId((value as Record<string, unknown>).premiumEvidenceId)
  )
    fail(400, "Select a valid basis and premium evidence.")
  const body = value as Record<string, unknown>
  if (
    body.confirmedAgencyBases !== true ||
    typeof body.reviewReference !== "string" ||
    body.reviewReference.trim().length < 5 ||
    body.reviewReference.length > 500 ||
    body.reviewReference.includes("\0")
  )
    fail(
      400,
      "Confirm the agency bases and provide the independent review reference.",
    )
  const reviewReference = body.reviewReference.trim()
  const evidenceId = (value as { premiumEvidenceId: string }).premiumEvidenceId
  return getPrisma()!.$transaction(
    async (tx) => {
      await lockPayrollPremiumSources(tx, "source")
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
      const basis = await tx.payrollStatutoryBasis.findUnique({
        where: { id: basisId },
      })
      if (!basis || basis.employeeId !== employeeId)
        fail(404, "Statutory basis not found.")
      const latest = await tx.payrollStatutoryBasis.findFirst({
        where: { employeeId, month: basis.month },
        orderBy: { revision: "desc" },
        select: { id: true },
      })
      if (latest?.id !== basis.id)
        fail(409, "Review the latest statutory basis revision.")
      if (basis.createdById === auth.user.id)
        fail(
          403,
          "A different authorized administrator must review this basis.",
        )
      if (
        await tx.payrollHourlyPremiumBasisReview.findUnique({
          where: { basisId },
        })
      )
        fail(409, "This basis already has an immutable premium review.")
      const fingerprint = await validateHourlyPremiumBasisEvidence(
        tx,
        basis,
        evidenceId,
      )
      const review = await tx.payrollHourlyPremiumBasisReview.create({
        data: {
          basisId,
          premiumEvidenceId: evidenceId,
          fingerprint,
          reviewReference,
          reviewedById: auth.user.id,
        },
      })
      await writeWorkforceManagementChange(
        tx,
        createManagementOperation(auth),
        {
          action: "VERSION_CREATED",
          origin: "PAYROLL_MANAGEMENT",
          subjectType: "COMPENSATION",
          subjectId: employeeId,
          changedFields: ["previousVersionId", "versionId", "reason"],
          changes: {
            previousVersionId: null,
            versionId: basisId,
            reason: "Independently reviewed hourly premium statutory basis",
          },
        },
      )
      return review
    },
    { isolationLevel: "Serializable" },
  )
}

async function contributionPlan(
  tx: Prisma.TransactionClient,
  run: Run,
  employeeId: string,
  basis: StatutoryBasis | undefined,
  finalPay = false,
  duringCalculation = false,
  duringApproval = false,
) {
  const { configuration, startDate, endDate } = run.period
  const month = nominalMonthlyPeriod(day(startDate))
  const monthStart = new Date(month.startDate)
  const monthEnd = new Date(month.endDate)
  if (!basis) return { rows: [] as StatutoryLine[] }
  if (
    month.startDate < statutoryTable.effectiveFrom ||
    month.endDate > statutoryTable.effectiveThrough
  )
    return {
      issue: "No verified statutory table covers this contribution month.",
    }
  if (+basis.month !== +monthStart)
    return {
      issue: "Record verified statutory contribution bases for this month.",
    }
  const premiumReview =
    basis.hourlyBasisEvidence && tx.payrollHourlyPremiumBasisReview
      ? await tx.payrollHourlyPremiumBasisReview.findUnique({
          where: { basisId: basis.id },
        })
      : null
  if (premiumReview) {
    if (premiumReview.reviewedById === basis.createdById)
      return { issue: "The hourly premium basis requires independent review." }
    await validateHourlyPremiumBasisEvidence(
      tx,
      basis,
      premiumReview.premiumEvidenceId,
      premiumReview.fingerprint,
      duringCalculation,
      duringApproval,
    )
  }
  const cutoff =
    configuration.frequency === "SEMI_MONTHLY" &&
    configuration.firstCutoffDay !== null
      ? semiMonthlyCutoff(day(startDate), configuration.firstCutoffDay)
      : null
  const nominal = cutoff ?? month
  if (
    run.transitionTargetRunId ||
    configuration.effectiveFrom > monthStart ||
    (configuration.effectiveTo && configuration.effectiveTo < monthEnd) ||
    day(startDate) !== nominal.startDate ||
    day(endDate) !== nominal.endDate
  )
    return {
      issue:
        "Statutory contributions require a full month or a full cutoff under one monthly schedule. Review this transition or shortened period.",
    }
  const [employee, employment, compensation] = await Promise.all([
    tx.employee.findUnique({
      where: { id: employeeId },
      select: { employmentType: true },
    }),
    tx.payrollEmploymentPeriod.findMany({
      where: {
        employeeId,
        startDate: { lte: monthEnd },
        OR: [
          { lastEmployedDate: null },
          { lastEmployedDate: { gte: monthStart } },
        ],
      },
    }),
    tx.employeeCompensation.findMany({
      where: {
        employeeId,
        effectiveFrom: { lte: monthEnd },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: monthStart } }],
      },
    }),
  ])
  const [employed] = employment
  const [salary] = compensation
  const verifiedHourly =
    salary?.payType === "HOURLY" &&
    basis.hourlyCompensationId === salary.id &&
    Boolean(basis.hourlyBasisEvidence) &&
    configuration.frequency === "MONTHLY" &&
    monthEnd < manilaCalendarDay()
  if (!finalPay && salary?.payType === "HOURLY" && !verifiedHourly)
    return {
      issue:
        "Hourly contributions require reviewed agency bases for a completed full monthly payroll period.",
    }
  if (
    !finalPay &&
    (employee?.employmentType !== "FULL_TIME" ||
      employment.length !== 1 ||
      !employed?.verifiedAt ||
      !employed.verifiedById ||
      employed.startDate > monthStart ||
      (employed.lastEmployedDate && employed.lastEmployedDate <= monthEnd) ||
      compensation.length !== 1 ||
      !salary ||
      (salary.payType !== "MONTHLY" && !verifiedHourly) ||
      salary.currency !== "PHP" ||
      salary.effectiveFrom > monthStart ||
      (salary.effectiveTo && salary.effectiveTo < monthEnd) ||
      (salary.payType === "MONTHLY" && !salary.baseRate.eq(basis.philhealth)))
  )
    return {
      issue:
        "Review statutory eligibility, verified full-month employment, or changes to the monthly compensation basis.",
    }

  const slot = cutoff ? (cutoff.first ? 1 : 2) : 0
  const slots = slot === 0 ? [1, 2] : [slot]
  const existing = await tx.payrollStatutoryObligation.findMany({
    where: { employeeId, month: monthStart },
    include: { claims: { select: { slot: true } } },
  })
  const rows: StatutoryLine[] = []
  for (const share of monthlyStatutoryShares(basis)) {
    const obligation = existing.find(({ agency }) => agency === share.agency)
    const allocation = statutoryAllocation(share.employee, share.employer, slot)
    const snapshot = {
      statutoryAgency: share.agency,
      statutoryMonth: month.startDate,
      statutoryTable: statutoryTable.version,
      statutorySource: statutoryTable.sources[share.agency],
      statutoryBasisId: basis.id,
      evidenceReference: basis.evidenceReference,
      ...(verifiedHourly
        ? {
            hourlyCompensationId: basis.hourlyCompensationId!,
            hourlyBasisEvidence: basis.hourlyBasisEvidence!,
            ...(premiumReview
              ? {
                  premiumBasisReviewId: premiumReview.id,
                  premiumEvidenceFingerprint: premiumReview.fingerprint,
                }
              : {}),
          }
        : {}),
      configurationId: configuration.id,
      salaryId: salary.id,
      contributionBasis: share.basis.toFixed(2),
      assessmentBasis: share.assessmentBasis.toFixed(2),
      monthlyEmployeeShare: share.employee.toFixed(2),
      monthlyEmployerShare: share.employer.toFixed(2),
      ...(share.agency === "SSS"
        ? {
            employeeRegular: share.employeeRegular!,
            employerRegular: share.employerRegular!,
            employeeMPF: share.employeeMPF!,
            employerMPF: share.employerMPF!,
            employerEC: share.employerEC!,
          }
        : {}),
    }
    const stored = obligation?.snapshot
    if (
      obligation &&
      (obligation.basisId !== basis.id ||
        !stored ||
        typeof stored !== "object" ||
        Array.isArray(stored) ||
        Object.entries(snapshot).some(([key, value]) => stored[key] !== value))
    )
      return {
        issue:
          "The approved first cutoff uses a different statutory obligation. Review the month before continuing.",
      }
    if (obligation?.claims.some((claim) => slots.includes(claim.slot)))
      return {
        issue:
          "An approved payroll already owns this statutory contribution allocation.",
      }
    if (slot === 2 && !obligation?.claims.some((claim) => claim.slot === 1))
      return {
        issue: "Approve the first statutory cutoff before the second cutoff.",
      }
    rows.push({
      snapshot,
      metadata: {
        ...snapshot,
        statutorySlot: slot,
        employerShare: allocation.employer.toFixed(2),
      },
      slots,
      amount: allocation.employee,
      obligationId: obligation?.id,
    })
  }
  return { rows }
}

type StatutoryLine = {
  snapshot: Record<string, string> & {
    statutoryAgency: StatutoryAgency
    statutoryBasisId: string
    statutoryMonth: string
  }
  metadata: Record<string, string | number>
  slots: number[]
  amount: Prisma.Decimal
  obligationId: string | undefined
}

const labels = { SSS: "SSS", PHILHEALTH: "PhilHealth", PAGIBIG: "Pag-IBIG" }

export async function applyStatutoryContributions(
  tx: Prisma.TransactionClient,
  run: Run,
  results: PayrollEmployeeCalculationResult[],
) {
  const bases = await contributionBases(
    tx,
    run,
    results.map(({ employee }) => employee.id),
  )
  for (const result of results) {
    const basis = bases.get(result.employee.id)
    const reviewedOvertime =
      result.status === "REVIEW_REQUIRED" &&
      result.blocks.length === 0 &&
      result.warnings.length > 0 &&
      result.warnings.every(({ code }) => code === "OVERTIME_NOT_PRICED") &&
      basis?.hourlyBasisEvidence &&
      (await tx.payrollHourlyPremiumBasisReview.findUnique({
        where: { basisId: basis.id },
      }))
    if (
      (result.status !== "CALCULATED" && !reviewedOvertime) ||
      result.netAmount === null ||
      result.deductionsAmount === null
    )
      continue
    if (
      result.components.some(
        (line) => line.metadata.benefitOnlyFinalPay === true,
      )
    )
      continue
    const plan = await contributionPlan(
      tx,
      run,
      result.employee.id,
      basis,
      result.components.some(
        (line) =>
          line.name === "Final pay review" &&
          typeof line.metadata.finalPayInputId === "string",
      ),
      true,
    )
    const employeeShare = (plan.rows ?? []).reduce(
      (sum, row) => sum.plus(row.amount),
      zero,
    )
    if (plan.issue || employeeShare.gt(result.netAmount)) {
      result.status = "BLOCKED"
      result.grossAmount = result.netAmount = result.deductionsAmount = null
      result.blocks.push({
        code: "STATUTORY_REVIEW_REQUIRED",
        message:
          plan.issue ??
          "Available pay does not cover all mandatory employee contributions.",
      })
      continue
    }
    if (!plan.rows?.length) continue
    result.deductionsAmount = employeeShare
      .plus(result.deductionsAmount)
      .toFixed(2)
    result.netAmount = new Prisma.Decimal(result.netAmount)
      .minus(employeeShare)
      .toFixed(2)
    result.components.push(
      ...plan.rows.map((row) => ({
        componentType: "DEDUCTION" as const,
        status: "CALCULATED" as const,
        sourceId: row.snapshot.statutoryBasisId,
        name: labels[row.snapshot.statutoryAgency] + " employee contribution",
        amount: row.amount.toFixed(2),
        metadata: row.metadata,
      })),
    )
  }
  return bases.size ? statutoryTable.version : null
}

export async function revalidateStatutoryApproval(
  tx: Prisma.TransactionClient,
  run: Run,
  revisionId: string,
  approve: boolean,
  approverId?: string,
) {
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId: revisionId },
    include: { components: { where: { componentType: "DEDUCTION" } } },
  })
  const bases = await contributionBases(
    tx,
    run,
    items.map(({ employeeId }) => employeeId),
  )
  for (const item of items) {
    const basis = bases.get(item.employeeId)
    if (
      approve &&
      basis?.hourlyBasisEvidence &&
      (!approverId || basis.createdById === approverId)
    )
      fail(
        403,
        "An independent administrator must approve the reviewed hourly contribution basis.",
      )
    const lines = item.components.flatMap((line) => {
      const data = line.metadata
      return data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        typeof data.statutoryAgency === "string"
        ? [{ ...line, data }]
        : []
    })
    if (
      item.components.some(
        (line) =>
          line.metadata !== null &&
          typeof line.metadata === "object" &&
          "benefitOnlyFinalPay" in line.metadata &&
          line.metadata.benefitOnlyFinalPay === true,
      )
    ) {
      if (lines.length)
        fail(
          409,
          "Benefit-only final pay cannot repeat prior statutory contributions.",
        )
      continue
    }
    const plan = await contributionPlan(
      tx,
      run,
      item.employeeId,
      basis,
      item.components.some(
        (line) =>
          line.name === "Final pay review" &&
          line.metadata !== null &&
          typeof line.metadata === "object" &&
          "finalPayInputId" in line.metadata,
      ),
      false,
      true,
    )
    if (!plan.rows || lines.length !== plan.rows.length)
      fail(
        409,
        plan.issue ??
          "Statutory contribution inputs changed. Recalculate payroll.",
      )
    for (const row of plan.rows) {
      const line = lines.find(
        ({ data }) => data.statutoryAgency === row.snapshot.statutoryAgency,
      )
      if (
        !line ||
        line.status !== "CALCULATED" ||
        !line.amount?.eq(row.amount) ||
        Object.entries(row.metadata).some(
          ([key, value]) => line.data[key] !== value,
        )
      )
        fail(409, "Statutory contribution inputs changed. Recalculate payroll.")
      if (!approve) continue
      const obligationId =
        row.obligationId ??
        (
          await tx.payrollStatutoryObligation.create({
            data: {
              employeeId: item.employeeId,
              month: new Date(row.snapshot.statutoryMonth),
              agency: row.snapshot.statutoryAgency,
              basisId: row.snapshot.statutoryBasisId,
              snapshot: row.snapshot,
            },
          })
        ).id
      await tx.payrollStatutoryClaim.createMany({
        data: row.slots.map((slot) => ({
          obligationId,
          slot,
          componentId: line.id,
        })),
      })
    }
  }
}
