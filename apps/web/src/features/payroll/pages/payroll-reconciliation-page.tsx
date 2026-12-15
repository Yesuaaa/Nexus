"use client"

import { AccordionSection } from "@/components/ui/simple-accordion"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { FormTextarea } from "@/components/ui/form-input"
import { PayrollBankResponseReconciliation } from "../components/payroll-bank-response-reconciliation"

import { Suspense, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { usePathname, useSearchParams } from "next/navigation"
import {
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Eye,
  Landmark,
  ListChecks,
  Wrench,
} from "lucide-react"
import { RowActionLabel } from "@/components/ui/row-actions-menu"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { InfoTip } from "@/components/ui/info-tip"
import { Pill } from "@/components/ui/pill"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { SearchField } from "@/components/ui/search-field"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelBody,
  SidePanelError,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
} from "@/components/ui/side-panel"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { PayrollTransitionReview } from "@/features/payroll/components/payroll-runs/payroll-transition-review"
import { PayrollRunDetailsPanel } from "@/features/payroll/components/payroll-runs/payroll-run-details-panel"
import {
  PayrollDeductionReview,
  PayrollRemittanceReview,
} from "@/features/payroll/components/payroll-runs/payroll-deduction-review"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { listPayrollRuns } from "@/features/payroll/api/payroll-runs-api"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { errorMessage } from "@/lib/error-message"
import { formatDateTime, humanizeEnum } from "@/lib/format"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"

type Amounts = {
  approved: string
  allocated: string
  simulatedConfirmed: string
  realPaid: string
  pending: string
  failed: string
  unresolved: string
  providerConfirmed: string
  uncertain: string
  reversed: string
}

type Exception = {
  category: string
  subjectId: string
  payrollItemId: string
  employeeName?: string
  employeeNumber?: string
  payoutId: string | null
  batchId: string | null
  attemptId: string | null
  providerId?: string | null
  source?: "XENDIT_TEST" | "LOCAL_SIMULATOR" | "UNKNOWN"
  expected: string | null
  observed: string | null
  difference: string | null
  approvedPayDate?: string
  actualPayDate?: string
  observation: string
  lifecycle: string | null
  version?: number | null
  recurring?: boolean
  firstDetectedAt: string | null
  lastObservedAt: string | null
}

type Employee = {
  payrollItemId: string
  outstanding: string
  employeeName: string
  employeeNumber: string
  status: string
  amounts: Amounts
  payoutId: string | null
  attempt: {
    id: string
    outcome: string
    createdAt: string
    source?: string
    providerStatus?: string
    providerId?: string | null
  } | null
  discrepancies: Exception[]
}

type Page<T> = { rows: T[]; total: number; page: number; pageSize: number }
type Result = {
  preview?: {
    totalEmployees: number
    attentionEmployees: number
    currentExceptions: number
    employees: {
      payrollItemId: string
      employeeName?: string
      discrepancies: number
    }[]
    exceptions: Exception[]
  }
  outstanding?: string
  runReference?: string
  period: string
  revision: number
  status: string
  approval: { id: string }
  batch: { id: string; status: string } | null
  amounts: Amounts
  employees: Page<Employee>
  exceptions: Page<Exception>
}

const amountLabels: Record<keyof Amounts, string> = {
  approved: "Approved Net Pay",
  allocated: "Allocated",
  simulatedConfirmed: "Simulated Confirmed",
  realPaid: "Verified external settlements",
  pending: "Pending",
  failed: "Failed",
  unresolved: "Unmatched after recorded outcomes",
  providerConfirmed: "Provider confirmed",
  uncertain: "Uncertain",
  reversed: "Reversed",
}
const categories = [
  "TAX_PAYMENT_PERIOD_MISMATCH",
  "AMOUNT_MISMATCH",
  "MISSING_PAYOUT_RECORD",
  "FAILED_PAYOUT",
  "UNMATCHED_PAYOUT",
  "DUPLICATE_PAYOUT",
  "PROVIDER_CONFLICT",
  "UNCERTAIN_PAYOUT",
  "REVERSED_PAYOUT",
]
const categoryDescription: Record<string, string> = {
  TAX_PAYMENT_PERIOD_MISMATCH:
    "The verified salary payment falls in a different withholding period. Document the tax reconciliation before resolving it.",
  AMOUNT_MISMATCH: "The confirmed payout amount differs from approved net pay.",
  MISSING_PAYOUT_RECORD:
    "The prepared batch has no matching payout record for this obligation.",
  FAILED_PAYOUT:
    "The payout attempt failed. The attempted amount does not confirm that the employee received payment.",
  UNMATCHED_PAYOUT:
    "The payout could not be linked to an obligation in the expected batch.",
  DUPLICATE_PAYOUT:
    "More than one payout was detected for the same obligation.",
  PROVIDER_CONFLICT:
    "The provider evidence conflicts with the payroll payout record.",
  UNCERTAIN_PAYOUT: "The provider outcome could not be verified.",
  REVERSED_PAYOUT: "A previously confirmed payout was reversed.",
}
const label = (value: string) => humanizeEnum(value)
const attemptLabel = (attempt: NonNullable<Employee["attempt"]>) => {
  const outcome =
    attempt.outcome === "SUCCEEDED" ? "Confirmed" : label(attempt.outcome)
  return attempt.source === "LOCAL_SIMULATOR" ? `Simulated ${outcome}` : outcome
}
const statusTone = (status: string) => {
  if (["SUCCEEDED", "MATCHED"].includes(status)) return "success" as const
  if (["FAILED", "REVERSED", "EXCEPTION"].includes(status))
    return "danger" as const
  if (["PENDING", "PROCESSING", "UNCERTAIN"].includes(status))
    return "warning" as const
  return "neutral" as const
}
const options = (values: string[], placeholder: string) => [
  { value: "", label: placeholder },
  ...values.map((value) => ({ value, label: label(value) })),
]
const date = (value: string | null) =>
  value ? formatDateTime(value, "Asia/Manila") : "—"

function AmountDetails({
  amounts,
  keys,
}: {
  amounts: Amounts
  keys?: (keyof Amounts)[]
}) {
  return (
    <DetailList>
      {(keys ?? (Object.keys(amountLabels) as (keyof Amounts)[])).map((key) => (
        <DetailItem key={key} label={amountLabels[key]}>
          {formatPayrollMoney(amounts[key] ?? null)}
        </DetailItem>
      ))}
    </DetailList>
  )
}

function Details({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="rowAction"
      size={null}
      aria-label={name}
      onClick={onClick}
    >
      <Eye size={15} aria-hidden="true" />
      <HoverTooltip>View reconciliation details</HoverTooltip>
    </Button>
  )
}

