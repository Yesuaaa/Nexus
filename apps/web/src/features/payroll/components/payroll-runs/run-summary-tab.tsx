"use client"

import { useId, useState } from "react"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { DateInput } from "@/components/ui/date-input"
import { FormTextarea } from "@/components/ui/form-input"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import {
  updatePayrollPaymentSchedule,
  changePayrollPeriodFreeze,
  type PayrollCalculationSummary,
} from "../../api/payroll-runs-api"
import { CircleAlert, RefreshCw } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { Pill } from "@/components/ui/pill"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import type { PayrollRun } from "../../api/payroll-runs-api"
import type { PayrollRunDetailsState } from "../../hooks/use-payroll-run-details"
import {
  calculationStatusLabel,
  formatCalculatedTotal,
} from "../../model/payroll-run-view"
import { LeftOutEmployees } from "./left-out-employees"

/** Calculated totals, recalculation and revision history. */
export function RunSummaryTab({
  details,
  data,
}: {
  details: PayrollRunDetailsState
  data: PayrollRun
}) {
  const {
    summary,
    statusTone,
    canRecalculate,
    setConfirmRecalculate,
    actionError,
    recalculate,
    pending,
    setSelectedCalculationId,
    items,
  } = details
  const finalized =
    data.status === "APPROVED" &&
    summary?.status === "COMPLETE" &&
    summary.id === data.latestCalculation?.id

  return (
    <>
      {!data.period.isBenefitRelease && !data.transitionTargetRunId && (
        <PeriodFreeze
          key={data.period.id}
          run={data}
          canManage={details.canManage}
          busy={pending}
          onChanged={details.run.retry}
        />
      )}
      {summary ? (
        <>
          <SidePanelSection
            title={
              finalized
                ? "Approved payroll amounts"
                : "Known calculated amounts"
            }
            action={
              <Pill tone={statusTone}>
                {calculationStatusLabel(summary.status)}
              </Pill>
            }
          >
            {!finalized && (
              <Alert className="m-0 border-[color:var(--portal-border,#e3e8ef)] bg-[var(--portal-elevated,#f8fafc)] text-[color:var(--portal-secondary-text,#52627a)]">
                Totals include only employees with complete calculations. Review
                and blocked results are excluded.
              </Alert>
            )}
            <DetailList layout="summary">
              <DetailItem label={finalized ? "Gross pay" : "Known gross"}>
                {formatCalculatedTotal(summary, "grossTotal")}
              </DetailItem>
              <DetailItem label={finalized ? "Deductions" : "Known deductions"}>
                {formatCalculatedTotal(summary, "deductionsTotal")}
              </DetailItem>
              <DetailItem label={finalized ? "Net pay" : "Known net"}>
                {formatCalculatedTotal(summary, "netTotal")}
              </DetailItem>
            </DetailList>
            <DetailList>
              <DetailItem label="Fully calculated">
                {summary.calculatedItemCount}
              </DetailItem>
              <DetailItem label="Needs review">
                {summary.reviewItemCount}
              </DetailItem>
              <DetailItem label="Blocked">
                {summary.blockedItemCount}
              </DetailItem>
            </DetailList>
          </SidePanelSection>
          {canRecalculate && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setConfirmRecalculate(true)}
              >
                <RefreshCw size={14} aria-hidden="true" /> Recalculate payroll
                run
              </Button>
              {actionError && <Alert className="w-full">{actionError}</Alert>}
            </div>
          )}
          <LeftOutEmployees employees={summary.leftOutEmployees} />
        </>
      ) : (
        <>
          <EmptyState
            icon={CircleAlert}
            size="sm"
            title="This run has not been calculated"
            description="Create a draft calculation to inspect employee results and warnings."
            action={
              canRecalculate ? (
                <Button onClick={() => void recalculate()} disabled={pending}>
                  {pending ? "Calculating…" : "Calculate draft"}
                </Button>
              ) : undefined
            }
          />
          {actionError && <Alert>{actionError}</Alert>}
        </>
      )}
      {summary && (data.status === "APPROVED" || summary.paymentSchedule) && (
        <PaymentSchedule
          key={summary.id + ":" + (summary.paymentSchedule?.version ?? 0)}
          run={data}
          revision={summary}
          canEdit={
            details.canManage &&
            !details.approvals &&
            data.status === "APPROVED" &&
            summary.id === data.latestCalculation?.id &&
            Number(data.paymentScheduleOutstanding) > 0
          }
          onSaved={details.run.retry}
        />
      )}
      {data.calculationHistory.length > 1 && (
        <SidePanelSection title="Calculation history">
          <p className="m-0 text-xs leading-relaxed text-muted-foreground">
            Select a saved revision to see its totals and employee results.
          </p>
          <div className="grid gap-2">
            {data.calculationHistory.map((calculation) => (
              <Button
                key={calculation.id}
                variant={calculation.id === summary?.id ? "brand" : "outline"}
                size="sm"
                aria-pressed={calculation.id === summary?.id}
                className="h-auto min-h-9 justify-start whitespace-normal text-left"
                onClick={() => {
                  setSelectedCalculationId(calculation.id)
                  items.setPage(1)
                }}
              >
                Revision {calculation.revision}
                {calculation.id === data.latestCalculation?.id && " · Latest"}
                {" · "}
                {calculationStatusLabel(calculation.status)}
              </Button>
            ))}
          </div>
        </SidePanelSection>
      )}
    </>
  )
}

