"use client"

import { RequiredMark } from "@/components/ui/required-mark"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from "react"
import Link from "next/link"
import { Banknote, Eye, Plus, X } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { DateInput } from "@/components/ui/date-input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  dropdownItemClass,
  dropdownMenuClass,
} from "@/components/ui/dropdown-styles"
import { EmptyState } from "@/components/ui/empty-state"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { Form, validateFields } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { MoneyInput } from "@/components/ui/money-input"
import { Pill } from "@/components/ui/pill"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { MemberRowSkeleton } from "@/components/ui/panel-loading"
import { SearchField } from "@/components/ui/search-field"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelBody,
  SidePanelError,
  SidePanelButton,
  SidePanelFieldset,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
} from "@/components/ui/side-panel"
import {
  DataTableEmptyRow,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import { usePaginatedList } from "@/components/ui/use-paginated-list"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useDepartments } from "@/features/departments/hooks/use-departments"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { decimalMoneyValue } from "@/lib/money-input"
import { useAsyncResource } from "@/lib/use-async-resource"
import { downloadAuthenticatedFile } from "@/features/auth/api/auth-api"
import { sileo } from "@/lib/toast"
import {
  createPayrollCompensationVersion,
  getPayrollCompensation,
  getPayrollCompensationHistory,
  listPayrollCompensation,
  type CompensationComponentType,
  type AllowanceBasis,
  type AllowanceAllocation,
  type AllowanceProration,
  type CompensationVersion,
  type PayrollCompensationRow,
  type PayrollPayType,
  type RecurringDeductionRule,
  type CompensationConfigurationStatus,
} from "../api/payroll-api"
import {
  getCurrentPayrollPeriod,
  listPayrollRuns,
  listPayrollRunItems,
  type PayrollPage,
  type PayrollRun,
} from "../api/payroll-runs-api"
import { PayrollBenefitForm } from "../components/payroll-runs/payroll-benefit-form"
import { PayrollItemBreakdown } from "../components/payroll-runs/payroll-item-breakdown"
import { earliestEffectiveDate } from "../model/effective-dates"
import { formatPayrollMoney } from "../model/money"

const payTypes: { value: PayrollPayType | ""; label: string }[] = [
  { value: "", label: "All rate bases" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "DAILY", label: "Daily" },
  { value: "HOURLY", label: "Hourly" },
]

const configurationStatuses: {
  value: CompensationConfigurationStatus | ""
  label: string
}[] = [
  { value: "", label: "All configurations" },
  { value: "CONFIGURED", label: "Configured" },
  { value: "NOT_CONFIGURED", label: "Not configured" },
  { value: "FUTURE_REVISION", label: "Future revision" },
]

const compensationGrid =
  "grid grid-cols-[minmax(150px,1.8fr)_minmax(100px,1.2fr)_minmax(110px,1.15fr)_minmax(85px,1fr)_minmax(110px,1.2fr)_minmax(110px,1.15fr)_minmax(100px,1fr)_56px] items-center gap-4"

function todayInManila() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  )
  return `${values.year}-${values.month}-${values.day}`
}