function InvestigationTable({
  observedHint,
  title,
  columns,
  grid,
  rows,
  loading,
  empty,
  pagination,
  onPageChange,
}: {
  title: string
  columns: string[]
  observedHint?: string
  grid: string
  rows: { id: string; cells: ReactNode[] }[]
  loading: boolean
  empty: string
  pagination?: Page<unknown>
  onPageChange: (page: number) => void
}) {
  const align = (column: string) =>
    column === "Details" || column === "Action"
      ? "text-center"
      : [
            "Approved Net",
            "Allocated",
            "Verified Paid",
            "Outstanding",
            "Expected",
            "Observed",
            "Difference",
          ].includes(column)
        ? "text-right tabular-nums"
        : ""
  return (
    <>
      <ResponsiveDataTable
        label={title}
        aria-busy={loading}
        className="overflow-x-auto"
      >
        <ResponsiveDataTableHeader rowClassName={grid}>
          {columns.map((column) => (
            <ResponsiveDataTableColumnHeader
              key={column}
              className={align(column)}
            >
              {column === "Observed" && observedHint ? (
                <span className="inline-flex items-center gap-1.5">
                  {column}
                  <InfoTip
                    label="About observed amounts for failed payouts"
                    align="end"
                  >
                    {observedHint}
                  </InfoTip>
                </span>
              ) : (
                column
              )}
            </ResponsiveDataTableColumnHeader>
          ))}
        </ResponsiveDataTableHeader>
        <ResponsiveDataTableBody>
          {loading ? (
            <DataTableSkeletonRows
              label={title}
              rows={3}
              rowClassName={grid}
              cellClassNames={columns.map(align)}
            />
          ) : (
            rows.map((row) => (
              <ResponsiveDataTableRow
                key={row.id}
                variant="directory"
                className={grid}
              >
                {row.cells.map((cell, index) => (
                  <ResponsiveDataTableCell
                    key={columns[index]}
                    className={align(columns[index]!)}
                  >
                    {cell}
                  </ResponsiveDataTableCell>
                ))}
              </ResponsiveDataTableRow>
            ))
          )}
        </ResponsiveDataTableBody>
      </ResponsiveDataTable>
      {!loading && rows.length === 0 && <EmptyState title={empty} size="sm" />}
      {pagination && !loading && pagination.total > pagination.pageSize && (
        <TablePaginationFooter
          {...pageRange(pagination.page, pagination.pageSize, pagination.total)}
          page={pagination.page}
          total={pagination.total}
          totalPages={Math.ceil(pagination.total / pagination.pageSize)}
          label={title + " pages"}
          onPageChange={onPageChange}
        />
      )}
    </>
  )
}

type PayoutHistory = {
  payout: null | {
    id: string
    attempt: null | { id: string; outcome: string; createdAt: string }
    xenditPayout: null | {
      providerId: string | null
      status: string
      attempts: {
        id: string
        providerId: string | null
        status: string
        amount: string
        currency: string
        failureCode: string | null
        createdAt: string
        providerUpdatedAt: string | null
        events: {
          id: string
          event: string
          providerUpdatedAt: string
          observedAt: string
        }[]
      }[]
    }
  }
}

function PayoutHistoryDetails({
  path,
  payrollItemId,
  summary = false,
}: {
  path: string
  payrollItemId: string
  summary?: boolean
}) {
  const history = useAsyncResource(
    (signal) =>
      apiRequest<PayoutHistory>(
        `${path}/employees/${encodeURIComponent(payrollItemId)}/history`,
        { signal },
      ),
    [path, payrollItemId],
  )
  if (history.loading)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading payout history…
      </p>
    )
  if (history.error)
    return <SidePanelError message={history.error} onRetry={history.retry} />
  const payout = history.data?.payout
  if (summary) {
    const latest = payout?.xenditPayout?.attempts.at(-1)
    return latest ? (
      <DetailList>
        <DetailItem label="Requested amount">
          {formatPayrollMoney(latest.amount)} {latest.currency}
        </DetailItem>
        <DetailItem label="Latest provider update">
          {date(latest.providerUpdatedAt)}
        </DetailItem>
      </DetailList>
    ) : null
  }
  return (
    <>
      <SidePanelSection title="Payout attempt history">
        {payout?.attempt && (
          <DetailList>
            <DetailItem label="Local simulator attempt">
              {payout.attempt.id}
            </DetailItem>
            <DetailItem label="Simulation outcome">
              {attemptLabel({ ...payout.attempt, source: "LOCAL_SIMULATOR" })}
            </DetailItem>
            <DetailItem label="Recorded at">
              {date(payout.attempt.createdAt)}
            </DetailItem>
          </DetailList>
        )}
        {payout?.xenditPayout?.attempts.map((attempt, index) => (
          <div key={attempt.id} className="min-w-0 border-t border-border py-3">
            <p className="text-sm font-medium">
              Xendit attempt {index + 1}
              {index > 0 ? " · Retry" : " · Initial attempt"}
            </p>
            <DetailList>
              <DetailItem label="Attempt reference">{attempt.id}</DetailItem>
              <DetailItem label="Provider payout ID">
                {attempt.providerId ?? "—"}
              </DetailItem>
              <DetailItem label="Provider status">
                {label(attempt.status)}
              </DetailItem>
              <DetailItem label="Requested amount">
                {formatPayrollMoney(attempt.amount)} {attempt.currency}
              </DetailItem>
              <DetailItem label="Submitted">
                {date(attempt.createdAt)}
              </DetailItem>
              <DetailItem label="Last provider update">
                {date(attempt.providerUpdatedAt)}
              </DetailItem>
              {attempt.failureCode && (
                <DetailItem label="Failure code">
                  {attempt.failureCode}
                </DetailItem>
              )}
            </DetailList>
          </div>
        ))}
        {!payout?.attempt && !payout?.xenditPayout?.attempts.length && (
          <p className="text-xs text-muted-foreground">
            No recorded payout attempts.
          </p>
        )}
      </SidePanelSection>
      <SidePanelSection title="Provider webhook history">
        {payout?.xenditPayout?.attempts.flatMap((attempt) =>
          attempt.events.map((event) => (
            <div key={event.id} className="min-w-0 border-t border-border py-3">
              <p className="text-sm font-medium">{label(event.event)}</p>
              <DetailList>
                <DetailItem label="Attempt reference">{attempt.id}</DetailItem>
                <DetailItem label="Provider update">
                  {date(event.providerUpdatedAt)}
                </DetailItem>
                <DetailItem label="Observed">
                  {date(event.observedAt)}
                </DetailItem>
              </DetailList>
            </div>
          )),
        )}
        {!payout?.xenditPayout?.attempts.some(
          (attempt) => attempt.events.length,
        ) && (
          <p className="text-xs text-muted-foreground">
            {payout?.attempt && !payout?.xenditPayout
              ? "Local simulator records do not have provider webhook history."
              : "No recorded provider webhook events."}
          </p>
        )}
      </SidePanelSection>
    </>
  )
}

