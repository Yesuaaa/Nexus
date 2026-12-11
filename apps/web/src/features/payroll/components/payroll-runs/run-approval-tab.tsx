"use client"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Pill, type PillTone } from "@/components/ui/pill"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { formatPayrollTimestampDate } from "../../model/period-format"
import type { PayrollRun } from "../../api/payroll-runs-api"
import type { PayrollRunDetailsState } from "../../hooks/use-payroll-run-details"
import { approvalTimestamp, formatMoney } from "../../model/payroll-run-view"
import { LeftOutEmployees } from "./left-out-employees"

const approvalEventTones: Readonly<Partial<Record<string, PillTone>>> = {
  PAYROLL_SUBMITTED: "info",
  PAYROLL_RESUBMITTED: "info",
  PAYROLL_APPROVED: "success",
  PAYROLL_REJECTED: "danger",
}

/** Submission, approval review and approval history. */
export function RunApprovalTab({
  details,
  data,
}: {
  details: PayrollRunDetailsState
  data: PayrollRun
}) {
  const {
    approvals,
    selectedRevision,
    submission,
    canManage,
    eligible,
    reviewIsCurrent,
    pending,
    openApproval,
    selfApproval,
    displayedHistoryEvents,
  } = details

  return (
    <>
      {approvals && selectedRevision && (
        <>
          <SidePanelSection title="Submission">
            <DetailList>
              <DetailItem label="Submitted by">
                {submission?.actorName ?? submission?.actorId ?? "—"}
              </DetailItem>
              <DetailItem label="Submitted at">
                {submission
                  ? approvalTimestamp.format(new Date(submission.createdAt))
                  : "—"}
              </DetailItem>
              <DetailItem label="Submission ID">
                <span className="font-mono text-[10px]">
                  {submission?.id ?? "—"}
                </span>
              </DetailItem>
            </DetailList>
          </SidePanelSection>
          <SidePanelSection title="Financial summary">
            <div className="grid gap-2">
              <div>
                <p className="m-0 text-[10px] font-semibold tracking-[0.08em] text-[color:var(--portal-muted-foreground,#738096)] uppercase">
                  Net pay for approval
                </p>
                <p className="m-0 mt-1 text-2xl leading-tight font-medium tabular-nums">
                  {formatMoney(selectedRevision.netTotal)}
                </p>
              </div>
              <DetailList>
                <DetailItem label="Gross pay">
                  <span className="tabular-nums">
                    {formatMoney(selectedRevision.grossTotal)}
                  </span>
                </DetailItem>
                <DetailItem label="Deductions">
                  <span className="tabular-nums">
                    {formatMoney(selectedRevision.deductionsTotal)}
                  </span>
                </DetailItem>
              </DetailList>
            </div>
          </SidePanelSection>
          <LeftOutEmployees employees={selectedRevision.leftOutEmployees} />
        </>
      )}
      {selectedRevision && !approvals && (
        <SidePanelSection title="Approval review">
          <DetailList>
            <DetailItem label="Revision">
              {selectedRevision.revision} · {selectedRevision.id}
            </DetailItem>
            <DetailItem label="Prepared by">
              {data.createdBy.fullName ?? data.createdBy.id}
            </DetailItem>
            <DetailItem label="Calculated by">
              {selectedRevision.createdBy?.fullName ??
                selectedRevision.createdBy?.id}
            </DetailItem>
          </DetailList>
          {canManage &&
            data.status === "CALCULATED" &&
            (eligible && reviewIsCurrent ? (
              <Button
                size="sm"
                disabled={pending}
                onClick={() => openApproval("submit")}
              >
                Submit for Approval
              </Button>
            ) : (
              <Alert>
                {!reviewIsCurrent
                  ? "Select the current revision to submit it."
                  : "Resolve all employee calculation issues before submitting."}
              </Alert>
            ))}
        </SidePanelSection>
      )}
      {approvals &&
        canManage &&
        data.status === "PENDING_APPROVAL" &&
        !reviewIsCurrent && (
          <Alert>Select the submitted revision to make a decision.</Alert>
        )}
      {approvals &&
        canManage &&
        data.status === "PENDING_APPROVAL" &&
        reviewIsCurrent &&
        selfApproval && (
          <Alert>
            The preparer and calculation author cannot approve this revision.
          </Alert>
        )}
      {data.calculationHistory.some(
        (revision) => revision.approvalEvents?.length,
      ) && (
        <SidePanelSection title="Approval history">
          {approvals ? (
            displayedHistoryEvents.map(({ revision, event }) => (
              <DetailList key={event.id}>
                <DetailItem label="Revision">{revision.revision}</DetailItem>
                <DetailItem label="Status">
                  <Pill tone={approvalEventTones[event.action] ?? "neutral"}>
                    {approvalActionLabel(event.action).replace(
                      /^./,
                      (character) => character.toUpperCase(),
                    )}
                  </Pill>
                </DetailItem>
                <DetailItem label="Created by">
                  {event.actorName ?? event.actorId}
                </DetailItem>
                <DetailItem label="Date">
                  {approvalTimestamp.format(new Date(event.createdAt))}
                </DetailItem>
                {event.reason && (
                  <DetailItem label="Reason">{event.reason}</DetailItem>
                )}
              </DetailList>
            ))
          ) : (
            <DetailList>
              {displayedHistoryEvents.map(({ revision, event }) => (
                <DetailItem
                  key={event.id}
                  label={`Revision ${revision.revision} · ${approvalActionLabel(event.action)}`}
                >
                  <span>
                    {event.actorName ?? event.actorId} ·{" "}
                    {approvals
                      ? approvalTimestamp.format(new Date(event.createdAt))
                      : formatPayrollTimestampDate(event.createdAt)}
                  </span>
                  {event.reason && (
                    <p className="m-0 mt-1 text-left text-[11px] font-normal text-[color:var(--portal-secondary-text,#52627a)]">
                      Reason: {event.reason}
                    </p>
                  )}
                </DetailItem>
              ))}
            </DetailList>
          )}
        </SidePanelSection>
      )}
    </>
  )
}

function approvalActionLabel(action: string) {
  return action
    .replace(/^PAYROLL_/, "")
    .replaceAll("_", " ")
    .toLowerCase()
}
