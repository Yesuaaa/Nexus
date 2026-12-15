"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FilterSelect } from "@/components/ui/filter-select"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import {
  DetailItem,
  DetailList,
  SidePanelError,
  SidePanelSection,
} from "@/components/ui/side-panel"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import { MemberRowSkeleton } from "@/components/ui/panel-loading"
import { Pill } from "@/components/ui/pill"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  getPayrollAdjustment,
  getPayrollRun,
  getPayrollRunItem,
  listPayrollRunItems,
  listPayrollRuns,
  listVerifiedPayrollSettlements,
  preparePayrollAdjustment,
  recordVerifiedPayrollSettlement,
} from "../../api/payroll-runs-api"
import { formatPayrollMoney } from "../../model/money"
import { formatPayrollDate } from "../../model/period-format"
import { runStatusLabel } from "../../model/payroll-run-view"
import { PayrollRunDetailsPanel } from "./payroll-run-details-panel"

function salarySegments(
  value: unknown,
): { versionId: string; startDate: string; endDate: string; days: number }[] {
  if (typeof value !== "string") return []
  try {
    const rows: unknown = JSON.parse(value)
    return Array.isArray(rows)
      ? rows.filter(
          (row) =>
            row &&
            typeof row.versionId === "string" &&
            typeof row.startDate === "string" &&
            typeof row.endDate === "string" &&
            typeof row.days === "number",
        )
      : []
  } catch {
    return []
  }
}