function ExceptionEvidence({ entry }: { entry: Exception }) {
  return (
    <>
      <p className="m-0 text-sm">{categoryDescription[entry.category]}</p>
      <DetailList>
        <DetailItem label="Observation">{label(entry.observation)}</DetailItem>
        {entry.lifecycle && (
          <DetailItem label="Lifecycle">
            <Pill tone="neutral">{label(entry.lifecycle)}</Pill>
          </DetailItem>
        )}
        <DetailItem label="Employee or record">
          {entry.employeeName ?? entry.payrollItemId}
        </DetailItem>
        <DetailItem label="Payout source">
          {entry.source === "XENDIT_TEST"
            ? "Xendit"
            : entry.source === "LOCAL_SIMULATOR"
              ? "Local simulator"
              : "Unknown"}
        </DetailItem>
        {entry.approvedPayDate && entry.actualPayDate ? (
          <>
            <DetailItem label="Approved tax pay date">
              {entry.approvedPayDate}
            </DetailItem>
            <DetailItem label="Verified actual pay date">
              {entry.actualPayDate}
            </DetailItem>
          </>
        ) : (
          <>
            <DetailItem label="Expected">
              {formatPayrollMoney(entry.expected)}
            </DetailItem>
            <DetailItem
              label={
                entry.category === "FAILED_PAYOUT"
                  ? "Attempted payout"
                  : "Observed"
              }
            >
              {formatPayrollMoney(entry.observed)}
            </DetailItem>
            <DetailItem label="Difference">
              {entry.difference?.startsWith("-")
                ? "−" + formatPayrollMoney(entry.difference.slice(1))
                : formatPayrollMoney(entry.difference)}
            </DetailItem>
          </>
        )}
        <DetailItem label="First detected">
          {date(entry.firstDetectedAt)}
        </DetailItem>
        <DetailItem label="Last observed">
          {date(entry.lastObservedAt)}
        </DetailItem>
        {entry.providerId && (
          <DetailItem label="Provider payout ID">{entry.providerId}</DetailItem>
        )}
      </DetailList>
      <AccordionSection title="Technical references" className="mt-3">
        <DetailList>
          {entry.batchId && (
            <DetailItem label="Batch">{entry.batchId}</DetailItem>
          )}
          {entry.payoutId && (
            <DetailItem label="Payout record">{entry.payoutId}</DetailItem>
          )}
          {entry.attemptId && (
            <DetailItem label="Attempt reference">{entry.attemptId}</DetailItem>
          )}
        </DetailList>
      </AccordionSection>
    </>
  )
}

export default function ReconciliationPage() {
  return (
    <Suspense fallback={<p role="status">Loading reconciliation…</p>}>
      <ReconciliationDashboard />
    </Suspense>
  )
}

const reviewActions: Record<string, readonly string[]> = {
  OPEN: ["START_REVIEW", "RESOLVE", "DISMISS"],
  UNDER_REVIEW: ["RESOLVE", "DISMISS", "ASSESS", "RETURN_TO_QUEUE"],
  RESOLVED: ["REOPEN"],
  DISMISSED: ["REOPEN"],
}
const decisionLabels: Record<string, string> = {
  START_REVIEW: "Start Review",
  RESOLVE: "Resolve",
  DISMISS: "Dismiss",
  ASSESS: "Record Assessment",
  RETURN_TO_QUEUE: "Return to Queue",
  REOPEN: "Reopen",
}
const decisionClassifications: Record<string, string[]> = {
  RESOLVE: ["INVESTIGATION_CONCLUDED", "FURTHER_ACTION_REQUIRED"],
  DISMISS: ["INVALID_OBSERVATION", "EXPECTED_CONDITION"],
}
const correctiveActions = [
  "RETRY_REQUIRED",
  "PROVIDER_INVESTIGATION",
  "MANUAL_VERIFICATION",
  "INCORRECT_PAYOUT_INFORMATION",
  "AMOUNT_REVIEW",
  "NO_ACTION_REQUIRED",
]

type Decision = {
  id: string
  actorId: string
  actorName?: string | null
  batchId?: string | null
  payoutId?: string | null
  attemptId?: string | null
  action: string
  previous: string
  next: string
  reason: string
  classification: string | null
  assessment: string | null
  createdAt: string
}

