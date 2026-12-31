import { apiRequest } from "@/features/auth/api/auth-api"
import type { PayrollFrequency, PayrollPayType } from "./payroll-api"
export type { PayrollFrequency } from "./payroll-api"

export type PayrollPeriod = {
  isBenefitRelease?: boolean
  id: string
  configurationId: string
  startDate: string
  endDate: string
  cutoffLabel: string
  status: "OPEN" | "FROZEN"
  freezeChangedAt?: string | null
  frequency: PayrollFrequency
  firstCutoffDay: number | null
  currency: "PHP"
  configuration: {
    id: string
    frequency: PayrollFrequency
    firstCutoffDay: number | null
    currency: "PHP"
    effectiveFrom: string
    effectiveTo: string | null
  }
  createdAt: string
  createdBy: { id: string; fullName: string | null; role: string }
  run: {
    id: string
    status: PayrollRunStatus
    createdAt: string
    latestCalculation: PayrollCalculationSummary | null
  } | null
}

export type PayrollRunStatus =
  "DRAFT" | "CALCULATED" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED"
export type PayrollApprovalAction = "submit" | "approve" | "reject"
export type PayrollApprovalEvent = {
  id: string
  action: string
  actorId: string
  actorName: string | null
  reason: string | null
  createdAt: string
}
export type PayrollCalculationStatus =
  "COMPLETE" | "REVIEW_REQUIRED" | "BLOCKED"
export type PayrollRunItemStatus = "CALCULATED" | "REVIEW_REQUIRED" | "BLOCKED"

export type PayrollPaymentSchedule = {
  expectedPaymentDate: string | null
  version: number
}

export type PayrollCalculationSummary = {
  id: string
  revision: number
  status: PayrollCalculationStatus
  calculatedAt: string
  currency: "PHP"
  grossTotal: string
  deductionsTotal: string
  netTotal: string
  calculatedItemCount: number
  reviewItemCount: number
  blockedItemCount: number
  payslipEmployeeCount?: number
  payslipGeneratedCount?: number
  payslipPublishedCount?: number
  payslipLastGeneratedAt?: string | null
  payslipLastPublishedAt?: string | null
  payslipStatus?:
    | "NOT_GENERATED"
    | "PARTIALLY_GENERATED"
    | "GENERATED"
    | "PARTIALLY_PUBLISHED"
    | "PUBLISHED"
  paymentSchedule?: PayrollPaymentSchedule | null
  approvalEvents?: PayrollApprovalEvent[]
  createdBy?: { id: string; fullName: string | null; role: string }
  /** Inactive employees with nothing recorded in the period. */
  leftOutEmployees?: PayrollLeftOutEmployee[]
}

export type PayrollLeftOutEmployee = {
  id: string
  employeeNumber: string
  fullName: string
  payType: PayrollPayType | null
}

export type PayrollRun = {
  id: string
  transitionTargetRunId?: string
  obligationBalances?: {
    itemId: string
    approved: string
    paid: string
    outstanding: string
    state: string
  }[]
  transitionReview?: {
    employment?: {
      employeeId: string
      periods: {
        id: string
        startDate: string
        lastEmployedDate: string | null
        verified: boolean
      }[]
    }[]
    transitionObligations?: {
      itemId: string
      employeeId: string
      coveredDays: string[]
      state: string
    }[]
  } | null
  reference?: string
  status: PayrollRunStatus
  calculationCount: number
  demoSelfApprovalEnabled?: boolean
  createdAt: string
  updatedAt: string
  createdBy: { id: string; fullName: string | null; role: string }
  period: {
    isBenefitRelease?: boolean
    id: string
    configurationId: string
    startDate: string
    endDate: string
    cutoffLabel: string
    status: "OPEN" | "FROZEN"
    freezeChangedAt?: string | null
    frequency: PayrollFrequency
    firstCutoffDay: number | null
    currency: "PHP"
  }
  latestCalculation: PayrollCalculationSummary | null
  calculationHistory: PayrollCalculationSummary[]
  paymentScheduleOutstanding?: string | null
  paymentScheduleHistory?: {
    id: string
    createdAt: string
    actorAccountId: string
    changes: {
      calculationId: string
      expectedPaymentDate: { before: string | null; after: string | null }
      reason?: string
    }
  }[]
}

export type PayrollCalculationIssue = {
  code: string
  message: string
  reference?: string
}

export type PayrollRunItemComponent = {
  deduction?: {
    approved: string
    collected: string
    outstanding: string
    remitted: string
  }
  id: string
  componentType: "BASE_EARNING" | "ALLOWANCE" | "DEDUCTION" | "PREMIUM_EARNING"
  status: "CALCULATED" | "UNRESOLVED"
  sourceId: string | null
  name: string
  amount: string | null
  metadata: Record<string, string | number | boolean | null>
}