/** Schedule controls and recent audit history for the selected revision. */
function PaymentSchedule({
  run,
  revision,
  canEdit,
  onSaved,
}: {
  run: PayrollRun
  revision: PayrollCalculationSummary
  canEdit: boolean
  onSaved: () => void
}) {
  const dateId = useId()
  const reasonId = useId()
  const current = revision.paymentSchedule
  const expected = current?.expectedPaymentDate?.slice(0, 10) ?? ""
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  const [date, setDate] = useState(expected)
  const [reason, setReason] = useState("")
  const [action, setAction] = useState<"save" | "remove" | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const history =
    run.paymentScheduleHistory?.filter(
      ({ changes }) => changes.calculationId === revision.id,
    ) ?? []
  const status =
    revision.id === run.latestCalculation?.id &&
    run.paymentScheduleOutstanding === "0.00"
      ? "Settled"
      : !expected
        ? "Unscheduled"
        : expected < today
          ? "Overdue"
          : "Scheduled"

  async function save() {
    if (!action || pending) return
    if (expected && reason.trim().length < 5) {
      setError("Enter a reason of at least 5 characters.")
      return
    }
    setPending(true)
    setError("")
    try {
      await updatePayrollPaymentSchedule(run.id, {
        calculationId: revision.id,
        expectedPaymentDate: action === "remove" ? null : date,
        version: current?.version ?? 0,
        reason,
      })
      setAction(null)
      onSaved()
    } catch (error) {
      setError(errorMessage(error, "Couldn't update the payment schedule."))
    } finally {
      setPending(false)
    }
  }

  return (
    <SidePanelSection
      title="Payment schedule"
      action={
        <Pill tone={status === "Overdue" ? "danger" : "neutral"}>{status}</Pill>
      }
    >
      <DetailList>
        <DetailItem label="Expected payment date">{expected || "—"}</DetailItem>
      </DetailList>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0">
            <label htmlFor={dateId} className="mb-1 block text-xs">
              New expected payment date
            </label>
            <DateInput
              id={dateId}
              min={today}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <Button
            size="sm"
            disabled={!date || date === expected || date < today}
            onClick={() => {
              setError("")
              setAction("save")
            }}
          >
            {expected ? "Reschedule" : "Set payment date"}
          </Button>
          {expected && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setError("")
                setAction("remove")
              }}
            >
              Remove date
            </Button>
          )}
        </div>
      )}
      {history.length > 0 && (
        <ul
          aria-label="Recent payment schedule changes"
          className="space-y-2 text-xs text-muted-foreground"
        >
          {history.map(({ id, createdAt, changes }) => (
            <li key={id}>
              <time dateTime={createdAt}>
                {new Date(createdAt).toLocaleString("en-PH", {
                  timeZone: "Asia/Manila",
                })}
              </time>
              {" · "}
              {changes.expectedPaymentDate.before ?? "Unscheduled"}
              {" → "}
              {changes.expectedPaymentDate.after ?? "Unscheduled"}
              {changes.reason && <p>{changes.reason}</p>}
            </li>
          ))}
        </ul>
      )}
      {action && (
        <ConfirmationDialog
          title={
            action === "remove"
              ? "Remove expected payment date?"
              : "Save expected payment date?"
          }
          description={
            action === "remove"
              ? "The outstanding balance will return to unscheduled payroll."
              : date
          }
          confirmLabel={action === "remove" ? "Remove date" : "Save date"}
          pendingLabel="Saving…"
          pending={pending}
          destructive={action === "remove"}
          error={error}
          onClose={() => {
            setAction(null)
            setReason("")
            setError("")
          }}
          onConfirm={() => void save()}
        >
          {expected && (
            <div className="mt-3 space-y-1">
              <label htmlFor={reasonId}>Reason</label>
              <FormTextarea
                id={reasonId}
                value={reason}
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          )}
        </ConfirmationDialog>
      )}
    </SidePanelSection>
  )
}