function formatDate(value: string | null | undefined, long = false) {
  if (!value) return "—"
  const [year, month, day] = value.slice(0, 10).split("-").map(Number)
  return new Intl.DateTimeFormat(long ? "en-GB" : "en-PH", {
    dateStyle: long ? "long" : "medium",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function payTypeLabel(value: PayrollPayType | null | undefined) {
  if (value === "MONTHLY") return "Monthly"
  if (value === "DAILY") return "Daily"
  if (value === "HOURLY") return "Hourly"
  return "—"
}

function employmentLabel(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toUpperCase())
}

function effectiveRange(version: CompensationVersion) {
  return `${formatDate(version.effectiveFrom)} – ${version.effectiveTo ? formatDate(version.effectiveTo) : "Present"}`
}

function statusLabel(status: CompensationConfigurationStatus) {
  if (status === "CONFIGURED") return "Configured"
  if (status === "FUTURE_REVISION") return "Future revision"
  return "Not configured"
}

function statusTone(status: CompensationConfigurationStatus) {
  if (status === "CONFIGURED") return "success" as const
  if (status === "FUTURE_REVISION") return "warning" as const
  return "neutral" as const
}

function matchesCompensation(row: PayrollCompensationRow, query: string) {
  const normalized = query.toLowerCase()
  return [row.employee.fullName, row.employee.employeeId].some((value) =>
    value.toLowerCase().includes(normalized),
  )
}

export function PayrollCompensationPage() {
  const account = usePortalAccount()
  const canManage =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-compensation", "edit")
  const [search, setSearch] = useState("")
  const [departmentId, setDepartmentId] = useState("")
  const [payType, setPayType] = useState<PayrollPayType | "">("")
  const [status, setStatus] = useState<CompensationConfigurationStatus | "">("")
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    null,
  )
  const list = usePaginatedList({
    params: { search: search.trim(), departmentId, payType, status },
    load: ({ page, signal }) =>
      listPayrollCompensation({
        page,
        search: search.trim(),
        departmentId,
        payType,
        status,
        signal,
      }),
    rows: (result) => result.rows,
    matches: matchesCompensation,
    initial: { rows: [], total: 0, page: 1, pageSize: 10 },
    fallbackError: "Couldn't load employee compensation.",
  })
  const departments = useDepartments()
  const departmentOptions = [
    { value: "", label: "All departments" },
    ...departments.departments.map((department) => ({
      value: department.id,
      label: department.name,
    })),
  ]
  const hasFilters = Boolean(search.trim() || departmentId || payType || status)
  const currentPage = list.hasCurrentData && !list.error ? list.data : null
  const allEmployeesAreUnconfigured = Boolean(
    list.data &&
    list.data.total === list.data.rows.length &&
    list.data.rows.length > 0 &&
    list.data.rows.every((row) => row.configurationStatus === "NOT_CONFIGURED"),
  )

  function updateFilter(update: () => void) {
    update()
    list.setPage(1)
  }

  function clearFilters() {
    updateFilter(() => {
      setSearch("")
      setDepartmentId("")
      setPayType("")
      setStatus("")
    })
  }

  return (
    <main
      className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}
      aria-label="Employee Compensation"
    >
      <PageHeader
        title="Employee Compensation"
        description="Manage employee salary configurations, allowances, and recurring deductions."
        actions={!canManage ? <Pill tone="neutral">Read only</Pill> : undefined}
      />
      <section
        className="mt-[18px] min-w-0"
        aria-label="Compensation directory"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 max-[560px]:items-stretch">
          <div className={`${filterBarClass} min-w-0 max-[560px]:w-full`}>
            <SearchField
              label="Search employees"
              placeholder="Search employee name or ID…"
              value={search}
              maxLength={100}
              onChange={(event) =>
                updateFilter(() => setSearch(event.target.value))
              }
            />
            <FilterSelect
              fitOptions
              label="Filter by department"
              value={departmentId}
              options={departmentOptions}
              disabled={departments.loading || Boolean(departments.error)}
              onChange={(value) => updateFilter(() => setDepartmentId(value))}
              triggerClassName="min-w-[170px]"
            />
            <FilterSelect
              fitOptions
              label="Filter by pay type"
              value={payType}
              options={payTypes}
              onChange={(value) => updateFilter(() => setPayType(value))}
              triggerClassName="min-w-[140px]"
            />
            <FilterSelect
              fitOptions
              label="Filter by configuration status"
              value={status}
              options={configurationStatuses}
              onChange={(value) => updateFilter(() => setStatus(value))}
              triggerClassName="min-w-[180px]"
            />
            {hasFilters && <ClearFiltersButton onClear={clearFilters} />}
          </div>
        </div>
        {departments.error && (
          <Alert variant="text" className="mb-3" role="alert">
            Couldn't load the department filter. Compensation data is still
            available.
            <Button
              variant="ghost"
              size="sm"
              className="ml-2"
              type="button"
              onClick={departments.retry}
            >
              Retry
            </Button>
          </Alert>
        )}
        {list.error ? (
          <EmptyState
            icon={Banknote}
            title="Compensation couldn't be loaded"
            description={list.error}
            role="alert"
            action={
              <Button variant="outline" onClick={list.retry}>
                Try again
              </Button>
            }
          />
        ) : (
          <>
            {!list.loading && allEmployeesAreUnconfigured && !hasFilters && (
              <p
                role="status"
                className="mb-3 text-xs text-[color:var(--portal-muted-foreground,#65718a)]"
              >
                No compensation configurations yet. Select an employee to add
                the first version.
              </p>
            )}
            <ResponsiveDataTable
              label="Employee compensation"
              aria-busy={list.loading}
            >
              <ResponsiveDataTableHeader
                className="@max-[820px]:sr-only"
                rowClassName={compensationGrid}
              >
                {[
                  "Employee",
                  "Department",
                  "Employment type",
                  "Rate basis",
                  "Base rate",
                  "Effective date",
                  "Status",
                  "Actions",
                ].map((label) => (
                  <ResponsiveDataTableColumnHeader
                    key={label}
                    className={label === "Actions" ? "text-center" : undefined}
                  >
                    {label}
                  </ResponsiveDataTableColumnHeader>
                ))}
              </ResponsiveDataTableHeader>
              <ResponsiveDataTableBody>
                {list.loading ? (
                  <DataTableSkeletonRows
                    label="employee compensation"
                    rows={3}
                    rowClassName={`${compensationGrid} min-h-[48px] px-4 py-3 @max-[820px]:grid-cols-2`}
                    cellClassNames={[
                      "",
                      "@max-[820px]:hidden",
                      "@max-[820px]:hidden",
                      "",
                      "",
                      "",
                      "",
                      "",
                    ]}
                  />
                ) : list.rows.length === 0 ? (
                  <DataTableEmptyRow colSpan={8}>
                    {hasFilters
                      ? status === "CONFIGURED" && list.data?.total === 0
                        ? "No compensation configurations found."
                        : "No employees match your search or filters."
                      : "No employees found."}
                  </DataTableEmptyRow>
                ) : (
                  list.rows.map((row) => (
                    <ResponsiveDataTableRow
                      key={row.employee.id}
                      variant="directory"
                      className={`${compensationGrid} @max-[820px]:grid-cols-[minmax(0,1.2fr)_minmax(110px,.8fr)] @max-[820px]:gap-x-3 @max-[820px]:gap-y-1`}
                    >
                      <ResponsiveDataTableCell className="min-w-0 @max-[820px]:col-start-1 @max-[820px]:row-start-1">
                        <div className="truncate text-xs font-semibold">
                          {row.employee.fullName}
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                          {row.employee.employeeId}
                        </div>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="truncate text-xs @max-[820px]:hidden">
                        {row.employee.department?.name ?? "—"}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-xs @max-[820px]:hidden">
                        {employmentLabel(row.employee.employmentType)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-xs @max-[820px]:col-start-1 @max-[820px]:row-start-2">
                        <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#65718a)] @max-[820px]:inline">
                          Rate basis
                        </span>
                        {payTypeLabel(row.compensation?.payType)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-xs font-semibold tabular-nums @max-[820px]:col-start-2 @max-[820px]:row-start-1 @max-[820px]:text-right">
                        <span className="mr-1.5 hidden font-normal text-[color:var(--portal-muted-foreground,#65718a)] @max-[820px]:inline">
                          Rate
                        </span>
                        {formatPayrollMoney(row.compensation?.baseRate)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-xs @max-[820px]:col-start-2 @max-[820px]:row-start-2 @max-[820px]:text-right">
                        <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#65718a)] @max-[820px]:inline">
                          From
                        </span>
                        {formatDate(row.compensation?.effectiveFrom)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="@max-[820px]:col-start-1 @max-[820px]:row-start-3">
                        <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#65718a)] @max-[820px]:inline">
                          Status
                        </span>
                        <Pill tone={statusTone(row.configurationStatus)}>
                          {statusLabel(row.configurationStatus)}
                        </Pill>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="flex justify-center @max-[820px]:col-start-2 @max-[820px]:row-start-3 @max-[820px]:justify-end">
                        <Button
                          type="button"
                          variant="rowAction"
                          size={null}
                          aria-label={`${canManage && row.configurationStatus === "NOT_CONFIGURED" ? "Configure" : "View"} compensation for ${row.employee.fullName}`}
                          onClick={() => setSelectedEmployeeId(row.employee.id)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <HoverTooltip>
                            {canManage &&
                            row.configurationStatus === "NOT_CONFIGURED"
                              ? "Configure compensation"
                              : "View compensation"}
                          </HoverTooltip>
                        </Button>
                      </ResponsiveDataTableCell>
                    </ResponsiveDataTableRow>
                  ))
                )}
              </ResponsiveDataTableBody>
            </ResponsiveDataTable>
            {currentPage && currentPage.total > 0 && (
              <TablePaginationFooter
                {...pageRange(
                  currentPage.page,
                  currentPage.pageSize,
                  currentPage.total,
                )}
                page={currentPage.page}
                total={currentPage.total}
                totalPages={Math.ceil(currentPage.total / currentPage.pageSize)}
                disabled={list.loading}
                label="Compensation pages"
                itemLabel="employees"
                onPageChange={list.setPage}
              />
            )}
          </>
        )}
      </section>
      {selectedEmployeeId && (
        <CompensationPanel
          key={selectedEmployeeId}
          employeeId={selectedEmployeeId}
          canManage={canManage}
          onClose={() => setSelectedEmployeeId(null)}
          onSaved={() => {
            list.retry()
          }}
        />
      )}
    </main>
  )
}

type ComponentDraft = {
  key: number
  type: CompensationComponentType
  name: string
  amount: string
  allowanceBasis?: AllowanceBasis
  allowanceAllocation?: AllowanceAllocation
  allowanceProration?: AllowanceProration
  allowanceLineageId?: string
  deductionRule?: Partial<RecurringDeductionRule>
  deductionLineageId?: string
  carriedForward?: boolean
}

type RevisionEarning = {
  runId: string
  runLabel: string
  reference: string
}

type SavedRevisionEarning = {
  id: string
  reference: string
  details: { kind: string; earningName?: string; amount?: string }
}

type CompensationPreview = {
  status: "CALCULATED" | "REVIEW_REQUIRED" | "BLOCKED"
  grossAmount: string | null
  deductionsAmount: string | null
  netAmount: string | null
  blocks: { code: string; message: string }[]
  warnings: { code: string; message: string }[]
  components: {
    name: string
    amount: string | null
    status: string
    metadata: Record<string, unknown>
  }[]
}

type EarningHistoryRow = {
  id: string
  reference: string
  revision: number
  recordedAt: string
  kind: string
  earningName: string | null
  amount: string | null
  evidenceFile: { id: string; name: string } | null
  run: { id: string; reference: string; period: { cutoffLabel: string } }
}

const allowanceOptions = {
  allowanceBasis: [
    ["MONTHLY", "Monthly amount"],
    ["PER_CUTOFF", "Per cutoff"],
  ],
  allowanceAllocation: [
    ["BOTH_CUTOFFS", "Both cutoffs"],
    ["FIRST_CUTOFF_ONLY", "First cutoff only"],
    ["SECOND_CUTOFF_ONLY", "Second cutoff only"],
  ],
  allowanceProration: [
    ["PRORATABLE", "Proratable"],
    ["NON_PRORATABLE", "Non-proratable"],
  ],
} as const

const allowanceLabels = {
  allowanceBasis: "Amount basis",
  allowanceAllocation: "Cutoff allocation",
  allowanceProration: "Proration",
} as const

const deductionOptions = {
  basis: allowanceOptions.allowanceBasis,
  allocation: allowanceOptions.allowanceAllocation,
  proration: allowanceOptions.allowanceProration,
  authorizationStatus: [
    ["AUTHORIZED", "Active"],
    ["REVOKED", "Inactive"],
  ],
} as const

const deductionLabels = {
  basis: "Deduction amount basis",
  allocation: "Deduction cutoff allocation",
  proration: "Deduction proration",
  authorizationStatus: "Deduction authorization status",
} as const

const deductionText = {
  recipient: "Deduction recipient",
  legalBasis: "Deduction legal basis",
  authorizationReference: "Employee authorization reference",
} as const

const deductionPolicy = {
  allowPartial: "Partial collection",
  allowCarryForward: "Carry-forward permission",
} as const

function allowanceRuleSummary(
  component: CompensationVersion["components"][number],
) {
  const labels = (
    Object.keys(allowanceOptions) as (keyof typeof allowanceOptions)[]
  )
    .map(
      (field) =>
        allowanceOptions[field].find(
          ([value]) => value === component[field],
        )?.[1],
    )
    .filter(Boolean)
  if (labels.length === 0) return "Unclassified allowance"
  return labels.length < 3
    ? ["Incomplete allowance", ...labels].join(" · ")
    : labels.join(" · ")
}

function deductionRuleSummary(
  rule: Partial<RecurringDeductionRule> | undefined,
) {
  if (!rule) return "Unclassified deduction"
  const details = [
    ...Object.entries(deductionOptions).map(
      ([field, options]) =>
        options.find(
          ([value]) => value === rule[field as keyof typeof deductionOptions],
        )?.[1],
    ),
    rule.recipient,
    rule.legalBasis,
    rule.authorizationReference,
    typeof rule.allowPartial === "boolean" &&
      (rule.allowPartial
        ? "Partial collection permitted"
        : "Partial collection prohibited"),
    typeof rule.allowCarryForward === "boolean" &&
      (rule.allowCarryForward
        ? "Carry-forward permitted"
        : "Carry-forward prohibited"),
    rule.authorizedFrom &&
      (rule.authorizedThrough
        ? formatDate(rule.authorizedFrom) +
          " – " +
          formatDate(rule.authorizedThrough)
        : "Authorized from " + formatDate(rule.authorizedFrom)),
  ]
    .filter(Boolean)
    .join(" · ")
  const complete =
    rule.basis &&
    rule.allocation &&
    rule.proration &&
    rule.authorizationStatus &&
    rule.authorizedFrom &&
    rule.recipient &&
    rule.legalBasis &&
    rule.authorizationReference &&
    typeof rule.allowPartial === "boolean" &&
    typeof rule.allowCarryForward === "boolean" &&
    (!rule.authorizedThrough || rule.authorizedThrough >= rule.authorizedFrom)
  return complete
    ? details
    : ["Incomplete deduction rule", details].filter(Boolean).join(" · ")
}

function missingDeductionRequirements(rule: Partial<RecurringDeductionRule>) {
  const missing = [
    !rule.basis && "amount basis",
    !rule.allocation && "cutoff allocation",
    !rule.proration && "proration",
    !rule.authorizationStatus && "authorization status",
    !rule.authorizedFrom && "authorization start date",
    !rule.recipient?.trim() && "recipient",
    !rule.legalBasis?.trim() && "legal basis",
    !rule.authorizationReference?.trim() && "authorization reference",
    typeof rule.allowPartial !== "boolean" && "partial collection policy",
    typeof rule.allowCarryForward !== "boolean" && "carry-forward policy",
  ].filter(Boolean)
  if (
    rule.authorizedFrom &&
    rule.authorizedThrough &&
    rule.authorizedThrough < rule.authorizedFrom
  )
    missing.push("authorization end date on or after its start")
  return missing
}

function focusAllowanceInput(input: HTMLInputElement | null) {
  input?.focus()
}

export function CompensationPanel({
  employeeId,
  focusAllowanceLineage,
  canManage,
  onClose,
  onSaved,
}: {
  employeeId: string
  focusAllowanceLineage?: string
  canManage: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const account = usePortalAccount()
  const schedule = useAsyncResource(getCurrentPayrollPeriod, [])
  const panel = useAsyncResource(
    async (signal) => {
      const [details, history] = await Promise.all([
        getPayrollCompensation(employeeId, signal),
        getPayrollCompensationHistory(employeeId, signal),
      ])
      return { details, history: history.rows }
    },
    [employeeId],
    { fallbackError: "Couldn't load compensation details." },
  )
  const [editing, setEditing] = useState(false)
  const [earningMode, setEarningMode] = useState(false)
  const [earningType, setEarningType] = useState<
    | "THIRTEENTH_MONTH"
    | "FIXED_BONUS"
    | "OTHER_EARNINGS"
    | "OVERTIME"
    | "HOLIDAY"
    | "REST_DAY"
    | "NIGHT"
  >("THIRTEENTH_MONTH")
  const premiumReview = ["OVERTIME", "HOLIDAY", "REST_DAY", "NIGHT"].includes(
    earningType,
  )
  const [earningSaved, setEarningSaved] = useState(false)
  const [earningSaving, setEarningSaving] = useState(false)
  const reviewAfterEarning = useRef(false)
  const revisionForm = useRef<HTMLFormElement>(null)
  const [earningRun, setEarningRun] = useState<PayrollRun | null>(null)
  const [previewRunId, setPreviewRunId] = useState("")
  const [revisionEarnings, setRevisionEarnings] = useState<RevisionEarning[]>(
    [],
  )
  const earningRuns = useAsyncResource(
    async (signal) => {
      const first = await listPayrollRuns({ page: 1, signal })
      const rows = [...first.rows]
      const pages = Math.ceil(first.total / first.pageSize)
      for (let page = 2; page <= pages; page++) {
        const next = await listPayrollRuns({ page, signal })
        rows.push(...next.rows)
      }
      return { ...first, rows }
    },
    [],
    {
      enabled: earningMode || editing,
      fallbackError: "Couldn't load payroll runs.",
    },
  )
  const eligibleEarningRuns = (earningRuns.data?.rows ?? []).filter(
    (run) =>
      (premiumReview ||
        ["DRAFT", "CALCULATED", "REJECTED"].includes(run.status)) &&
      !run.transitionTargetRunId &&
      !run.period.isBenefitRelease,
  )
  const noEligibleEarningRuns =
    Boolean(earningRuns.data) &&
    !earningRuns.loading &&
    !earningRuns.error &&
    eligibleEarningRuns.length === 0
  const [discard, setDiscard] = useState(false)
  const [closeAfterDiscard, setCloseAfterDiscard] = useState(false)
  const originalDraft = useRef("")
  const [tab, setTab] = useState("overview")
  const [earningHistoryPage, setEarningHistoryPage] = useState(1)
  const [payType, setPayType] = useState<PayrollPayType | "">("")
  const [baseRate, setBaseRate] = useState("")
  const [effectiveFrom, setEffectiveFrom] = useState(todayInManila())
  const [minEffectiveDate, setMinEffectiveDate] = useState(todayInManila())
  const [changeReason, setChangeReason] = useState("")
  const [components, setComponents] = useState<ComponentDraft[]>([])
  const [advancedComponents, setAdvancedComponents] = useState<Set<number>>(
    () => new Set(),
  )
  const nextComponentKey = useRef(0)
  const [formError, setFormError] = useState("")
  const [pending, setPending] = useState(false)
  const saving = useRef(false)
  const [revision, setRevision] = useState<
    Parameters<typeof createPayrollCompensationVersion>[1] | null
  >(null)
  useEffect(() => {
    if (
      reviewAfterEarning.current &&
      editing &&
      !earningMode &&
      !earningSaving &&
      revisionForm.current
    ) {
      reviewAfterEarning.current = false
      revisionForm.current.requestSubmit()
    }
  }, [editing, earningMode, earningSaving, panel.loading])
  const employee = panel.data?.details.employee
  const earningHistory = useAsyncResource(
    (signal) =>
      apiRequest<PayrollPage<EarningHistoryRow>>(
        `/api/payroll/compensation/${encodeURIComponent(employeeId)}/additional-earnings?page=${earningHistoryPage}`,
        { signal },
      ),
    [employeeId, earningHistoryPage],
    {
      enabled:
        tab === "revisions" &&
        !editing &&
        canUseAdminPage(account, "payroll-runs", "read"),
      fallbackError: "Couldn't load additional earnings.",
    },
  )
  const calculationPreview = useAsyncResource(
    (signal) =>
      apiRequest<{ preview: CompensationPreview }>(
        `/api/payroll/compensation/${encodeURIComponent(employeeId)}/preview`,
        {
          method: "POST",
          body: JSON.stringify({ runId: previewRunId, proposed: revision }),
          signal,
        },
      ),
    [employeeId, previewRunId, JSON.stringify(revision)],
    {
      enabled: Boolean(
        revision &&
        previewRunId &&
        canManage &&
        canUseAdminPage(account, "payroll-runs", "read"),
      ),
      fallbackError: "Couldn't calculate the revision preview.",
    },
  )
  const selectedPreviewRun =
    earningRun?.id === previewRunId
      ? earningRun
      : earningRuns.data?.rows.find((run) => run.id === previewRunId)
  const revisionAfterPeriod =
    calculationPreview.error ===
    "This revision takes effect after the selected payroll period. Choose a later run."
  const earningReview = useAsyncResource(
    async (signal) =>
      Promise.all(
        revisionEarnings.map(async (entry) => {
          const inputs = await apiRequest<{ rows: SavedRevisionEarning[] }>(
            `/api/payroll/runs/${encodeURIComponent(entry.runId)}/benefits/${encodeURIComponent(employeeId)}`,
            { signal },
          )
          // The endpoint returns the latest revision first for each reference.
          const input = inputs.rows.find(
            (row) => row.reference === entry.reference,
          )
          let page = 1
          let item = null
          if (employee) {
            for (;;) {
              const result = await listPayrollRunItems(entry.runId, {
                page,
                search: employee.employeeId,
                signal,
              })
              item =
                result.rows.find((row) => row.employeeId === employeeId) ?? null
              if (item || page * result.pageSize >= result.total) break
              page++
            }
          }
          const line =
            input && item?.status === "CALCULATED" && item.grossAmount !== null
              ? item.components.find(
                  (component) =>
                    component.status === "CALCULATED" &&
                    component.metadata?.benefitInputId === input.id,
                )
              : undefined
          return { ...entry, input, line }
        }),
      ),
    [
      employeeId,
      employee?.employeeId,
      JSON.stringify(revisionEarnings),
      Boolean(revision),
    ],
    {
      enabled: Boolean(revision && revisionEarnings.length),
      fallbackError: "Couldn't load the saved earning or payroll calculation.",
    },
  )
  const premiumItem = useAsyncResource(
    async (signal) => {
      if (!earningRun || !employee) return null
      let page = 1
      for (;;) {
        const result = await listPayrollRunItems(earningRun.id, {
          page,
          search: employee.employeeId,
          signal,
        })
        const match = result.rows.find((row) => row.employeeId === employeeId)
        if (match) return match
        if (page * result.pageSize >= result.total) return null
        page++
      }
    },
    [earningRun?.id, employee?.employeeId, employeeId],
    {
      enabled: earningMode && premiumReview && Boolean(earningRun && employee),
      fallbackError: "Couldn't load this employee's calculation.",
    },
  )
  const current = panel.data?.details.current
  const future = panel.data?.details.future
  const history = panel.data?.history ?? []
  const frequency = schedule.data?.candidate?.frequency
  const scheduleLabel = schedule.loading
    ? "Loading…"
    : schedule.error
      ? "Unavailable"
      : frequency === "SEMI_MONTHLY"
        ? "Semi-monthly (twice a month)"
        : frequency === "MONTHLY"
          ? "Monthly (once a month)"
          : "No active schedule"
  const hasCompensation = Boolean(history.length || current || future)
  const revisionAction =
    canManage && employee && employee.status !== "INACTIVE" ? (
      <Button
        type="button"
        variant={hasCompensation ? "brand" : "outline"}
        size="sm"
        onClick={beginEdit}
      >
        {hasCompensation ? "Create revision" : "Configure compensation"}
      </Button>
    ) : undefined

  const [focusedAllowanceKey, setFocusedAllowanceKey] = useState<number>()
  const openAllowanceEditor = useEffectEvent(() => {
    const source = history[0] ?? current ?? future
    if (
      source?.components.some(
        (component) =>
          component.type === "ALLOWANCE" &&
          component.allowanceLineageId === focusAllowanceLineage,
      )
    )
      beginEdit()
  })
  const canOpenAllowanceEditor = Boolean(
    focusAllowanceLineage && revisionAction && panel.data,
  )
  useEffect(() => {
    if (canOpenAllowanceEditor) openAllowanceEditor()
  }, [canOpenAllowanceEditor])

  function beginEdit() {
    setRevisionEarnings([])
    // The new version follows the latest one, so a scheduled raise must carry
    // over instead of the pay it replaces.
    const source = history[0] ?? current ?? future
    const today = todayInManila()
    const earliest = earliestEffectiveDate({
      latestStart: source?.effectiveFrom,
      today,
      firstFrom: employee?.startDate,
    })
    const nextDate = earliest > today ? earliest : today
    setPayType(source?.payType ?? "")
    setBaseRate(source?.baseRate ?? "")
    setEffectiveFrom(earliest > today ? earliest : today)
    setMinEffectiveDate(earliest)
    setChangeReason("")
    const draftComponents =
      source?.components.map(
        ({
          type,
          name,
          amount,
          allowanceBasis,
          allowanceAllocation,
          allowanceProration,
          allowanceLineageId,
          deductionRule,
          deductionLineageId,
        }) => ({
          key: nextComponentKey.current++,
          type,
          name,
          amount,
          allowanceBasis: allowanceBasis ?? undefined,
          allowanceAllocation: allowanceAllocation ?? undefined,
          allowanceProration: allowanceProration ?? undefined,
          allowanceLineageId: allowanceLineageId ?? undefined,
          deductionRule,
          deductionLineageId: deductionLineageId ?? undefined,
          carriedForward: true,
        }),
      ) ?? []
    setComponents(draftComponents)
    const allowance = focusAllowanceLineage
      ? draftComponents.find(
          ({ allowanceLineageId }) =>
            allowanceLineageId === focusAllowanceLineage,
        )
      : undefined
    setFocusedAllowanceKey(allowance?.key)
    setAdvancedComponents(new Set(allowance ? [allowance.key] : []))
    originalDraft.current = JSON.stringify([
      source?.payType ?? "",
      source?.baseRate ?? "",
      nextDate,
      "",
      draftComponents,
    ])
    setFormError("")
    setEditing(true)
  }

  function cancelEdit(closePanel = false) {
    const draft = JSON.stringify([
      payType,
      baseRate,
      effectiveFrom,
      changeReason,
      components,
    ])
    if (draft === originalDraft.current) {
      if (closePanel) onClose()
      else setEditing(false)
    } else {
      setCloseAfterDiscard(closePanel)
      setDiscard(true)
    }
  }

  function addComponent(type: CompensationComponentType) {
    const key = nextComponentKey.current++
    setComponents((rows) => [
      ...rows,
      {
        key,
        type,
        name: "",
        amount: "",
        ...(type === "RECURRING_DEDUCTION"
          ? {
              deductionRule: {
                authorizedThrough: null,
                ...(frequency === "MONTHLY"
                  ? { basis: "MONTHLY", allocation: "BOTH_CUTOFFS" }
                  : frequency === "SEMI_MONTHLY"
                    ? { basis: "PER_CUTOFF", allocation: "BOTH_CUTOFFS" }
                    : {}),
              },
            }
          : {}),
      },
    ])
  }

  function toggleAdvanced(key: number) {
    setAdvancedComponents((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function updateComponent(index: number, update: Partial<ComponentDraft>) {
    setComponents((rows) =>
      rows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...update } : row,
      ),
    )
  }

  function updateDeduction(
    index: number,
    update: Partial<RecurringDeductionRule>,
  ) {
    setComponents((rows) =>
      rows.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              carriedForward: false,
              deductionRule: { ...row.deductionRule, ...update },
            }
          : row,
      ),
    )
  }

  async function saveVersion() {
    if (!employee || !revision || saving.current) return
    saving.current = true
    setPending(true)
    setFormError("")
    try {
      await createPayrollCompensationVersion(employeeId, revision)
      sileo.success({ title: "Compensation revision created" })
      setRevision(null)
      setEditing(false)
      setTab("revisions")
      panel.retry()
      onSaved()
    } catch (error) {
      setFormError(
        errorMessage(error, "Couldn't create the compensation revision."),
      )
      setRevision(null)
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!payType) {
      setFormError("Choose a rate basis before continuing.")
      document.getElementById("payroll-pay-type")?.focus()
      return
    }
    const reason = event.currentTarget.querySelector<HTMLTextAreaElement>(
      "#payroll-change-reason",
    )
    if (reason) {
      reason.setCustomValidity(
        changeReason.trim().length < 3 || changeReason.includes("\u0000")
          ? "Enter a reason between 3 and 500 characters."
          : "",
      )
      if (!validateFields([reason])) return
    }
    if (components.length > 30) {
      setFormError("Enter up to 30 fixed compensation components.")
      return
    }
    const incompleteAllowance = components.find(
      (component) =>
        component.type === "ALLOWANCE" &&
        (!component.allowanceBasis ||
          !component.allowanceAllocation ||
          !component.allowanceProration),
    )
    if (incompleteAllowance) {
      setAdvancedComponents((current) =>
        new Set(current).add(incompleteAllowance.key),
      )
      setFormError(
        `${incompleteAllowance.name || "Allowance"}: Choose ${[
          !incompleteAllowance.allowanceBasis && "amount basis",
          !incompleteAllowance.allowanceAllocation && "cutoff allocation",
          !incompleteAllowance.allowanceProration && "proration",
        ]
          .filter(Boolean)
          .join(", ")}.`,
      )
      return
    }
    const incompleteDeduction = components.find(
      ({ deductionRule: rule }) =>
        rule && missingDeductionRequirements(rule).length > 0,
    )
    if (incompleteDeduction) {
      setAdvancedComponents((current) =>
        new Set(current).add(incompleteDeduction.key),
      )
      setFormError(
        `${incompleteDeduction.name || "Deduction"}: Complete ${missingDeductionRequirements(incompleteDeduction.deductionRule!).join(", ")}.`,
      )
      return
    }
    setFormError("")
    setPreviewRunId(earningRun?.id ?? "")
    setRevision({
      payType,
      baseRate: decimalMoneyValue(baseRate),
      currency: "PHP",
      effectiveFrom,
      changeReason: changeReason.trim(),
      components: components.map(
        ({
          type,
          name,
          amount,
          allowanceBasis,
          allowanceAllocation,
          allowanceProration,
          allowanceLineageId,
          deductionRule,
          deductionLineageId,
        }) => ({
          type,
          name: name.trim(),
          amount: decimalMoneyValue(amount),
          ...(type === "ALLOWANCE"
            ? {
                allowanceBasis,
                allowanceAllocation,
                allowanceProration,
                allowanceLineageId,
              }
            : deductionRule
              ? { deductionRule, deductionLineageId }
              : {}),
        }),
      ),
    })
  }

  return (
    <>
      <SidePanel
        readable
        layout="responsive"
        open
        onOpenChange={(open) => {
          if (!open && !pending && !earningSaving) {
            if (earningMode) setEarningMode(false)
            else if (editing) cancelEdit(true)
            else onClose()
          }
        }}
        dismissible={!editing}
        busy={pending || earningSaving}
        className={
          revision
            ? "w-full opacity-0 sm:max-w-[640px]"
            : "w-full sm:max-w-[640px]"
        }
        overlayClassName={revision ? "bg-transparent" : undefined}
      >
        <SidePanelHeader
          title={
            earningMode
              ? premiumReview
                ? "Review overtime and pay differentials"
                : "Add additional earning"
              : editing
                ? "New compensation revision"
                : (employee?.fullName ?? "Employee compensation")
          }
          description={
            employee
              ? `Employee ${employee.employeeId}`
              : "Compensation details and revisions"
          }
          closeDisabled={pending || earningSaving}
        />
        {panel.loading ? (
          <SidePanelBody>
            <div aria-busy="true">
              <span className="sr-only" role="status">
                Loading compensation…
              </span>
              <MemberRowSkeleton className="py-3" />
              <MemberRowSkeleton className="py-3" />
            </div>
          </SidePanelBody>
        ) : panel.error ? (
          <SidePanelBody>
            <Alert variant="text" role="alert">
              {panel.error}
              <Button
                variant="ghost"
                size="sm"
                className="ml-2"
                type="button"
                onClick={panel.retry}
              >
                Try again
              </Button>
            </Alert>
          </SidePanelBody>
        ) : earningMode && employee ? (
          <>
            <SidePanelBody>
              <p className="m-0 text-xs text-muted-foreground">
                {premiumReview
                  ? "Review premiums calculated from approved attendance records. To add overtime, submit and approve an overtime request in Attendance, then recalculate the payroll run."
                  : "This earning is saved to the selected payroll run. Recalculate the run to review its result."}
              </p>
              {earningRuns.error && (
                <SidePanelError
                  message={earningRuns.error}
                  onRetry={earningRuns.retry}
                />
              )}
              {!earningSaved && (
                <div className="grid gap-1.5">
                  <span className="text-xs font-medium">
                    Payroll run <RequiredMark />
                  </span>
                  <FilterSelect
                    label="Applicable payroll run"
                    value={earningRun?.id ?? ""}
                    onChange={(id) => {
                      const run = earningRuns.data?.rows.find(
                        (item) => item.id === id,
                      )
                      if (run) {
                        setEarningRun(run)
                        setEarningSaved(false)
                      }
                    }}
                    disabled={
                      earningSaving ||
                      earningRuns.loading ||
                      noEligibleEarningRuns
                    }
                    fullWidth
                    fitOptions
                    options={[
                      {
                        value: "",
                        label: earningRuns.loading
                          ? "Loading payroll runs…"
                          : "Select a payroll run",
                      },
                      ...eligibleEarningRuns.map((run) => ({
                        value: run.id,
                        label: `${run.reference ?? run.id} · ${run.period.cutoffLabel}${run.period.startDate && run.period.endDate ? ` (${formatDate(run.period.startDate, true)} – ${formatDate(run.period.endDate, true)})` : ""}`,
                      })),
                    ]}
                  />
                  {noEligibleEarningRuns && (
                    <p className="text-xs text-muted-foreground" role="status">
                      {premiumReview
                        ? "No regular payroll runs are available to review overtime and pay differentials."
                        : "No eligible payroll runs. Additional earnings require a regular run in Draft, Calculated, or Rejected status. Approved runs are locked."}
                    </p>
                  )}
                </div>
              )}
              {!earningSaved && (
                <div className="grid gap-1.5">
                  <span className="text-xs font-medium">
                    Earning classification <RequiredMark />
                  </span>
                  <FilterSelect
                    label="Earning classification"
                    fullWidth
                    disabled={earningSaving}
                    value={earningType}
                    onChange={(value) => {
                      setEarningType(value)
                      setEarningSaved(false)
                      if (
                        earningRun &&
                        !["OVERTIME", "HOLIDAY", "REST_DAY", "NIGHT"].includes(
                          value,
                        ) &&
                        !["DRAFT", "CALCULATED", "REJECTED"].includes(
                          earningRun.status,
                        )
                      )
                        setEarningRun(null)
                    }}
                    options={[
                      { value: "THIRTEENTH_MONTH", label: "13th month pay" },
                      { value: "FIXED_BONUS", label: "Fixed one-time bonus" },
                      { value: "OTHER_EARNINGS", label: "Other earnings" },
                      { value: "OVERTIME", label: "Ordinary overtime" },
                      { value: "HOLIDAY", label: "Holiday premium" },
                      { value: "REST_DAY", label: "Rest-day premium" },
                      { value: "NIGHT", label: "Night differential" },
                    ]}
                  />
                </div>
              )}
              {earningRun && premiumReview && (
                <>
                  <p className="m-0 text-xs text-muted-foreground">
                    This view shows what the selected run saved for this
                    employee and premium category. If the source records
                    changed, recalculate an eligible run to see updated results.
                  </p>
                  {premiumItem.loading ? (
                    <p role="status">Loading calculation…</p>
                  ) : premiumItem.error ? (
                    <SidePanelError
                      message={premiumItem.error}
                      onRetry={premiumItem.retry}
                    />
                  ) : premiumItem.data ? (
                    <PayrollItemBreakdown
                      item={premiumItem.data}
                      runId={earningRun.id}
                      premiumCategory={
                        earningType as
                          "OVERTIME" | "HOLIDAY" | "REST_DAY" | "NIGHT"
                      }
                      runStatus={earningRun.status}
                    />
                  ) : (
                    <EmptyState
                      size="sm"
                      title="No saved employee calculation"
                      description="Calculate or recalculate this payroll run to review its evidence."
                    />
                  )}
                  <div className="flex flex-wrap gap-2">
                    {canUseAdminPage(account, "workforce-requests", "read") && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/attendance/requests/overtime">
                          Attendance requests
                        </Link>
                      </Button>
                    )}
                    {canUseAdminPage(account, "payroll-settings", "read") && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/module/payroll/settings">
                          Payroll settings
                        </Link>
                      </Button>
                    )}
                    {canUseAdminPage(account, "payroll-runs", "read") && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/module/payroll/runs">Payroll runs</Link>
                      </Button>
                    )}
                  </div>
                </>
              )}
              {earningRun &&
                !premiumReview &&
                (earningType === "THIRTEENTH_MONTH" ||
                  earningType === "FIXED_BONUS" ||
                  earningType === "OTHER_EARNINGS") && (
                  <>
                    <PayrollBenefitForm
                      key={`${earningRun.id}-${earningType}`}
                      runId={earningRun.id}
                      employeeId={employeeId}
                      year={earningRun.period.startDate.slice(0, 4)}
                      initiallyOpen
                      kindOverride={earningType}
                      formId="compensation-one-time-earning"
                      onSaved={(recorded) => {
                        setRevisionEarnings((entries) => [
                          ...entries.filter(
                            (entry) =>
                              entry.runId !== earningRun.id ||
                              entry.reference !== recorded.reference,
                          ),
                          {
                            runId: earningRun.id,
                            runLabel: `${earningRun.reference ?? earningRun.id} · ${earningRun.period.cutoffLabel}`,
                            reference: recorded.reference,
                          },
                        ])
                        setEarningSaved(true)
                        if (editing) {
                          reviewAfterEarning.current = true
                          setEarningMode(false)
                          sileo.success({
                            title: "Earning saved",
                            description:
                              "Complete any required revision fields to continue to review.",
                          })
                        }
                      }}
                      onSavingChange={setEarningSaving}
                    />
                  </>
                )}
            </SidePanelBody>
            {earningRun && (
              <SidePanelFooter>
                <SidePanelButton
                  type="button"
                  variant={earningSaved ? "primary" : "secondary"}
                  disabled={earningSaving}
                  onClick={() => setEarningMode(false)}
                >
                  {earningSaved
                    ? editing
                      ? "Back to revision"
                      : "Back to compensation"
                    : premiumReview
                      ? "Close"
                      : "Cancel"}
                </SidePanelButton>
                {!premiumReview && !earningSaved && (
                  <SidePanelButton
                    type="submit"
                    form="compensation-one-time-earning"
                    disabled={earningSaving}
                  >
                    {earningSaving ? "Saving…" : "Save earning"}
                  </SidePanelButton>
                )}
              </SidePanelFooter>
            )}
          </>
        ) : editing && employee ? (
          <Form
            ref={revisionForm}
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={submit}
          >
            <SidePanelBody>
              <p className="m-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
                This adds a new effective-dated version. Existing compensation
                history remains available.
              </p>
              <SidePanelFieldset
                title="Compensation"
                description={`For ${employee.fullName} · ${employee.employeeId}`}
              >
                <label
                  className="grid gap-1.5 text-xs font-medium"
                  htmlFor="payroll-pay-type"
                >
                  <span>
                    Rate basis <RequiredMark />
                  </span>
                  <Select
                    value={payType}
                    onValueChange={(value) =>
                      setPayType(value as PayrollPayType)
                    }
                  >
                    <SelectTrigger
                      id="payroll-pay-type"
                      aria-label="Rate basis"
                      aria-required="true"
                      className="h-10"
                    >
                      <SelectValue placeholder="Choose a rate basis" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MONTHLY">Monthly</SelectItem>
                      <SelectItem value="DAILY">Daily</SelectItem>
                      <SelectItem value="HOURLY">Hourly</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label
                  className="grid gap-1.5 text-xs font-medium"
                  htmlFor="payroll-base-rate"
                >
                  <span>
                    Base rate (PHP
                    {payType === "MONTHLY" && " per month"}
                    {payType === "DAILY" && " per day"}
                    {payType === "HOURLY" && " per hour"}) <RequiredMark />
                  </span>
                  <MoneyInput
                    id="payroll-base-rate"
                    value={baseRate}
                    onValueChange={setBaseRate}
                    requirePositive
                    errorLabel="Base rate"
                  />
                </label>
                <p className="m-0 self-center text-xs text-muted-foreground sm:col-span-2">
                  Current pay schedule: {scheduleLabel}
                </p>
                <label
                  className="grid gap-1.5 text-xs font-medium"
                  htmlFor="payroll-effective-from"
                >
                  <span>
                    Effective from <RequiredMark />
                  </span>
                  <span className="relative block min-w-0">
                    <DateInput
                      id="payroll-effective-from"
                      min={minEffectiveDate}
                      value={effectiveFrom}
                      onChange={(event) => setEffectiveFrom(event.target.value)}
                      className="text-transparent"
                      required
                    />
                    {effectiveFrom && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-normal text-foreground"
                      >
                        {formatDate(effectiveFrom, true)}
                      </span>
                    )}
                  </span>
                  {payType === "MONTHLY" && !effectiveFrom.endsWith("-01") && (
                    <span className="font-normal text-[color:var(--portal-muted-foreground,#65718a)]">
                      Monthly pay can&apos;t be split. Start on the 1st so that
                      month can be paid.
                    </span>
                  )}
                </label>
                <label
                  className="grid gap-1.5 text-xs font-medium sm:col-span-2"
                  htmlFor="payroll-change-reason"
                >
                  <span>
                    Reason for change <RequiredMark />
                  </span>
                  <FormTextarea
                    id="payroll-change-reason"
                    value={changeReason}
                    onChange={(event) => setChangeReason(event.target.value)}
                    required
                    minLength={3}
                    maxLength={500}
                    rows={3}
                  />
                </label>
              </SidePanelFieldset>
              <SidePanelSection
                title="Compensation items"
                action={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" size="sm">
                        <Plus size={14} aria-hidden="true" />
                        Add item
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      sideOffset={6}
                      className={dropdownMenuClass}
                    >
                      <DropdownMenuItem
                        className={dropdownItemClass}
                        onSelect={() => addComponent("ALLOWANCE")}
                      >
                        Allowance
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={dropdownItemClass}
                        onSelect={() => addComponent("RECURRING_DEDUCTION")}
                      >
                        Deduction
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={dropdownItemClass}
                        onSelect={() => {
                          setEarningRun(null)
                          setEarningSaved(false)
                          setEarningMode(true)
                        }}
                      >
                        Additional earning
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
              >
                {(["ALLOWANCE", "RECURRING_DEDUCTION"] as const).map((type) => (
                  <SidePanelFieldset
                    key={type}
                    title={
                      type === "ALLOWANCE"
                        ? "Recurring allowances"
                        : "Recurring deductions"
                    }
                    description={
                      type === "ALLOWANCE"
                        ? "Set how each fixed allowance is allocated and prorated."
                        : "Configure collection and authorization for each fixed deduction."
                    }
                  >
                    {!components.some(
                      (component) => component.type === type,
                    ) && (
                      <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
                        {type === "ALLOWANCE"
                          ? "No recurring allowances configured."
                          : "No recurring deductions configured."}
                      </p>
                    )}
                    {components.map(
                      (component, index) =>
                        component.type === type && (
                          <div
                            key={component.key}
                            className="grid items-start gap-2 rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(100px,.8fr)_36px]"
                          >
                            <label
                              className="grid gap-1 text-[11px] font-medium"
                              htmlFor={`component-name-${component.key}`}
                            >
                              {component.type === "ALLOWANCE"
                                ? "Allowance name"
                                : "Deduction name"}
                              <FormInput
                                id={`component-name-${component.key}`}
                                ref={
                                  component.key === focusedAllowanceKey
                                    ? focusAllowanceInput
                                    : undefined
                                }
                                value={component.name}
                                onChange={(event) =>
                                  updateComponent(index, {
                                    name: event.target.value,
                                  })
                                }
                                required
                                pattern=".*\S.*"
                                maxLength={80}
                              />
                            </label>
                            <label
                              className="grid gap-1 text-[11px] font-medium"
                              htmlFor={`component-amount-${component.key}`}
                            >
                              {(component.allowanceBasis ??
                                component.deductionRule?.basis) === "MONTHLY"
                                ? "Amount (PHP per month)"
                                : (component.allowanceBasis ??
                                      component.deductionRule?.basis) ===
                                    "PER_CUTOFF"
                                  ? "Amount (PHP per cutoff)"
                                  : "Amount (PHP)"}
                              <MoneyInput
                                id={`component-amount-${component.key}`}
                                value={component.amount}
                                onValueChange={(amount) =>
                                  updateComponent(index, { amount })
                                }
                              />
                            </label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="size-9 justify-self-end p-0 sm:mt-5"
                              aria-label={`Remove ${component.name || "component"}`}
                              onClick={() =>
                                setComponents((rows) =>
                                  rows.filter(
                                    (_, rowIndex) => rowIndex !== index,
                                  ),
                                )
                              }
                            >
                              <X size={16} aria-hidden="true" />
                            </Button>
                            {component.type === "ALLOWANCE" && (
                              <div className="grid gap-2 sm:col-span-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="m-0 text-xs text-muted-foreground">
                                    {component.carriedForward &&
                                      "Carried forward from the previous revision · "}
                                    {allowanceRuleSummary(component)}
                                    {!component.carriedForward &&
                                      !component.allowanceBasis &&
                                      " · Select the applicable rules in Advanced configuration"}
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    aria-expanded={advancedComponents.has(
                                      component.key,
                                    )}
                                    onClick={() =>
                                      toggleAdvanced(component.key)
                                    }
                                  >
                                    Advanced configuration
                                  </Button>
                                </div>
                                <div
                                  style={{
                                    display: advancedComponents.has(
                                      component.key,
                                    )
                                      ? undefined
                                      : "none",
                                  }}
                                  className="grid gap-2 sm:grid-cols-3"
                                >
                                  {(
                                    Object.keys(
                                      allowanceOptions,
                                    ) as (keyof typeof allowanceOptions)[]
                                  ).map((field) => (
                                    <label
                                      key={field}
                                      className="grid min-w-0 gap-1 text-[11px] font-medium"
                                      htmlFor={`${field}-${component.key}`}
                                    >
                                      {allowanceLabels[field]}
                                      <Select
                                        value={component[field] ?? ""}
                                        onValueChange={(value) =>
                                          updateComponent(index, {
                                            [field]: value,
                                            carriedForward: false,
                                          })
                                        }
                                      >
                                        <SelectTrigger
                                          id={`${field}-${component.key}`}
                                          aria-label={allowanceLabels[field]}
                                        >
                                          <SelectValue placeholder="Unclassified" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {allowanceOptions[field].map(
                                            ([value, label]) => (
                                              <SelectItem
                                                key={value}
                                                value={value}
                                              >
                                                {label}
                                              </SelectItem>
                                            ),
                                          )}
                                        </SelectContent>
                                      </Select>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                            {component.type === "RECURRING_DEDUCTION" && (
                              <div className="grid gap-2 sm:col-span-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <Pill
                                    tone={
                                      component.deductionRule
                                        ? deductionRuleSummary(
                                            component.deductionRule,
                                          ).startsWith("Incomplete")
                                          ? "warning"
                                          : "success"
                                        : "neutral"
                                    }
                                  >
                                    {component.deductionRule
                                      ? deductionRuleSummary(
                                          component.deductionRule,
                                        ).startsWith("Incomplete")
                                        ? "Setup required"
                                        : "Configured"
                                      : "Unclassified deduction"}
                                  </Pill>
                                  {!component.deductionRule && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        updateDeduction(index, {
                                          authorizedThrough: null,
                                        })
                                        setAdvancedComponents((current) =>
                                          new Set(current).add(component.key),
                                        )
                                      }}
                                    >
                                      Configure deduction
                                    </Button>
                                  )}
                                </div>
                                {component.deductionRule && (
                                  <p className="m-0 text-xs text-muted-foreground">
                                    {missingDeductionRequirements(
                                      component.deductionRule,
                                    ).length
                                      ? "Check the collection schedule and record the authorization. Complete any remaining choices under Advanced before reviewing."
                                      : deductionRuleSummary(
                                          component.deductionRule,
                                        )}
                                  </p>
                                )}
                                {component.deductionRule &&
                                  (component.deductionRule
                                    .authorizationStatus === "REVOKED" ||
                                    (component.deductionRule.authorizedFrom &&
                                      component.deductionRule.authorizedFrom >
                                        effectiveFrom) ||
                                    (component.deductionRule
                                      .authorizedThrough &&
                                      component.deductionRule
                                        .authorizedThrough <
                                        effectiveFrom)) && (
                                    <Alert variant="text">
                                      Authorization is not active on the
                                      revision effective date. Payroll will
                                      require current authorization before
                                      collecting this deduction.
                                    </Alert>
                                  )}
                                {frequency === "MONTHLY" &&
                                  component.deductionRule?.basis &&
                                  (component.deductionRule.basis ===
                                    "PER_CUTOFF" ||
                                    (component.deductionRule.allocation &&
                                      component.deductionRule.allocation !==
                                        "BOTH_CUTOFFS")) && (
                                    <Alert variant="text">
                                      This deduction rule is incompatible with a
                                      Monthly payroll run.
                                    </Alert>
                                  )}
                                {component.deductionRule ? (
                                  <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                                    <h4 className="m-0 text-xs font-semibold sm:col-span-2">
                                      Collection and status
                                    </h4>
                                    {(
                                      [
                                        "basis",
                                        "allocation",
                                        "authorizationStatus",
                                      ] as const
                                    ).map((field) => (
                                      <label
                                        key={field}
                                        className="grid min-w-0 gap-1 text-[11px] font-medium"
                                      >
                                        <span>
                                          {deductionLabels[field]}{" "}
                                          <RequiredMark />
                                        </span>
                                        <Select
                                          value={
                                            component.deductionRule?.[field] ??
                                            ""
                                          }
                                          onValueChange={(value) =>
                                            updateDeduction(index, {
                                              [field]: value,
                                            })
                                          }
                                        >
                                          <SelectTrigger
                                            aria-label={deductionLabels[field]}
                                          >
                                            <SelectValue placeholder="Choose a value" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {deductionOptions[field].map(
                                              ([value, label]) => (
                                                <SelectItem
                                                  key={value}
                                                  value={value}
                                                >
                                                  {label}
                                                </SelectItem>
                                              ),
                                            )}
                                          </SelectContent>
                                        </Select>
                                      </label>
                                    ))}
                                    <h4 className="m-0 text-xs font-semibold sm:col-span-2">
                                      Authorization details
                                    </h4>
                                    {(
                                      Object.keys(
                                        deductionText,
                                      ) as (keyof typeof deductionText)[]
                                    ).map((field) => (
                                      <label
                                        key={field}
                                        className="grid gap-1 text-[11px] font-medium"
                                      >
                                        <span>
                                          {deductionText[field]}{" "}
                                          <RequiredMark />
                                        </span>
                                        <FormInput
                                          maxLength={250}
                                          value={
                                            component.deductionRule?.[field] ??
                                            ""
                                          }
                                          onChange={(event) =>
                                            updateDeduction(index, {
                                              [field]: event.target.value,
                                            })
                                          }
                                        />
                                      </label>
                                    ))}
                                    <label className="grid gap-1 text-[11px] font-medium">
                                      <span>
                                        Authorization starts <RequiredMark />
                                      </span>
                                      <DateInput
                                        value={
                                          component.deductionRule
                                            .authorizedFrom ?? ""
                                        }
                                        onChange={(event) =>
                                          updateDeduction(index, {
                                            authorizedFrom: event.target.value,
                                          })
                                        }
                                      />
                                    </label>
                                    <div className="sm:col-span-2">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        aria-expanded={advancedComponents.has(
                                          component.key,
                                        )}
                                        onClick={() =>
                                          toggleAdvanced(component.key)
                                        }
                                      >
                                        {advancedComponents.has(component.key)
                                          ? "Hide advanced settings"
                                          : "Advanced"}
                                      </Button>
                                    </div>
                                    <div
                                      style={{
                                        display: advancedComponents.has(
                                          component.key,
                                        )
                                          ? undefined
                                          : "none",
                                      }}
                                      className="grid gap-3 border-t border-border pt-3 sm:col-span-2 sm:grid-cols-2"
                                    >
                                      <label className="grid min-w-0 gap-1 text-[11px] font-medium">
                                        <span>
                                          Deduction proration <RequiredMark />
                                        </span>
                                        <Select
                                          value={
                                            component.deductionRule.proration ??
                                            ""
                                          }
                                          onValueChange={(value) =>
                                            updateDeduction(index, {
                                              proration:
                                                value as RecurringDeductionRule["proration"],
                                            })
                                          }
                                        >
                                          <SelectTrigger
                                            aria-label={
                                              deductionLabels.proration
                                            }
                                          >
                                            <SelectValue placeholder="Choose a value" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {deductionOptions.proration.map(
                                              ([value, label]) => (
                                                <SelectItem
                                                  key={value}
                                                  value={value}
                                                >
                                                  {label}
                                                </SelectItem>
                                              ),
                                            )}
                                          </SelectContent>
                                        </Select>
                                      </label>
                                      <label className="grid gap-1 text-[11px] font-medium">
                                        Authorization ends (optional)
                                        <DateInput
                                          value={
                                            component.deductionRule
                                              .authorizedThrough ?? ""
                                          }
                                          onChange={(event) =>
                                            updateDeduction(index, {
                                              authorizedThrough:
                                                event.target.value || null,
                                            })
                                          }
                                        />
                                      </label>
                                      <h4 className="m-0 text-xs font-semibold sm:col-span-2">
                                        When net pay is insufficient
                                      </h4>
                                      {(
                                        Object.keys(
                                          deductionPolicy,
                                        ) as (keyof typeof deductionPolicy)[]
                                      ).map((field) => (
                                        <label
                                          key={field}
                                          className="grid gap-1 text-[11px] font-medium"
                                        >
                                          <span>
                                            {deductionPolicy[field]}{" "}
                                            <RequiredMark />
                                          </span>
                                          <Select
                                            value={
                                              component.deductionRule?.[
                                                field
                                              ]?.toString() ?? ""
                                            }
                                            onValueChange={(value) =>
                                              updateDeduction(index, {
                                                [field]: value === "true",
                                              })
                                            }
                                          >
                                            <SelectTrigger
                                              aria-label={
                                                deductionPolicy[field]
                                              }
                                            >
                                              <SelectValue placeholder="Choose a policy" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="true">
                                                Permitted
                                              </SelectItem>
                                              <SelectItem value="false">
                                                Prohibited
                                              </SelectItem>
                                            </SelectContent>
                                          </Select>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            )}
                          </div>
                        ),
                    )}
                  </SidePanelFieldset>
                ))}
              </SidePanelSection>
              {formError && (
                <Alert role="alert" variant="text">
                  {formError}
                </Alert>
              )}
            </SidePanelBody>
            <SidePanelFooter>
              <SidePanelButton type="submit" disabled={pending}>
                {pending ? "Saving…" : "Review revision"}
              </SidePanelButton>
            </SidePanelFooter>
          </Form>
        ) : employee ? (
          <>
            <Tabs
              value={tab}
              onValueChange={setTab}
              className="flex min-h-0 min-w-0 flex-1 flex-col"
            >
              <TabsList
                aria-label="Compensation detail sections"
                variant="underline"
              >
                <TabsTrigger value="overview" variant="underline">
                  Overview
                </TabsTrigger>
                <TabsTrigger value="revisions" variant="underline">
                  Revisions
                </TabsTrigger>
              </TabsList>
              <SidePanelBody>
                <TabsContent
                  value="overview"
                  className="mt-0 gap-5 data-[state=active]:grid"
                >
                  <SidePanelSection title="Employee">
                    <DetailList>
                      <DetailItem label="Employee ID">
                        {employee.employeeId}
                      </DetailItem>
                      <DetailItem label="Department">
                        {employee.department?.name ?? "—"}
                      </DetailItem>
                      <DetailItem label="Employment type">
                        {employmentLabel(employee.employmentType)}
                      </DetailItem>
                      <DetailItem label="Employment status">
                        <Pill
                          tone={
                            employee.status === "ACTIVE"
                              ? "success"
                              : employee.status === "ON_LEAVE"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {employmentLabel(employee.status)}
                        </Pill>
                      </DetailItem>
                    </DetailList>
                  </SidePanelSection>
                  <SidePanelSection title="Current compensation">
                    {current ? (
                      <DetailList>
                        <DetailItem label="Rate basis">
                          {payTypeLabel(current.payType)}
                        </DetailItem>
                        <DetailItem label="Base rate">
                          {formatPayrollMoney(current.baseRate)}
                        </DetailItem>
                        <DetailItem label="Effective dates">
                          {effectiveRange(current)}
                        </DetailItem>
                        <DetailItem label="Change reason">
                          {current.changeReason}
                        </DetailItem>
                        <DetailItem label="Current payroll schedule">
                          {scheduleLabel}
                        </DetailItem>
                      </DetailList>
                    ) : (
                      <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                        No compensation is effective today.
                      </p>
                    )}
                  </SidePanelSection>
                  {current && (
                    <ComponentSummary components={current.components} />
                  )}
                  {future && (
                    <SidePanelSection title="Next scheduled revision">
                      <DetailList>
                        <DetailItem label="Effective from">
                          {formatDate(future.effectiveFrom)}
                        </DetailItem>
                        <DetailItem label="Rate basis">
                          {payTypeLabel(future.payType)}
                        </DetailItem>
                        <DetailItem label="Base rate">
                          {formatPayrollMoney(future.baseRate)}
                        </DetailItem>
                      </DetailList>
                      <ComponentSummary components={future.components} />
                    </SidePanelSection>
                  )}
                </TabsContent>
                <TabsContent value="revisions" className="mt-0 min-w-0">
                  <SidePanelSection
                    title="Compensation revisions"
                    action={revisionAction}
                  >
                    {history.length === 0 ? (
                      <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                        No compensation versions yet.
                      </p>
                    ) : (
                      <ol className="m-0 grid list-none gap-3 p-0">
                        {history.map((version) => (
                          <CompensationHistoryItem
                            key={version.id}
                            version={version}
                            status={
                              version.id === current?.id
                                ? "Current"
                                : version.effectiveFrom.slice(0, 10) >
                                    todayInManila()
                                  ? "Scheduled"
                                  : "Historical"
                            }
                          />
                        ))}
                      </ol>
                    )}
                  </SidePanelSection>
                  {canUseAdminPage(account, "payroll-runs", "read") && (
                    <SidePanelSection
                      title="Additional earnings history"
                      className="mt-5"
                    >
                      <p className="m-0 text-xs text-muted-foreground">
                        These are earning records for payroll runs, separate
                        from compensation revisions. Open Payroll Runs to review
                        their financial status.
                      </p>
                      {earningHistory.loading ? (
                        <p
                          role="status"
                          className="m-0 text-xs text-muted-foreground"
                        >
                          Loading additional earnings…
                        </p>
                      ) : earningHistory.error ? (
                        <SidePanelError
                          message={earningHistory.error}
                          onRetry={earningHistory.retry}
                        />
                      ) : earningHistory.data?.rows.length ? (
                        <ol className="m-0 grid list-none gap-3 p-0">
                          {earningHistory.data.rows.map((record) => (
                            <li
                              key={record.id}
                              className="rounded-lg border border-border p-3 text-xs"
                            >
                              <p className="m-0 font-semibold">
                                {record.earningName ||
                                  (record.kind === "THIRTEENTH_MONTH"
                                    ? "13th month pay"
                                    : record.kind === "FIXED_BONUS"
                                      ? "Fixed one-time bonus"
                                      : "Additional earning")}
                              </p>
                              <p className="m-0 mt-1 text-muted-foreground">
                                {record.run.reference} ·{" "}
                                {record.run.period.cutoffLabel} · Record
                                revision {record.revision}
                              </p>
                              {record.kind !== "THIRTEENTH_MONTH" &&
                                record.amount && (
                                  <p className="m-0 mt-1 tabular-nums">
                                    {formatPayrollMoney(record.amount)}
                                  </p>
                                )}
                              <p className="m-0 mt-1 break-all text-muted-foreground">
                                {record.reference} ·{" "}
                                {formatDate(record.recordedAt)}
                              </p>
                              {record.evidenceFile && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="mt-2"
                                  onClick={async () => {
                                    const file = record.evidenceFile
                                    if (!file) return
                                    try {
                                      await downloadAuthenticatedFile(
                                        `/api/payroll/runs/${encodeURIComponent(record.run.id)}/benefits/${encodeURIComponent(employeeId)}/evidence/${encodeURIComponent(file.id)}`,
                                        file.name,
                                      )
                                    } catch {
                                      sileo.error({
                                        title:
                                          "Couldn't download the supporting evidence.",
                                      })
                                    }
                                  }}
                                >
                                  Download {record.evidenceFile.name}
                                </Button>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="m-0 text-xs text-muted-foreground">
                          No additional earnings recorded.
                        </p>
                      )}
                      {earningHistory.data &&
                        earningHistory.data.total >
                          earningHistory.data.pageSize && (
                          <TablePaginationFooter
                            {...pageRange(
                              earningHistory.data.page,
                              earningHistory.data.pageSize,
                              earningHistory.data.total,
                            )}
                            page={earningHistory.data.page}
                            total={earningHistory.data.total}
                            totalPages={Math.ceil(
                              earningHistory.data.total /
                                earningHistory.data.pageSize,
                            )}
                            label="Additional earning history pages"
                            onPageChange={setEarningHistoryPage}
                          />
                        )}
                    </SidePanelSection>
                  )}
                </TabsContent>
              </SidePanelBody>
            </Tabs>
          </>
        ) : null}
      </SidePanel>
      <ConfirmationDialog
        open={discard}
        title="Discard this compensation revision?"
        description="Changes entered in this draft will be lost."
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        pendingLabel="Discarding…"
        pending={false}
        onClose={() => setDiscard(false)}
        onConfirm={() => {
          setDiscard(false)
          if (closeAfterDiscard) onClose()
          else setEditing(false)
        }}
      />
      {revision && (
        <ConfirmationDialog
          presentation="panel"
          readable
          title="Create this compensation revision?"
          subject={
            employee
              ? `${employee.fullName} · ${employee.employeeId}`
              : undefined
          }
          description="The new rate and recurring components will take effect on the selected date. Previous compensation values remain in history."
          confirmLabel="Apply revision"
          cancelLabel="Back to edit"
          pendingLabel="Applying…"
          pending={pending}
          destructive={false}
          error={formError}
          onClose={() => setRevision(null)}
          onConfirm={() => void saveVersion()}
        >
          <div
            className="grid min-w-0 gap-3"
            role="region"
            aria-label="Proposed compensation details"
          >
            <SidePanelSection title="Compensation and effective date">
              <DetailList>
                {current && (
                  <DetailItem label="Current base rate">
                    {formatPayrollMoney(current.baseRate)} ·{" "}
                    {payTypeLabel(current.payType)}
                  </DetailItem>
                )}
                <DetailItem label="Proposed rate basis">
                  {payTypeLabel(revision.payType)}
                </DetailItem>
                <DetailItem label="Base rate">
                  {formatPayrollMoney(revision.baseRate)}
                </DetailItem>
                <DetailItem label="Effective from">
                  {formatDate(revision.effectiveFrom, true)}
                </DetailItem>
                <DetailItem label="Reason for change">
                  {revision.changeReason}
                </DetailItem>
                <DetailItem label="Current payroll schedule">
                  {scheduleLabel}
                </DetailItem>
              </DetailList>
            </SidePanelSection>
            <ComponentSummary
              components={revision.components}
              previous={current?.components ?? []}
            />
            <SidePanelSection title="Payroll calculation preview">
              <p className="m-0 text-xs text-muted-foreground">
                Preview the proposed revision for a selected open payroll run.
                This does not save a calculation or change the run.
              </p>
              {!canUseAdminPage(account, "payroll-runs", "read") ? (
                <p className="m-0 text-xs text-muted-foreground">
                  Payroll Runs access is required to calculate a preview.
                </p>
              ) : (
                <>
                  <FilterSelect
                    label="Payroll run for calculation preview"
                    value={previewRunId}
                    onChange={setPreviewRunId}
                    fullWidth
                    options={[
                      { value: "", label: "Select a payroll run" },
                      ...[
                        ...(earningRun ? [earningRun] : []),
                        ...(earningRuns.data?.rows ?? []),
                      ]
                        .filter(
                          (run, index, runs) =>
                            ["DRAFT", "CALCULATED", "REJECTED"].includes(
                              run.status,
                            ) &&
                            !run.transitionTargetRunId &&
                            !run.period.isBenefitRelease &&
                            runs.findIndex(
                              (candidate) => candidate.id === run.id,
                            ) === index,
                        )
                        .map((run) => ({
                          value: run.id,
                          label: `${run.reference ?? run.id} · ${run.period.cutoffLabel}`,
                        })),
                    ]}
                  />
                  {selectedPreviewRun?.period.startDate &&
                    selectedPreviewRun.period.endDate && (
                      <p className="m-0 text-xs text-muted-foreground">
                        Selected payroll period:{" "}
                        {formatDate(selectedPreviewRun.period.startDate, true)}{" "}
                        – {formatDate(selectedPreviewRun.period.endDate, true)}
                      </p>
                    )}
                  {earningRuns.error && (
                    <SidePanelError
                      message={earningRuns.error}
                      onRetry={earningRuns.retry}
                    />
                  )}
                  {previewRunId && calculationPreview.loading && (
                    <p
                      role="status"
                      className="m-0 text-xs text-muted-foreground"
                    >
                      Calculating preview…
                    </p>
                  )}
                  {previewRunId &&
                    calculationPreview.error &&
                    (revisionAfterPeriod ? (
                      <Alert variant="info" as="div">
                        {calculationPreview.error}
                      </Alert>
                    ) : (
                      <SidePanelError
                        message={calculationPreview.error}
                        onRetry={calculationPreview.retry}
                      />
                    ))}
                  {previewRunId &&
                    !calculationPreview.loading &&
                    !calculationPreview.error &&
                    calculationPreview.data &&
                    (calculationPreview.data.preview.status === "CALCULATED" ? (
                      <>
                        <Pill tone="success">Calculated preview</Pill>
                        <DetailList>
                          <DetailItem label="Gross pay">
                            {formatPayrollMoney(
                              calculationPreview.data.preview.grossAmount,
                            )}
                          </DetailItem>
                          <DetailItem label="Deductions">
                            {formatPayrollMoney(
                              calculationPreview.data.preview.deductionsAmount,
                            )}
                          </DetailItem>
                          <DetailItem label="Net pay">
                            {formatPayrollMoney(
                              calculationPreview.data.preview.netAmount,
                            )}
                          </DetailItem>
                          {calculationPreview.data.preview.components
                            .filter(
                              (component) =>
                                component.status === "CALCULATED" &&
                                typeof component.metadata.benefitInputId ===
                                  "string",
                            )
                            .map((component) => (
                              <DetailItem
                                key={String(component.metadata.benefitInputId)}
                                label={component.name}
                              >
                                {formatPayrollMoney(component.amount)}
                              </DetailItem>
                            ))}
                        </DetailList>
                      </>
                    ) : (
                      <Alert
                        variant="info"
                        as="div"
                        className="rounded-lg border border-border p-3 text-sm leading-relaxed"
                      >
                        <p className="m-0 font-semibold text-foreground">
                          Review required — payable totals unavailable
                        </p>
                        <p className="mt-1 mb-0">
                          The preview cannot show payable totals until these
                          items are resolved:
                        </p>
                        <ul className="mt-2 mb-0 list-disc space-y-2 ps-5">
                          {[
                            ...calculationPreview.data.preview.blocks,
                            ...calculationPreview.data.preview.warnings,
                          ].map((issue, index) => (
                            <li key={`${issue.code}:${index}`}>
                              {issue.code ===
                              "MONTHLY_PARTIAL_PERIOD_UNSUPPORTED"
                                ? "This run covers only part of a month. Choose a full-month run that includes or follows the revision’s effective date."
                                : issue.code ===
                                    "ALLOWANCE_EMPLOYMENT_UNVERIFIED"
                                  ? "The employee’s employment dates must be verified before allowances can be calculated."
                                  : issue.message}
                            </li>
                          ))}
                        </ul>
                      </Alert>
                    ))}
                </>
              )}
            </SidePanelSection>
            {revisionEarnings.length > 0 && (
              <SidePanelSection title="One-time earnings saved for payroll runs">
                <p className="m-0 text-sm text-muted-foreground">
                  These earnings were saved to payroll runs, separately from
                  this revision. Their status below refers to the last saved
                  payroll calculation, not this preview.
                </p>
                {earningReview.loading ? (
                  <p role="status">Loading saved earnings…</p>
                ) : earningReview.error ? (
                  <SidePanelError
                    message={earningReview.error}
                    onRetry={earningReview.retry}
                  />
                ) : (
                  earningReview.data?.map((entry) => (
                    <div
                      key={`${entry.runId}:${entry.reference}`}
                      className="grid gap-2 rounded-lg border border-border p-3 text-sm"
                    >
                      <p className="m-0 break-words font-semibold">
                        {entry.input?.details.earningName ||
                          (entry.input?.details.kind === "THIRTEENTH_MONTH"
                            ? "13th month pay"
                            : "One-time earning")}
                      </p>
                      <p className="m-0 text-muted-foreground">
                        Payroll run: {entry.runLabel}
                      </p>
                      <p className="m-0 break-all text-xs text-muted-foreground">
                        Reference: {entry.reference}
                      </p>
                      {entry.input?.details.kind !== "THIRTEENTH_MONTH" &&
                        entry.input?.details.amount && (
                          <p className="m-0">
                            Recorded amount:{" "}
                            {formatPayrollMoney(entry.input.details.amount)}
                          </p>
                        )}
                      {!entry.input ? (
                        <p className="m-0 text-muted-foreground">
                          The saved earning could not be found. Refresh the run
                          before relying on this review.
                        </p>
                      ) : entry.line ? (
                        <p className="m-0">
                          Included in the last saved payroll calculation:{" "}
                          {formatPayrollMoney(entry.line.amount)}
                        </p>
                      ) : (
                        <p className="m-0 text-muted-foreground">
                          Not included in the last saved calculation. Financial
                          review or recalculation may be required.
                        </p>
                      )}
                    </div>
                  ))
                )}
              </SidePanelSection>
            )}
          </div>
        </ConfirmationDialog>
      )}
    </>
  )
}

function CompensationHistoryItem({
  version,
  status,
}: {
  version: CompensationVersion
  status: "Current" | "Scheduled" | "Historical"
}) {
  return (
    <li className="rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold">
          {payTypeLabel(version.payType)} ·{" "}
          <span className="tabular-nums">
            {formatPayrollMoney(version.baseRate)}
          </span>
        </span>
        <Pill
          tone={
            status === "Current"
              ? "success"
              : status === "Scheduled"
                ? "info"
                : "neutral"
          }
        >
          {status}
        </Pill>
      </div>
      <p className="my-1 text-xs text-muted-foreground">
        {effectiveRange(version)}
      </p>
      {version.changeReason && (
        <p className="mt-2 mb-0 text-[11px] text-[color:var(--portal-muted-foreground,#65718a)]">
          {version.changeReason}
        </p>
      )}
      <ComponentSummary components={version.components} />
    </li>
  )
}

type SummaryComponent = CompensationVersion["components"][number]

function componentRule(component: SummaryComponent) {
  return component.type === "ALLOWANCE"
    ? allowanceRuleSummary(component)
    : deductionRuleSummary(component.deductionRule)
}

function componentChanges(
  components: SummaryComponent[],
  previous?: SummaryComponent[],
) {
  const remaining = [...(previous ?? [])]
  const rows = components.map((component) => {
    const lineage = component.allowanceLineageId ?? component.deductionLineageId
    const index = remaining.findIndex(
      (candidate) =>
        candidate.type === component.type &&
        (lineage
          ? lineage ===
            (candidate.allowanceLineageId ?? candidate.deductionLineageId)
          : candidate.name === component.name),
    )
    const prior = index >= 0 ? remaining.splice(index, 1)[0] : undefined
    const status = !previous
      ? ""
      : !prior
        ? "Added"
        : prior.name === component.name &&
            formatPayrollMoney(prior.amount) ===
              formatPayrollMoney(component.amount) &&
            componentRule(prior) === componentRule(component)
          ? "Unchanged"
          : "Modified"
    return { component, status, prior }
  })
  return [
    ...rows,
    ...remaining.map((component) => ({
      component,
      status: "Removed",
      prior: undefined,
    })),
  ]
}

function ComponentSummary({
  components,
  previous,
}: {
  components: SummaryComponent[]
  previous?: SummaryComponent[]
}) {
  const changes = componentChanges(components, previous)
  return (
    <div className="grid gap-3">
      {(["ALLOWANCE", "RECURRING_DEDUCTION"] as const).map((type) => {
        const rows = changes.filter(({ component }) => component.type === type)
        const label =
          type === "ALLOWANCE" ? "Recurring allowances" : "Recurring deductions"
        return (
          <SidePanelSection key={type} title={label}>
            {rows.length ? (
              <ul className="m-0 list-none divide-y divide-border rounded-lg border border-border px-3">
                {rows.map(({ component, status, prior }, index) => (
                  <li
                    key={component.id ?? index}
                    className="grid gap-1 py-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3 font-medium">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="min-w-0 break-words">
                          {component.name}
                        </span>
                        {component.type === "RECURRING_DEDUCTION" &&
                          !component.deductionRule && (
                            <Pill tone="warning">Unclassified</Pill>
                          )}
                        {status && (
                          <Pill
                            tone={
                              status === "Added"
                                ? "success"
                                : status === "Modified"
                                  ? "info"
                                  : "neutral"
                            }
                          >
                            {status}
                          </Pill>
                        )}
                      </div>
                      <span className="shrink-0 tabular-nums">
                        {formatPayrollMoney(component.amount)}
                      </span>
                    </div>
                    {(component.type !== "RECURRING_DEDUCTION" ||
                      component.deductionRule) && (
                      <span className="text-muted-foreground [overflow-wrap:anywhere]">
                        {componentRule(component)}
                      </span>
                    )}
                    {status === "Modified" && prior && (
                      <span className="text-muted-foreground [overflow-wrap:anywhere]">
                        Current: {prior.name} ·{" "}
                        {formatPayrollMoney(prior.amount)} ·{" "}
                        {componentRule(prior)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-muted-foreground">
                None recorded.
              </p>
            )}
          </SidePanelSection>
        )
      })}
    </div>
  )
}