export type PayrollRunItem = {
  id: string
  employeeId: string
  employeeNumber: string
  employeeName: string
  employmentType: string
  status: PayrollRunItemStatus
  currency: "PHP"
  grossAmount: string | null
  deductionsAmount: string | null
  netAmount: string | null
  compensationSnapshot: {
    id: string
    payType: "MONTHLY" | "DAILY" | "HOURLY"
    baseRate: string
    currency: string
    effectiveFrom: string
    effectiveTo: string | null
    components: {
      id: string
      type: "ALLOWANCE" | "RECURRING_DEDUCTION"
      name: string
      amount: string
      calculationType: "FIXED"
      allowanceLineageId?: string
      allowanceBasis?: string
      allowanceAllocation?: string
    }[]
  }[]
  attendanceReviewHours?: {
    workDate: string
    expectedMinutes: number
    recordedMilliseconds: number | null
  }[]
  attendanceSnapshot: {
    policyMissing: boolean
    expectedWorkdays: { workDate: string; requiredMinutes: number }[]
    workdays: {
      id: string
      workDate: string
      requiredMinutes: number
      sessions: { id: string; startedAt: string; endedAt: string | null }[]
    }[]
    overtimeAdjustments: {
      id: string
      status: "PENDING" | "VERIFIED" | "APPROVED" | "REJECTED"
      overtimeMinutes: number
    }[]
  }
  warnings: PayrollCalculationIssue[]
  blocks: PayrollCalculationIssue[]
  calculation: {
    id: string
    revision: number
    status: PayrollCalculationStatus
    calculatedAt: string
  }
  components: PayrollRunItemComponent[]
  premiumEvidence?: {
    id: string
    createdAt: string
    evidence: {
      status: "CALCULATED" | "NOT_APPLICABLE" | "REVIEW_REQUIRED"
      totals: null | {
        firstHoursAdditional: string
        overtimeEarnings: string
        nightDifferential: string
        totalAdditional: string
      }
      warnings: { code: string }[]
      claimReview?: { status: string }
      classifiedEarnings?: {
        segmentId: string
        status: string
        unresolvedReasons: string[]
      }[]
      segments: {
        workDate: string
        sessionId: string
        night: boolean
        segmentId: string
        classification: string
        timeKind: "FIRST_HOURS" | "OVERTIME"
        minutes: number
        hourlyRate: string
        multiplier: string
        nightPercent: string
        overtimeId: string | null
        additionalPremium: string
        overtimeEarnings: string
        nightDifferential: string
      }[]
    }
  } | null
  payslip: {
    id: string
    reference: string
    generatedAt: string
    generatedBy: string
    publishedAt: string | null
    publishedBy: string | null
  } | null
  payslipStatus: "NOT_GENERATED" | "GENERATED" | "PUBLISHED"
}

export type PayrollPage<T> = {
  rows: T[]
  total: number
  page: number
  pageSize: number
}

export type PayrollPeriodGeneration = {
  year: number
  createdCount: number
  total: number
  rows: PayrollPeriod[]
}

export async function listPayrollPeriods(input: {
  page: number
  year?: number
  signal?: AbortSignal
}) {
  const params = new URLSearchParams({ page: String(input.page) })
  if (input.year) params.set("year", String(input.year))
  return apiRequest<PayrollPage<PayrollPeriod>>(
    `/api/payroll/periods?${params}`,
    { signal: input.signal },
  )
}

export async function listAllPayrollPeriodsForYear(
  year: number,
  signal?: AbortSignal,
): Promise<PayrollPeriod[]> {
  const firstPage = await listPayrollPeriods({ page: 1, year, signal })
  const totalPages = Math.ceil(firstPage.total / firstPage.pageSize)
  if (totalPages <= 1) return firstPage.rows
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      listPayrollPeriods({ page: index + 2, year, signal }),
    ),
  )
  return [...firstPage.rows, ...rest.flatMap(({ rows }) => rows)]
}

export function changePayrollPeriodFreeze(
  periodId: string,
  action: "freeze" | "reopen",
  reason: string,
) {
  return apiRequest<PayrollPeriod>(
    `/api/payroll/periods/${encodeURIComponent(periodId)}/${action}`,
    { method: "POST", body: JSON.stringify({ reason }) },
  )
}

export function generatePayrollPeriods(year: number) {
  return apiRequest<PayrollPeriodGeneration>("/api/payroll/periods", {
    method: "POST",
    body: JSON.stringify({ year }),
  })
}

