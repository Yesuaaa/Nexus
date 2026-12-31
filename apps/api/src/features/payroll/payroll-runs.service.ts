import { optionalText, paymentDate } from "../billing/billing-writes.js"
import {
  hasTwoStageOvertimeApproval,
  payrollApprovedOvertimeWhere,
} from "./payroll-overtime-approval.js"
import { reserveAgencyObligations } from "./payroll-agency-obligations.js"
import {
  applyPayrollBenefits,
  revalidatePayrollBenefits,
} from "./payroll-benefits.js"
import {
  applyFinalPay,
  finalPayInputs,
  payrollReleaseDeadline,
  revalidateFinalPay,
  validateFinalPayOffsets,
} from "./payroll-final-pay.js"
import {
  approvedPayrollObligations,
  isPayablePayrollItem,
  verifiedSettlementSelect,
} from "../billing/billing-payroll-settlements.js"
import { verifiedObligationBalance } from "./payroll-phase-one-evidence.js"
import {
  applyEmployeeLoanRepayments,
  revalidateEmployeeLoanApproval,
} from "./payroll-employee-loans.js"
import {
  applyStatutoryContributions,
  revalidateStatutoryApproval,
} from "./payroll-statutory-contributions.js"
import {
  applyWithholdingTax,
  revalidateWithholdingApproval,
} from "./payroll-withholding-tax.js"
import {
  deductionBalances,
  revalidateDeductionApproval,
  applyCarryForwardAllocations,
} from "./payroll-deduction-ledger.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import {
  buildRunPremiumPreviews,
  persistRunPremiumPreviews,
  type IntermediatePremiumBaseItem,
  assertNoUnpaidPremiumPreviews,
  assertPremiumSnapshotsFresh,
} from "./payroll-premium-snapshot.js"
import {
  loadReconciledPremiumClaims,
  reserveReconciledPremiumClaims,
  type ReconciledPremiumClaim,
} from "./payroll-premium-claims.js"
import {
  allowanceClaimSlots,
  allowanceOwningPeriods,
  readAllowanceTransitionCoverage,
  revalidateAllowanceApproval,
} from "./payroll-allowance-claims.js"
import { isRecordId } from "../../shared/validation.js"
import {
  tryLockPayrollApprovalRun,
  tryLockPayrollApprovalSources,
} from "../../shared/db/locks.js"
import { randomUUID } from "node:crypto"
import {
  PayrollCalculationStatus,
  PayrollRunStatus,
  WorkforceManagementAction,
  WorkforceManagementOrigin,
  WorkforceManagementSubject,
  Prisma,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { paginate, insensitive } from "../../shared/query/pagination.js"
import {
  writeWorkforceManagementChange,
  type PayrollApprovalAuditAction,
} from "../employees/workforce-management-history.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import type { CompensationVersionInput } from "./payroll.schema.js"
import { attendanceWorkdayInclude } from "../attendance/attendance.repository.js"
import { manilaToday } from "./payroll.service.js"
import {
  generatePayrollPeriodCandidates,
  nominalMonthlyPeriod,
  type PayrollPeriodConfiguration,
} from "./payroll-periods.js"
import {
  readTransitionEvidence,
  salaryDays,
} from "./payroll-transition-evidence.js"
import {
  allocateClassifiedAllowances,
  allocateRecurringDeductions,
  allowanceTransitionIssue,
  calculatePayrollEmployee,
  type PayrollEmployeeCalculationInput,
  attendanceReviewHours,
} from "./payroll-calculator.js"

const calculationSummarySelect = {
  id: true,
  revision: true,
  status: true,
  calculatedAt: true,
  currency: true,
  grossTotal: true,
  deductionsTotal: true,
  netTotal: true,
  calculatedItemCount: true,
  reviewItemCount: true,
  blockedItemCount: true,
} satisfies Prisma.PayrollRunCalculationSelect

const periodInclude = {
  configuration: {
    select: {
      id: true,
      frequency: true,
      firstCutoffDay: true,
      currency: true,
      effectiveFrom: true,
      effectiveTo: true,
    },
  },
  createdBy: { select: { id: true, fullName: true, role: true } },
  run: {
    select: {
      id: true,
      status: true,
      createdAt: true,
      calculations: {
        orderBy: { revision: "desc" },
        take: 1,
        select: calculationSummarySelect,
      },
    },
  },
} satisfies Prisma.PayrollPeriodInclude

const runInclude = {
  period: { include: { configuration: periodInclude.configuration } },
  createdBy: { select: { id: true, fullName: true, role: true } },
  calculations: {
    orderBy: { revision: "desc" },
    select: {
      ...calculationSummarySelect,
      paymentSchedule: { select: { expectedPaymentDate: true, version: true } },
      approvalEvents: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      createdBy: { select: { id: true, fullName: true, role: true } },
    },
  },
} satisfies Prisma.PayrollRunInclude

const runDetailInclude = {
  ...runInclude,
  calculations: {
    ...runInclude.calculations,
    select: { ...runInclude.calculations.select, inputSnapshot: true },
  },
} satisfies Prisma.PayrollRunInclude

const itemInclude = {
  components: {
    orderBy: [{ componentType: "asc" }, { name: "asc" }],
    include: {
      deductionInstallment: {
        include: {
          evidence: {
            select: { kind: true, amount: true, reversesId: true },
          },
          carryForwards: {
            select: {
              applied: {
                include: {
                  evidence: {
                    select: { kind: true, amount: true, reversesId: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  payslip: {
    select: {
      id: true,
      reference: true,
      generatedAt: true,
      generatedBy: true,
      publishedAt: true,
      publishedBy: true,
    },
  },
  calculation: {
    select: { id: true, revision: true, status: true, calculatedAt: true },
  },
} satisfies Prisma.PayrollRunItemInclude

function dateKey(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function dateFromKey(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

function dateAtEndOfYear(year: number): Date {
  return new Date(Date.UTC(year, 11, 31))
}

function moneyString(value: Prisma.Decimal): string {
  return value.toFixed(2)
}

function calculationSummary<
  T extends {
    id: string
    revision: number
    status: PayrollCalculationStatus
    calculatedAt: Date
    currency: string
    grossTotal: Prisma.Decimal
    deductionsTotal: Prisma.Decimal
    netTotal: Prisma.Decimal
    calculatedItemCount: number
    reviewItemCount: number
    blockedItemCount: number
  },
>(value: T) {
  return {
    ...value,
    currency: value.currency.trim(),
    calculatedAt: value.calculatedAt.toISOString(),
    grossTotal: moneyString(value.grossTotal),
    deductionsTotal: moneyString(value.deductionsTotal),
    netTotal: moneyString(value.netTotal),
  }
}

function periodView<
  T extends {
    id: string
    configurationId: string
    startDate: Date
    endDate: Date
    cutoffLabel: string
    status: string
    freezeChangedAt?: Date | null
    createdAt: Date
    configuration: {
      id: string
      frequency: string
      firstCutoffDay: number | null
      currency: string
      effectiveFrom: Date
      effectiveTo: Date | null
    }
    createdBy: { id: string; fullName: string | null; role: string }
    run: null | {
      id: string
      status: string
      createdAt: Date
      calculations: Parameters<typeof calculationSummary>[0][]
    }
  },
>(value: T) {
  const latest = value.run?.calculations[0]
  return {
    id: value.id,
    configurationId: value.configurationId,
    startDate: dateKey(value.startDate),
    endDate: dateKey(value.endDate),
    cutoffLabel: value.cutoffLabel,
    status: value.status,
    ...(value.freezeChangedAt
      ? { freezeChangedAt: value.freezeChangedAt.toISOString() }
      : {}),
    frequency: value.configuration.frequency,
    firstCutoffDay: value.configuration.firstCutoffDay,
    currency: value.configuration.currency.trim(),
    configuration: {
      id: value.configuration.id,
      frequency: value.configuration.frequency,
      firstCutoffDay: value.configuration.firstCutoffDay,
      currency: value.configuration.currency.trim(),
      effectiveFrom: dateKey(value.configuration.effectiveFrom),
      effectiveTo: value.configuration.effectiveTo
        ? dateKey(value.configuration.effectiveTo)
        : null,
    },
    createdAt: value.createdAt.toISOString(),
    createdBy: value.createdBy,
    run: value.run
      ? {
          id: value.run.id,
          status: value.run.status,
          createdAt: value.run.createdAt.toISOString(),
          latestCalculation: latest ? calculationSummary(latest) : null,
        }
      : null,
  }
}

type LeftOutEmployee = {
  id: string
  employeeNumber: string
  fullName: string
  payType: string | null
}

/** Calculations saved before employees could be left out have no list. */
function leftOutEmployees(
  snapshot: Prisma.JsonValue | undefined,
): LeftOutEmployee[] {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
    return []
  const saved = snapshot.leftOutEmployees
  return Array.isArray(saved) ? (saved as LeftOutEmployee[]) : []
}

function runView<
  T extends {
    id: string
    reference: string
    transitionTargetRunId?: string | null
    status: string
    calculationCount: number
    createdAt: Date
    updatedAt: Date
    createdBy: { id: string; fullName: string | null; role: string }
    period: {
      id: string
      isBenefitRelease?: boolean
      freezeChangedAt?: Date | null
      configurationId: string
      startDate: Date
      endDate: Date
      cutoffLabel: string
      status: string
      createdAt: Date
      configuration: {
        id: string
        frequency: string
        firstCutoffDay: number | null
        currency: string
        effectiveFrom: Date
        effectiveTo: Date | null
      }
    }
    calculations: (Parameters<typeof calculationSummary>[0] & {
      inputSnapshot?: Prisma.JsonValue
      approvalEvents?: Prisma.PayrollApprovalEventGetPayload<object>[]
      createdBy?: { id: string; fullName: string | null; role: string }
      paymentSchedule?: {
        expectedPaymentDate: Date | null
        version: number
      } | null
    })[]
  },
>(value: T) {
  const history = value.calculations.map(({ inputSnapshot, ...item }) => {
    const leftOut = leftOutEmployees(inputSnapshot)
    return {
      ...calculationSummary(item),
      ...(item.createdBy ? { createdBy: item.createdBy } : {}),
      ...(leftOut.length ? { leftOutEmployees: leftOut } : {}),
      approvalEvents: item.approvalEvents ?? [],
      paymentSchedule: item.paymentSchedule
        ? {
            expectedPaymentDate: item.paymentSchedule.expectedPaymentDate
              ? dateKey(item.paymentSchedule.expectedPaymentDate)
              : null,
            version: item.paymentSchedule.version,
          }
        : null,
    }
  })
  return {
    id: value.id,
    reference: value.reference,
    ...(value.transitionTargetRunId
      ? { transitionTargetRunId: value.transitionTargetRunId }
      : {}),
    status: value.status,
    calculationCount: value.calculationCount,
    demoSelfApprovalEnabled: false,
    createdAt: value.createdAt.toISOString(),
    updatedAt: value.updatedAt.toISOString(),
    createdBy: value.createdBy,
    period: {
      id: value.period.id,
      configurationId: value.period.configurationId,
      startDate: dateKey(value.period.startDate),
      endDate: dateKey(value.period.endDate),
      cutoffLabel: value.period.cutoffLabel,
      ...(value.period.isBenefitRelease ? { isBenefitRelease: true } : {}),
      status: value.period.status,
      ...(value.period.freezeChangedAt
        ? { freezeChangedAt: value.period.freezeChangedAt.toISOString() }
        : {}),
      frequency: value.period.configuration.frequency,
      firstCutoffDay: value.period.configuration.firstCutoffDay,
      currency: value.period.configuration.currency.trim(),
    },
    latestCalculation: history[0] ?? null,
    calculationHistory: history,
  }
}

type PayslipSummary = {
  employeeCount: number
  generatedCount: number
  publishedCount: number
  lastGeneratedAt: Date | null
  lastPublishedAt: Date | null
}

function payslipLifecycleStatus(summary: PayslipSummary) {
  return summary.generatedCount === 0
    ? "NOT_GENERATED"
    : summary.publishedCount === summary.employeeCount
      ? "PUBLISHED"
      : summary.publishedCount > 0
        ? "PARTIALLY_PUBLISHED"
        : summary.generatedCount === summary.employeeCount
          ? "GENERATED"
          : "PARTIALLY_GENERATED"
}

async function loadPayslipSummaries(calculationIds: string[]) {
  const summaries = new Map<string, PayslipSummary>()
  if (!calculationIds.length) return summaries
  const items = await getPrisma()!.payrollRunItem.findMany({
    where: { calculationId: { in: calculationIds } },
    select: {
      calculationId: true,
      payslip: { select: { generatedAt: true, publishedAt: true } },
    },
  })
  for (const item of items) {
    const current = summaries.get(item.calculationId) ?? {
      employeeCount: 0,
      generatedCount: 0,
      publishedCount: 0,
      lastGeneratedAt: null,
      lastPublishedAt: null,
    }
    current.employeeCount += 1
    if (item.payslip) {
      current.generatedCount += 1
      if (item.payslip.publishedAt) current.publishedCount += 1
      if (
        !current.lastGeneratedAt ||
        item.payslip.generatedAt > current.lastGeneratedAt
      )
        current.lastGeneratedAt = item.payslip.generatedAt
      if (
        item.payslip.publishedAt &&
        (!current.lastPublishedAt ||
          item.payslip.publishedAt > current.lastPublishedAt)
      )
        current.lastPublishedAt = item.payslip.publishedAt
    }
    summaries.set(item.calculationId, current)
  }
  return summaries
}

function applyPayslipSummary(
  row: ReturnType<typeof runView>,
  summary: PayslipSummary | undefined,
) {
  const calculation = row.latestCalculation
  if (!calculation) return row
  const counts = summary ?? {
    employeeCount: 0,
    generatedCount: 0,
    publishedCount: 0,
    lastGeneratedAt: null,
    lastPublishedAt: null,
  }
  return {
    ...row,
    latestCalculation: {
      ...calculation,
      payslipEmployeeCount: counts.employeeCount,
      payslipGeneratedCount: counts.generatedCount,
      payslipPublishedCount: counts.publishedCount,
      payslipStatus: payslipLifecycleStatus(counts),
      payslipLastGeneratedAt: counts.lastGeneratedAt?.toISOString() ?? null,
      payslipLastPublishedAt: counts.lastPublishedAt?.toISOString() ?? null,
    },
  }
}

function itemView<
  T extends {
    id: string
    employeeId: string
    employeeNumberSnapshot: string
    employeeNameSnapshot: string
    employmentTypeSnapshot: string
    status: string
    currency: string
    grossAmount: Prisma.Decimal | null
    deductionsAmount: Prisma.Decimal | null
    netAmount: Prisma.Decimal | null
    compensationSnapshot: Prisma.JsonValue
    attendanceSnapshot: Prisma.JsonValue
    warnings: Prisma.JsonValue
    blocks: Prisma.JsonValue
    payslip: {
      id: string
      reference: string
      generatedAt: Date
      generatedBy: string
      publishedAt: Date | null
      publishedBy: string | null
    } | null
    calculation: {
      id: string
      revision: number
      status: string
      calculatedAt: Date
    }
    components: {
      id: string
      componentType: string
      status: string
      sourceId: string | null
      name: string
      amount: Prisma.Decimal | null
      metadata: Prisma.JsonValue
      deductionInstallment:
        | (Parameters<typeof deductionBalances>[0] & {
            carryForwards: {
              applied: Parameters<typeof deductionBalances>[0] | null
            }[]
          })
        | null
    }[]
  },
>(value: T) {
  return {
    id: value.id,
    employeeId: value.employeeId,
    employeeNumber: value.employeeNumberSnapshot,
    employeeName: value.employeeNameSnapshot,
    employmentType: value.employmentTypeSnapshot,
    status: value.status,
    currency: value.currency.trim(),
    grossAmount: value.grossAmount ? moneyString(value.grossAmount) : null,
    deductionsAmount: value.deductionsAmount
      ? moneyString(value.deductionsAmount)
      : null,
    netAmount: value.netAmount ? moneyString(value.netAmount) : null,
    compensationSnapshot: value.compensationSnapshot,
    attendanceSnapshot: value.attendanceSnapshot,
    attendanceReviewHours: attendanceReviewHours(value.attendanceSnapshot),
    warnings: value.warnings,
    blocks: value.blocks,
    calculation: {
      ...value.calculation,
      calculatedAt: value.calculation.calculatedAt.toISOString(),
    },
    payslip: value.payslip
      ? {
          ...value.payslip,
          generatedAt: value.payslip.generatedAt.toISOString(),
          publishedAt: value.payslip.publishedAt?.toISOString() ?? null,
        }
      : null,
    payslipStatus: value.payslip
      ? value.payslip.publishedAt
        ? "PUBLISHED"
        : "GENERATED"
      : "NOT_GENERATED",
    components: value.components.map((component) => {
      const installment = component.deductionInstallment
      const balances = installment ? deductionBalances(installment) : null
      const carried = installment?.carryForwards.reduce(
        (sum, entry) =>
          sum.plus(
            entry.applied ? deductionBalances(entry.applied).collected : 0,
          ),
        new Prisma.Decimal(0),
      )
      return {
        id: component.id,
        componentType: component.componentType,
        status: component.status,
        sourceId: component.sourceId,
        name: component.name,
        amount: component.amount ? moneyString(component.amount) : null,
        metadata: component.metadata,
        ...(installment && balances
          ? {
              deduction: {
                approved: installment.approved.toFixed(2),
                collected: balances.collected.toFixed(2),
                outstanding: balances.outstanding
                  .minus(carried ?? 0)
                  .toFixed(2),
                remitted: balances.remitted.toFixed(2),
              },
            }
          : {}),
      }
    }),
  }
}

function payrollOperation(auth: AuthContext) {
  return createManagementOperation(auth)
}

function plusOneDay(date: Date): Date {
  return new Date(date.getTime() + 86_400_000)
}

function dateRangeDates(startDate: string, endDate: string): string[] {
  const dates: string[] = []
  for (
    let cursor = dateFromKey(startDate);
    cursor <= dateFromKey(endDate);
    cursor = plusOneDay(cursor)
  )
    dates.push(dateKey(cursor))
  return dates
}

function sumMoney(values: (string | null)[]): string {
  let total = 0n
  for (const value of values) {
    if (value === null) continue
    const [whole, fraction = ""] = value.split(".")
    total += BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
  }
  if (total > 99_999_999_999_999n)
    fail(422, "Payroll run total exceeds the supported amount range")
  return `${(total / 100n).toString()}.${(total % 100n).toString().padStart(2, "0")}`
}

function expectedAttendance(
  employeeStartDate: Date | null,
  periodStart: string,
  periodEnd: string,
  assignments: {
    id: string
    effectiveFrom: Date
    effectiveUntil: Date | null
    policy: {
      id: string
      name: string
      days: {
        weekday: number
        isWorkingDay: boolean
        requiredMinutes: number
      }[]
    }
  }[],
) {
  const from =
    employeeStartDate && dateKey(employeeStartDate) > periodStart
      ? dateKey(employeeStartDate)
      : periodStart
  const expectedWorkdays: PayrollEmployeeCalculationInput["attendance"]["expectedWorkdays"] =
    []
  let policyMissing = false
  for (const workDate of dateRangeDates(from, periodEnd)) {
    const matches = assignments.filter(
      (assignment) =>
        dateKey(assignment.effectiveFrom) <= workDate &&
        (!assignment.effectiveUntil ||
          dateKey(assignment.effectiveUntil) > workDate),
    )
    if (matches.length !== 1) {
      policyMissing = true
      continue
    }
    const assignment = matches[0]!
    const weekday = dateFromKey(workDate).getUTCDay()
    const policyDay = assignment.policy.days.find(
      (day) => day.weekday === weekday,
    )
    if (!policyDay) {
      policyMissing = true
      continue
    }
    if (!policyDay.isWorkingDay || policyDay.requiredMinutes <= 0) continue
    expectedWorkdays.push({
      workDate,
      assignmentId: assignment.id,
      policyId: assignment.policy.id,
      policyName: assignment.policy.name,
      isWorkingDay: policyDay.isWorkingDay,
      requiredMinutes: policyDay.requiredMinutes,
    })
  }
  return { policyMissing, expectedWorkdays }
}

function inputForEmployee(
  period: {
    startDate: Date
    endDate: Date
    configuration: {
      frequency: "MONTHLY" | "SEMI_MONTHLY"
      firstCutoffDay: number | null
      currency: string
    }
  },
  employee: {
    id: string
    employeeId: string
    fullName: string
    employmentType: PayrollEmployeeCalculationInput["employee"]["employmentType"]
    status: PayrollEmployeeCalculationInput["employee"]["status"]
    startDate: Date | null
    payrollEmploymentPeriods: {
      id: string
      startDate: Date
      lastEmployedDate: Date | null
      verifiedAt: Date | null
      verifiedById: string | null
    }[]
    compensations: {
      id: string
      payType: PayrollEmployeeCalculationInput["compensationVersions"][number]["payType"]
      baseRate: Prisma.Decimal
      currency: string
      effectiveFrom: Date
      effectiveTo: Date | null
      components: {
        id: string
        type: PayrollEmployeeCalculationInput["compensationVersions"][number]["components"][number]["type"]
        allowanceBasis: PayrollEmployeeCalculationInput["compensationVersions"][number]["components"][number]["allowanceBasis"]
        allowanceAllocation: PayrollEmployeeCalculationInput["compensationVersions"][number]["components"][number]["allowanceAllocation"]
        allowanceProration: PayrollEmployeeCalculationInput["compensationVersions"][number]["components"][number]["allowanceProration"]
        allowanceLineageId: string | null
        deductionRule: Prisma.JsonValue
        deductionLineageId: string | null
        name: string
        amount: Prisma.Decimal
        calculationType: "FIXED"
      }[]
    }[]
    attendanceAssignments: {
      id: string
      effectiveFrom: Date
      effectiveUntil: Date | null
      policy: {
        id: string
        name: string
        days: {
          weekday: number
          isWorkingDay: boolean
          requiredMinutes: number
        }[]
      }
    }[]
    attendanceWorkdays: {
      id: string
      workDate: Date
      assignmentId: string
      policyName: string
      timeZone: string
      isWorkingDay: boolean
      requiredMinutes: number
      unpaidBreaksEnabled: boolean
      overnightRequiresReview: boolean
      assignment: { policy: { id: string } }
      sessions: {
        id: string
        startedAt: Date
        endedAt: Date | null
        breaks: {
          id: string
          startedAt: Date
          endedAt: Date | null
          isPaid: boolean
        }[]
        adjustments: { id: string }[]
      }[]
    }[]
    attendanceAdjustments: {
      id: string
      status: PayrollEmployeeCalculationInput["attendance"]["overtimeAdjustments"][number]["status"]
      overtimeMinutes: number
      requestedById: string
      verifiedById: string | null
      verifiedAt: Date | null
      reviewedById: string | null
      reviewedAt: Date | null
    }[]
  },
): PayrollEmployeeCalculationInput {
  const startDate = dateKey(period.startDate)
  const endDate = dateKey(period.endDate)
  const expected = expectedAttendance(
    employee.startDate,
    startDate,
    endDate,
    employee.attendanceAssignments,
  )
  const workdays = employee.attendanceWorkdays.map((day) => ({
    id: day.id,
    workDate: dateKey(day.workDate),
    assignmentId: day.assignmentId,
    policyId: day.assignment.policy.id,
    policyName: day.policyName,
    timeZone: day.timeZone,
    isWorkingDay: day.isWorkingDay,
    requiredMinutes: day.requiredMinutes,
    unpaidBreaksEnabled: day.unpaidBreaksEnabled,
    overnightRequiresReview: day.overnightRequiresReview,
    sessions: day.sessions.map((session) => ({
      id: session.id,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      breaks: session.breaks.map((pause) => ({
        id: pause.id,
        startedAt: pause.startedAt,
        endedAt: pause.endedAt,
        isPaid: pause.isPaid,
      })),
      pendingCorrections: session.adjustments.map(({ id }) => id),
    })),
  }))
  const compensationVersions = employee.compensations.map((version) => ({
    id: version.id,
    payType: version.payType,
    baseRate: version.baseRate.toFixed(2),
    currency: version.currency.trim(),
    effectiveFrom: dateKey(version.effectiveFrom),
    effectiveTo: version.effectiveTo ? dateKey(version.effectiveTo) : null,
    components: version.components.map(
      ({
        id,
        type,
        name,
        calculationType,
        amount,
        allowanceBasis,
        allowanceAllocation,
        allowanceProration,
        allowanceLineageId,
        deductionRule,
        deductionLineageId,
      }) => ({
        id,
        type,
        name,
        calculationType,
        amount: amount.toFixed(2),
        ...(deductionRule !== null
          ? { deductionRule, deductionLineageId }
          : {}),
        ...(allowanceBasis
          ? {
              allowanceBasis,
              allowanceAllocation,
              allowanceProration,
              allowanceLineageId,
            }
          : {}),
      }),
    ),
  }))
  return {
    period: {
      startDate,
      endDate,
      frequency: period.configuration.frequency,
      firstCutoffDay: period.configuration.firstCutoffDay,
      currency: period.configuration.currency.trim(),
    },
    employee: {
      id: employee.id,
      employeeNumber: employee.employeeId,
      fullName: employee.fullName,
      employmentType: employee.employmentType,
      status: employee.status,
      startDate: employee.startDate ? dateKey(employee.startDate) : null,
      employmentPeriods: employee.payrollEmploymentPeriods.map(
        (employment) => ({
          id: employment.id,
          startDate: dateKey(employment.startDate),
          lastEmployedDate: employment.lastEmployedDate
            ? dateKey(employment.lastEmployedDate)
            : null,
          verified: Boolean(employment.verifiedAt && employment.verifiedById),
        }),
      ),
    },
    compensationVersions: compensationVersions.filter(
      (version) =>
        version.effectiveFrom <= endDate &&
        (!version.effectiveTo || version.effectiveTo >= startDate),
    ),
    allowanceVersions: compensationVersions,
    attendance: {
      policyMissing: expected.policyMissing,
      expectedWorkdays: expected.expectedWorkdays,
      workdays,
      overtimeAdjustments: employee.attendanceAdjustments
        .filter(hasTwoStageOvertimeApproval)
        .map((adjustment) => ({
          id: adjustment.id,
          status: adjustment.status,
          overtimeMinutes: adjustment.overtimeMinutes,
        })),
    },
  }
}

function periodConfiguration(configuration: {
  id: string
  frequency: "MONTHLY" | "SEMI_MONTHLY"
  firstCutoffDay: number | null
  effectiveFrom: Date
  effectiveTo: Date | null
}): PayrollPeriodConfiguration {
  return {
    ...configuration,
    effectiveFrom: dateKey(configuration.effectiveFrom),
    effectiveTo: configuration.effectiveTo
      ? dateKey(configuration.effectiveTo)
      : null,
  }
}

type ApprovalAction = "submit" | "approve" | "reject"

async function recordApprovalEvent(
  tx: Prisma.TransactionClient,
  auth: AuthContext,
  runId: string,
  calculationId: string,
  action: PayrollApprovalAuditAction,
  reason?: string,
) {
  await tx.payrollApprovalEvent.create({
    data: {
      calculationId,
      action,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      reason,
    },
  })
  await writeWorkforceManagementChange(tx, payrollOperation(auth), {
    action,
    origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
    subjectType: WorkforceManagementSubject.PAYROLL_RUN,
    subjectId: runId,
    changedFields: [
      "status",
      "calculationId",
      ...(reason ? ["reason" as const] : []),
    ],
    changes: { calculationId, ...(reason ? { reason } : {}) },
  })
}
class CompensationPreviewComplete extends Error {
  constructor(readonly result: ReturnType<typeof calculatePayrollEmployee>) {
    super("Compensation preview complete")
  }
}

export const payrollRunsService = {
  async updatePaymentSchedule(
    auth: AuthContext,
    runId: string,
    input: Record<string, unknown>,
  ) {
    const { calculationId, version } = input
    if (
      !isRecordId(runId) ||
      !isRecordId(calculationId) ||
      !Number.isSafeInteger(version) ||
      Number(version) < 0
    )
      fail(400, "Invalid payroll revision or schedule version")
    const expected =
      input.expectedPaymentDate === null
        ? null
        : paymentDate(input.expectedPaymentDate, "expected payment date")
    const reason = optionalText(input.reason, "reason", 500)
    if (reason && reason.length < 5)
      fail(400, "Enter a reason of at least 5 characters")
    return getPrisma()!.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
      const today = manilaToday()
      if (expected && expected < today)
        fail(400, "Expected payment date must be today or later")
      const revision = await tx.payrollRunCalculation.findFirst({
        where: {
          ...approvedSnapshotWhere,
          id: calculationId,
          runId,
          currency: "PHP",
          run: { status: "APPROVED" },
        },
        select: {
          revision: true,
          run: { select: { calculationCount: true } },
          items: {
            select: {
              id: true,
              netAmount: true,
              status: true,
              currency: true,
              components: { select: { metadata: true } },
              verifiedSettlements: {
                where: { paymentDate: { lte: today } },
                select: verifiedSettlementSelect,
              },
            },
          },
          paymentSchedule: true,
        },
      })
      if (!revision || revision.revision !== revision.run.calculationCount)
        fail(409, "Only the current approved payroll revision can be scheduled")
      approvedPayrollObligations(revision.items)
      const outstanding = revision.items.filter((item) =>
        verifiedObligationBalance(
          item.netAmount!,
          item.verifiedSettlements,
        ).outstanding.gt(0),
      )
      if (!outstanding.length)
        fail(409, "Only outstanding payroll can be scheduled")
      const current = revision.paymentSchedule
      if ((current?.version ?? 0) !== version)
        fail(409, "The payment schedule changed. Reload it and try again.")
      const from =
        current?.expectedPaymentDate?.toISOString().slice(0, 10) ?? null
      const to = expected?.toISOString().slice(0, 10) ?? null
      if (from === to) return { expectedPaymentDate: from, version }
      const deadline = payrollReleaseDeadline(
        outstanding.flatMap((item) => item.components),
      )
      if (to && deadline && to > deadline && !reason)
        fail(400, `Enter a reason for scheduling payment after ${deadline}.`)
      if (from && !reason)
        fail(400, "Enter a reason to reschedule or remove the date")
      const data = {
        expectedPaymentDate: expected,
        updatedById: auth.user.id,
        version: Number(version) + 1,
      }
      await tx.payrollPaymentSchedule.upsert({
        where: { calculationId },
        create: { calculationId, ...data },
        update: data,
      })
      await writeWorkforceManagementChange(tx, payrollOperation(auth), {
        action: WorkforceManagementAction.PAYROLL_PAYMENT_SCHEDULE_CHANGED,
        origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
        subjectType: WorkforceManagementSubject.PAYROLL_RUN,
        subjectId: runId,
        changedFields: [
          "calculationId",
          "expectedPaymentDate",
          ...(reason ? ["reason" as const] : []),
        ],
        changes: {
          calculationId,
          expectedPaymentDate: { before: from, after: to },
          ...(reason ? { reason } : {}),
        },
      })
      return { expectedPaymentDate: to, version: data.version }
    })
  },

  async transitionApproval(
    auth: AuthContext,
    runId: string,
    calculationId: string,
    action: ApprovalAction,
    reason?: string,
  ) {
    return getPrisma()!.$transaction(
      async (tx) => {
        if (action === "reject") {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
          await tx.$queryRaw`SELECT id FROM "PayrollRun" WHERE id = ${runId} FOR UPDATE`
        } else {
          await tryLockPayrollApprovalSources(tx)
          // Never hold the attendance barrier idle while a calculation or
          // settlement is already updating the same run.
          const [runLock] = await tx.$queryRaw<
            { acquired: boolean }[]
          >`SELECT pg_try_advisory_xact_lock(848225, hashtext(${runId})) AS acquired`
          if (!runLock?.acquired)
            fail(
              409,
              "This payroll run is being updated. Retry payroll approval shortly.",
            )
          await tryLockPayrollApprovalRun(tx, runId)
        }
        const run = await tx.payrollRun.findUnique({
          where: { id: runId },
          include: runInclude,
        })
        if (!run) fail(404, "Payroll run not found")
        const revision = run.calculations[0]
        if (
          !revision ||
          revision.id !== calculationId ||
          revision.revision !== run.calculationCount
        )
          fail(
            409,
            "The payroll calculation changed; refresh and review the current revision",
          )
        if (
          run.status !==
          (action === "submit" ? "CALCULATED" : "PENDING_APPROVAL")
        )
          fail(
            409,
            "This payroll action is unavailable in the current run status",
          )
        const submitted = revision.approvalEvents.some(
          ({ action }) =>
            action === "PAYROLL_SUBMITTED" || action === "PAYROLL_RESUBMITTED",
        )
        if (submitted !== (action !== "submit"))
          fail(409, "The current revision does not match the approval workflow")
        if (
          action !== "reject" &&
          (revision.status !== "COMPLETE" ||
            !revision.calculatedItemCount ||
            revision.reviewItemCount ||
            revision.blockedItemCount)
        )
          fail(409, "Resolve all employee calculation issues before approval")
        if (
          action === "approve" &&
          [run.createdById, revision.createdBy.id].includes(auth.user.id)
        )
          fail(
            403,
            "The run preparer and calculation author cannot approve this revision",
          )
        if (
          action !== "reject" &&
          run.period.freezeChangedAt &&
          (run.period.status !== "FROZEN" ||
            revision.calculatedAt <= run.period.freezeChangedAt)
        )
          fail(
            409,
            "Freeze the payroll period and recalculate before submitting or approving.",
          )
        let premiumClaims: ReconciledPremiumClaim[] = []
        if (action !== "reject") {
          const [financialLock] = await tx.$queryRaw<
            { acquired: boolean }[]
          >`SELECT pg_try_advisory_xact_lock(848234, 1) AS acquired`
          if (!financialLock?.acquired)
            fail(
              409,
              "Another payroll calculation is being updated. Retry payroll approval shortly.",
            )
          const skipPremiumReview =
            allowsPayrollWithoutPremiumReview(run.reference) &&
            !(await tx.payrollRunItem.findFirst({
              where: {
                calculationId: revision.id,
                components: { some: { componentType: "PREMIUM_EARNING" } },
              },
              select: { id: true },
            }))
          if (!skipPremiumReview && action === "approve") {
            try {
              premiumClaims = await loadReconciledPremiumClaims(tx, revision.id)
            } catch {
              fail(
                409,
                "Premium components do not reconcile to claim evidence.",
              )
            }
          }
          if (!skipPremiumReview)
            await assertNoUnpaidPremiumPreviews(tx, revision.id, {
              baseOnly: Boolean(
                run.period.isBenefitRelease || run.transitionTargetRunId,
              ),
            })
          if (
            !skipPremiumReview &&
            !run.period.isBenefitRelease &&
            !run.transitionTargetRunId
          )
            await assertPremiumSnapshotsFresh(tx, {
              runId,
              calculationId: revision.id,
              revision: revision.revision,
              startDate: dateKey(run.period.startDate),
              endDate: dateKey(run.period.endDate),
            })
          await revalidateFinalPay(
            tx,
            run,
            revision.id,
            action === "approve" ? auth.user.id : null,
          )
          await revalidatePayrollBenefits(
            tx,
            run,
            revision.id,
            action === "approve" ? auth.user.id : null,
          )
          if (!run.period.isBenefitRelease)
            await revalidateStatutoryApproval(
              tx,
              run,
              revision.id,
              action === "approve",
              action === "approve" ? auth.user.id : undefined,
            )
          await revalidateWithholdingApproval(
            tx,
            run,
            revision.id,
            action === "approve",
          )
          await revalidateAllowanceApproval(
            tx,
            run,
            revision,
            action === "approve",
          )
          await revalidateDeductionApproval(
            tx,
            run,
            revision,
            action === "approve",
          )
          if (!run.transitionTargetRunId && !run.period.isBenefitRelease)
            await revalidateEmployeeLoanApproval(
              tx,
              run.period,
              revision.id,
              action === "approve",
            )
          const overlap = {
            startDate: { lte: run.period.endDate },
            endDate: { gte: run.period.startDate },
          }
          if (run.transitionTargetRunId) {
            const employmentChanged =
              await tx.payrollEmploymentPeriod.findFirst({
                where: {
                  updatedAt: { gt: revision.calculatedAt },
                  startDate: { lte: run.period.endDate },
                  OR: [
                    { lastEmployedDate: null },
                    { lastEmployedDate: { gte: run.period.startDate } },
                  ],
                },
                select: { id: true },
              })
            const compensationChanged = await tx.employeeCompensation.findFirst(
              {
                where: {
                  updatedAt: { gt: revision.calculatedAt },
                  effectiveFrom: { lte: run.period.endDate },
                  OR: [
                    { effectiveTo: null },
                    { effectiveTo: { gte: run.period.startDate } },
                  ],
                },
                select: { id: true },
              },
            )
            if (employmentChanged || compensationChanged)
              fail(
                409,
                "Employment or compensation changed. Reject the pending revision or recalculate the draft.",
              )
            if (
              await tx.payrollRun.findFirst({
                where: {
                  id: { not: runId },
                  status: { in: ["DRAFT", "CALCULATED", "PENDING_APPROVAL"] },
                  period: overlap,
                },
                select: { id: true },
              })
            )
              fail(
                409,
                "Resolve overlapping draft payroll before approving this adjustment",
              )
            const items = await tx.payrollRunItem.findMany({
              where: { calculationId },
              select: {
                employeeId: true,
                components: {
                  where: { componentType: "BASE_EARNING" },
                  select: { metadata: true },
                },
              },
            })
            const evidence = await readTransitionEvidence(
              tx,
              {
                ...run.period,
                adjustment: true,
              },
              items.map(({ employeeId }) => employeeId),
            )
            for (const item of items) {
              const coverage = evidence.coverage.get(item.employeeId) ?? {}
              const days = item.components.flatMap(({ metadata }) =>
                salaryDays(
                  metadata,
                  dateKey(run.period.startDate),
                  dateKey(run.period.endDate),
                ),
              )
              if (!days.length || days.some((day) => coverage[day]))
                fail(
                  409,
                  "Approved payroll coverage changed. Reject the pending revision or recalculate the draft.",
                )
            }
          } else if (
            !run.period.isBenefitRelease &&
            (await tx.payrollRun.findFirst({
              where: {
                transitionTargetRunId: { not: null },
                status: "APPROVED",
                period: overlap,
              },
              select: { id: true },
            }))
          )
            fail(
              409,
              "An approved transition adjustment already covers part of this payroll period",
            )
        }
        const status =
          action === "submit"
            ? "PENDING_APPROVAL"
            : action === "approve"
              ? "APPROVED"
              : "REJECTED"
        const event =
          action === "submit"
            ? run.calculations.some((item) => item.approvalEvents.length)
              ? "PAYROLL_RESUBMITTED"
              : "PAYROLL_SUBMITTED"
            : action === "approve"
              ? "PAYROLL_APPROVED"
              : "PAYROLL_REJECTED"
        await tx.payrollRun.update({ where: { id: runId }, data: { status } })
        if (action === "reject")
          await tx.payrollDeductionCarryForward.updateMany({
            where: { targetRunId: runId, releasedAt: null, applied: null },
            data: { releasedAt: new Date() },
          })
        await recordApprovalEvent(tx, auth, runId, calculationId, event, reason)
        if (action === "approve") {
          await reserveAgencyObligations(tx, calculationId)
          await reserveReconciledPremiumClaims(tx, premiumClaims)
        }
        return runView(
          await tx.payrollRun.findUniqueOrThrow({
            where: { id: runId },
            include: runInclude,
          }),
        )
      },
      { isolationLevel: "Serializable", timeout: 30_000 },
    )
  },

  async changePeriodFreeze(
    auth: AuthContext,
    periodId: string,
    action: "freeze" | "reopen",
    reason: string,
  ) {
    return getPrisma()!.$transaction(
      async (tx) => {
        // Use the existing source barrier and never queue behind attendance.
        await tryLockPayrollApprovalSources(tx)
        const period = await tx.payrollPeriod.findUnique({
          where: { id: periodId },
          include: periodInclude,
        })
        if (!period) fail(404, "Payroll period not found")
        if (period.isBenefitRelease || period.isTransitionAdjustment)
          fail(409, "Only regular payroll periods can be frozen")
        if (period.run) {
          const [lock] = await tx.$queryRaw<
            { acquired: boolean }[]
          >`SELECT pg_try_advisory_xact_lock(848225, hashtext(${period.run.id})) AS acquired`
          if (!lock?.acquired)
            fail(409, "This payroll run is being updated. Retry shortly.")
          await tryLockPayrollApprovalRun(tx, period.run.id)
          const run = await tx.payrollRun.findUniqueOrThrow({
            where: { id: period.run.id },
          })
          if (run.status === "PENDING_APPROVAL" || run.status === "APPROVED")
            fail(
              409,
              "Reject a pending revision before changing the freeze. Approved periods cannot be reopened.",
            )
        }
        const status = action === "freeze" ? "FROZEN" : "OPEN"
        if (period.status === status)
          fail(409, "The payroll period is already in this state")
        if (action === "freeze") {
          if (period.endDate >= manilaToday())
            fail(409, "Freeze only completed payroll periods")
          const end = new Date(
            plusOneDay(period.endDate).getTime() - 8 * 60 * 60 * 1000,
          )
          const start = new Date(
            period.startDate.getTime() - 8 * 60 * 60 * 1000,
          )
          const unfinished = await tx.attendanceWorkSession.findFirst({
            where: {
              startedAt: { lt: end },
              OR: [
                { endedAt: null },
                { endedAt: { gt: start }, breaks: { some: { endedAt: null } } },
              ],
            },
            select: { id: true },
          })
          if (unfinished)
            fail(
              409,
              "Resolve unfinished attendance sessions and breaks before freezing",
            )
          const unresolved = await tx.attendanceAdjustment.findFirst({
            where: {
              status: { in: ["PENDING", "VERIFIED"] },
              OR: [
                {
                  proposedStartedAt: { lt: end },
                  proposedEndedAt: { gt: start },
                },
                {
                  session: {
                    startedAt: { lt: end },
                    OR: [{ endedAt: null }, { endedAt: { gt: start } }],
                  },
                },
              ],
            },
            select: { id: true },
          })
          if (unresolved)
            fail(409, "Resolve pending attendance adjustments before freezing")
        }
        const updated = await tx.payrollPeriod.update({
          where: { id: periodId },
          data: { status, freezeChangedAt: new Date() },
          include: periodInclude,
        })
        await writeWorkforceManagementChange(tx, payrollOperation(auth), {
          action: WorkforceManagementAction.PAYROLL_PERIOD_FREEZE_CHANGED,
          origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
          subjectType: WorkforceManagementSubject.PAYROLL_PERIOD,
          subjectId: periodId,
          changedFields: ["status", "reason"],
          changes: { status: { before: period.status, after: status }, reason },
        })
        return periodView(updated)
      },
      { isolationLevel: "ReadCommitted" },
    )
  },

  async listPeriods(input: { page: number; year: number | null }) {
    const where: Prisma.PayrollPeriodWhereInput = input.year
      ? {
          isBenefitRelease: false,
          startDate: { lte: dateAtEndOfYear(input.year) },
          endDate: { gte: new Date(Date.UTC(input.year, 0, 1)) },
        }
      : { isBenefitRelease: false }
    const page = await paginate(input.page, {
      rows: (db, window) =>
        db.payrollPeriod.findMany({
          where,
          orderBy: [{ startDate: "desc" }, { id: "desc" }],
          ...window,
          include: periodInclude,
        }),
      count: (db) => db.payrollPeriod.count({ where }),
    })
    return { ...page, rows: page.rows.map(periodView) }
  },

  async currentPeriod() {
    const prisma = getPrisma()!
    const today = manilaToday()
    const current = await prisma.payrollConfiguration.findFirst({
      where: {
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
      },
      orderBy: { effectiveFrom: "desc" },
    })
    if (!current)
      return { today: dateKey(today), candidate: null, period: null }
    const configuration = periodConfiguration(current)
    const candidate = generatePayrollPeriodCandidates(
      configuration,
      today.getUTCFullYear(),
    ).find(
      (item) =>
        item.startDate <= dateKey(today) && item.endDate >= dateKey(today),
    )
    if (!candidate)
      return { today: dateKey(today), candidate: null, period: null }
    const period = await prisma.payrollPeriod.findUnique({
      where: {
        configurationId_startDate_endDate_isTransitionAdjustment: {
          isTransitionAdjustment: false,
          configurationId: candidate.configurationId,
          startDate: dateFromKey(candidate.startDate),
          endDate: dateFromKey(candidate.endDate),
        },
      },
      include: periodInclude,
    })
    return {
      today: dateKey(today),
      candidate,
      period: period ? periodView(period) : null,
    }
  },

  async generatePeriods(auth: AuthContext, year: number) {
    const prisma = getPrisma()!
    const operation = payrollOperation(auth)
    const yearStart = new Date(Date.UTC(year, 0, 1))
    const yearEnd = dateAtEndOfYear(year)
    return prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848222, 1)`
        await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848223, ${year})`
        const configurations = await tx.payrollConfiguration.findMany({
          where: {
            effectiveFrom: { lte: yearEnd },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: yearStart } }],
          },
          orderBy: { effectiveFrom: "asc" },
        })
        if (configurations.length === 0)
          fail(409, "No payroll schedule covers the selected year")
        const candidates = configurations
          .flatMap((configuration) =>
            generatePayrollPeriodCandidates(
              periodConfiguration(configuration),
              year,
            ),
          )
          .sort(
            (a, b) =>
              a.startDate.localeCompare(b.startDate) ||
              a.configurationId.localeCompare(b.configurationId),
          )
        for (let index = 1; index < candidates.length; index += 1) {
          if (candidates[index]!.startDate <= candidates[index - 1]!.endDate)
            fail(409, "Payroll schedules overlap within the selected year")
        }
        const rows = []
        let createdCount = 0
        for (const candidate of candidates) {
          const key = {
            configurationId_startDate_endDate_isTransitionAdjustment: {
              isTransitionAdjustment: false,
              configurationId: candidate.configurationId,
              startDate: dateFromKey(candidate.startDate),
              endDate: dateFromKey(candidate.endDate),
            },
          }
          let period = await tx.payrollPeriod.findUnique({ where: key })
          if (!period) {
            period = await tx.payrollPeriod.create({
              data: {
                configurationId: candidate.configurationId,
                startDate: dateFromKey(candidate.startDate),
                endDate: dateFromKey(candidate.endDate),
                cutoffLabel: candidate.cutoffLabel,
                createdById: auth.user.id,
              },
            })
            createdCount += 1
            await writeWorkforceManagementChange(tx, operation, {
              action: WorkforceManagementAction.PAYROLL_PERIOD_CREATED,
              origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
              subjectType: WorkforceManagementSubject.PAYROLL_PERIOD,
              subjectId: period.id,
              changedFields: [
                "configurationId",
                "startDate",
                "endDate",
                "frequency",
              ],
              changes: {
                configurationId: candidate.configurationId,
                startDate: candidate.startDate,
                endDate: candidate.endDate,
                frequency: candidate.frequency,
              },
            })
          }
          rows.push(period)
        }
        const detailed = await tx.payrollPeriod.findMany({
          where: { id: { in: rows.map(({ id }) => id) } },
          orderBy: [{ startDate: "asc" }, { id: "asc" }],
          include: periodInclude,
        })
        return {
          year,
          createdCount,
          total: detailed.length,
          rows: detailed.map(periodView),
        }
      },
      // Read the schedule after acquiring both locks, including a writer's committed change.
      { isolationLevel: "ReadCommitted" },
    )
  },

  async listRuns(input: {
    page: number
    search: string
    status: "" | PayrollRunStatus
    approvals?: boolean
    frequency: "" | "MONTHLY" | "SEMI_MONTHLY"
  }) {
    const and: Prisma.PayrollRunWhereInput[] = []
    if (input.status) and.push({ status: input.status })
    if (input.approvals)
      and.push({ calculations: { some: { approvalEvents: { some: {} } } } })
    if (input.frequency)
      and.push({
        period: {
          is: { configuration: { is: { frequency: input.frequency } } },
        },
      })
    const search = insensitive<Prisma.PayrollRunWhereInput>(input.search, [
      "id",
      "reference",
      (filter) => ({ period: { is: { cutoffLabel: filter } } }),
    ])
    if (search.OR) and.push(search)
    const where: Prisma.PayrollRunWhereInput = and.length ? { AND: and } : {}
    const page = await paginate(input.page, {
      rows: (db, window) =>
        db.payrollRun.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          ...window,
          include: runInclude,
        }),
      count: (db) => db.payrollRun.count({ where }),
    })
    const rows = page.rows.map(runView)
    const payslipSummary = await loadPayslipSummaries(
      rows.flatMap((row) =>
        row.latestCalculation ? [row.latestCalculation.id] : [],
      ),
    )
    return {
      ...page,
      rows: rows.map((row) =>
        applyPayslipSummary(
          row,
          row.latestCalculation
            ? payslipSummary.get(row.latestCalculation.id)
            : undefined,
        ),
      ),
    }
  },

  async createRun(auth: AuthContext, periodId: string) {
    const prisma = getPrisma()!
    const operation = payrollOperation(auth)
    const created = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848224, hashtext(${periodId}))`
        const period = await tx.payrollPeriod.findUnique({
          where: { id: periodId },
          select: {
            id: true,
            isTransitionAdjustment: true,
            isBenefitRelease: true,
          },
        })
        if (!period) fail(404, "Payroll period not found")
        if (period.isTransitionAdjustment)
          fail(409, "Create the adjustment from its target run")
        if (period.isBenefitRelease)
          fail(409, "Use the December benefit release workflow")
        if (await tx.payrollRun.findUnique({ where: { periodId } }))
          fail(409, "A payroll run already exists for this period")
        const run = await tx.payrollRun.create({
          data: { periodId, createdById: auth.user.id },
        })
        await writeWorkforceManagementChange(tx, operation, {
          action: WorkforceManagementAction.PAYROLL_RUN_CREATED,
          origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
          subjectType: WorkforceManagementSubject.PAYROLL_RUN,
          subjectId: run.id,
          changedFields: ["periodId", "runReference"],
          changes: { periodId, runReference: run.reference },
        })
        return tx.payrollRun.findUniqueOrThrow({
          where: { id: run.id },
          include: runInclude,
        })
      },
      { isolationLevel: "ReadCommitted" },
    )
    return runView(created)
  },

  async createDecemberRelease(auth: AuthContext, verifiedThrough: unknown) {
    const endDate = paymentDate(
      verifiedThrough,
      "verified December earnings date",
    )
    const today = manilaToday()
    if (
      endDate > today ||
      endDate.getUTCFullYear() !== today.getUTCFullYear() ||
      endDate.getUTCMonth() !== 11 ||
      endDate.getUTCDate() > 24
    )
      fail(
        400,
        "Select an elapsed December date through December 24 of the current year",
      )
    const startDate = new Date(Date.UTC(endDate.getUTCFullYear(), 11, 1))
    return getPrisma()!.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848222, 1)`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
      const configuration = await tx.payrollConfiguration.findFirst({
        where: {
          frequency: "MONTHLY",
          effectiveFrom: { lte: startDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: endDate } }],
        },
        orderBy: { effectiveFrom: "desc" },
      })
      if (!configuration)
        fail(409, "A verified monthly schedule is required for this release")
      if (
        await tx.payrollPeriod.findFirst({
          where: { startDate, isBenefitRelease: true },
        })
      )
        fail(409, "A December benefit release already exists for this year")
      const period = await tx.payrollPeriod.create({
        data: {
          configurationId: configuration.id,
          startDate,
          endDate,
          cutoffLabel: "December 13th month benefit release",
          createdById: auth.user.id,
          isBenefitRelease: true,
        },
      })
      const run = await tx.payrollRun.create({
        data: { periodId: period.id, createdById: auth.user.id },
        include: runInclude,
      })
      await writeWorkforceManagementChange(tx, payrollOperation(auth), {
        action: WorkforceManagementAction.PAYROLL_RUN_CREATED,
        origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
        subjectType: WorkforceManagementSubject.PAYROLL_RUN,
        subjectId: run.id,
        changedFields: ["periodId", "runReference"],
        changes: { periodId: period.id, runReference: run.reference },
      })
      return runView(run)
    })
  },

  async prepareTransitionAdjustment(auth: AuthContext, targetId: string) {
    const adjustment = await getPrisma()!.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848222, 1)`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848233, hashtext(${targetId}))`
      const existing = await tx.payrollRun.findUnique({
        where: { transitionTargetRunId: targetId },
        include: runInclude,
      })
      if (existing) return existing
      const target = await tx.payrollRun.findUnique({
        where: { id: targetId },
        include: { period: { include: { configuration: true } } },
      })
      if (!target) fail(404, "Target payroll run not found")
      const start = target.period.startDate
      if (
        target.period.configuration.frequency !== "SEMI_MONTHLY" ||
        dateKey(target.period.configuration.effectiveFrom) !== dateKey(start)
      )
        fail(409, "Select the first run of the new semi-monthly schedule")
      const endDate = new Date(start.getTime() - 86_400_000)
      const source = await tx.payrollConfiguration.findFirst({
        where: { effectiveTo: endDate, effectiveFrom: { lte: endDate } },
        orderBy: { effectiveFrom: "desc" },
      })
      if (source?.frequency !== "MONTHLY")
        fail(409, "No immediately preceding monthly schedule was found")
      const nominal = nominalMonthlyPeriod(dateKey(start))
      const nominalStart = dateFromKey(nominal.startDate)
      if (endDate < nominalStart)
        fail(
          409,
          "The schedule starts on a month boundary with no shortened prior month",
        )
      const startDate =
        source.effectiveFrom > nominalStart
          ? source.effectiveFrom
          : nominalStart
      const data = {
        configurationId: source.id,
        startDate,
        endDate,
        isTransitionAdjustment: true,
      }
      const period = await tx.payrollPeriod.upsert({
        where: {
          configurationId_startDate_endDate_isTransitionAdjustment: data,
        },
        create: {
          ...data,
          cutoffLabel: `Transition adjustment · ${dateKey(startDate)} to ${dateKey(endDate)}`,
          createdById: auth.user.id,
        },
        update: {},
      })
      const run = await tx.payrollRun.create({
        data: {
          transitionTargetRunId: targetId,
          periodId: period.id,
          createdById: auth.user.id,
        },
        include: runInclude,
      })
      await writeWorkforceManagementChange(tx, payrollOperation(auth), {
        action: WorkforceManagementAction.PAYROLL_RUN_CREATED,
        origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
        subjectType: WorkforceManagementSubject.PAYROLL_RUN,
        subjectId: run.id,
        changedFields: ["periodId", "runReference"],
        changes: { periodId: period.id, runReference: run.reference },
      })
      return run
    })
    return { ...runView(adjustment), transitionTargetRunId: targetId }
  },

  async getTransitionAdjustment(targetId: string) {
    const adjustment = await getPrisma()!.payrollRun.findUnique({
      where: { transitionTargetRunId: targetId },
      include: runInclude,
    })
    return adjustment ? runView(adjustment) : null
  },

  async getRun(runId: string) {
    const run = await getPrisma()!.payrollRun.findUnique({
      where: { id: runId },
      include: runDetailInclude,
    })
    if (!run) fail(404, "Payroll run not found")
    const view = runView(run)
    const summaries = await loadPayslipSummaries(
      view.latestCalculation ? [view.latestCalculation.id] : [],
    )
    const current = view.latestCalculation
    const balanceItems =
      run.status === "APPROVED" &&
      current?.approvalEvents.some(
        ({ action }) => action === "PAYROLL_APPROVED",
      )
        ? await getPrisma()!.payrollRunItem.findMany({
            where: { calculationId: current.id },
            select: {
              id: true,
              netAmount: true,
              status: true,
              currency: true,
              verifiedSettlements: {
                where: { paymentDate: { lte: manilaToday() } },
                select: verifiedSettlementSelect,
              },
            },
          })
        : null
    const history = await getPrisma()!.workforceManagementChange.findMany({
      where: {
        subjectType: "PAYROLL_RUN",
        subjectId: runId,
        action: "PAYROLL_PAYMENT_SCHEDULE_CHANGED",
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      select: {
        id: true,
        changes: true,
        createdAt: true,
        actorAccountId: true,
      },
    })
    const transitionReview =
      run.transitionTargetRunId && current
        ? await getPrisma()!.payrollRunCalculation.findUnique({
            where: { id: current.id },
            select: { inputSnapshot: true },
          })
        : null
    const obligationBalances = balanceItems?.flatMap((item) => {
      if (!isPayablePayrollItem(item)) return []
      const balance = verifiedObligationBalance(
        item.netAmount,
        item.verifiedSettlements,
      )
      return [
        {
          itemId: item.id,
          approved: balance.approved.toFixed(2),
          paid: balance.paid.toFixed(2),
          outstanding: balance.outstanding.toFixed(2),
          state: balance.state,
        },
      ]
    })
    return {
      ...applyPayslipSummary(
        view,
        view.latestCalculation
          ? summaries.get(view.latestCalculation.id)
          : undefined,
      ),
      paymentScheduleHistory: history,
      obligationBalances,
      transitionReview: transitionReview?.inputSnapshot ?? null,
      paymentScheduleOutstanding:
        balanceItems?.length && balanceItems.every(isPayablePayrollItem)
          ? sumMoney(
              balanceItems.map((item) =>
                verifiedObligationBalance(
                  item.netAmount!,
                  item.verifiedSettlements,
                ).outstanding.toFixed(2),
              ),
            )
          : null,
    }
  },

  async listItems(input: {
    runId: string
    page: number
    search: string
    calculationId: string
  }) {
    const prisma = getPrisma()!
    const run = await prisma.payrollRun.findUnique({
      where: { id: input.runId },
      select: {
        id: true,
        calculations: { orderBy: { revision: "desc" }, select: { id: true } },
      },
    })
    if (!run) fail(404, "Payroll run not found")
    const selectedCalculationId =
      input.calculationId || run.calculations[0]?.id || ""
    if (
      input.calculationId &&
      !run.calculations.some(({ id }) => id === input.calculationId)
    )
      fail(404, "Payroll calculation revision not found")
    if (!selectedCalculationId)
      return {
        rows: [],
        total: 0,
        page: input.page,
        pageSize: 10,
        calculationId: null,
      }
    const where: Prisma.PayrollRunItemWhereInput = {
      calculationId: selectedCalculationId,
      ...insensitive<Prisma.PayrollRunItemWhereInput>(input.search, [
        "employeeNameSnapshot",
        "employeeNumberSnapshot",
      ]),
    }
    const page = await paginate(input.page, {
      rows: (db, window) =>
        db.payrollRunItem.findMany({
          where,
          orderBy: [{ employeeNameSnapshot: "asc" }, { id: "asc" }],
          ...window,
          include: itemInclude,
        }),
      count: (db) => db.payrollRunItem.count({ where }),
    })
    return {
      ...page,
      calculationId: selectedCalculationId,
      rows: page.rows.map(itemView),
    }
  },

  async getItem(runId: string, itemId: string) {
    const item = await getPrisma()!.payrollRunItem.findFirst({
      where: { id: itemId, calculation: { runId } },
      include: itemInclude,
    })
    if (!item) fail(404, "Payroll run item not found")
    const premiumEvidence =
      await getPrisma()!.payrollPremiumEvidence.findUnique({
        where: { itemId: item.id },
        select: { id: true, createdAt: true, evidence: true },
      })
    return { ...itemView(item), premiumEvidence }
  },

  async calculateRun(
    auth: AuthContext,
    runId: string,
    preview?: { employeeId: string; proposed: CompensationVersionInput },
  ) {
    const prisma = getPrisma()!
    const operation = payrollOperation(auth)
    const existing = await prisma.payrollRun.findUnique({
      where: { id: runId },
      select: { id: true, calculationCount: true, status: true },
    })
    if (!existing) fail(404, "Payroll run not found")
    if (
      existing.status === "PENDING_APPROVAL" ||
      existing.status === "APPROVED"
    )
      fail(409, "Pending or approved payroll runs cannot be recalculated")
    const revision = existing.calculationCount + 1
    const attemptId = randomUUID()
    try {
      const calculated = await prisma.$transaction(
        async (tx) => {
          if (preview) await tx.$executeRaw`SET TRANSACTION READ ONLY`
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
          const claim = preview
            ? {
                count: await tx.payrollRun.count({
                  where: {
                    id: runId,
                    calculationCount: existing.calculationCount,
                    status: existing.status,
                  },
                }),
              }
            : await tx.payrollRun.updateMany({
                where: {
                  id: runId,
                  calculationCount: existing.calculationCount,
                  status: existing.status,
                },
                data: {
                  calculationCount: revision,
                  status: PayrollRunStatus.CALCULATED,
                },
              })
          if (claim.count !== 1)
            fail(409, "This payroll run changed; refresh and calculate again")
          const run = await tx.payrollRun.findUnique({
            where: { id: runId },
            include: {
              period: {
                include: {
                  configuration: {
                    select: {
                      id: true,
                      frequency: true,
                      firstCutoffDay: true,
                      currency: true,
                      effectiveFrom: true,
                      effectiveTo: true,
                    },
                  },
                },
              },
              calculations: {
                orderBy: { revision: "desc" },
                take: 1,
                select: { id: true },
              },
            },
          })
          if (!run) fail(404, "Payroll run not found")
          const benefitRelease = run.period.isBenefitRelease
          const adjustment = Boolean(run.transitionTargetRunId)
          if (adjustment)
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
          if (
            adjustment &&
            (await tx.payrollRun.findFirst({
              where: {
                id: { not: run.id },
                status: { in: ["DRAFT", "CALCULATED", "PENDING_APPROVAL"] },
                period: {
                  startDate: { lte: run.period.endDate },
                  endDate: { gte: run.period.startDate },
                },
              },
              select: { id: true },
            }))
          )
            fail(
              409,
              "Resolve overlapping draft payroll before calculating the adjustment",
            )
          if (
            run.period.configuration.frequency === "SEMI_MONTHLY" &&
            (await tx.payrollRun.findFirst({
              where: {
                id: { not: run.id },
                period: {
                  startDate: { lte: run.period.endDate },
                  endDate: { gte: run.period.startDate },
                },
              },
              select: { id: true },
            }))
          )
            fail(
              409,
              "Resolve overlapping payroll runs before calculating this cutoff",
            )
          const previousCalculationId = run.calculations[0]?.id ?? null
          const nominalMonth = nominalMonthlyPeriod(
            dateKey(run.period.startDate),
          )
          const allowanceFrom = adjustment
            ? run.period.startDate
            : dateFromKey(nominalMonth.startDate)
          const allowanceTo = adjustment
            ? run.period.endDate
            : dateFromKey(nominalMonth.endDate)
          const candidates = await tx.employee.findMany({
            where: {
              ...(benefitRelease
                ? {
                    id: {
                      in: (
                        await tx.payrollBenefitInput.findMany({
                          where: { runId },
                          select: { employeeId: true },
                          distinct: ["employeeId"],
                        })
                      ).map(({ employeeId }) => employeeId),
                    },
                  }
                : {}),
              OR: [
                { startDate: null },
                { startDate: { lte: run.period.endDate } },
                {
                  payrollEmploymentPeriods: {
                    some: { startDate: { lte: run.period.endDate } },
                  },
                },
              ],
            },
            orderBy: [{ fullName: "asc" }, { id: "asc" }],
            select: {
              id: true,
              employeeId: true,
              fullName: true,
              employmentType: true,
              status: true,
              startDate: true,
              payrollEmploymentPeriods: {
                select: {
                  id: true,
                  startDate: true,
                  lastEmployedDate: true,
                  verifiedAt: true,
                  verifiedById: true,
                },
                orderBy: { startDate: "asc" },
              },
              compensations: {
                where: {
                  effectiveFrom: { lte: allowanceTo },
                  OR: [
                    { effectiveTo: null },
                    { effectiveTo: { gte: allowanceFrom } },
                  ],
                },
                orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
                include: {
                  components: {
                    orderBy: [{ type: "asc" }, { name: "asc" }, { id: "asc" }],
                  },
                },
              },
              attendanceAssignments: {
                where: {
                  cancelledAt: null,
                  effectiveFrom: { lte: run.period.endDate },
                  OR: [
                    { effectiveUntil: null },
                    { effectiveUntil: { gt: run.period.startDate } },
                  ],
                },
                orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
                include: {
                  policy: {
                    include: { days: { orderBy: { weekday: "asc" } } },
                  },
                },
              },
              attendanceWorkdays: {
                where: {
                  workDate: {
                    gte: run.period.startDate,
                    lte: run.period.endDate,
                  },
                },
                orderBy: [{ workDate: "asc" }, { id: "asc" }],
                include: attendanceWorkdayInclude,
              },
              attendanceAdjustments: {
                where: {
                  ...payrollApprovedOvertimeWhere,
                  session: {
                    workday: {
                      workDate: {
                        gte: run.period.startDate,
                        lte: run.period.endDate,
                      },
                    },
                  },
                },
                select: {
                  id: true,
                  status: true,
                  overtimeMinutes: true,
                  requestedById: true,
                  verifiedById: true,
                  verifiedAt: true,
                  reviewedById: true,
                  reviewedAt: true,
                },
              },
              leaveRequestDays: {
                where: {
                  workDate: {
                    gte: run.period.startDate,
                    lte: run.period.endDate,
                  },
                  leaveMinutes: { gt: 0 },
                  request: { status: "APPROVED" },
                },
                take: 1,
                select: { id: true },
              },
            },
          })
          const finalEvidence = await finalPayInputs(tx, runId)
          const finalByEmployee = new Map(
            finalEvidence.map((row) => [row.employeeId, row]),
          )
          // A deactivated person with nothing recorded in the period has no pay
          // to settle, so they must not block everyone else. Overtime always
          // belongs to a workday.
          const isLeftOut = (employee: (typeof candidates)[number]) =>
            !benefitRelease &&
            !adjustment &&
            !finalByEmployee.has(employee.id) &&
            (employee.status === "INACTIVE" ||
              isDecemberDemoLoginFixture(run.reference, employee.employeeId)) &&
            employee.attendanceWorkdays.length === 0 &&
            employee.leaveRequestDays.length === 0
          const employees = candidates.filter(
            (employee) => !isLeftOut(employee),
          )
          const leftOut = candidates.filter(isLeftOut).map((employee) => ({
            id: employee.id,
            employeeNumber: employee.employeeId,
            fullName: employee.fullName,
            payType: employee.compensations.at(-1)?.payType ?? null,
          }))
          if (employees.length === 0)
            fail(409, "No employees are eligible for this payroll period")
          const period = {
            startDate: run.period.startDate,
            endDate: run.period.endDate,
            configuration: run.period.configuration,
          }
          const allInputs = employees.map((employee) =>
            inputForEmployee(period, employee),
          )
          if (preview) {
            if (benefitRelease || adjustment)
              fail(
                409,
                "This payroll run cannot preview a compensation revision.",
              )
            if (preview.proposed.effectiveFrom > run.period.endDate)
              fail(
                409,
                "This revision takes effect after the selected payroll period. Choose a later run.",
              )
            const target = allInputs.find(
              (input) => input.employee.id === preview.employeeId,
            )
            if (!target || target.employee.status === "INACTIVE")
              fail(409, "The employee is not eligible for this payroll run.")
            const previous = await tx.employeeCompensation.findFirst({
              where: { employeeId: preview.employeeId },
              orderBy: { effectiveFrom: "desc" },
              select: {
                effectiveFrom: true,
                components: {
                  select: {
                    type: true,
                    allowanceLineageId: true,
                    deductionLineageId: true,
                  },
                },
              },
            })
            if (
              previous &&
              preview.proposed.effectiveFrom <= previous.effectiveFrom
            )
              fail(
                409,
                "A compensation version already exists on or after this date",
              )
            const allowanceIds = preview.proposed.components.flatMap(
              (component) =>
                component.allowanceLineageId
                  ? [component.allowanceLineageId]
                  : [],
            )
            const deductionIds = preview.proposed.components.flatMap(
              (component) =>
                component.deductionLineageId
                  ? [component.deductionLineageId]
                  : [],
            )
            if (
              new Set(allowanceIds).size !== allowanceIds.length ||
              new Set(deductionIds).size !== deductionIds.length ||
              allowanceIds.some(
                (id) =>
                  !previous?.components.some(
                    (component) =>
                      component.type === "ALLOWANCE" &&
                      component.allowanceLineageId === id,
                  ),
              ) ||
              deductionIds.some(
                (id) =>
                  !previous?.components.some(
                    (component) =>
                      component.type === "RECURRING_DEDUCTION" &&
                      component.deductionLineageId === id,
                  ),
              )
            )
              fail(
                409,
                "Reload the latest compensation version before carrying forward components",
              )
            const effectiveFrom = dateKey(preview.proposed.effectiveFrom)
            const end = new Date(preview.proposed.effectiveFrom)
            end.setUTCDate(end.getUTCDate() - 1)
            const previousEnd = dateKey(end)
            const versions = (
              target.allowanceVersions ?? target.compensationVersions
            ).map((version) =>
              version.effectiveFrom < effectiveFrom &&
              (!version.effectiveTo || version.effectiveTo >= effectiveFrom)
                ? { ...version, effectiveTo: previousEnd }
                : version,
            )
            versions.push({
              id: "preview-unsaved-compensation",
              payType: preview.proposed.payType,
              baseRate: preview.proposed.baseRate,
              currency: preview.proposed.currency,
              effectiveFrom,
              effectiveTo: null,
              components: preview.proposed.components.map((component) => ({
                ...component,
                id: randomUUID(),
                calculationType: "FIXED" as const,
                ...(component.allowanceBasis && !component.allowanceLineageId
                  ? { allowanceLineageId: randomUUID() }
                  : {}),
                ...(component.deductionRule && !component.deductionLineageId
                  ? { deductionLineageId: randomUUID() }
                  : {}),
              })),
            })
            target.allowanceVersions = versions
            target.compensationVersions = versions.filter(
              (version) =>
                version.effectiveFrom <= dateKey(period.endDate) &&
                (!version.effectiveTo ||
                  version.effectiveTo >= dateKey(period.startDate)),
            )
          }
          const allowanceTransition = !adjustment
            ? await readAllowanceTransitionCoverage(
                tx,
                period.configuration,
                nominalMonth,
              )
            : null
          for (const input of allInputs) {
            input.period.allowanceTransitionStart =
              allowanceTransition?.transitionStart
            input.period.allowanceCoveredDates =
              allowanceTransition?.covered.get(input.employee.id)
          }
          const inputs = allInputs.filter(
            ({ employee, compensationVersions }) => {
              if (finalByEmployee.has(employee.id)) return true
              const history = employee.employmentPeriods ?? []
              if (
                history.length &&
                history.every(
                  (span) =>
                    span.verified &&
                    span.lastEmployedDate &&
                    span.lastEmployedDate < dateKey(period.startDate),
                )
              )
                return false
              if (
                adjustment &&
                compensationVersions.length &&
                compensationVersions.every(
                  ({ payType }) => payType !== "MONTHLY",
                )
              )
                return false
              if (
                !adjustment &&
                (period.configuration.frequency !== "SEMI_MONTHLY" ||
                  (compensationVersions.length &&
                    compensationVersions.every(
                      ({ payType }) => payType !== "MONTHLY",
                    )))
              )
                return true
              return (
                !history.length ||
                history.some(
                  ({ verified, startDate, lastEmployedDate }) =>
                    !verified ||
                    (startDate <= dateKey(period.endDate) &&
                      (!lastEmployedDate ||
                        lastEmployedDate >= dateKey(period.startDate))),
                )
              )
            },
          )
          const includedEmployees = new Set(
            inputs.map(({ employee }) => employee.id),
          )
          for (const input of allInputs) {
            if (includedEmployees.has(input.employee.id)) continue
            const problem = allowanceTransitionIssue(input)
            if (problem) fail(409, problem.message)
          }
          if (!inputs.length)
            fail(409, "No employees are eligible for this payroll period")
          const transitionEvidence = await readTransitionEvidence(
            tx,
            {
              ...period,
              configurationId: run.period.configurationId,
              adjustment,
            },
            inputs.map(({ employee }) => employee.id),
          )
          const hasClassifiedAllowance =
            !adjustment &&
            allInputs.some((input) =>
              input.allowanceVersions?.some((version) =>
                version.components.some(({ allowanceBasis }) => allowanceBasis),
              ),
            )
          const hasClassifiedDeduction =
            !adjustment &&
            inputs.some((input) =>
              input.allowanceVersions?.some(({ components }) =>
                components.some(({ deductionLineageId }) => deductionLineageId),
              ),
            )
          const allowanceWindows = hasClassifiedAllowance
            ? (
                await tx.payrollPeriod.findMany({
                  where: {
                    ...allowanceOwningPeriods,
                    startDate: { lte: allowanceTo },
                    endDate: { gte: allowanceFrom },
                  },
                  select: { id: true, startDate: true, endDate: true },
                })
              ).map((window) => ({
                id: window.id,
                startDate: dateKey(window.startDate),
                endDate: dateKey(window.endDate),
              }))
            : undefined
          if (allowanceWindows) {
            for (const input of allInputs) {
              if (includedEmployees.has(input.employee.id)) continue
              const problem = allocateClassifiedAllowances({
                ...input,
                period: {
                  ...input.period,
                  allowanceWindows,
                  allowancePeriodId: run.period.id,
                },
              }).issues.find(
                ({ code }) => code === "ALLOWANCE_ENTITLEMENT_OWNER_INVALID",
              )
              if (problem) fail(409, problem.message)
            }
          }
          for (const input of inputs) {
            input.period.allowancePeriodId = run.period.id
            input.period.allowanceWindows = allowanceWindows
            input.period.transitionAdjustment = adjustment
            input.period.transitionCoverage = transitionEvidence.coverage.get(
              input.employee.id,
            )
            input.period.transitionReviewStart = transitionEvidence.reviewStart
            input.period.nextScheduleId = transitionEvidence.nextScheduleId
            if (adjustment)
              input.attendance = {
                policyMissing: false,
                expectedWorkdays: [],
                workdays: [],
                overtimeAdjustments: [],
              }
          }
          for (const input of inputs) {
            const final = finalByEmployee.get(input.employee.id)
            input.finalEmploymentId = final?.employmentPeriodId
            input.benefitOnlyFinalPay = Boolean(
              final?.details.salaryAccountedEvidence,
            )
          }
          const results = inputs
            .map((input): ReturnType<typeof calculatePayrollEmployee> =>
              benefitRelease
                ? {
                    employee: input.employee,
                    status: "CALCULATED",
                    currency: input.period.currency,
                    grossAmount: "0.00",
                    deductionsAmount: "0.00",
                    netAmount: "0.00",
                    components: [],
                    warnings: [],
                    blocks: [],
                    compensationSnapshot: [],
                    attendanceSnapshot: input.attendance,
                  }
                : calculatePayrollEmployee(input),
            )
            .filter(
              (item) =>
                !adjustment ||
                item.status !== "CALCULATED" ||
                item.components.some(
                  ({ componentType }) => componentType === "BASE_EARNING",
                ),
            )
          if (!results.length)
            fail(409, "No uncovered eligible monthly salary dates remain")

          // Allocate snapshot identities before financial finalization so the
          // premium engine can use the existing base result exactly once.
          const calculationId = randomUUID()
          const itemIds = new Map(
            results.map((item) => [item.employee.id, randomUUID()]),
          )
          const componentIds = new Map<object, string>()
          const baseItems = results.map((item) => {
            const components = item.components.map((component) => {
              const id = randomUUID()
              componentIds.set(component, id)
              return { ...component, id }
            })
            return JSON.parse(
              JSON.stringify({
                id: itemIds.get(item.employee.id)!,
                employeeId: item.employee.id,
                status: item.status,
                grossAmount: item.grossAmount,
                compensationSnapshot: item.compensationSnapshot,
                attendanceSnapshot: item.attendanceSnapshot,
                warnings: item.warnings,
                blocks: item.blocks,
                components,
              }),
            )
          }) as IntermediatePremiumBaseItem[]
          const premiumPreviews = await buildRunPremiumPreviews(
            tx,
            calculationId,
            runId,
            revision,
            dateKey(run.period.startDate),
            dateKey(run.period.endDate),
            baseItems,
          )

          // Keep the base snapshot intact, but defer recurring allocations for
          // reviewed hourly premium drafts until mandatory amounts are known.
          const deferredDeductions = new Map<
            string,
            (typeof results)[number]["components"]
          >()
          for (const result of results) {
            if (
              benefitRelease ||
              adjustment ||
              finalByEmployee.has(result.employee.id) ||
              run.period.configuration.frequency !== "MONTHLY" ||
              result.status !== "REVIEW_REQUIRED" ||
              result.blocks.length ||
              result.warnings.some(
                ({ code }) => code !== "OVERTIME_NOT_PRICED",
              ) ||
              result.compensationSnapshot.length !== 1 ||
              result.compensationSnapshot[0]?.payType !== "HOURLY" ||
              result.netAmount === null ||
              result.deductionsAmount === null
            )
              continue
            const lines = result.components.filter(
              ({ componentType, metadata }) =>
                componentType === "DEDUCTION" &&
                typeof metadata.deductionLineageId === "string",
            )
            if (
              !lines.length ||
              result.components.some(
                (line) =>
                  line.componentType !== "BASE_EARNING" &&
                  !lines.includes(line),
              )
            )
              continue
            const evidence = premiumPreviews.find(
              (row) => row.itemId === itemIds.get(result.employee.id),
            )?.evidence as unknown as
              | { status?: string; financialBasisFingerprint?: string }
              | undefined
            const basis = await tx.payrollStatutoryBasis.findFirst({
              where: {
                employeeId: result.employee.id,
                month: run.period.startDate,
              },
              orderBy: { revision: "desc" },
            })
            const review =
              basis &&
              (await tx.payrollHourlyPremiumBasisReview.findUnique({
                where: { basisId: basis.id },
              }))
            if (
              evidence?.status !== "CALCULATED" ||
              !review ||
              review.fingerprint !== evidence.financialBasisFingerprint
            )
              continue
            const previous = lines.reduce(
              (sum, line) => sum.plus(line.amount!),
              new Prisma.Decimal(0),
            )
            result.components = result.components.filter(
              (line) => !lines.includes(line),
            )
            result.deductionsAmount = new Prisma.Decimal(
              result.deductionsAmount,
            )
              .minus(previous)
              .toFixed(2)
            result.netAmount = new Prisma.Decimal(result.netAmount)
              .plus(previous)
              .toFixed(2)
            deferredDeductions.set(result.employee.id, lines)
          }
          await applyPayrollBenefits(tx, run, results)
          await applyFinalPay(tx, run, finalEvidence, results)
          const statutoryTableVersion = benefitRelease
            ? null
            : await applyStatutoryContributions(tx, run, results)
          // Bind reviewed premium earnings before withholding classifies gross.
          const month = nominalMonthlyPeriod(dateKey(run.period.startDate))
          if (
            !benefitRelease &&
            !adjustment &&
            run.period.configuration.frequency === "MONTHLY" &&
            dateKey(run.period.startDate) === month.startDate &&
            dateKey(run.period.endDate) === month.endDate
          ) {
            for (const result of results) {
              if (
                result.status !== "REVIEW_REQUIRED" ||
                result.grossAmount === null ||
                result.blocks.length ||
                !result.warnings.length ||
                result.warnings.some(
                  ({ code }) => code !== "OVERTIME_NOT_PRICED",
                ) ||
                finalByEmployee.has(result.employee.id) ||
                result.compensationSnapshot.length !== 1 ||
                result.compensationSnapshot[0]?.payType !== "HOURLY"
              )
                continue
              const statutory = result.components.filter(
                (component) =>
                  component.componentType === "DEDUCTION" &&
                  typeof component.metadata.statutoryAgency === "string",
              )
              if (
                statutory.length !== 3 ||
                result.components.some(
                  (component) =>
                    component.componentType !== "BASE_EARNING" &&
                    !statutory.includes(component),
                )
              )
                continue
              const preview = premiumPreviews.find(
                (row) => row.itemId === itemIds.get(result.employee.id),
              )?.evidence as unknown as
                | {
                    status: string
                    financialBasisFingerprint: string | null
                    claimReview: { status: string }
                    totals: {
                      totalAdditional: string
                      unpricedApprovedRemainderMilliseconds: number
                    } | null
                    classifiedEarnings: {
                      amount: string
                      status: string
                      identity: string
                      workClassification: string
                      timeKind: string
                      compensationId: string
                      segmentId: string
                      sessionId: string
                      overtimeId: string | null
                      policyId: string
                      treatments: {
                        gross: string
                        sss: string
                        philhealth: string
                        pagibig: string
                        withholding: string
                        regularOrSupplementary: string
                        minimumWageEarner: string
                      }
                      unresolvedReasons: string[]
                    }[]
                  }
                | undefined
              if (
                !preview ||
                preview.status !== "CALCULATED" ||
                preview.claimReview.status !== "AVAILABLE_PREVIEW" ||
                !preview.financialBasisFingerprint ||
                !preview.totals ||
                preview.totals.unpricedApprovedRemainderMilliseconds !== 0 ||
                !statutory.every(
                  ({ metadata }) =>
                    metadata.premiumEvidenceFingerprint ===
                      preview.financialBasisFingerprint &&
                    typeof metadata.premiumBasisReviewId === "string",
                )
              )
                continue
              const earnings = preview.classifiedEarnings.filter((row) =>
                new Prisma.Decimal(row.amount).gt(0),
              )
              const total = earnings.reduce(
                (sum, row) => sum.plus(row.amount),
                new Prisma.Decimal(0),
              )
              if (
                !earnings.length ||
                !earnings.some((row) => row.identity === "OVERTIME") ||
                !total.eq(preview.totals.totalAdditional) ||
                !earnings.every(
                  (row) =>
                    row.status === "REVIEWED" &&
                    row.unresolvedReasons.length === 0 &&
                    row.treatments.gross === "INCLUDED" &&
                    row.treatments.sss === "INCLUDED" &&
                    row.treatments.philhealth === "EXCLUDED" &&
                    row.treatments.pagibig === "EXCLUDED" &&
                    row.treatments.withholding === "INCLUDED" &&
                    row.treatments.regularOrSupplementary === "SUPPLEMENTARY" &&
                    row.treatments.minimumWageEarner === "EXCLUDED" &&
                    ["OVERTIME", "ADDITIONAL_BASIC_COMPENSATION"].includes(
                      row.identity,
                    ) &&
                    row.workClassification === "ORDINARY" &&
                    row.timeKind === "OVERTIME" &&
                    row.compensationId === result.compensationSnapshot[0]?.id &&
                    row.overtimeId &&
                    row.segmentId &&
                    row.sessionId &&
                    row.policyId,
                ) ||
                new Prisma.Decimal(result.grossAmount)
                  .plus(total)
                  .gt("999999999999.99")
              )
                continue
              for (const row of earnings)
                result.components.push({
                  componentType: "PREMIUM_EARNING",
                  status: "CALCULATED",
                  sourceId: row.overtimeId,
                  name:
                    row.identity === "OVERTIME"
                      ? "Ordinary overtime premium"
                      : "Overtime basic earnings",
                  amount: row.amount,
                  metadata: {
                    segmentId: row.segmentId,
                    sessionId: row.sessionId,
                    compensationId: row.compensationId,
                    policyId: row.policyId,
                    premiumIdentity: row.identity,
                    premiumWithholding: row.treatments.withholding,
                    premiumTaxClass: row.treatments.regularOrSupplementary,
                    premiumMwe: row.treatments.minimumWageEarner,
                    premiumEvidenceFingerprint:
                      preview.financialBasisFingerprint,
                    premiumBasisReviewId:
                      statutory[0]!.metadata.premiumBasisReviewId,
                  },
                })
              result.grossAmount = new Prisma.Decimal(result.grossAmount)
                .plus(total)
                .toFixed(2)
              result.netAmount = new Prisma.Decimal(result.netAmount!)
                .plus(total)
                .toFixed(2)
              result.warnings = result.warnings.filter(
                ({ code }) => code !== "OVERTIME_NOT_PRICED",
              )
              result.warnings.push({
                code: "PREMIUM_FINANCIAL_INTEGRATION_REQUIRED",
                message:
                  "Premium gross requires completion of the remaining financial calculation before approval.",
              })
            }
          }
          for (const result of results) {
            const previous = deferredDeductions.get(result.employee.id)
            if (
              !previous ||
              result.components.some(
                ({ componentType }) => componentType === "PREMIUM_EARNING",
              )
            )
              continue
            result.components.push(...previous)
            if (result.deductionsAmount !== null && result.netAmount !== null) {
              const total = previous.reduce(
                (sum, line) => sum.plus(line.amount!),
                new Prisma.Decimal(0),
              )
              result.deductionsAmount = new Prisma.Decimal(
                result.deductionsAmount,
              )
                .plus(total)
                .toFixed(2)
              result.netAmount = new Prisma.Decimal(result.netAmount)
                .minus(total)
                .toFixed(2)
              if (new Prisma.Decimal(result.netAmount).lt(0)) {
                result.status = "BLOCKED"
                result.grossAmount =
                  result.deductionsAmount =
                  result.netAmount =
                    null
                result.blocks.push({
                  code: "DEDUCTIONS_EXCEED_GROSS",
                  message:
                    "Available pay does not cover the recorded deductions.",
                })
              }
            }
          }
          await applyWithholdingTax(tx, run, results)
          for (const result of results) {
            const previous = deferredDeductions.get(result.employee.id)
            if (
              !previous ||
              !result.components.some(
                ({ componentType }) => componentType === "PREMIUM_EARNING",
              )
            )
              continue
            if (
              result.status !== "REVIEW_REQUIRED" ||
              result.netAmount === null ||
              result.deductionsAmount === null ||
              !result.components.some(
                ({ metadata }) => typeof metadata.withholdingTable === "string",
              )
            ) {
              result.components.push(...previous)
              if (result.deductionsAmount !== null)
                result.deductionsAmount = new Prisma.Decimal(
                  result.deductionsAmount,
                )
                  .plus(
                    previous.reduce(
                      (sum, line) => sum.plus(line.amount!),
                      new Prisma.Decimal(0),
                    ),
                  )
                  .toFixed(2)
              result.netAmount = null
              continue
            }
            const source = inputs.find(
              ({ employee }) => employee.id === result.employee.id,
            )!
            const available = BigInt(
              new Prisma.Decimal(result.netAmount).mul(100).toFixed(0),
            )
            const allocation = allocateRecurringDeductions(source, available)
            if (allocation.issues.length) {
              result.status = "BLOCKED"
              result.grossAmount =
                result.deductionsAmount =
                result.netAmount =
                  null
              result.blocks.push(...allocation.issues)
              continue
            }
            const total = new Prisma.Decimal(allocation.total.toString()).div(
              100,
            )
            result.components.push(...allocation.lines)
            result.deductionsAmount = new Prisma.Decimal(
              result.deductionsAmount,
            )
              .plus(total)
              .toFixed(2)
            result.netAmount = new Prisma.Decimal(result.netAmount)
              .minus(total)
              .toFixed(2)
          }
          const reconciledPremiums = new Set<string>()
          for (const result of results) {
            if (
              result.components.some(
                ({ componentType }) => componentType === "PREMIUM_EARNING",
              )
            ) {
              if (
                result.status === "REVIEW_REQUIRED" &&
                result.blocks.length === 0 &&
                result.warnings.length === 1 &&
                result.warnings[0]?.code ===
                  "PREMIUM_FINANCIAL_INTEGRATION_REQUIRED" &&
                result.components.some(
                  ({ metadata }) =>
                    typeof metadata.withholdingTable === "string",
                ) &&
                result.netAmount !== null
              ) {
                reconciledPremiums.add(result.employee.id)
                result.status = "CALCULATED"
              } else result.netAmount = null
            }
          }
          const hasCarryForward =
            !benefitRelease &&
            !adjustment &&
            (await applyCarryForwardAllocations(tx, runId, results))
          const hasLoanRepayments =
            !benefitRelease &&
            !adjustment &&
            (await applyEmployeeLoanRepayments(tx, run.period, results))
          for (const result of results) {
            if (
              reconciledPremiums.has(result.employee.id) &&
              result.status === "CALCULATED"
            ) {
              result.warnings = []
            }
          }
          validateFinalPayOffsets(finalEvidence, results)
          for (const result of results) {
            const claims = result.components.flatMap(({ metadata }) =>
              allowanceClaimSlots(metadata),
            )
            if (
              claims.length &&
              (await tx.payrollAllowanceClaim.findFirst({
                where: {
                  employeeId: result.employee.id,
                  OR: claims.map(({ lineageId, nominalMonth, slot }) => ({
                    lineageId,
                    nominalMonth,
                    slot,
                  })),
                },
                select: { calculationId: true },
              }))
            ) {
              result.status = "BLOCKED"
              result.grossAmount =
                result.deductionsAmount =
                result.netAmount =
                  null
              result.blocks.push({
                code: "ALLOWANCE_ENTITLEMENT_ALREADY_CLAIMED",
                message:
                  "An approved payroll revision already claims this allowance installment.",
              })
            }
          }
          if (preview) {
            const result = results.find(
              (item) => item.employee.id === preview.employeeId,
            )
            if (!result)
              fail(409, "The employee is not eligible for this payroll run.")
            throw new CompensationPreviewComplete(result)
          }
          const calculatedCount = results.filter(
            (item) => item.status === "CALCULATED",
          ).length
          const reviewCount = results.filter(
            (item) => item.status === "REVIEW_REQUIRED",
          ).length
          const blockedCount = results.filter(
            (item) => item.status === "BLOCKED",
          ).length
          const status =
            calculatedCount === results.length
              ? PayrollCalculationStatus.COMPLETE
              : calculatedCount === 0
                ? PayrollCalculationStatus.BLOCKED
                : PayrollCalculationStatus.REVIEW_REQUIRED
          const grossTotal = sumMoney(
            results
              .filter((item) => item.status === "CALCULATED")
              .map((item) => item.grossAmount),
          )
          const deductionsTotal = sumMoney(
            results
              .filter((item) => item.status === "CALCULATED")
              .map((item) => item.deductionsAmount),
          )
          const netTotal = sumMoney(
            results
              .filter((item) => item.status === "CALCULATED")
              .map((item) => item.netAmount),
          )
          const calculation = await tx.payrollRunCalculation.create({
            data: {
              id: calculationId,
              runId,
              revision,
              status,
              createdById: auth.user.id,
              currency: run.period.configuration.currency,
              grossTotal,
              deductionsTotal,
              netTotal,
              calculatedItemCount: calculatedCount,
              reviewItemCount: reviewCount,
              blockedItemCount: blockedCount,
              inputSnapshot: {
                ...(statutoryTableVersion ? { statutoryTableVersion } : {}),
                algorithmVersion: adjustment
                  ? "monthly-transition-1"
                  : hasLoanRepayments
                    ? "employee-loan-1"
                    : hasCarryForward
                      ? "deduction-carry-forward-1"
                      : hasClassifiedDeduction
                        ? "recurring-deduction-1"
                        : hasClassifiedAllowance
                          ? "allowance-1"
                          : run.period.configuration.frequency ===
                              "SEMI_MONTHLY"
                            ? "monthly-base-3"
                            : "conservative-1",
                period: {
                  id: run.period.id,
                  startDate: dateKey(run.period.startDate),
                  endDate: dateKey(run.period.endDate),
                  configurationId: run.period.configurationId,
                  frequency: run.period.configuration.frequency,
                  firstCutoffDay: run.period.configuration.firstCutoffDay,
                  currency: run.period.configuration.currency.trim(),
                },
                employeeCount: results.length,
                ...(adjustment ||
                hasClassifiedAllowance ||
                run.period.configuration.frequency === "SEMI_MONTHLY"
                  ? {
                      employment: inputs.map(({ employee }) => ({
                        employeeId: employee.id,
                        periods: employee.employmentPeriods ?? [],
                      })),
                      transitionObligations: transitionEvidence.obligations,
                      transitionReviewStart:
                        transitionEvidence.reviewStart ?? null,
                      nextScheduleId: transitionEvidence.nextScheduleId ?? null,
                      transitionTargetRunId: run.transitionTargetRunId,
                    }
                  : {}),
                ...(leftOut.length ? { leftOutEmployees: leftOut } : {}),
                totalsIncludeOnly:
                  "CALCULATED items; review and blocked results are excluded",
              },
            },
            select: { id: true },
          })
          if (results.length > 0) {
            const savedItems = await tx.payrollRunItem.createManyAndReturn({
              data: results.map((item) => ({
                id: itemIds.get(item.employee.id)!,
                calculationId: calculation.id,
                employeeId: item.employee.id,
                employeeNumberSnapshot: item.employee.employeeNumber,
                employeeNameSnapshot: item.employee.fullName,
                employmentTypeSnapshot: item.employee.employmentType,
                status: item.status,
                currency: item.currency,
                grossAmount: item.grossAmount,
                deductionsAmount: item.deductionsAmount,
                netAmount: item.netAmount,
                compensationSnapshot:
                  item.compensationSnapshot as Prisma.InputJsonValue,
                attendanceSnapshot:
                  item.attendanceSnapshot as Prisma.InputJsonValue,
                warnings: item.warnings as Prisma.InputJsonValue,
                blocks: item.blocks as Prisma.InputJsonValue,
              })),
              select: { id: true, employeeId: true },
            })
            const savedItemIds = new Map(
              savedItems.map(({ id, employeeId }) => [employeeId, id]),
            )
            const components = results.flatMap((item) => {
              const itemId = savedItemIds.get(item.employee.id)
              if (!itemId) throw new Error("Payroll result was not persisted")
              return item.components.map((component) => ({
                id: componentIds.get(component) ?? randomUUID(),
                itemId,
                componentType: component.componentType,
                status: component.status,
                sourceId: component.sourceId,
                name: component.name,
                amount: component.amount,
                metadata: component.metadata as Prisma.InputJsonValue,
              }))
            })
            if (components.length > 0) {
              await tx.payrollRunItemComponent.createMany({ data: components })
            }
            await persistRunPremiumPreviews(tx, premiumPreviews)
          }
          await writeWorkforceManagementChange(tx, operation, {
            action: previousCalculationId
              ? WorkforceManagementAction.PAYROLL_RECALCULATED
              : WorkforceManagementAction.PAYROLL_CALCULATED,
            origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
            subjectType: WorkforceManagementSubject.PAYROLL_RUN,
            subjectId: runId,
            changedFields: [
              "calculationId",
              "previousCalculationId",
              "revision",
            ],
            changes: {
              calculationId: calculation.id,
              previousCalculationId,
              revision,
            },
          })
          if (existing.status === "REJECTED" && previousCalculationId)
            await recordApprovalEvent(
              tx,
              auth,
              runId,
              previousCalculationId,
              "PAYROLL_RETURNED_FOR_REVISION",
            )
          return tx.payrollRun.findUniqueOrThrow({
            where: { id: runId },
            include: runInclude,
          })
        },
        { isolationLevel: "Serializable", timeout: 30_000 },
      )
      return runView(calculated)
    } catch (error) {
      if (error instanceof CompensationPreviewComplete) {
        const {
          status,
          grossAmount,
          deductionsAmount,
          netAmount,
          components,
          blocks,
          warnings,
        } = error.result
        return {
          preview: {
            status,
            grossAmount,
            deductionsAmount,
            netAmount,
            blocks,
            warnings,
            components: components.map(
              ({
                componentType,
                name,
                status: componentStatus,
                amount,
                metadata,
              }) => ({
                componentType,
                name,
                status: componentStatus,
                amount,
                metadata:
                  typeof metadata.benefitInputId === "string"
                    ? { benefitInputId: metadata.benefitInputId }
                    : {},
              }),
            ),
          },
        }
      }
      if (preview) throw error
      const failureCode =
        error instanceof HttpError && error.status < 500
          ? "CALCULATION_INPUT_INVALID"
          : "CALCULATION_FAILED"
      try {
        await prisma.$transaction((tx) =>
          writeWorkforceManagementChange(tx, operation, {
            action: WorkforceManagementAction.PAYROLL_CALCULATION_FAILED,
            origin: WorkforceManagementOrigin.PAYROLL_MANAGEMENT,
            subjectType: WorkforceManagementSubject.PAYROLL_RUN,
            subjectId: runId,
            changedFields: ["attemptId", "revision", "failureCode"],
            changes: { attemptId, revision, failureCode },
          }),
        )
      } catch {
        // The calculation failure response must not expose payroll payloads if audit storage is unavailable.
      }
      throw error
    }
  },
}
import {
  allowsPayrollWithoutPremiumReview,
  isDecemberDemoLoginFixture,
} from "./payroll-simulator.js"
