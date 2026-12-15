"use client"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Form } from "@/components/ui/form"
import { FormTextarea } from "@/components/ui/form-input"
import { Pill } from "@/components/ui/pill"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
  useSidePanel,
} from "@/components/ui/side-panel"
import type { AttendanceAdjustment } from "../api/attendance-api"
import { attendanceDate } from "../model/attendance"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import { useAsyncResource } from "@/lib/use-async-resource"

export function AttendanceAdjustmentReviewPanel({
  request,
  decision,
  zone,
  pending,
  error,
  onClose,
  onSubmit,
  verifying = false,
  readOnly,
}: {
  request: AttendanceAdjustment
  decision: "APPROVED" | "REJECTED" | null
  zone: string
  pending: boolean
  error: string
  onClose: () => void
  onSubmit: (note: string) => Promise<boolean>
  verifying?: boolean
  readOnly?: boolean
}) {
  const panel = useSidePanel(onClose)
  const [note, setNote] = useState("")
  const account = usePortalAccount()
  const canViewClassification =
    hasPermission(account, Permissions.PAYROLL_READ) &&
    canUseAdminPage(account, "payroll-settings", "read")
  const classification = useAsyncResource(
    async (signal) => {
      const query = new URLSearchParams({
        employeeId: request.employeeId,
        start: request.proposedStartedAt,
        end: request.proposedEndedAt,
      })
      return apiRequest<{
        review: string | null
        segments: {
          workDate: string
          classification: string
          eligibility: string
          restDay: boolean | null
          holidays: { id: string; name?: string; classification: string }[]
        }[]
      }>(`/api/payroll/settings/work-classification?${query}`, { signal })
    },
    [request.id],
    { enabled: canViewClassification && request.type === "OVERTIME" },
  )
  const readOnlyView = readOnly ?? decision === null
  const approving = decision === "APPROVED"
  const statusTone =
    request.status === "APPROVED"
      ? "success"
      : request.status === "REJECTED"
        ? "danger"
        : request.status === "VERIFIED"
          ? "info"
          : "warning"
  const statusLabel =
    request.status === "VERIFIED"
      ? "Verified — awaiting HR"
      : request.status.charAt(0) + request.status.slice(1).toLowerCase()
  const requestTitle =
    request.type === "OVERTIME" ? "Overtime request" : "Attendance correction"
  const workflowNote = verifying
    ? "Verification sends this request to HR for final approval."
    : request.status === "VERIFIED"
      ? "This request has been verified by the Department Head and is awaiting HR's final decision."
      : request.type === "OVERTIME"
        ? "Overtime approval records approved minutes without modifying attendance timestamps."
        : "Attendance changes are applied only after final approval."

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
      fallbackFocus={() =>
        document.getElementById(`attendance-adjustment-actions-${request.id}`)
      }
    >
      <SidePanelHeader
        title={
          readOnlyView
            ? requestTitle
            : `${verifying ? "Verify" : approving ? "Approve" : "Reject"} ${request.type === "OVERTIME" ? "overtime" : "attendance correction"}`
        }
        description={
          readOnlyView
            ? `Submitted by ${request.employee.fullName}.`
            : `Review ${request.employee.fullName}'s request before recording your decision.`
        }
        closeLabel="Close request details"
        closeDisabled={pending}
      />
      <Form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={async (event) => {
          event.preventDefault()
          if (pending || readOnlyView) return
          const saved = await onSubmit(note)
          if (saved) panel.close()
        }}
      >
        <SidePanelBody>
          {error && <Alert>{error}</Alert>}
          <SidePanelSection title="Request summary">
            <DetailList>
              <DetailItem label="Employee">
                {request.employee.fullName}
              </DetailItem>
              {request.type === "OVERTIME" && (
                <DetailItem label="Requested duration">
                  {request.overtimeMinutes} minutes
                </DetailItem>
              )}
              {request.type === "CORRECTION" && (
                <DetailItem label="Attendance source">
                  {request.sessionId
                    ? "Session correction"
                    : "Missing attendance"}
                </DetailItem>
              )}
              <DetailItem label="Request type">
                {request.type === "OVERTIME"
                  ? "Overtime"
                  : "Attendance correction"}
              </DetailItem>
              <DetailItem label="Status">
                <Pill tone={statusTone}>{statusLabel}</Pill>
              </DetailItem>
              <DetailItem
                label={
                  request.type === "OVERTIME"
                    ? "Overtime period"
                    : "Requested clock times"
                }
              >
                <span className="block">
                  {attendanceDate(request.proposedStartedAt, zone)}
                </span>
                <span className="mt-1 block">
                  {attendanceDate(request.proposedEndedAt, zone)}
                </span>
              </DetailItem>
              <DetailItem label="Reason">
                <span className="whitespace-pre-wrap text-[color:var(--portal-muted-foreground,#65718a)]">
                  {request.reason}
                </span>
              </DetailItem>
              {request.reviewNote && (
                <DetailItem label="Review">
                  <span className="whitespace-pre-wrap text-[color:var(--portal-muted-foreground,#65718a)]">
                    {request.reviewNote}
                  </span>
                  <span className="mt-1 block text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                    Reviewed by{" "}
                    {request.reviewedBy?.fullName ?? "Authorized reviewer"}
                  </span>
                </DetailItem>
              )}
              {request.verificationNote && (
                <DetailItem label="Department verification">
                  {request.verificationNote}
                </DetailItem>
              )}
            </DetailList>
            <p className="m-0 text-xs leading-relaxed break-words text-[color:var(--portal-secondary-text,#52627a)]">
              {workflowNote}
            </p>
          </SidePanelSection>
          {request.type === "OVERTIME" && canViewClassification && (
            <SidePanelSection title="Work classification">
              {classification.loading && <p>Loading classification…</p>}
              {classification.error && <Alert>{classification.error}</Alert>}
              {!classification.loading &&
                !classification.error &&
                classification.data?.review && (
                  <Pill tone="warning">
                    {classification.data.review.replaceAll("_", " ")}
                  </Pill>
                )}
              {!classification.loading &&
                !classification.error &&
                classification.data?.segments.map((segment, index) => (
                  <DetailList key={`${segment.workDate}-${index}`}>
                    <DetailItem label="Work date">
                      {segment.workDate}
                    </DetailItem>
                    <DetailItem label="Classification">
                      <Pill
                        tone={
                          segment.classification.includes("REVIEW") ||
                          segment.classification.includes("UNAVAILABLE") ||
                          segment.classification.includes("UNCONFIRMED") ||
                          segment.classification.includes("CONFLICT")
                            ? "warning"
                            : "info"
                        }
                      >
                        {segment.classification.replaceAll("_", " ")}
                      </Pill>
                    </DetailItem>
                    <DetailItem label="Eligibility">
                      {segment.eligibility.replaceAll("_", " ")}
                    </DetailItem>
                    <DetailItem label="Schedule">
                      {segment.restDay === null
                        ? "Unavailable"
                        : segment.restDay
                          ? "Rest day"
                          : "Working day"}
                    </DetailItem>
                    <DetailItem label="Holidays">
                      {segment.holidays.length
                        ? segment.holidays
                            .map(
                              (holiday) =>
                                `${holiday.name ?? "Holiday"} (${holiday.classification.replaceAll("_", " ")})`,
                            )
                            .join(", ")
                        : "No matching holiday recorded"}
                    </DetailItem>
                  </DetailList>
                ))}
            </SidePanelSection>
          )}
          {!readOnlyView && (
            <SidePanelSection
              title="Review note"
              className="border-t border-[color:var(--portal-border,#eceef1)] pt-5"
            >
              <label className="grid gap-2 text-xs">
                Review note
                <FormTextarea
                  aria-label="Review note"
                  required
                  minLength={5}
                  maxLength={2000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Explain the decision for the audit trail"
                />
              </label>
            </SidePanelSection>
          )}
        </SidePanelBody>
        <SidePanelFooter>
          {readOnlyView ? (
            <SidePanelButton
              variant="secondary"
              disabled={pending}
              onClick={() => panel.close()}
            >
              Done
            </SidePanelButton>
          ) : (
            <>
              <SidePanelButton
                variant="secondary"
                disabled={pending}
                onClick={() => panel.close()}
              >
                Cancel
              </SidePanelButton>
              <SidePanelButton
                type="submit"
                variant={approving ? "primary" : "danger"}
                disabled={pending}
              >
                {pending ? "Saving…" : "Confirm decision"}
              </SidePanelButton>
            </>
          )}
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}