export function PayrollTransitionReview({
  linkedRunId,
  onChanged,
  scopedItemId,
}: {
  linkedRunId: string
  onChanged: () => void
  scopedItemId?: string
}) {
  const account = usePortalAccount()
  const manage = canManagePayroll(account)
  const canVerify =
    manage && canUseAdminPage(account, "payroll-reconciliation", "edit")
  const canOpenApproval = canUseAdminPage(account, "payroll-approvals", "read")
  const [selected, setSelected] = useState("")
  const [approvedSettlementMode, setApprovedSettlementMode] = useState(
    Boolean(scopedItemId),
  )
  const [showSettlementForm, setShowSettlementForm] = useState(false)
  const [runPage, setRunPage] = useState(1)
  const [itemPage, setItemPage] = useState(1)
  const [itemId, setItemId] = useState("")
  const [pending, setPending] = useState(false)
  const [revision, setRevision] = useState(0)
  const [panel, setPanel] = useState<{ id: string; approvals: boolean } | null>(
    null,
  )
  const id = selected || linkedRunId
  const runs = useAsyncResource(
    (signal) =>
      listPayrollRuns({
        page: runPage,
        frequency: approvedSettlementMode ? undefined : "SEMI_MONTHLY",
        status: approvedSettlementMode ? "APPROVED" : undefined,
        signal,
      }),
    [runPage, approvedSettlementMode],
    { enabled: !scopedItemId },
  )
  const current = useAsyncResource(
    (signal) => getPayrollRun(id, signal),
    [id, revision],
    { enabled: Boolean(id) },
  )
  const currentRun = current.data?.id === id ? current.data : undefined
  const targetId = currentRun ? currentRun.transitionTargetRunId || id : ""
  const adjustment = useAsyncResource(
    (signal) => getPayrollAdjustment(targetId, signal),
    [targetId, revision],
    {
      enabled:
        Boolean(targetId) &&
        !currentRun?.transitionTargetRunId &&
        !approvedSettlementMode,
    },
  )
  const lookupComplete =
    !adjustment.loading && !adjustment.error && adjustment.data !== undefined
  const reviewId =
    approvedSettlementMode || currentRun?.transitionTargetRunId
      ? id
      : currentRun && lookupComplete
        ? adjustment.data?.id || id
        : ""
  const review = useAsyncResource(
    (signal) => getPayrollRun(reviewId, signal),
    [reviewId, revision],
    { enabled: Boolean(reviewId) && reviewId !== id },
  )
  const detail =
    reviewId === id
      ? currentRun
      : review.data?.id === reviewId
        ? review.data
        : undefined
  const target = useAsyncResource(
    (signal) => getPayrollRun(targetId, signal),
    [targetId, revision],
    { enabled: Boolean(currentRun?.transitionTargetRunId) },
  )
  const items = useAsyncResource(
    (signal) => listPayrollRunItems(reviewId, { page: itemPage, signal }),
    [reviewId, itemPage, revision],
    { enabled: Boolean(reviewId) && !scopedItemId },
  )
  const scopedItem = useAsyncResource(
    (signal) => getPayrollRunItem(reviewId, scopedItemId!, signal),
    [reviewId, scopedItemId, revision],
    { enabled: Boolean(reviewId && scopedItemId) },
  )
  const history = useAsyncResource(
    (signal) => listVerifiedPayrollSettlements(reviewId, signal),
    [reviewId, revision],
    { enabled: Boolean(reviewId) && detail?.status === "APPROVED" },
  )
  const item = scopedItemId
    ? scopedItem.data
    : items.data?.rows.find((row) => row.id === itemId)
  const itemBalance = detail?.obligationBalances?.find(
    (row) => row.itemId === item?.id,
  )
  const paymentRows = item
    ? (history.data?.rows.filter((row) => row.itemId === item.id) ?? [])
    : []
  const employment = detail?.transitionReview?.employment?.find(
    (entry) => entry.employeeId === item?.employeeId,
  )
  const evidence =
    detail?.transitionReview?.transitionObligations?.filter(
      (entry) => entry.employeeId === item?.employeeId,
    ) ?? []
  const [reverseId, setReverseId] = useState("")
  const reversal = paymentRows.find((row) => row.id === reverseId)

  function refresh() {
    setRevision((value) => value + 1)
    onChanged()
  }

  async function prepare() {
    setPending(true)
    try {
      await preparePayrollAdjustment(targetId)
      refresh()
      sileo.success({ title: "Transition adjustment prepared" })
    } catch (error) {
      sileo.error({
        title: "Couldn't prepare the transition adjustment",
        description: errorMessage(error, ""),
      })
    } finally {
      setPending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!item || !canVerify || pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = (name: string) => String(fields.get(name) ?? "").trim()
    setPending(true)
    try {
      const settlement = await recordVerifiedPayrollSettlement(reviewId, {
        itemId: item.id,
        amount: reversal?.amount ?? value("amount"),
        paymentDate: value("paymentDate"),
        method: value("method"),
        reference: value("reference"),
        evidence: value("evidence"),
        reason: value("reason"),
        confirmedLive: fields.get("confirmedLive") === "on",
        reversesId: reversal?.id ?? null,
        ...(!reversal && value("providerAttemptId")
          ? { providerAttemptId: value("providerAttemptId"), currency: "PHP" }
          : {}),
      })
      form.reset()
      setReverseId("")
      if (scopedItemId) setShowSettlementForm(false)
      refresh()
      sileo.success({
        title: settlement.missedReleaseDeadline
          ? `Payment recorded after the ${formatPayrollDate(settlement.missedReleaseDeadline)} deadline`
          : reversal
            ? "Reversal recorded"
            : "Verified settlement recorded",
      })
    } catch (error) {
      sileo.error({
        title: "Couldn't record settlement evidence",
        description: errorMessage(error, ""),
      })
    } finally {
      setPending(false)
    }
  }

  const options = (runs.data?.rows ?? []).map((run) => ({
    value: run.id,
    label: `${run.reference ?? run.id} · ${run.period.cutoffLabel}`,
  }))
  if (id && !options.some((row) => row.value === id))
    options.unshift({
      value: id,
      label: current.data?.reference ?? "Linked payroll run",
    })

  return (
    <SidePanelSection
      title={
        scopedItemId
          ? "Verified external settlements"
          : "Payroll Transition Adjustments"
      }
      action={
        canVerify && scopedItemId && itemBalance && !showSettlementForm ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowSettlementForm(true)}
          >
            Record settlement
          </Button>
        ) : undefined
      }
    >
      <div className="grid gap-3">
        {!scopedItemId && (
          <>
            <label>
              <Checkbox
                checked={approvedSettlementMode}
                onChange={(event) => {
                  setApprovedSettlementMode(event.currentTarget.checked)
                  setSelected("")
                  setRunPage(1)
                  setItemPage(1)
                  setItemId("")
                  setReverseId("")
                }}
              />{" "}
              Approved payroll settlement
            </label>
            <FilterSelect
              label={
                approvedSettlementMode
                  ? "Approved payroll run"
                  : "Transition target or linked run"
              }
              value={id}
              options={[
                { value: "", label: "Select a payroll run" },
                ...options,
              ]}
              onChange={(value) => {
                setSelected(value)
                setItemId("")
                setItemPage(1)
                setReverseId("")
              }}
            />
            {runs.data && runs.data.total > runs.data.pageSize && (
              <TablePaginationFooter
                {...pageRange(runPage, runs.data.pageSize, runs.data.total)}
                page={runPage}
                total={runs.data.total}
                totalPages={Math.ceil(runs.data.total / runs.data.pageSize)}
                label="Transition run options"
                onPageChange={setRunPage}
              />
            )}
          </>
        )}
        {[
          ...(scopedItemId ? [] : [runs]),
          current,
          adjustment,
          target,
          review,
          items,
          scopedItem,
          history,
        ]
          .filter((resource) => resource.error)
          .map((resource, index) => (
            <SidePanelError
              key={index}
              message={resource.error}
              onRetry={resource.retry}
            />
          ))}
        {(runs.loading ||
          current.loading ||
          adjustment.loading ||
          target.loading ||
          review.loading ||
          items.loading ||
          scopedItem.loading ||
          history.loading) && <MemberRowSkeleton />}
        {!adjustment.loading &&
          !adjustment.error &&
          !approvedSettlementMode &&
          current.data?.id === id &&
          !current.data.transitionTargetRunId &&
          !adjustment.data &&
          current.data.period.frequency === "SEMI_MONTHLY" &&
          canVerify && (
            <Button type="button" onClick={prepare} disabled={pending}>
              Prepare transition adjustment
            </Button>
          )}
        {detail && (
          <>
            {!scopedItemId && (
              <>
                <DetailList>
                  <DetailItem
                    label={
                      detail.transitionTargetRunId
                        ? "Adjustment"
                        : "Payroll run"
                    }
                  >
                    {detail.reference ?? detail.id}
                  </DetailItem>
                  <DetailItem label="Status">
                    <Pill>{runStatusLabel(detail.status)}</Pill>
                  </DetailItem>
                  <DetailItem label="Actual coverage">
                    {formatPayrollDate(detail.period.startDate)} –{" "}
                    {formatPayrollDate(detail.period.endDate)}
                  </DetailItem>
                  {detail.transitionTargetRunId &&
                    (currentRun?.id === targetId ||
                      target.data?.id === targetId) && (
                      <>
                        <DetailItem label="New schedule">
                          {
                            (currentRun?.id === targetId
                              ? currentRun
                              : target.data
                            )?.reference
                          }{" "}
                          ·{" "}
                          {
                            (currentRun?.id === targetId
                              ? currentRun
                              : target.data
                            )?.period.cutoffLabel
                          }
                        </DetailItem>
                        <DetailItem label="Transition date">
                          {formatPayrollDate(
                            (currentRun?.id === targetId
                              ? currentRun
                              : target.data
                            )?.period.startDate,
                          )}
                        </DetailItem>
                      </>
                    )}
                  <DetailItem label="Revision net pay">
                    {formatPayrollMoney(detail.latestCalculation?.netTotal)}
                  </DetailItem>
                  {detail.paymentScheduleOutstanding != null && (
                    <DetailItem label="Outstanding">
                      {formatPayrollMoney(detail.paymentScheduleOutstanding)}
                    </DetailItem>
                  )}
                </DetailList>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPanel({ id: reviewId, approvals: false })}
                  >
                    View payroll run
                  </Button>
                  {detail.transitionTargetRunId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setPanel({ id: targetId, approvals: false })
                      }
                    >
                      View linked target run
                    </Button>
                  )}
                  {canOpenApproval && detail.status === "PENDING_APPROVAL" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setPanel({ id: reviewId, approvals: true })
                      }
                    >
                      Open approval
                    </Button>
                  )}
                </div>
                {!!items.data?.rows.length && (
                  <FilterSelect
                    label="Employee breakdown"
                    value={itemId}
                    options={[
                      { value: "", label: "Select an employee" },
                      ...items.data.rows.map((row) => ({
                        value: row.id,
                        label: row.employeeName,
                      })),
                    ]}
                    onChange={(value) => {
                      setItemId(value)
                      setReverseId("")
                    }}
                  />
                )}
                {items.data && items.data.total > items.data.pageSize && (
                  <TablePaginationFooter
                    {...pageRange(
                      itemPage,
                      items.data.pageSize,
                      items.data.total,
                    )}
                    page={itemPage}
                    total={items.data.total}
                    totalPages={Math.ceil(
                      items.data.total / items.data.pageSize,
                    )}
                    label="Adjustment employees"
                    onPageChange={(page) => {
                      setItemPage(page)
                      setItemId("")
                      setReverseId("")
                    }}
                  />
                )}
                {item && (
                  <DetailList>
                    <DetailItem label="Employee">
                      {item.employeeName}
                    </DetailItem>
                    {employment?.periods.map((entry) => (
                      <DetailItem
                        key={entry.id}
                        label={
                          entry.verified
                            ? "Verified employment"
                            : "Employment pending verification"
                        }
                      >
                        {formatPayrollDate(entry.startDate)} –{" "}
                        {entry.lastEmployedDate
                          ? formatPayrollDate(entry.lastEmployedDate)
                          : "Ongoing"}
                      </DetailItem>
                    ))}
                    {item.compensationSnapshot.map((entry) => (
                      <DetailItem key={entry.id} label="Compensation version">
                        {formatPayrollMoney(entry.baseRate)} ·{" "}
                        {formatPayrollDate(entry.effectiveFrom)} · {entry.id}
                      </DetailItem>
                    ))}
                    {item.components
                      .filter((line) => line.metadata.nominalStartDate)
                      .map((line) => (
                        <DetailItem key={line.id} label={line.name}>
                          <div className="grid gap-1">
                            <span>
                              {formatPayrollMoney(line.amount)} ·{" "}
                              {line.metadata.normalDays} normal calendar days ·{" "}
                              {String(line.metadata.rounding)}
                            </span>
                            <span>
                              {String(line.metadata.formula)
                                .replaceAll("_", " ")
                                .toLowerCase()}
                            </span>
                            {salarySegments(line.metadata.salarySegments).map(
                              (segment) => (
                                <span key={segment.startDate}>
                                  {formatPayrollDate(segment.startDate)} –{" "}
                                  {formatPayrollDate(segment.endDate)} ·{" "}
                                  {segment.days} eligible days
                                  {item.compensationSnapshot.find(
                                    ({ id }) => id === segment.versionId,
                                  )?.baseRate &&
                                    ` · ${formatPayrollMoney(item.compensationSnapshot.find(({ id }) => id === segment.versionId)!.baseRate)} per month`}
                                </span>
                              ),
                            )}
                          </div>
                        </DetailItem>
                      ))}
                    {evidence.map((entry) => (
                      <DetailItem
                        key={entry.itemId}
                        label="Prior approved coverage"
                      >
                        {entry.coveredDays.join(", ")} ·{" "}
                        {entry.state.replaceAll("_", " ").toLowerCase()}
                      </DetailItem>
                    ))}
                    {itemBalance && (
                      <>
                        <DetailItem label="Approved">
                          {formatPayrollMoney(itemBalance.approved)}
                        </DetailItem>
                        <DetailItem label="Verified paid">
                          {formatPayrollMoney(itemBalance.paid)}
                        </DetailItem>
                        <DetailItem label="Outstanding">
                          {formatPayrollMoney(itemBalance.outstanding)}
                        </DetailItem>
                      </>
                    )}
                  </DetailList>
                )}
              </>
            )}
            {itemBalance && (
              <>
                {scopedItemId && (
                  <>
                    <DetailList>
                      <DetailItem label="Outstanding after verified external settlements">
                        {formatPayrollMoney(itemBalance.outstanding)}
                      </DetailItem>
                    </DetailList>
                    <p className="text-xs text-muted-foreground">
                      This balance reflects verified external settlement
                      records; provider-confirmed payouts and simulated outcomes
                      are shown separately.
                    </p>
                  </>
                )}
                {!scopedItemId && (
                  <h3 className="text-sm font-semibold">
                    Verified settlement history
                  </h3>
                )}
                <p className="text-xs text-muted-foreground">
                  Evidence is attested by a reviewer. EXP Digital Solutions does
                  not independently confirm it with a bank or payment provider.
                </p>
                <DetailList>
                  {paymentRows.map((row) => (
                    <DetailItem
                      key={row.id}
                      label={row.reversesId ? "Reversal" : "Payment"}
                    >
                      {formatPayrollMoney(row.amount)} ·{" "}
                      {formatPayrollDate(row.paymentDate)} · {row.reference} ·{" "}
                      {row.evidence}
                    </DetailItem>
                  ))}
                  {!paymentRows.length && (
                    <DetailItem label="History">
                      No verified settlement evidence
                    </DetailItem>
                  )}
                </DetailList>
                {canVerify && (!scopedItemId || showSettlementForm) && (
                  <form
                    key={scopedItemId ?? itemId}
                    onSubmit={submit}
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    <FilterSelect
                      label="Evidence type"
                      value={reverseId}
                      options={[
                        { value: "", label: "New payment" },
                        ...paymentRows
                          .filter(
                            (row) =>
                              !row.reversesId &&
                              !paymentRows.some(
                                (other) => other.reversesId === row.id,
                              ),
                          )
                          .map((row) => ({
                            value: row.id,
                            label: `Reverse ${row.reference}`,
                          })),
                      ]}
                      onChange={setReverseId}
                    />
                    <label className="grid gap-1 text-xs">
                      Amount (PHP)
                      <FormInput
                        name="amount"
                        inputMode="decimal"
                        required={!reversal}
                        readOnly={!!reversal}
                        value={reversal?.amount}
                        key={reverseId}
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      Payment or reversal date
                      <FormInput name="paymentDate" type="date" required />
                    </label>
                    <label className="grid gap-1 text-xs">
                      Payment method
                      <FormInput
                        name="method"
                        defaultValue="BANK_TRANSFER"
                        pattern="BANK_TRANSFER|CASH|CHECK|OTHER_LIVE"
                        title="BANK_TRANSFER, CASH, CHECK or OTHER_LIVE"
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      External reference
                      <FormInput name="reference" maxLength={160} required />
                    </label>
                    {!reversal && (
                      <label className="grid gap-1 text-xs">
                        Provider attempt ID, if applicable
                        <FormInput name="providerAttemptId" maxLength={36} />
                      </label>
                    )}
                    <label className="grid gap-1 text-xs">
                      Verification reason
                      <FormInput
                        name="reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-xs sm:col-span-2">
                      Supporting evidence
                      <FormTextarea name="evidence" maxLength={2000} required />
                    </label>
                    <label className="flex items-center gap-2 text-xs sm:col-span-2">
                      <Checkbox name="confirmedLive" required /> I reviewed the
                      evidence for this real payment or reversal.
                    </label>
                    <Button type="submit" disabled={pending}>
                      {reversal ? "Record reversal" : "Record verified payment"}
                    </Button>
                  </form>
                )}
              </>
            )}
          </>
        )}
      </div>
      <PayrollRunDetailsPanel
        runId={panel?.id ?? null}
        approvalRevisionId={
          panel?.approvals && panel.id === detail?.id
            ? (detail.latestCalculation?.id ?? null)
            : null
        }
        approvals={panel?.approvals ?? false}
        canManage={
          manage &&
          canUseAdminPage(
            account,
            panel?.approvals ? "payroll-approvals" : "payroll-runs",
            "edit",
          )
        }
        refreshKey={revision}
        onClose={() => setPanel(null)}
        onChanged={refresh}
      />
    </SidePanelSection>
  )
}
