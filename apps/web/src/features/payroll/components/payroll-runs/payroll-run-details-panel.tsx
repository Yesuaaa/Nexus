"use client"

import Link from "next/link"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { canUseAdminPage } from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Pill } from "@/components/ui/pill"
import { MemberRowSkeleton } from "@/components/ui/panel-loading"
import {
  SidePanelError,
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
} from "@/components/ui/side-panel"
import { formatPayrollDate } from "../../model/period-format"
import { usePayrollRunDetails } from "../../hooks/use-payroll-run-details"
import { frequencyLabel, runStatusLabel } from "../../model/payroll-run-view"
import { RunSummaryTab } from "./run-summary-tab"
import { RunApprovalTab } from "./run-approval-tab"
import { RunEmployeesTab } from "./run-employees-tab"
import { RunDialogs } from "./run-dialogs"

/** Side panel for a payroll run, or for an approval of one. */
export function PayrollRunDetailsPanel({
  runId,
  approvalRevisionId,
  canManage,
  approvals,
  refreshKey,
  onClose,
  onChanged,
}: {
  runId: string | null
  approvalRevisionId: string | null
  canManage: boolean
  approvals: boolean
  refreshKey: number
  onClose: () => void
  onChanged: () => void
}) {
  const account = usePortalAccount()
  const [tab, setTab] = useState<{ runId: string | null; value: string }>()
  const details = usePayrollRunDetails({
    runId,
    approvalRevisionId,
    canManage,
    approvals,
    refreshKey,
    onClose,
    onChanged,
  })
  const {
    closePanel,
    run,
    approvalPeriodDescription,
    approvalStatus,
    runBodyRef,
    summary,
    returnToRunRef,
    selectedItem,
    setSelectedItem,
    reviewIsCurrent,
    pending,
    openApproval,
    selfApproval,
    eligible,
  } = details

  return (
    <>
      <SidePanel
        readable
        layout="responsive"
        open={Boolean(runId)}
        onOpenChange={(open) => !open && closePanel()}
        onEscapeKeyDown={(event) => {
          if (!approvals && selectedItem) {
            event.preventDefault()
            setSelectedItem(null)
          }
        }}
      >
        {runId && (
          <>
            <SidePanelHeader
              title={
                approvals
                  ? "Approval Details"
                  : run.data?.period.cutoffLabel &&
                      /^\d{4}-(0[1-9]|1[0-2])$/.test(
                        run.data.period.cutoffLabel,
                      )
                    ? new Intl.DateTimeFormat("en-PH", {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(
                        new Date(`${run.data.period.cutoffLabel}-01T00:00:00Z`),
                      )
                    : (run.data?.period.cutoffLabel ?? "Payroll run details")
              }
              description={
                run.data
                  ? approvals
                    ? (approvalPeriodDescription ??
                      "Review the submitted payroll revision.")
                    : `${formatPayrollDate(run.data.period.startDate)} – ${formatPayrollDate(run.data.period.endDate)} · ${frequencyLabel(run.data.period.frequency)}`
                  : approvals
                    ? "Review the submitted payroll revision."
                    : "Review period results and employee calculation details."
              }
              eyebrow={
                run.data?.reference ?? (approvals ? undefined : "Payroll run")
              }
              meta={
                run.data ? (
                  <Pill
                    tone={run.data.status === "DRAFT" ? "warning" : "brand"}
                  >
                    {approvals
                      ? approvalStatus
                      : runStatusLabel(run.data.status)}
                  </Pill>
                ) : undefined
              }
            />
            <SidePanelBody ref={runBodyRef} className="pt-0">
              {run.data?.transitionTargetRunId &&
                canUseAdminPage(account, "payroll-reconciliation", "read") && (
                  <Button asChild variant="outline">
                    <Link
                      href={`/module/payroll/reconciliation?run=${encodeURIComponent(run.data.id)}&review=transition`}
                    >
                      Review transition evidence
                    </Link>
                  </Button>
                )}
              {run.loading && !run.data ? (
                <div aria-busy="true">
                  <span className="sr-only" role="status">
                    Loading payroll run…
                  </span>
                  <MemberRowSkeleton className="py-3" />
                  <MemberRowSkeleton className="py-3" />
                </div>
              ) : run.error ? (
                <SidePanelError message={run.error} onRetry={run.retry} />
              ) : run.data && approvals && !summary ? (
                <EmptyState title="No submitted revision" size="sm" />
              ) : run.data ? (
                <Tabs
                  className="min-w-0"
                  value={
                    tab?.runId === runId
                      ? tab?.value
                      : approvals
                        ? "approval"
                        : "summary"
                  }
                  onValueChange={(value) => {
                    setTab({ runId, value })
                    returnToRunRef.current = null
                    setSelectedItem(null)
                    if (runBodyRef.current) runBodyRef.current.scrollTop = 0
                  }}
                >
                  <TabsList
                    aria-label={
                      approvals
                        ? "Payroll approval sections"
                        : "Payroll run sections"
                    }
                    variant="underline"
                    className="sticky top-0 z-10 -mx-6 w-auto bg-[var(--portal-elevated,var(--background))] max-[560px]:-mx-5"
                  >
                    {!approvals && (
                      <TabsTrigger value="summary" variant="underline">
                        Summary
                      </TabsTrigger>
                    )}
                    <TabsTrigger
                      value="approval"
                      variant="underline"
                      disabled={!summary}
                    >
                      Approval
                    </TabsTrigger>
                    <TabsTrigger
                      value="employees"
                      variant="underline"
                      disabled={!summary && !run.data.period.isBenefitRelease}
                    >
                      Employees
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent
                    value="summary"
                    className="mt-5 gap-5 data-[state=active]:grid"
                  >
                    <RunSummaryTab details={details} data={run.data} />
                  </TabsContent>
                  <TabsContent
                    value="approval"
                    className="mt-5 gap-5 data-[state=active]:grid"
                  >
                    <RunApprovalTab details={details} data={run.data} />
                  </TabsContent>
                  <TabsContent
                    value="employees"
                    className="mt-5 gap-5 data-[state=active]:grid"
                  >
                    <RunEmployeesTab details={details} />
                  </TabsContent>
                </Tabs>
              ) : null}
            </SidePanelBody>
            <SidePanelFooter
              className={approvals ? "justify-between" : undefined}
            >
              {details.selectedItem && run.data && details.canRecalculate && (
                <SidePanelButton
                  disabled={pending}
                  onClick={() => details.setConfirmRecalculate(true)}
                >
                  Recalculate payroll run
                </SidePanelButton>
              )}
              {approvals &&
                canManage &&
                run.data?.status === "PENDING_APPROVAL" &&
                reviewIsCurrent && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <SidePanelButton
                      variant="danger"
                      disabled={pending}
                      onClick={() => openApproval("reject")}
                    >
                      Reject
                    </SidePanelButton>
                    {!selfApproval && (
                      <SidePanelButton
                        disabled={pending || !eligible}
                        onClick={() => openApproval("approve")}
                      >
                        Approve
                      </SidePanelButton>
                    )}
                  </div>
                )}
            </SidePanelFooter>
          </>
        )}
      </SidePanel>
      <RunDialogs details={details} />
    </>
  )
}