function ExceptionInvestigation({
  entry,
  path,
  manage,
  onRefresh,
  onDecisionOpenChange,
  onRecord,
  recording,
  footerTarget,
  useFooter = false,
}: {
  entry: Exception
  path: string
  manage: boolean
  onRefresh: () => void
  onDecisionOpenChange: (open: boolean) => void
  onRecord: () => void
  recording: boolean
  footerTarget?: HTMLElement | null
  useFooter?: boolean
}) {
  const [action, setAction] = useState("")
  const [reason, setReason] = useState("")
  const [selection, setSelection] = useState("")
  const [requestId, setRequestId] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const history = useAsyncResource(
    (signal) =>
      apiRequest<{ decisions: Decision[] }>(
        path +
          "/exceptions/" +
          encodeURIComponent(entry.category) +
          "/" +
          encodeURIComponent(entry.subjectId) +
          "/decisions",
        { signal },
      ),
    [path, entry.category, entry.subjectId],
    { enabled: Boolean(entry.firstDetectedAt) },
  )
  const taxPaymentMismatch = entry.category === "TAX_PAYMENT_PERIOD_MISMATCH"
  const requiredChoices =
    taxPaymentMismatch && action === "RESOLVE"
      ? ["INVESTIGATION_CONCLUDED"]
      : action === "ASSESS"
        ? correctiveActions
        : decisionClassifications[action]
  const allowed = (reviewActions[entry.lifecycle ?? ""] ?? []).filter(
    (choice) => !taxPaymentMismatch || choice !== "DISMISS",
  )
  const decisionButtons = manage && entry.version != null && (
    <div className="flex flex-wrap gap-2">
      {allowed.map((next) => (
        <Button
          type="button"
          key={next}
          variant={
            next === "START_REVIEW" || next === "RESOLVE" ? "brand" : "outline"
          }
          onClick={() => {
            setAction(next)
            onDecisionOpenChange(true)
            setRequestId(crypto.randomUUID())
            setReason("")
            setSelection("")
            setError("")
          }}
        >
          {decisionLabels[next]}
        </Button>
      ))}
    </div>
  )

  async function submit() {
    if (saving || entry.version == null) return
    if (reason.trim().length < 5 || (requiredChoices && !selection)) {
      setError(
        "Enter at least 5 characters and select a classification or assessment when required.",
      )
      return
    }
    setSaving(true)
    setError("")
    try {
      await apiRequest(path + "/decisions", {
        method: "POST",
        body: JSON.stringify({
          category: entry.category,
          subjectId: entry.subjectId,
          version: entry.version,
          requestId,
          action,
          reason,
          ...(action === "ASSESS"
            ? { assessment: selection }
            : requiredChoices
              ? { classification: selection }
              : {}),
        }),
      })
      sileo.success({ title: "Exception decision recorded" })
      onRefresh()
    } catch (cause) {
      const message = errorMessage(cause, "Could not record this decision")
      setError(message)
      sileo.error({
        title: "Could not record this decision",
        description: message,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SidePanelSection title="Investigation">
      {entry.recurring && (
        <Alert>
          This discrepancy has recurred. Record observations to start a new
          review cycle.
        </Alert>
      )}
      {entry.observation === "CURRENT" && (
        <Alert>
          The evaluator still detects this discrepancy. Review decisions do not
          confirm payment.
        </Alert>
      )}
      {manage && entry.version == null && !entry.recurring && (
        <p className="m-0 text-xs text-muted-foreground">
          Record observations to review the latest evidence.
        </p>
      )}
      {manage &&
        entry.observation === "CURRENT" &&
        (entry.version == null || entry.recurring) && (
          <div>
            <Button
              type="button"
              variant="brand"
              disabled={recording}
              onClick={onRecord}
            >
              {recording ? "Recording…" : "Record run observations"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Records current observations for this payroll run without
              resolving them.
            </p>
          </div>
        )}
      {useFooter
        ? footerTarget && createPortal(decisionButtons, footerTarget)
        : decisionButtons}
      <SidePanelSection title="Decision history">
        {history.loading ? (
          <p role="status" className="m-0 text-xs">
            Loading decisions…
          </p>
        ) : history.error ? (
          <SidePanelError message={history.error} onRetry={history.retry} />
        ) : history.data?.decisions.length ? (
          <ol className="m-0 grid list-none gap-3 p-0">
            {history.data.decisions.map((decision) => (
              <li key={decision.id}>
                <DetailList>
                  <DetailItem label="Decision">
                    {decisionLabels[decision.action]}
                  </DetailItem>
                  <DetailItem label="Review state">
                    {label(decision.previous)} → {label(decision.next)}
                  </DetailItem>
                  <DetailItem label="Recorded">
                    {date(decision.createdAt)}
                  </DetailItem>
                  <DetailItem label="Administrator">
                    {decision.actorName ?? decision.actorId}
                  </DetailItem>
                  <DetailItem label="Reason">
                    <span className="whitespace-pre-wrap">
                      {decision.reason}
                    </span>
                  </DetailItem>
                  {decision.classification && (
                    <DetailItem label="Classification">
                      {label(decision.classification)}
                    </DetailItem>
                  )}
                  {decision.attemptId && (
                    <DetailItem label="Attempt reference">
                      {decision.attemptId}
                    </DetailItem>
                  )}
                  {decision.payoutId && (
                    <DetailItem label="Payout record">
                      {decision.payoutId}
                    </DetailItem>
                  )}
                  {decision.batchId && (
                    <DetailItem label="Batch">{decision.batchId}</DetailItem>
                  )}
                  {decision.assessment && (
                    <DetailItem label="Corrective action">
                      {label(decision.assessment)}
                    </DetailItem>
                  )}
                </DetailList>
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 text-xs text-muted-foreground">
            No administrative decisions recorded.
          </p>
        )}
      </SidePanelSection>
      {action && (
        <ConfirmationDialog
          title={decisionLabels[action]!}
          description="This records an administrative decision. Approved pay and payout outcomes remain unchanged."
          confirmLabel="Confirm decision"
          pendingLabel="Recording…"
          pending={saving}
          destructive={false}
          error={error}
          onClose={() => {
            setAction("")
            onDecisionOpenChange(false)
          }}
          onConfirm={submit}
        >
          <div className="mt-4 grid gap-3">
            <label className="grid gap-1.5 text-sm">
              Reason
              <FormTextarea
                required
                minLength={5}
                maxLength={500}
                value={reason}
                disabled={saving}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            {requiredChoices && (
              <FilterSelect
                fitOptions
                label={
                  action === "ASSESS" ? "Corrective action" : "Classification"
                }
                value={selection}
                onChange={setSelection}
                disabled={saving}
                options={options(requiredChoices, "Select an option")}
              />
            )}
            {error && (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={onRefresh}
              >
                Reload evidence
              </Button>
            )}
          </div>
        </ConfirmationDialog>
      )}
    </SidePanelSection>
  )
}

function ReconciliationDashboard() {
  const params = useSearchParams()
  const pathname = usePathname()
  const section = pathname.endsWith("/employees") ? "employees" : "exceptions"
  const account = usePortalAccount()
  const manage =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-reconciliation", "edit")
  const runId = params.get("run") ?? ""
  const [tool, setTool] = useState<
    "transition" | "deductions" | "remittances" | "run" | null
  >(() => (params.get("review") === "transition" ? "transition" : null))
  const [runPage, setRunPage] = useState(1)
  const [runSearch, setRunSearch] = useState("")
  const { query: runQuery, pending: runPending } =
    useTableSearchQuery(runSearch)
  const [search, setSearch] = useState("")
  const { query, pending } = useTableSearchQuery(search)
  const [payoutStatus, setPayoutStatus] = useState("")
  const [source, setSource] = useState("")
  const [lifecycle, setLifecycle] = useState("")
  const [category, setCategory] = useState("")
  const [observation, setObservation] = useState("")
  const [page, setPage] = useState(1)
  const [exceptionPage, setExceptionPage] = useState(1)
  const [selectedValue, setSelected] = useState<
    { employee: Employee } | { exception: Exception } | null
  >(null)
  const [employeeTab, setEmployeeTab] = useState("overview")
  const [exceptionTab, setExceptionTab] = useState("overview")
  const [investigationFooter, setInvestigationFooter] =
    useState<HTMLDivElement | null>(null)
  const [recording, setRecording] = useState(false)
  const [decisionOpen, setDecisionOpen] = useState(false)
  const runs = useAsyncResource(
    async (signal) => {
      const revisionSearch = /^(?:revision\s*)?\d+$/i.test(runQuery.trim())
      if (!revisionSearch)
        return listPayrollRuns({
          page: runPage,
          search: runQuery,
          status: "APPROVED",
          signal,
        })
      const needle = runQuery
        .trim()
        .replace(/^revision\s*/i, "")
        .toLowerCase()
      const first = await listPayrollRuns({
        page: 1,
        status: "APPROVED",
        signal,
      })
      const matches = [...first.rows]
      for (
        let index = 2;
        index <= Math.ceil(first.total / first.pageSize);
        index++
      ) {
        const next = await listPayrollRuns({
          page: index,
          status: "APPROVED",
          signal,
        })
        matches.push(...next.rows)
      }
      const filtered = matches.filter(
        (run) =>
          run.status === "APPROVED" &&
          run.latestCalculation &&
          (/^revision/i.test(runQuery.trim())
            ? String(run.latestCalculation.revision) === needle
            : [
                run.reference,
                run.period.cutoffLabel,
                String(run.latestCalculation.revision),
              ].some((value) => value?.toLowerCase().includes(needle))),
      )
      return {
        ...first,
        rows: filtered.slice(
          (runPage - 1) * first.pageSize,
          runPage * first.pageSize,
        ),
        page: runPage,
        total: filtered.length,
      }
    },
    [runPage, runQuery, section],
  )
  const path =
    "/api/payroll/runs/" + encodeURIComponent(runId) + "/reconciliation"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<Result>(
        path +
          "?" +
          new URLSearchParams({
            page: String(page),
            exceptionPage: String(exceptionPage),
            search: query,
            payoutStatus,
            category,
            observation,
            source,
            lifecycle,
          }),
        { signal },
      ),
    [
      runId,
      page,
      exceptionPage,
      query,
      payoutStatus,
      category,
      observation,
      source,
      lifecycle,
    ],
    { enabled: Boolean(runId) },
  )
  const data =
    runId && !resource.loading && !resource.error ? resource.data : undefined
  const selected: { employee: Employee } | { exception: Exception } | null =
    selectedValue && "employee" in selectedValue
      ? {
          employee:
            data?.employees.rows.find(
              (row) =>
                row.payrollItemId === selectedValue.employee.payrollItemId,
            ) ?? selectedValue.employee,
        }
      : selectedValue && "exception" in selectedValue
        ? {
            exception:
              data?.exceptions.rows.find(
                (entry) =>
                  entry.category === selectedValue.exception.category &&
                  entry.subjectId === selectedValue.exception.subjectId,
              ) ?? selectedValue.exception,
          }
        : selectedValue
  const eligible = (runs.data?.rows ?? []).filter(
    (run) => run.status === "APPROVED" && run.latestCalculation,
  )
  const runOptions = eligible.map((run) => ({
    value: run.id,
    label: [
      run.reference,
      run.period.cutoffLabel,
      "Revision " + run.latestCalculation!.revision,
    ]
      .filter(Boolean)
      .join(" · "),
  }))
  if (runId && !runOptions.some(({ value }) => value === runId)) {
    runOptions.unshift({
      value: runId,
      label: data
        ? [data.runReference, data.period, "Revision " + data.revision]
            .filter(Boolean)
            .join(" · ")
        : "Linked payroll run",
    })
  }

  function selectRun(value: string) {
    setPage(1)
    setExceptionPage(1)
    setSelected(null)
    setDecisionOpen(false)
    const url = new URL(window.location.href)
    if (value !== runId) url.searchParams.delete("revision")
    if (value) url.searchParams.set("run", value)
    else url.searchParams.delete("run")
    window.history.replaceState(null, "", url)
  }

  async function record() {
    setRecording(true)
    try {
      await apiRequest(path + "/observations", { method: "POST" })
      sileo.success({ title: "Reconciliation observations recorded" })
      resource.retry()
    } catch (error) {
      sileo.error({
        title: "Could not record observations",
        description: errorMessage(error, ""),
      })
    } finally {
      setRecording(false)
    }
  }

  return (
    <main
      className={`${contentClass} min-w-0 p-[clamp(16px,2.1vw,32px)]`}
      aria-label="Reconciliation"
    >
      <PageHeader
        headingId="reconciliation-heading"
        title={section === "employees" ? "Employees" : "Exceptions"}
        description={
          section === "employees"
            ? "Review employee payroll settlements, payment sources, and payout statuses for the selected payroll run."
            : "Investigate payment discrepancies, provider conflicts, failed payouts, and unresolved payroll settlements."
        }
        mobileActions="stack"
        actions={
          <>
            {section === "employees" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <PageHeaderButton>
                    <Wrench size={15} aria-hidden="true" />
                    Payroll tools <ChevronDown size={14} aria-hidden="true" />
                  </PageHeaderButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setTool("transition")}>
                    <RowActionLabel icon={ListChecks}>
                      Transition review
                    </RowActionLabel>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!runId}
                    onSelect={() => setTool("deductions")}
                  >
                    <RowActionLabel icon={ClipboardList}>
                      Deduction collections
                    </RowActionLabel>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!runId}
                    onSelect={() => setTool("remittances")}
                  >
                    <RowActionLabel icon={Landmark}>
                      Payroll remittances
                    </RowActionLabel>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!runId}
                    onSelect={() => setTool("run")}
                  >
                    <RowActionLabel icon={Eye}>View payroll run</RowActionLabel>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant={section === "exceptions" ? "brand" : "outline"}
                  size="header"
                  aria-label="Approved payroll run"
                >
                  <CalendarDays size={15} aria-hidden="true" />
                  <span className="max-w-[min(55vw,340px)] truncate">
                    {runOptions
                      .find((option) => option.value === runId)
                      ?.label.split(" · ")
                      .map((part, index) => (
                        <span
                          key={index}
                          className={
                            section !== "exceptions" &&
                            index === 0 &&
                            part.startsWith("PR-")
                              ? "text-[color:var(--portal-selected-text,#3159b5)]"
                              : undefined
                          }
                        >
                          {index > 0 && " · "}
                          {part}
                        </span>
                      )) ?? "Select approved run"}
                  </span>
                  <ChevronDown size={14} aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-[min(22rem,calc(100vw-2rem))]"
              >
                <div
                  className="border-b border-border p-2"
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <SearchField
                    label="Search approved payroll runs"
                    placeholder="Search period, run or revision…"
                    value={runSearch}
                    onChange={(event) => {
                      setRunSearch(event.target.value)
                      setRunPage(1)
                    }}
                    fullWidth
                  />
                </div>
                {runId && (
                  <DropdownMenuItem onSelect={() => selectRun("")}>
                    Clear selection
                  </DropdownMenuItem>
                )}
                {runs.loading || runPending ? (
                  <p
                    role="status"
                    className="px-2 py-2 text-xs text-muted-foreground"
                  >
                    Searching payroll runs…
                  </p>
                ) : eligible.length ? (
                  eligible.map((run) => (
                    <DropdownMenuItem
                      key={run.id}
                      onSelect={() => selectRun(run.id)}
                    >
                      <span className="grid min-w-0 gap-0.5">
                        <span className="truncate font-medium text-[color:var(--portal-selected-text,#3159b5)]">
                          {run.reference ?? run.period.cutoffLabel}
                        </span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {run.period.cutoffLabel} · Revision{" "}
                          {run.latestCalculation!.revision}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  ))
                ) : (
                  <p className="px-2 py-2 text-xs text-muted-foreground">
                    {runQuery
                      ? "No matching approved runs"
                      : "No approved payroll runs"}
                  </p>
                )}
                {runs.data && runs.data.total > runs.data.pageSize && (
                  <TablePaginationFooter
                    {...pageRange(runPage, runs.data.pageSize, runs.data.total)}
                    page={runPage}
                    total={runs.data.total}
                    totalPages={Math.ceil(runs.data.total / runs.data.pageSize)}
                    label="Approved run options"
                    onPageChange={setRunPage}
                  />
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
      <div className="mt-[18px] grid min-w-0 gap-5 max-[767px]:mt-[14px]">
        {runs.error && (
          <SidePanelError message={runs.error} onRetry={runs.retry} />
        )}
        {resource.error && (
          <SidePanelError message={resource.error} onRetry={resource.retry} />
        )}
        {runId && !resource.error && (
          <>
            {section === "employees" && (
              <section
                aria-label="Employee records"
                className="grid min-w-0 gap-3"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <div className={filterBarClass}>
                    <SearchField
                      label="Search employees"
                      placeholder="Search employee name or ID…"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value)
                        setPage(1)
                      }}
                    />
                    <FilterSelect
                      fitOptions
                      label="Payout status"
                      value={payoutStatus}
                      onChange={(value) => {
                        setPayoutStatus(value)
                        setPage(1)
                      }}
                      options={options(
                        [
                          "NOT_STARTED",
                          "PENDING",
                          "PROCESSING",
                          "UNCERTAIN",
                          "REVERSED",
                          "SUCCEEDED",
                          "FAILED",
                          "MATCHED",
                          "EXCEPTION",
                        ],
                        "All payout statuses",
                      )}
                    />
                    <div className="flex min-w-0 items-center gap-2">
                      <FilterSelect
                        fitOptions
                        label="Payout source"
                        className="min-w-0 flex-1"
                        value={source}
                        onChange={(value) => {
                          setSource(value)
                          setPage(1)
                        }}
                        options={[
                          { value: "", label: "All sources" },
                          { value: "XENDIT_TEST", label: "Xendit" },
                          {
                            value: "LOCAL_SIMULATOR",
                            label: "Local simulator",
                          },
                        ]}
                      />
                      <InfoTip label="About outstanding balances" align="end">
                        Outstanding is approved net pay less verified settlements
                        and reflects any linked reversals.
                      </InfoTip>
                    </div>
                  </div>
                </div>
                <InvestigationTable
                  title="Employee records"
                  columns={[
                    "Employee",
                    "Approved Net",
                    "Allocated",
                    "Verified Paid",
                    "Outstanding",
                    "Source",
                    "Status",
                    "Discrepancy",
                    "Action",
                  ]}
                  grid="grid min-w-[980px] grid-cols-[minmax(145px,1.3fr)_repeat(4,minmax(90px,1fr))_minmax(95px,1fr)_minmax(115px,1fr)_minmax(92px,1fr)_56px] items-center gap-3 px-4 py-3 text-xs"
                  loading={resource.loading || pending}
                  pagination={data?.employees}
                  onPageChange={setPage}
                  empty={
                    search || payoutStatus || source
                      ? "No matching employees"
                      : "No employee records"
                  }
                  rows={(data?.employees.rows ?? []).map((employee) => ({
                    id: employee.payrollItemId,
                    cells: [
                      <div key="identity">
                        <strong>{employee.employeeName}</strong>
                        <div className="text-muted-foreground">
                          {employee.employeeNumber}
                        </div>
                      </div>,
                      formatPayrollMoney(employee.amounts.approved),
                      formatPayrollMoney(employee.amounts.allocated),
                      formatPayrollMoney(employee.amounts.realPaid),
                      formatPayrollMoney(employee.outstanding),
                      <Pill
                        key="source"
                        tone={
                          employee.attempt?.source === "XENDIT_TEST"
                            ? "info"
                            : "neutral"
                        }
                      >
                        {employee.attempt?.source === "XENDIT_TEST"
                          ? "Xendit"
                          : employee.attempt?.source === "LOCAL_SIMULATOR"
                            ? "Local simulator"
                            : "—"}
                      </Pill>,
                      <Pill
                        key="status"
                        tone={statusTone(
                          employee.attempt?.outcome ?? employee.status,
                        )}
                      >
                        {employee.attempt
                          ? attemptLabel(employee.attempt)
                          : label(employee.status)}
                      </Pill>,
                      employee.discrepancies.length || "—",
                      <Details
                        key="details"
                        name={
                          "View reconciliation for " + employee.employeeName
                        }
                        onClick={() => {
                          setEmployeeTab("overview")
                          setSelected({ employee })
                        }}
                      />,
                    ],
                  }))}
                />
              </section>
            )}
            {section === "exceptions" && (
              <PayrollBankResponseReconciliation
                key={runId}
                runId={runId}
                exceptions
                manage={manage}
                onChange={resource.retry}
              />
            )}
            {section === "exceptions" && (
              <SidePanelSection
                title="Exception records"
                className="[&>div:first-child]:flex-wrap"
                action={
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                    <div className={filterBarClass}>
                      <SearchField
                        label="Search exceptions"
                        placeholder="Search employee or category…"
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value)
                          setExceptionPage(1)
                        }}
                      />
                      <FilterSelect
                        fitOptions
                        label="Exception lifecycle"
                        value={lifecycle}
                        onChange={(value) => {
                          setLifecycle(value)
                          setExceptionPage(1)
                        }}
                        options={options(
                          ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"],
                          "All lifecycle statuses",
                        )}
                      />
                      <FilterSelect
                        fitOptions
                        label="Exception category"
                        value={category}
                        onChange={(value) => {
                          setCategory(value)
                          setExceptionPage(1)
                        }}
                        options={options(categories, "All categories")}
                      />
                      <FilterSelect
                        fitOptions
                        label="Exception source"
                        value={source}
                        onChange={(value) => {
                          setSource(value)
                          setExceptionPage(1)
                        }}
                        options={[
                          { value: "", label: "All sources" },
                          { value: "XENDIT_TEST", label: "Xendit" },
                          {
                            value: "LOCAL_SIMULATOR",
                            label: "Local simulator",
                          },
                          { value: "UNKNOWN", label: "Unknown" },
                        ]}
                      />
                      <FilterSelect
                        fitOptions
                        label="Observation state"
                        value={observation}
                        onChange={(value) => {
                          setObservation(value)
                          setExceptionPage(1)
                        }}
                        options={options(
                          ["CURRENT", "HISTORICAL"],
                          "Current and historical",
                        )}
                      />
                    </div>
                    {manage && data && (
                      <Button
                        type="button"
                        variant="brand"
                        disabled={recording}
                        onClick={record}
                      >
                        {recording ? "Recording…" : "Record observations"}
                      </Button>
                    )}
                  </div>
                }
              >
                <InvestigationTable
                  observedHint="For failed payouts, Observed shows the amount the system tried to send. It does not confirm receipt."
                  title="Exceptions"
                  columns={[
                    "Exception",
                    "Employee / Record",
                    "Source",
                    "Expected",
                    "Observed",
                    "Difference",
                    "Detection / Review",
                    "Last Observed",
                    "Details",
                  ]}
                  grid="grid min-w-[1050px] grid-cols-[minmax(114px,1.2fr)_minmax(130px,1.2fr)_minmax(105px,1fr)_repeat(3,minmax(105px,1fr))_minmax(125px,1fr)_minmax(120px,1fr)_56px] items-center gap-4 px-4 py-3 text-xs"
                  loading={resource.loading}
                  pagination={data?.exceptions}
                  onPageChange={setExceptionPage}
                  empty={
                    category
                      ? "No matching exceptions"
                      : observation === "HISTORICAL"
                        ? "No persisted exception history"
                        : "No reconciliation discrepancies"
                  }
                  rows={(data?.exceptions.rows ?? []).map((entry) => ({
                    id: entry.category + ":" + entry.subjectId,
                    cells: [
                      label(entry.category),
                      <span key="record" className="break-all">
                        {entry.employeeName ?? entry.subjectId}
                      </span>,
                      <Pill
                        key="source"
                        tone={
                          entry.source === "XENDIT_TEST" ? "info" : "neutral"
                        }
                      >
                        {entry.source === "XENDIT_TEST"
                          ? "Xendit"
                          : entry.source === "LOCAL_SIMULATOR"
                            ? "Local simulator"
                            : "Unknown"}
                      </Pill>,
                      formatPayrollMoney(entry.expected),
                      <div key="observed">
                        {formatPayrollMoney(entry.observed)}
                        {entry.category === "FAILED_PAYOUT" &&
                          entry.observed !== null && (
                            <div className="text-[10px] text-muted-foreground">
                              Attempted payout
                            </div>
                          )}
                      </div>,
                      entry.difference?.startsWith("-")
                        ? "−" + formatPayrollMoney(entry.difference.slice(1))
                        : formatPayrollMoney(entry.difference),
                      <div
                        key="state"
                        className="grid justify-items-start gap-1"
                      >
                        <Pill
                          tone={
                            entry.observation === "CURRENT"
                              ? "warning"
                              : "neutral"
                          }
                        >
                          {label(entry.observation)}
                        </Pill>
                        <Pill
                          tone={
                            entry.lifecycle === "RESOLVED"
                              ? "success"
                              : entry.lifecycle === "UNDER_REVIEW"
                                ? "info"
                                : entry.lifecycle === "OPEN"
                                  ? "warning"
                                  : "neutral"
                          }
                        >
                          {entry.lifecycle
                            ? label(entry.lifecycle)
                            : "Unrecorded"}
                        </Pill>
                      </div>,
                      date(entry.lastObservedAt),
                      <Details
                        key="details"
                        name={
                          "View " +
                          label(entry.category) +
                          " for " +
                          (entry.employeeName ?? entry.subjectId)
                        }
                        onClick={() => {
                          setExceptionTab("overview")
                          setSelected({ exception: entry })
                        }}
                      />,
                    ],
                  }))}
                />
              </SidePanelSection>
            )}
          </>
        )}
        {tool && tool !== "run" && (
          <SidePanel
            readable
            layout="responsive"
            open
            onOpenChange={(open) => {
              if (!open) setTool(null)
            }}
          >
            <SidePanelHeader
              title={
                tool === "transition"
                  ? "Transition review"
                  : tool === "deductions"
                    ? "Deduction collections"
                    : "Payroll remittances"
              }
              description={
                data
                  ? [
                      data.runReference,
                      data.period,
                      `Revision ${data.revision}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Review payroll transition records."
              }
              wrapDescription
            />
            <SidePanelBody>
              {tool === "transition" ? (
                <PayrollTransitionReview
                  linkedRunId={runId}
                  onChanged={resource.retry}
                />
              ) : tool === "deductions" ? (
                <PayrollDeductionReview runId={runId} canEdit={manage} />
              ) : (
                <PayrollRemittanceReview runId={runId} canEdit={manage} />
              )}
            </SidePanelBody>
          </SidePanel>
        )}
        <PayrollRunDetailsPanel
          runId={tool === "run" ? runId : null}
          approvalRevisionId={null}
          canManage={
            canManagePayroll(account) &&
            canUseAdminPage(account, "payroll-runs", "edit")
          }
          approvals={false}
          refreshKey={0}
          onClose={() => setTool(null)}
          onChanged={resource.retry}
        />
        {selected && data && (
          <SidePanel
            readable
            layout="responsive"
            open
            dismissible={!decisionOpen}
            onOpenChange={(open) => {
              if (!open) {
                setSelected(null)
                setDecisionOpen(false)
              }
            }}
          >
            <SidePanelHeader
              title={
                "employee" in selected
                  ? "Employee Payment Details"
                  : "Exception Details"
              }
              meta={
                "employee" in selected ? (
                  <>
                    <Pill
                      tone={statusTone(
                        selected.employee.attempt?.outcome ??
                          selected.employee.status,
                      )}
                    >
                      {selected.employee.attempt
                        ? attemptLabel(selected.employee.attempt)
                        : label(selected.employee.status)}
                    </Pill>
                    <Pill
                      tone={
                        selected.employee.attempt?.source === "XENDIT_TEST"
                          ? "info"
                          : "neutral"
                      }
                    >
                      {selected.employee.attempt?.source === "XENDIT_TEST"
                        ? "Xendit"
                        : selected.employee.attempt?.source ===
                            "LOCAL_SIMULATOR"
                          ? "Local simulator"
                          : "Source unavailable"}
                    </Pill>
                  </>
                ) : undefined
              }
              description={
                ("employee" in selected
                  ? `${selected.employee.employeeName} · ${selected.employee.employeeNumber}`
                  : label(selected.exception.category)) +
                " · " +
                data.period +
                " · " +
                (data.runReference ?? runId) +
                " · Revision " +
                data.revision
              }
              wrapDescription
            />
            {"employee" in selected ? (
              <Tabs
                value={employeeTab}
                onValueChange={setEmployeeTab}
                className="flex min-h-0 min-w-0 flex-1 flex-col"
              >
                <TabsList
                  aria-label="Employee payment detail sections"
                  variant="underline"
                >
                  <TabsTrigger value="overview" variant="underline">
                    Overview
                  </TabsTrigger>
                  <TabsTrigger value="history" variant="underline">
                    Payment History
                  </TabsTrigger>
                  <TabsTrigger value="exceptions" variant="underline">
                    Exceptions
                  </TabsTrigger>
                </TabsList>
                <SidePanelBody>
                  <TabsContent
                    value="overview"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    <SidePanelSection title="Payroll information">
                      <DetailList>
                        <DetailItem label="Employee">
                          {selected.employee.employeeName}
                        </DetailItem>
                        <DetailItem label="Employee ID">
                          {selected.employee.employeeNumber}
                        </DetailItem>
                        <DetailItem label="Payroll period">
                          {data.period}
                        </DetailItem>
                        <DetailItem label="Payroll run">
                          {data.runReference ?? runId}
                        </DetailItem>
                        <DetailItem label="Approved revision">
                          {data.revision}
                        </DetailItem>
                        <DetailItem label="Approved net pay">
                          {formatPayrollMoney(
                            selected.employee.amounts.approved,
                          )}
                        </DetailItem>
                      </DetailList>
                    </SidePanelSection>
                    <SidePanelSection title="Settlement summary">
                      <AmountDetails
                        amounts={selected.employee.amounts}
                        keys={[
                          "allocated",
                          "realPaid",
                          "providerConfirmed",
                          "simulatedConfirmed",
                          "unresolved",
                        ]}
                      />
                    </SidePanelSection>
                    <SidePanelSection title="Current payout">
                      {selected.employee.attempt ? (
                        <DetailList>
                          <DetailItem label="Source">
                            {selected.employee.attempt.source === "XENDIT_TEST"
                              ? "Xendit"
                              : selected.employee.attempt.source ===
                                  "LOCAL_SIMULATOR"
                                ? "Local simulator"
                                : "Unknown"}
                          </DetailItem>
                          <DetailItem label="Outcome">
                            {attemptLabel(selected.employee.attempt)}
                          </DetailItem>
                          {selected.employee.attempt.providerStatus && (
                            <DetailItem label="Provider status">
                              {label(selected.employee.attempt.providerStatus)}
                            </DetailItem>
                          )}
                          {selected.employee.attempt.providerId && (
                            <DetailItem label="Provider payout reference">
                              {selected.employee.attempt.providerId}
                            </DetailItem>
                          )}
                          <DetailItem label="Attempt reference">
                            {selected.employee.attempt.id}
                          </DetailItem>
                          <DetailItem label="Recorded at">
                            {date(selected.employee.attempt.createdAt)}
                          </DetailItem>
                        </DetailList>
                      ) : (
                        <EmptyState
                          title="No payout attempt recorded"
                          size="sm"
                        />
                      )}
                      {selected.employee.attempt?.source === "XENDIT_TEST" && (
                        <PayoutHistoryDetails
                          path={path}
                          payrollItemId={selected.employee.payrollItemId}
                          summary
                        />
                      )}
                    </SidePanelSection>
                  </TabsContent>
                  <TabsContent
                    value="history"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    <PayoutHistoryDetails
                      path={path}
                      payrollItemId={selected.employee.payrollItemId}
                    />
                    <PayrollBankResponseReconciliation
                      key={selected.employee.payrollItemId}
                      runId={runId}
                      itemId={selected.employee.payrollItemId}
                      exceptions={false}
                      manage={manage}
                      onChange={resource.retry}
                    />
                    <PayrollTransitionReview
                      linkedRunId={runId}
                      scopedItemId={selected.employee.payrollItemId}
                      onChanged={resource.retry}
                    />
                  </TabsContent>
                  <TabsContent
                    value="exceptions"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    {selected.employee.discrepancies.length ? (
                      selected.employee.discrepancies.map((entry) => (
                        <SidePanelSection
                          key={entry.category + entry.subjectId}
                          title={label(entry.category)}
                        >
                          <ExceptionEvidence entry={entry} />
                          <AccordionSection title="Investigation details">
                            <ExceptionInvestigation
                              onRecord={record}
                              recording={recording}
                              entry={entry}
                              path={path}
                              manage={manage}
                              onDecisionOpenChange={setDecisionOpen}
                              onRefresh={() => {
                                setDecisionOpen(false)
                                resource.retry()
                              }}
                            />
                          </AccordionSection>
                        </SidePanelSection>
                      ))
                    ) : (
                      <EmptyState
                        title="No current reconciliation exceptions"
                        size="sm"
                      />
                    )}
                  </TabsContent>
                </SidePanelBody>
              </Tabs>
            ) : (
              <Tabs
                value={exceptionTab}
                onValueChange={setExceptionTab}
                className="flex min-h-0 min-w-0 flex-1 flex-col"
              >
                <TabsList
                  aria-label="Exception detail sections"
                  variant="underline"
                >
                  <TabsTrigger value="overview" variant="underline">
                    Overview
                  </TabsTrigger>
                  <TabsTrigger value="history" variant="underline">
                    Payment History
                  </TabsTrigger>
                  <TabsTrigger value="investigation" variant="underline">
                    Investigation
                  </TabsTrigger>
                </TabsList>
                <SidePanelBody>
                  <TabsContent
                    value="overview"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    <SidePanelSection title="Approved revision">
                      <DetailList>
                        <DetailItem label="Payroll period">
                          {data.period}
                        </DetailItem>
                        <DetailItem label="Payroll run">
                          {data?.runReference ?? runId}
                        </DetailItem>
                        <DetailItem label="Revision">
                          {data.revision}
                        </DetailItem>
                        <DetailItem label="Approval event">
                          {data.approval.id}
                        </DetailItem>
                      </DetailList>
                    </SidePanelSection>
                    <SidePanelSection
                      title={label(selected.exception.category)}
                    >
                      <ExceptionEvidence entry={selected.exception} />
                    </SidePanelSection>
                  </TabsContent>
                  <TabsContent
                    value="history"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    <PayoutHistoryDetails
                      path={path}
                      payrollItemId={selected.exception.payrollItemId}
                    />
                    <PayrollTransitionReview
                      linkedRunId={runId}
                      scopedItemId={selected.exception.payrollItemId}
                      onChanged={resource.retry}
                    />
                  </TabsContent>
                  <TabsContent
                    value="investigation"
                    className="mt-0 gap-5 data-[state=active]:grid"
                  >
                    <ExceptionInvestigation
                      onRecord={record}
                      recording={recording}
                      onDecisionOpenChange={setDecisionOpen}
                      entry={selected.exception}
                      path={path}
                      manage={manage}
                      useFooter
                      footerTarget={investigationFooter}
                      onRefresh={() => {
                        setSelected(null)
                        setDecisionOpen(false)
                        resource.retry()
                      }}
                    />
                  </TabsContent>
                </SidePanelBody>
              </Tabs>
            )}
            <SidePanelFooter>
              {"exception" in selected && exceptionTab === "investigation" && (
                <div ref={setInvestigationFooter} />
              )}
            </SidePanelFooter>
          </SidePanel>
        )}
      </div>
    </main>
  )
}
