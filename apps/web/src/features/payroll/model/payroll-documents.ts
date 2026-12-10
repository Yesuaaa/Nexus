import { CheckCircle2, ClipboardList, WalletCards } from "lucide-react"
import type { PillTone } from "@/components/ui/pill"
import { formatDateTime, humanizeEnum } from "@/lib/format"
import { formatPayrollMoney } from "./money.ts"

export type Page<T> = {
  rows: T[]
  page: number
  pageSize: number
  total: number
}

export type Payslip = {
  id: string
  reference: string
  employeeName: string
  employeeNumber: string
  gross: string
  deductions: string
  net: string
  currency: string
  revision: number
  calculationId: string
  generatedAt: string
  generatedBy: string
  publishedAt: string | null
  publishedBy: string | null
  period: {
    cutoffLabel: string
    startDate: string
    endDate: string
    configuration: { frequency: string }
  }
  lines: { name: string; componentType: string; amount: string }[]
}

export type Request = {
  id: string
  type: string
  status: string
  createdAt: string
  updatedAt: string
  withdrawnAt: string | null
  withdrawnBy: string | null
  needsFinancialCorrection: boolean
  employee: { fullName: string; employeeId: string }
  payslip: { id: string; reference: string } | null
  messages: { id: string; isAdmin: boolean; body: string; createdAt: string }[]
  /**
   * Admin reads only: the viewer raised this concern or it concerns their
   * own employee record, so the API refuses their review.
   */
  viewerIsSubject?: boolean
  activity?: {
    id: string
    action: string
    actorRoleAtTime: string
    changedFields: string[]
    createdAt: string
    changes: {
      activity?: string
      type?: { before: string; after: string }
      description?: { before: string; after: string }
      payslipId?: { before: string | null; after: string | null }
      requestStatus?: { before: string; after: string }
    }
  }[]
}

export const requestFilterTriggerClass = "w-[240px]"

export const requestTypes = [
  { value: "MISSING_PAYSLIP", label: "Missing payslip" },
  { value: "PAYSLIP_CORRECTION", label: "Payslip correction" },
  { value: "PAYROLL_DISCREPANCY", label: "Payroll discrepancy" },
  { value: "MISSING_SALARY_PAYMENT", label: "Missing salary payment report" },
]

export const payrollHistoryViews = [
  { value: "payslips", label: "Payslips", icon: WalletCards },
  { value: "runs", label: "Approved Runs", icon: CheckCircle2 },
  { value: "requests", label: "Payroll Requests", icon: ClipboardList },
] as const

export type PayslipLifecycleStatus =
  | "NOT_GENERATED"
  | "PARTIALLY_GENERATED"
  | "GENERATED"
  | "PARTIALLY_PUBLISHED"
  | "PUBLISHED"

export function payslipStatusLabel(status: PayslipLifecycleStatus) {
  return status === "NOT_GENERATED"
    ? "Not generated"
    : status === "PARTIALLY_GENERATED"
      ? "Partially generated"
      : status === "GENERATED"
        ? "Generated"
        : status === "PARTIALLY_PUBLISHED"
          ? "Partially published"
          : "Published"
}

export function payslipStatusTone(status: PayslipLifecycleStatus) {
  return status === "PUBLISHED"
    ? "success"
    : status === "GENERATED"
      ? "info"
      : status === "NOT_GENERATED"
        ? "neutral"
        : "warning"
}

export const relatedPayslipTypes = new Set([
  "PAYSLIP_CORRECTION",
  "PAYROLL_DISCREPANCY",
  "MISSING_SALARY_PAYMENT",
])

// No promise of a My Payroll reply: that needs the Admin to still be linked
// to the concern's employee record.
export const ownConcernNotice =
  "This is your own concern. Another payroll administrator must review it."

/**
 * Whether the viewer may answer this open request here: staff in My Payroll,
 * or a payroll manager on someone else's concern. Like payroll approvals, the
 * API refuses a review of one's own concern.
 */
export function requestResponseAccess(
  request: Pick<Request, "status" | "viewerIsSubject"> | null | undefined,
  { staff, manage }: { staff: boolean; manage: boolean },
): "respond" | "own-concern" | "none" {
  if (request?.status !== "OPEN" && request?.status !== "IN_REVIEW")
    return "none"
  if (staff) return "respond"
  if (!manage) return "none"
  return request.viewerIsSubject ? "own-concern" : "respond"
}

export const requestStatuses = ["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"].map(
  (value) => ({ value, label: humanizeEnum(value) }),
)

export const timestamp = (value: string) => formatDateTime(value, "Asia/Manila")

export function money(slip: Payslip, amount: string) {
  if (slip.currency !== "PHP") return `${slip.currency} ${amount}`
  const negative = amount.startsWith("-")
  const formatted = formatPayrollMoney(negative ? amount.slice(1) : amount)
  if (formatted === "—") return `${slip.currency} ${amount}`
  return negative ? `−${formatted}` : formatted
}

const monthFormatter = new Intl.DateTimeFormat("en-PH", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

export function payrollPeriodLabel(label: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(label)
    ? monthFormatter.format(new Date(`${label}-01T00:00:00Z`))
    : label
}

const concernTones: Readonly<Partial<Record<string, PillTone>>> = {
  OPEN: "warning",
  IN_REVIEW: "info",
  RESOLVED: "success",
}

export function concernStatusTone(status: string): PillTone {
  return concernTones[status] ?? "neutral"
}