/** Period lifecycle controls reuse the standard confirmation and form primitives. */
function PeriodFreeze({
  run,
  canManage,
  busy,
  onChanged,
}: {
  run: PayrollRun
  canManage: boolean
  busy: boolean
  onChanged: () => void
}) {
  const [action, setAction] = useState<"freeze" | "reopen" | null>(null)
  const [reason, setReason] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const frozen = run.period.status === "FROZEN"
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  const canChange =
    canManage &&
    run.status !== "PENDING_APPROVAL" &&
    run.status !== "APPROVED" &&
    (frozen || run.period.endDate < today)
  const needsCalculation = Boolean(
    run.period.freezeChangedAt &&
    (!frozen ||
      !run.latestCalculation ||
      Date.parse(run.latestCalculation.calculatedAt) <=
        Date.parse(run.period.freezeChangedAt)),
  )

  async function confirm() {
    if (!action || pending || reason.trim().length < 5) return
    setPending(true)
    setError("")
    try {
      await changePayrollPeriodFreeze(run.period.id, action, reason.trim())
      sileo.success({
        title:
          action === "freeze"
            ? "Payroll period frozen"
            : "Payroll period reopened",
      })
      setAction(null)
      onChanged()
    } catch (cause) {
      setError(
        errorMessage(cause, "Couldn't change the payroll period freeze."),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <SidePanelSection
      title="Payroll period"
      action={
        <Pill tone={frozen ? "info" : "neutral"}>
          {frozen ? "Frozen" : "Open"}
        </Pill>
      }
    >
      <p className="m-0 text-sm text-muted-foreground">
        {frozen
          ? "Attendance and compensation source changes within this cutoff are locked."
          : "Attendance and compensation source changes are allowed."}
      </p>
      {needsCalculation && (
        <Alert variant="text">
          {frozen
            ? "Recalculate the run before submission."
            : "Freeze the period again and recalculate before submission."}
        </Alert>
      )}
      {canChange && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy || pending}
          onClick={() => {
            setReason("")
            setError("")
            setAction(frozen ? "reopen" : "freeze")
          }}
        >
          {frozen ? "Reopen period" : "Freeze period"}
        </Button>
      )}
      {action && (
        <ConfirmationDialog
          title={
            action === "freeze"
              ? "Freeze payroll period?"
              : "Reopen payroll period?"
          }
          subject={run.period.cutoffLabel}
          description={
            action === "freeze"
              ? "Historical attendance and compensation changes affecting this cutoff will be blocked. A new calculation is required."
              : "Allow corrections to the cutoff. Freeze it again and recalculate before submitting."
          }
          confirmLabel={action === "freeze" ? "Freeze period" : "Reopen period"}
          pendingLabel="Saving."
          pending={pending}
          confirmDisabled={reason.trim().length < 5}
          destructive={false}
          error={error}
          onClose={() => setAction(null)}
          onConfirm={() => void confirm()}
        >
          <label className="mt-4 grid gap-2 text-sm">
            Reason
            <FormTextarea
              value={reason}
              maxLength={500}
              minLength={5}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </label>
        </ConfirmationDialog>
      )}
    </SidePanelSection>
  )
}
