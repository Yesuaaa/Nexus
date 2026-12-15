"use client"

import { useState } from "react"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  canManagePayroll,
} from "@/features/auth/model/permissions"
import { CompensationPanel } from "../../pages/payroll-compensation-page"
import { ArrowLeft, ChevronRight, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { DateInput } from "@/components/ui/date-input"
import { FormTextarea } from "@/components/ui/form-input"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { getPayrollCompensation } from "../../api/payroll-api"
import { formatPayrollDate } from "../../model/period-format"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { Pill } from "@/components/ui/pill"
import {
  DataTableEmptyRow,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { TablePaginationFooter } from "@/components/ui/table-pagination-footer"
import type { PayrollRunDetailsState } from "../../hooks/use-payroll-run-details"
import { PayrollItemBreakdown } from "./payroll-item-breakdown"
import { PayrollBenefitForm } from "./payroll-benefit-form"
import { PayrollFinalPayForm } from "./payroll-final-pay-form"
import { PayrollForm2316Review } from "./payroll-form-2316-review"
import {
  itemNetColumn,
  itemGrossColumn,
  approvalAmountCell,
  formatMoney,
  itemStatusTone,
  itemStatusLabel,
} from "../../model/payroll-run-view"

function VerifyEmploymentDialog({
  employeeId,
  employeeName,
  payrollPeriod,
  onClose,
  onVerified,
}: {
  employeeId: string
  employeeName: string
  payrollPeriod?: { startDate: string; endDate: string }
  onClose: () => void
  onVerified: () => void
}) {
  const profile = useAsyncResource(
    (signal) => getPayrollCompensation(employeeId, signal),
    [employeeId],
    { fallbackError: "Couldn't load the employee’s profile start date." },
  )
  const employee = profile.data?.employee
  const profileStartDate = employee?.startDate?.slice(0, 10)
  const [adjustedDate, setAdjustedDate] = useState<string>()
  const startDate = adjustedDate ?? profileStartDate
  const [endDate, setEndDate] = useState("")
  const [separationReason, setSeparationReason] = useState("")
  const [reason, setReason] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const canEditDate = Boolean(profileStartDate)
  const endRequired = employee?.status === "INACTIVE"
  const canVerify = Boolean(
    canEditDate && startDate && (!endRequired || endDate),
  )

  async function verify() {
    if (!canVerify || saving) return
    if (reason.trim().length < 3) {
      setError("Enter a verification reason of at least three characters.")
      return
    }
    setSaving(true)
    setError("")
    try {
      await apiRequest(
        `/api/payroll/compensation/${encodeURIComponent(employeeId)}/employment-periods`,
        {
          method: "POST",
          body: JSON.stringify({
            startDate,
            profileStartDate,
            lastEmployedDate: endDate || null,
            separationReason: endDate ? separationReason.trim() : undefined,
            useProfileStart: true,
            reason: reason.trim(),
          }),
        },
      )
      onVerified()
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't verify employment dates."))
      setSaving(false)
    }
  }

  return (
    <ConfirmationDialog
      presentation="panel"
      readable
      title="Verify employment dates"
      subject={employeeName}
      description="Check the saved start date against your employment records. After saving, you can recalculate the payroll run from this employee’s breakdown."
      confirmLabel="Save verification"
      pendingLabel="Verifying…"
      pending={saving}
      confirmDisabled={!canVerify}
      destructive={false}
      error={error || profile.error}
      onClose={onClose}
      onConfirm={() => void verify()}
    >
      {profile.loading && <p role="status">Loading the saved start date…</p>}
      {profile.error && (
        <Button type="button" variant="outline" onClick={profile.retry}>
          Reload start date
        </Button>
      )}
      {employee && !canEditDate && (
        <p className="m-0 text-sm">
          Enter the start date in the employee profile before verifying it here.
        </p>
      )}
      {employee && (
        <SidePanelSection title="Current employment details">
          <DetailList>
            <DetailItem label="Employee ID">{employee.employeeId}</DetailItem>
            <DetailItem label="Current start date">
              {profileStartDate
                ? formatPayrollDate(profileStartDate)
                : "Not recorded"}
            </DetailItem>
            <DetailItem label="Employment status">
              {employee.status === "ON_LEAVE"
                ? "On leave"
                : employee.status === "ACTIVE"
                  ? "Active"
                  : "Inactive"}
            </DetailItem>
            {canVerify && (
              <DetailItem label="Period to verify">
                {formatPayrollDate(startDate)} –{" "}
                {endDate ? formatPayrollDate(endDate) : "Present"}
              </DetailItem>
            )}
            {payrollPeriod && (
              <DetailItem label="Payroll period being reviewed">
                {formatPayrollDate(payrollPeriod.startDate)} –{" "}
                {formatPayrollDate(payrollPeriod.endDate)}
              </DetailItem>
            )}
          </DetailList>
        </SidePanelSection>
      )}
      {canEditDate && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium">
              Start date
              <DateInput
                value={startDate ?? ""}
                onChange={(event) => setAdjustedDate(event.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-medium">
              {endRequired ? "End date" : "End date (optional)"}
              <DateInput
                value={endDate}
                min={startDate}
                onChange={(event) => setEndDate(event.target.value)}
                required={endRequired}
                disabled={saving}
              />
            </label>
          </div>
          {endDate && (
            <label className="grid gap-1.5 text-xs font-medium">
              Separation reason
              <FormTextarea
                value={separationReason}
                onChange={(event) => setSeparationReason(event.target.value)}
                required
                maxLength={500}
                disabled={saving}
              />
            </label>
          )}
          <p className="m-0 text-xs text-muted-foreground">
            Leave the end date blank if employment is ongoing. These dates are
            saved to the payroll employment record.
          </p>
          <label className="grid gap-1.5 text-xs font-medium">
            Verification reason
            <FormTextarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              minLength={3}
              maxLength={500}
              disabled={saving}
            />
          </label>
        </>
      )}
    </ConfirmationDialog>
  )
}

/** Employee calculations and the selected employee breakdown. */
export function RunEmployeesTab({
  details,
}: {
  details: PayrollRunDetailsState
}) {
  const {
    selectedItem,
    setSelectedItem,
    breakdownRef,
    summary,
    itemSearch,
    setItemSearch,
    items,
    approvals,
    employeeColumns,
    employeeColumnCount,
    returnToRunRef,
    runBodyRef,
  } = details
  const account = usePortalAccount()
  const [reviewingCompensation, setReviewingCompensation] = useState<{
    allowance?: string
  } | null>(null)
  const [changedItemId, setChangedItemId] = useState<string | null>(null)
  const [verifyingEmployment, setVerifyingEmployment] = useState(false)
  const [verifiedItemId, setVerifiedItemId] = useState<string | null>(null)
  const release = details.run.data?.period.isBenefitRelease

  return (
    <>
      {selectedItem && (
        <>
          <div>
            <Button
              type="button"
              variant="link"
              className="-ml-4"
              onClick={() => {
                setSelectedItem(null)
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to employees
            </Button>
          </div>
          <div
            ref={breakdownRef}
            tabIndex={-1}
            role="group"
            aria-label={`${selectedItem.employeeName} calculation breakdown`}
          >
            {details.runId &&
              details.run.data?.status === "APPROVED" &&
              selectedItem.components.some(
                ({ metadata }) => metadata?.taxMethod === "TERMINATION",
              ) && (
                <PayrollForm2316Review
                  key={selectedItem.id}
                  runId={details.runId}
                  employeeId={selectedItem.employeeId}
                  canManage={details.canManage}
                />
              )}
            {changedItemId === selectedItem.id && (
              <p role="status" className="m-0 text-xs text-muted-foreground">
                Payroll input saved. Recalculate the payroll run to use the
                updated inputs.
              </p>
            )}
            <PayrollItemBreakdown
              item={selectedItem}
              employmentVerified={verifiedItemId === selectedItem.id}
              onVerifyEmployment={
                details.canRecalculate &&
                canUseAdminPage(account, "payroll-compensation", "read")
                  ? () => setVerifyingEmployment(true)
                  : undefined
              }
              runId={details.runId}
              revision={summary?.revision}
              onRecalculate={
                details.canRecalculate
                  ? () => details.setConfirmRecalculate(true)
                  : undefined
              }
              onReviewCompensation={
                canUseAdminPage(account, "payroll-compensation", "read")
                  ? (allowance) => setReviewingCompensation({ allowance })
                  : undefined
              }
              additionalEvidence={
                !approvals &&
                details.canManage &&
                details.runId &&
                details.run.data &&
                !details.run.data.transitionTargetRunId &&
                ["DRAFT", "CALCULATED", "REJECTED"].includes(
                  details.run.data.status,
                ) && (
                  <>
                    {!details.run.data.period.isBenefitRelease && (
                      <PayrollFinalPayForm
                        key={`final-pay-${selectedItem.employeeId}`}
                        runId={details.runId}
                        employeeId={selectedItem.employeeId}
                        endDate={details.run.data.period.endDate}
                      />
                    )}
                    {!release && (
                      <PayrollBenefitForm
                        showFinancialVerification
                        key={`benefit-${selectedItem.employeeId}`}
                        runId={details.runId}
                        employeeId={selectedItem.employeeId}
                        year={details.run.data.period.startDate.slice(0, 4)}
                        onSaved={() => setChangedItemId(selectedItem.id)}
                      />
                    )}
                  </>
                )
              }
            />
            {verifyingEmployment && (
              <VerifyEmploymentDialog
                employeeId={selectedItem.employeeId}
                employeeName={selectedItem.employeeName}
                payrollPeriod={details.run.data?.period}
                onClose={() => setVerifyingEmployment(false)}
                onVerified={() => {
                  setVerifiedItemId(selectedItem.id)
                  setVerifyingEmployment(false)
                }}
              />
            )}
            {reviewingCompensation && (
              <CompensationPanel
                key={selectedItem.employeeId}
                focusAllowanceLineage={reviewingCompensation.allowance}
                employeeId={selectedItem.employeeId}
                canManage={
                  canManagePayroll(account) &&
                  canUseAdminPage(account, "payroll-compensation", "edit")
                }
                onClose={() => setReviewingCompensation(null)}
                onSaved={() => {
                  setChangedItemId(selectedItem.id)
                  setReviewingCompensation(null)
                }}
              />
            )}
          </div>
        </>
      )}
      {summary && (
        <SidePanelSection
          title="Employee calculations"
          className={selectedItem ? "hidden" : undefined}
          action={
            <span className="text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
              Revision {summary.revision}
            </span>
          }
        >
          <SearchField
            label="Search employees in this run"
            value={itemSearch}
            maxLength={100}
            onChange={(event) => {
              setItemSearch(event.target.value)
              items.setPage(1)
              setSelectedItem(null)
            }}
            placeholder="Search employee…"
            containerClassName="w-full"
          />
          <ResponsiveDataTable
            label="Employee payroll calculations"
            aria-busy={items.loading}
            className={approvals ? "overflow-x-auto" : undefined}
          >
            <ResponsiveDataTableHeader rowClassName={employeeColumns}>
              <ResponsiveDataTableColumnHeader>
                Employee
              </ResponsiveDataTableColumnHeader>
              {approvals ? (
                <>
                  <ResponsiveDataTableColumnHeader className="text-right">
                    Gross Pay
                  </ResponsiveDataTableColumnHeader>
                  <ResponsiveDataTableColumnHeader className="text-right">
                    Deductions
                  </ResponsiveDataTableColumnHeader>
                  <ResponsiveDataTableColumnHeader className="text-right">
                    Net Pay
                  </ResponsiveDataTableColumnHeader>
                  <ResponsiveDataTableColumnHeader className="text-center">
                    Status
                  </ResponsiveDataTableColumnHeader>
                </>
              ) : (
                <>
                  <ResponsiveDataTableColumnHeader>
                    Review
                  </ResponsiveDataTableColumnHeader>
                  <ResponsiveDataTableColumnHeader
                    className={`text-right ${itemNetColumn}`}
                  >
                    Known net
                  </ResponsiveDataTableColumnHeader>
                  <ResponsiveDataTableColumnHeader
                    className={`text-right ${itemGrossColumn}`}
                  >
                    Known gross
                  </ResponsiveDataTableColumnHeader>
                </>
              )}
              <ResponsiveDataTableColumnHeader
                className={approvals ? "text-center" : undefined}
              >
                {approvals ? (
                  "Details"
                ) : (
                  <span className="sr-only">Open calculation</span>
                )}
              </ResponsiveDataTableColumnHeader>
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {items.error ? (
                <ResponsiveDataTableRow>
                  <ResponsiveDataTableCell
                    aria-colspan={employeeColumnCount}
                    className="p-4 text-xs text-[color:var(--portal-danger,#a02d42)]"
                  >
                    <span role="alert">{items.error}</span>
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              ) : items.loading ? (
                <DataTableSkeletonRows
                  label="employee results"
                  rows={3}
                  rowClassName={`${employeeColumns} min-h-[48px] py-2`}
                  cellClassNames={
                    approvals
                      ? [
                          "",
                          "text-right",
                          "text-right",
                          "text-right",
                          "text-center",
                          "text-center",
                        ]
                      : ["", "", itemNetColumn, itemGrossColumn, ""]
                  }
                />
              ) : items.rows.length === 0 ? (
                <DataTableEmptyRow colSpan={employeeColumnCount}>
                  No employee results in this calculation revision.
                </DataTableEmptyRow>
              ) : (
                items.rows.map((item) => (
                  <ResponsiveDataTableRow
                    key={item.id}
                    className={`${employeeColumns} min-h-[48px] border-b border-[color:var(--portal-border,#eceef1)] py-2 text-[11px] last:border-0`}
                  >
                    <ResponsiveDataTableCell className="min-w-0">
                      <span className="block font-semibold [overflow-wrap:anywhere]">
                        {item.employeeName}
                      </span>
                      <span
                        className={
                          approvals
                            ? "mt-0.5 block text-[10px] text-[color:var(--portal-muted-foreground,#738096)] [overflow-wrap:anywhere]"
                            : "mt-0.5 block text-[10px] text-[color:var(--portal-muted-foreground,#738096)]"
                        }
                      >
                        {item.employeeNumber}
                      </span>
                    </ResponsiveDataTableCell>
                    {approvals ? (
                      <>
                        <ResponsiveDataTableCell className={approvalAmountCell}>
                          {formatMoney(item.grossAmount)}
                        </ResponsiveDataTableCell>
                        <ResponsiveDataTableCell className={approvalAmountCell}>
                          {formatMoney(item.deductionsAmount)}
                        </ResponsiveDataTableCell>
                        <ResponsiveDataTableCell className={approvalAmountCell}>
                          {formatMoney(item.netAmount)}
                        </ResponsiveDataTableCell>
                        <ResponsiveDataTableCell className="text-center">
                          <Pill tone={itemStatusTone(item.status)}>
                            {itemStatusLabel(item.status)}
                          </Pill>
                        </ResponsiveDataTableCell>
                      </>
                    ) : (
                      <>
                        <ResponsiveDataTableCell>
                          <Pill tone={itemStatusTone(item.status)}>
                            {itemStatusLabel(item.status)}
                          </Pill>
                        </ResponsiveDataTableCell>
                        <ResponsiveDataTableCell
                          className={`text-right tabular-nums ${itemNetColumn}`}
                        >
                          {formatMoney(item.netAmount)}
                        </ResponsiveDataTableCell>
                        <ResponsiveDataTableCell
                          className={`text-right tabular-nums ${itemGrossColumn}`}
                        >
                          {formatMoney(item.grossAmount)}
                        </ResponsiveDataTableCell>
                      </>
                    )}
                    <ResponsiveDataTableCell
                      className={approvals ? "flex justify-center" : undefined}
                    >
                      <Button
                        type="button"
                        variant="rowAction"
                        size={null}
                        aria-label={
                          approvals
                            ? `View employee calculation details for ${item.employeeName}`
                            : `View ${item.employeeName} calculation`
                        }
                        onClick={(event) => {
                          returnToRunRef.current = {
                            button: event.currentTarget,
                            scrollTop: runBodyRef.current?.scrollTop ?? 0,
                          }
                          setSelectedItem(item)
                        }}
                      >
                        {approvals ? (
                          <>
                            <Eye size={15} aria-hidden="true" />
                            <HoverTooltip>
                              View employee calculation details
                            </HoverTooltip>
                          </>
                        ) : (
                          <ChevronRight size={15} aria-hidden="true" />
                        )}
                      </Button>
                    </ResponsiveDataTableCell>
                  </ResponsiveDataTableRow>
                ))
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
          {items.footer && (
            <TablePaginationFooter
              {...items.footer}
              label="Employee calculation pages"
              itemLabel="employees"
              onPageChange={items.setPage}
            />
          )}
        </SidePanelSection>
      )}
    </>
  )
}