export function getCurrentPayrollPeriod(signal?: AbortSignal) {
  return apiRequest<{
    today: string
    candidate: {
      configurationId: string
      frequency: PayrollFrequency
      startDate: string
      endDate: string
      cutoffLabel: string
    } | null
    period: PayrollPeriod | null
  }>("/api/payroll/periods/current", { signal })
}

export async function listPayrollRuns(input: {
  page: number
  approvals?: boolean
  search?: string
  status?: "" | PayrollRunStatus
  frequency?: "" | PayrollFrequency
  signal?: AbortSignal
}) {
  const params = new URLSearchParams({ page: String(input.page) })
  if (input.search) params.set("search", input.search)
  if (input.status) params.set("status", input.status)
  if (input.frequency) params.set("frequency", input.frequency)
  return apiRequest<PayrollPage<PayrollRun>>(
    `/api/payroll/${input.approvals ? "approvals" : "runs"}?${params}`,
    {
      signal: input.signal,
    },
  )
}

export function createPayrollRun(periodId: string) {
  return apiRequest<PayrollRun>("/api/payroll/runs", {
    method: "POST",
    body: JSON.stringify({ periodId }),
  })
}

export function createDecemberBenefitRelease(verifiedThrough: string) {
  return apiRequest<PayrollRun>("/api/payroll/runs/december-benefit-release", {
    method: "POST",
    body: JSON.stringify({ verifiedThrough }),
  })
}

export function getPayrollRun(runId: string, signal?: AbortSignal) {
  return apiRequest<PayrollRun>(
    `/api/payroll/runs/${encodeURIComponent(runId)}`,
    { signal },
  )
}

export type VerifiedPayrollSettlement = {
  id: string
  itemId: string
  amount: string
  paymentDate: string
  method: string
  reference: string
  evidence: string
  reversesId: string | null
  verifiedAt: string
  verifiedById: string
  missedReleaseDeadline?: string
}

function reconciliationPath(runId: string, resource: string) {
  return `/api/payroll/runs/${encodeURIComponent(runId)}/reconciliation/${resource}`
}

export function getPayrollAdjustment(runId: string, signal: AbortSignal) {
  return apiRequest<PayrollRun | null>(
    reconciliationPath(runId, "transition-adjustment"),
    { signal },
  )
}

export function preparePayrollAdjustment(runId: string) {
  return apiRequest<PayrollRun>(
    reconciliationPath(runId, "transition-adjustment"),
    { method: "POST" },
  )
}

export function listVerifiedPayrollSettlements(
  runId: string,
  signal: AbortSignal,
) {
  return apiRequest<{ rows: VerifiedPayrollSettlement[] }>(
    reconciliationPath(runId, "verified-settlements"),
    { signal },
  )
}

export function recordVerifiedPayrollSettlement(
  runId: string,
  body: Record<
    string,
    | string
    | boolean
    | null
    | { name: string; mimeType: string; content: string; uploadId: string }
  >,
) {
  return apiRequest<VerifiedPayrollSettlement>(
    reconciliationPath(runId, "verified-settlements"),
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  )
}

export function updatePayrollPaymentSchedule(
  runId: string,
  input: PayrollPaymentSchedule & { calculationId: string; reason: string },
) {
  return apiRequest<PayrollPaymentSchedule>(
    `/api/payroll/runs/${encodeURIComponent(runId)}/payment-schedule`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  )
}

export function calculatePayrollRun(runId: string) {
  return apiRequest<PayrollRun>(
    `/api/payroll/runs/${encodeURIComponent(runId)}/calculate`,
    { method: "POST" },
  )
}

export function listPayrollRunItems(
  runId: string,
  input: {
    page: number
    search?: string
    calculationId?: string
    signal?: AbortSignal
  },
) {
  const params = new URLSearchParams({ page: String(input.page) })
  if (input.search) params.set("search", input.search)
  if (input.calculationId) params.set("calculationId", input.calculationId)
  return apiRequest<
    PayrollPage<PayrollRunItem> & { calculationId: string | null }
  >(`/api/payroll/runs/${encodeURIComponent(runId)}/items?${params}`, {
    signal: input.signal,
  })
}

export function getPayrollRunItem(
  runId: string,
  itemId: string,
  signal?: AbortSignal,
) {
  return apiRequest<PayrollRunItem>(
    `/api/payroll/runs/${encodeURIComponent(runId)}/items/${encodeURIComponent(itemId)}`,
    { signal },
  )
}

export function transitionPayrollApproval(
  runId: string,
  calculationId: string,
  action: PayrollApprovalAction,
  reason: string,
) {
  return apiRequest<PayrollRun>(
    `/api/payroll/runs/${encodeURIComponent(runId)}/${action}`,
    {
      method: "POST",
      body: JSON.stringify({ calculationId, reason }),
    },
  )
}
