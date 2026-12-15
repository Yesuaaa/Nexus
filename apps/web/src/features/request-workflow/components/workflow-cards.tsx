"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { useWorkflowFilePreview } from "@/features/request-workflow/hooks/use-workflow-file-preview"
import { Form } from "@/components/ui/form"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

import Link from "next/link"
import Image from "next/image"
import { Suspense, useRef, useState } from "react"
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  Check,
  CreditCard,
  Download,
  FileText,
  FileSignature,
  ReceiptText,
  Rocket,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react"
import { sileo } from "@/lib/toast"
import { attachmentAccept } from "./attachment-preview"
import { RequirementResponseForm } from "./requirement-response-form"
import { XenditCheckout } from "./xendit-checkout"
import { BookingReference } from "./booking-reference"
import { DateInput } from "@/components/ui/date-input"
import {
  meetingInputValue,
  meetingIso,
} from "@/features/request-conversations/model/meeting-time"

export function getConsultationMeetingUrl(location: string) {
  try {
    const url = new URL(location)
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null
  } catch {
    return null
  }
}

export function ConsultationLocation({
  location,
  className,
  showJoinButton = true,
  label = "Join consultation",
}: {
  location: string
  className?: string
  showJoinButton?: boolean
  label?: string
}) {
  const href = getConsultationMeetingUrl(location)
  if (href && showJoinButton)
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "inline-flex w-fit items-center justify-center rounded-lg px-3 py-2 text-[10px] font-semibold no-underline shadow-[0_4px_10px_rgb(32_63_140_/_18%)] transition-colors",
          buttonTones.brand,
          className,
        )}
      >
        {label}
      </a>
    )
  return (
    <span className={cn("break-words", className)}>
      {href ? "Online meeting" : location}
    </span>
  )
}
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { humanizeEnum } from "@/lib/format"
import { buttonTones } from "@/components/ui/button-variants"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { cn } from "@/lib/utils"
import { downloadWorkflowFile } from "../api/workflow-api"
import type { WorkflowControls } from "../hooks/use-request-workflow"
import type {
  Workflow,
  WorkflowEvent,
  WorkflowFile,
  WorkflowQuotation,
  WorkflowRequirement,
} from "../model/workflow"
import {
  ConversationWorkflowCard,
  WorkflowCard,
  WorkflowField,
  QuotationApproverField,
  workflowButton,
  workflowInput,
  workflowMoney,
} from "./workflow-primitives"
import { useCurrentTime } from "@/lib/use-current-time"
import {
  canRespondToQuotation,
  isReturnedByApprover,
  paymentRefundLabel,
} from "../model/workflow"
import { errorMessage } from "@/lib/error-message"

type CardProps = {
  workflow: Workflow
  controls: WorkflowControls
  onPrepareQuotation?: () => void
  readOnly?: boolean
}

export function FileSubmissionCard({
  file,
  requestId,
  className,
  booking,
}: {
  file: WorkflowFile
  requestId: string
  className?: string
  booking?: Workflow["request"]
}) {
  const [downloading, setDownloading] = useState(false)
  const isImage = file.mimeType.startsWith("image/")
  const isVideo = file.mimeType.startsWith("video/")
  const isMedia = isImage || isVideo
  const previewUrl = useWorkflowFilePreview(requestId, file.id, isMedia)

  return (
    <div
      className={cn(
        isMedia
          ? "w-fit max-w-[min(100%,22rem)] overflow-hidden rounded-xl border border-[color:var(--portal-border,#dce4ef)] bg-[var(--portal-control-surface,#f8fafd)]"
          : "w-[min(100%,22rem)] rounded-xl border border-[color:var(--portal-border,#dce4ef)] bg-[var(--portal-control-surface,#f1f3f7)] p-2",
        className,
      )}
    >
      {booking && (
        <BookingReference
          serviceName={booking.serviceName}
          reference={booking.referenceNumber || booking.id}
          className={
            isMedia
              ? "mx-0 mb-2 px-3 pt-3 pr-[72px]"
              : "mx-0 mb-2 px-2 pr-[72px]"
          }
        />
      )}
      {previewUrl ? (
        isImage ? (
          <Image
            src={previewUrl}
            alt={file.name}
            width={960}
            height={640}
            unoptimized
            className="block h-auto max-h-[min(50dvh,18rem)] max-w-full w-auto object-contain"
          />
        ) : (
          <video
            controls
            preload="metadata"
            className="block h-auto max-h-[min(50dvh,18rem)] max-w-full w-auto bg-[#101828]"
          >
            <source src={previewUrl} type={file.mimeType} />
            Your browser does not support video playback.
          </video>
        )
      ) : null}
      <div
        className={
          isMedia
            ? "flex min-w-0 items-center gap-3 p-2.5"
            : "flex min-w-0 items-center gap-3"
        }
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--portal-selected,#dfe7f5)] text-[color:var(--portal-selected-text,#203f8c)]">
          <FileText size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-xs font-semibold text-[color:var(--portal-foreground,#182235)]">
            {file.name}
          </p>
          <p className="mt-0.5 mb-0 text-[11px] text-[color:var(--portal-muted-foreground,#6d7b91)]">
            {isVideo ? "Video · " : isImage ? "Image · " : "File · "}
            {Math.max(1, Math.ceil(file.size / 1024))} KB
          </p>
        </div>
        <Button
          aria-label={`Download ${file.name}`}
          variant="outline"
          className="size-9 shrink-0 rounded-full border-0 bg-transparent p-0 text-[color:var(--portal-secondary-text,#52627a)] hover:bg-[var(--portal-selected,#dfe7f5)] hover:text-[color:var(--portal-selected-text,#203f8c)]"
          disabled={downloading}
          onClick={async () => {
            setDownloading(true)
            try {
              await downloadWorkflowFile(requestId, file)
            } catch (reason) {
              sileo.error({
                title: "Couldn't download file",
                description: errorMessage(reason, "Try again."),
              })
            } finally {
              setDownloading(false)
            }
          }}
        >
          <Download size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export function AttachedFile({
  fileId,
  workflow,
}: {
  fileId: string | null
  workflow: Workflow
}) {
  const file = workflow.files.find((item) => item.id === fileId)
  return file ? (
    <FileSubmissionCard file={file} requestId={workflow.request.id} />
  ) : null
}

const submittedFormFiles = new WeakMap<
  HTMLFormElement,
  { file: File; id: string }
>()

async function resolveFormFile(
  form: HTMLFormElement,
  controls: WorkflowControls,
) {
  const file =
    form.querySelector<HTMLInputElement>('input[type="file"]')?.files?.[0]
  if (!file) return ""
  const previous = submittedFormFiles.get(form)
  if (previous?.file === file) return previous.id
  const uploaded = await controls.attach(file, true)
  if (!uploaded) return null
  submittedFormFiles.set(form, { file, id: uploaded.id })
  return uploaded.id
}

export function WorkflowFileSelect({
  workflow,
  name = "fileId",
  required = false,
  controls,
}: {
  workflow: Workflow
  name?: string
  required?: boolean
  controls?: WorkflowControls
}) {
  const account = usePortalAccount()
  const [selected, setSelected] = useState("")
  const [uploaded, setUploaded] = useState<File | null>(null)
  const uploadInput = useRef<HTMLInputElement>(null)
  const files = workflow.files.filter((file) => file.uploaderId === account.id)
  if (controls)
    return (
      <span className="grid gap-2">
        <input
          ref={uploadInput}
          type="file"
          name={`${name}Upload`}
          aria-label="Upload document"
          accept={attachmentAccept}
          disabled={controls.busy}
          className="sr-only"
          required={required}
          onChange={(event) => {
            const input = event.currentTarget
            const file = input.files?.[0]
            if (!file) return
            if (
              !file.size ||
              file.size > 5 * 1024 * 1024 ||
              !attachmentAccept
                .split(",")
                .some((extension) =>
                  file.name.toLowerCase().endsWith(extension),
                )
            ) {
              sileo.error({
                title: "Choose a supported document",
                description:
                  "Select a nonempty PDF, Word, PNG, JPEG or text file up to 5 MB.",
              })
              input.value = ""
              setUploaded(null)
              return
            }
            setUploaded(file)
          }}
        />
        {uploaded ? (
          <span className="flex min-w-0 items-center gap-3 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-canvas,#f6f8fc)] px-3 py-2">
            <FileText
              size={20}
              className="shrink-0 text-[color:var(--portal-selected-text,#203f8c)]"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-[color:var(--portal-foreground,#182235)]">
                {uploaded.name}
              </span>
              <span className="block text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
                {Math.max(1, Math.ceil(uploaded.size / 1024))} KB · Ready to
                submit
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              aria-label={`Remove ${uploaded.name}`}
              disabled={controls.busy}
              className="size-9 shrink-0 border-0 bg-transparent p-0"
              onClick={() => {
                setSelected("")
                setUploaded(null)
                if (uploadInput.current) uploadInput.current.value = ""
              }}
            >
              <X size={16} aria-hidden="true" />
            </Button>
          </span>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={controls.busy}
            className="h-11 w-fit gap-2 border-[color:var(--portal-border,#d8e1ef)] px-4 text-xs text-[color:var(--portal-selected-text,#203f8c)]"
            onClick={() => uploadInput.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            {controls.busy ? "Uploading…" : "Upload document"}
          </Button>
        )}
        <span
          role="status"
          className="text-[11px] font-normal text-[color:var(--portal-secondary-text,#52627a)]"
        >
          {controls.busy
            ? "Uploading or saving…"
            : "PDF, Word, PNG, JPEG or text. Up to 5 MB."}
        </span>
      </span>
    )
  return (
    <span className="grid gap-2">
      <select
        name={name}
        required={required}
        className={workflowInput}
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
      >
        <option value="">
          {required ? "Select an attached file" : "No attachment"}
        </option>
        {files.map((file) => (
          <option key={file.id} value={file.id}>
            {file.name}
          </option>
        ))}
      </select>
    </span>
  )
}

export function RequirementRequestCard({
  requirement,
  workflow,
  controls,
  readOnly,
}: CardProps & { requirement: WorkflowRequirement }) {
  const writable =
    !readOnly &&
    !["CANCELLED", "DECLINED", "ACTIVE_PROJECT", "ON_HOLD"].includes(
      workflow.state,
    )
  // The response form already holds the returned text and files.
  const responding =
    writable &&
    workflow.permissions.isClient &&
    requirement.status === "REQUESTED"
  return (
    <section className="my-3 w-full min-w-0 max-w-[390px] overflow-hidden rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] shadow-[0_3px_12px_rgb(18_36_73_/_8%)]">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-[var(--portal-brand,#203f8c)] px-4 py-3 text-white">
        <h3 className="m-0 flex min-w-0 items-center gap-2 text-xs font-semibold">
          <ClipboardCheck size={15} className="shrink-0" aria-hidden="true" />
          Additional information
        </h3>
        <Pill
          tone={
            requirement.status === "COMPLETED"
              ? "success"
              : requirement.status === "REQUESTED"
                ? "warning"
                : "info"
          }
        >
          {humanizeEnum(requirement.status)}
        </Pill>
      </header>
      <div className="flex min-w-0 flex-col gap-3 p-4 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)] [overflow-wrap:anywhere]">
        <BookingReference
          serviceName={workflow.request.serviceName}
          reference={workflow.request.referenceNumber || workflow.request.id}
        />
        <h4 className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
          {requirement.title}
        </h4>
        {requirement.status === "REQUESTED" && (
          <Pill tone="neutral">
            {workflow.permissions.isClient && writable
              ? requirement.mandatory
                ? "Action required"
                : "Response requested"
              : "Awaiting client response"}
          </Pill>
        )}
        {requirement.details && (
          <p className="m-0 whitespace-pre-wrap">{requirement.details}</p>
        )}
        {workflow.permissions.manage &&
          requirement.status === "REQUESTED" &&
          writable && (
            <div className="flex items-start gap-2 rounded-lg border border-[color:var(--portal-border,#e0e6ef)] bg-[var(--portal-control-surface,#f5f6f9)] p-3 text-[color:var(--portal-foreground,#203047)]">
              <Clock3
                size={14}
                className="mt-0.5 shrink-0 text-[color:var(--portal-selected-text,#203f8c)]"
                aria-hidden="true"
              />
              <span>
                Client can submit a written response and up to 5 supporting
                files.
              </span>
            </div>
          )}
        {!responding && requirement.submission && (
          <p className="m-0 whitespace-pre-wrap rounded-lg border border-[color:var(--portal-border,#e0e6ef)] bg-[var(--portal-control-surface,#f5f7fa)] p-3">
            {requirement.submission}
          </p>
        )}
        {!responding &&
          (requirement.fileIds?.length
            ? requirement.fileIds
            : requirement.fileId
              ? [requirement.fileId]
              : []
          ).map((fileId) => (
            <AttachedFile key={fileId} fileId={fileId} workflow={workflow} />
          ))}
        {requirement.reviewNote && (
          <p className="m-0 text-[11px]">Review: {requirement.reviewNote}</p>
        )}
        {responding && (
          <RequirementResponseForm
            requirement={requirement}
            workflowFiles={workflow.files}
            controls={controls}
          />
        )}
        {workflow.permissions.manage &&
          requirement.status === "SUBMITTED" &&
          writable && (
            <Form
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                const button = (event.nativeEvent as SubmitEvent).submitter
                await controls.act({
                  type: "REVIEW_REQUIREMENT",
                  requirementId: requirement.id,
                  approve:
                    button instanceof HTMLButtonElement &&
                    button.value === "approve",
                  note: String(data.get("note") || ""),
                })
              }}
            >
              <WorkflowField label="Review note">
                {/* A textarea, so Enter cannot press "Mark complete". */}
                <FormTextarea name="note" rows={2} maxLength={2000} />
              </WorkflowField>
              <div className="flex flex-wrap gap-2">
                <Button
                  name="decision"
                  value="approve"
                  variant="brand"
                  className={workflowButton}
                  disabled={controls.busy}
                >
                  Mark complete
                </Button>
                <Button
                  name="decision"
                  value="reject"
                  variant="outline"
                  className={workflowButton}
                  disabled={controls.busy}
                >
                  Request changes
                </Button>
              </div>
            </Form>
          )}
        {workflow.permissions.isClient &&
          requirement.status === "SUBMITTED" && (
            <p
              role="status"
              className="m-0 rounded-lg bg-[var(--portal-selected,#edf2fb)] p-3 text-xs text-[color:var(--portal-selected-text,#294a9b)]"
            >
              Your response is awaiting department review. You can submit
              changes if it is returned.
            </p>
          )}
      </div>
    </section>
  )
}

export function ConsultationSchedulingCard({
  consultation,
  workflow,
  controls,
  readOnly,
}: CardProps & { consultation: Workflow["consultations"][number] }) {
  const { formatDateTime, formatTime, timeZone } = useDatePreferences()

  const now = useCurrentTime()
  const [rescheduling, setRescheduling] = useState(false)
  const rescheduleEvent = workflow.events
    .filter(
      (event) =>
        event.entityId === consultation.id &&
        [
          "CONSULTATION_RESCHEDULE_REQUESTED",
          "CONSULTATION_RESCHEDULE_CONFIRMED",
          "CONSULTATION_RESCHEDULE_DECLINED",
        ].includes(event.type),
    )
    .at(-1)
  const pendingReschedule =
    rescheduleEvent?.type === "CONSULTATION_RESCHEDULE_REQUESTED"
      ? rescheduleEvent
      : null
  const preferredTime =
    pendingReschedule?.summary.match(
      /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/,
    )?.[0] || consultation.startsAt
  return (
    <WorkflowCard
      title="Consultation"
      status={consultation.status}
      icon={CalendarDays}
    >
      <BookingReference
        serviceName={workflow.request.serviceName}
        reference={workflow.request.referenceNumber || workflow.request.id}
        className="mx-0 px-0 pr-[72px]"
      />
      <p className="m-0 font-medium text-[color:var(--portal-foreground,#182235)]">
        {formatDateTime(consultation.startsAt)}
      </p>
      <p className="m-0">
        Until {formatTime(consultation.endsAt)} ·{" "}
        <ConsultationLocation
          location={consultation.location}
          showJoinButton={consultation.status === "SCHEDULED"}
        />
      </p>
      {consultation.notes && (
        <p className="m-0 whitespace-pre-wrap">{consultation.notes}</p>
      )}
      {pendingReschedule && consultation.status === "SCHEDULED" && (
        <div className="flex flex-col gap-5 rounded-xl border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-selected,#edf2fb)] p-5">
          <p className="m-0 text-xs font-semibold text-[color:var(--portal-selected-text,#294a9b)]">
            Reschedule requested · Awaiting department response
          </p>
          <div className="space-y-2 text-xs leading-6">
            <p className="m-0">
              <span className="font-medium">Preferred time: </span>
              {formatDateTime(preferredTime)}
            </p>
            <p className="m-0 whitespace-pre-wrap">
              <span className="font-medium">Reason: </span>
              {pendingReschedule.summary
                .replace(
                  /^Client requested a consultation reschedule to \S+\.\s*/,
                  "",
                )
                .replace(
                  / The existing schedule remains in place until the department confirms a replacement\.$/,
                  "",
                )}
            </p>
            <p className="m-0 text-[color:var(--portal-muted-foreground,#738096)]">
              The current schedule stays in place until a replacement is
              confirmed.
            </p>
          </div>
          {!readOnly &&
            workflow.permissions.manage &&
            [
              "CONSULTATION",
              "QUOTATION_PENDING",
              "CLIENT_APPROVAL",
              "REVISION_REQUESTED",
            ].includes(workflow.state) && (
              <Form
                // The typed times would mean other moments in another zone.
                key={`${pendingReschedule.id}:${timeZone}`}
                className="grid gap-5 border-t border-[color:var(--portal-border,#d8e1ef)] pt-5"
                onSubmit={async (event) => {
                  event.preventDefault()
                  const data = new FormData(event.currentTarget)
                  const submitter = (event.nativeEvent as SubmitEvent).submitter
                  const approve =
                    !(submitter instanceof HTMLButtonElement) ||
                    submitter.value !== "decline"
                  await controls.act({
                    type: "RESPOND_CONSULTATION_RESCHEDULE",
                    consultationId: consultation.id,
                    requestEventId: pendingReschedule.id,
                    approve,
                    startsAt: approve
                      ? meetingIso(data.get("startsAt"), timeZone)
                      : "",
                    endsAt: approve
                      ? meetingIso(data.get("endsAt"), timeZone)
                      : "",
                    location: String(data.get("location") || ""),
                    note: String(data.get("note") || ""),
                  })
                }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <WorkflowField label="Replacement start">
                    <DateInput
                      type="datetime-local"
                      name="startsAt"
                      required
                      defaultValue={meetingInputValue(preferredTime, timeZone)}
                      timeZone={timeZone}
                      title={`Time zone: ${timeZone}`}
                      className={workflowInput}
                    />
                  </WorkflowField>
                  <WorkflowField label="Replacement end">
                    <DateInput
                      type="datetime-local"
                      name="endsAt"
                      required
                      defaultValue={meetingInputValue(
                        new Date(
                          new Date(preferredTime).getTime() +
                            new Date(consultation.endsAt).getTime() -
                            new Date(consultation.startsAt).getTime(),
                        ),
                        timeZone,
                      )}
                      timeZone={timeZone}
                      title={`Time zone: ${timeZone}`}
                      className={workflowInput}
                    />
                  </WorkflowField>
                </div>
                <WorkflowField label="Meeting link or location">
                  <FormInput
                    name="location"
                    required
                    maxLength={1000}
                    defaultValue={consultation.location}
                  />
                </WorkflowField>
                <WorkflowField label="Response to client (required when declining)">
                  <FormTextarea name="note" rows={2} maxLength={2000} />
                </WorkflowField>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={controls.busy}
                    variant="brand"
                    className={workflowButton}
                  >
                    Confirm
                  </Button>
                  <Button
                    type="submit"
                    value="decline"
                    formNoValidate
                    variant="outline"
                    disabled={controls.busy}
                    className={`${workflowButton} text-[color:var(--portal-danger,#bc3649)]`}
                  >
                    Decline
                  </Button>
                </div>
              </Form>
            )}
        </div>
      )}
      {!readOnly &&
        workflow.permissions.isClient &&
        !pendingReschedule &&
        consultation.status === "SCHEDULED" &&
        [
          "CONSULTATION",
          "QUOTATION_PENDING",
          "CLIENT_APPROVAL",
          "REVISION_REQUESTED",
        ].includes(workflow.state) &&
        (rescheduling ? (
          <Form
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              if (
                await controls.act({
                  type: "REQUEST_CONSULTATION_RESCHEDULE",
                  consultationId: consultation.id,
                  startsAt: meetingIso(data.get("startsAt"), timeZone),
                  note: String(data.get("note")),
                })
              )
                setRescheduling(false)
            }}
          >
            <WorkflowField label="Preferred date and time">
              <DateInput
                key={timeZone}
                type="datetime-local"
                name="startsAt"
                required
                timeZone={timeZone}
                title={`Time zone: ${timeZone}`}
                className={workflowInput}
              />
            </WorkflowField>
            <WorkflowField label="Reason for rescheduling">
              <FormTextarea name="note" required maxLength={2000} rows={2} />
            </WorkflowField>
            <p className="m-0 text-xs">
              Your current schedule remains until the department confirms a
              replacement.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={controls.busy}
                variant="brand"
                className={workflowButton}
              >
                Request reschedule
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={controls.busy}
                onClick={() => setRescheduling(false)}
                className={`${workflowButton} text-[color:var(--portal-selected-text,#294a9b)]`}
              >
                Keep schedule
              </Button>
            </div>
          </Form>
        ) : (
          <Button
            variant="outline"
            className={workflowButton}
            disabled={controls.busy}
            onClick={() => setRescheduling(true)}
          >
            Request reschedule
          </Button>
        ))}
      {!readOnly &&
        workflow.permissions.manage &&
        consultation.status === "SCHEDULED" &&
        [
          "CONSULTATION",
          "QUOTATION_PENDING",
          "CLIENT_APPROVAL",
          "REVISION_REQUESTED",
        ].includes(workflow.state) && (
          <div className="flex flex-wrap gap-2 border-t border-[color:var(--portal-border,#e1e6ee)] pt-4">
            <Button
              variant="brand"
              className={workflowButton}
              disabled={
                controls.busy || new Date(consultation.startsAt).getTime() > now
              }
              onClick={() =>
                void controls.act({
                  type: "COMPLETE_CONSULTATION",
                  consultationId: consultation.id,
                })
              }
            >
              Mark as complete
            </Button>
            <Button
              variant="outline"
              className={`${workflowButton} text-[color:var(--portal-danger,#bc3649)] hover:text-[color:var(--portal-danger,#a42f40)]`}
              disabled={controls.busy}
              onClick={() =>
                void controls.act({
                  type: "CANCEL_CONSULTATION",
                  consultationId: consultation.id,
                })
              }
            >
              Cancel
            </Button>
          </div>
        )}
    </WorkflowCard>
  )
}

export function QuotationProposalCard({
  quotation,
  workflow,
  controls,
  onPrepareQuotation,
  readOnly,
}: CardProps & { quotation: WorkflowQuotation }) {
  const { formatDateTime } = useDatePreferences()

  const now = useCurrentTime()
  const [confirmed, setConfirmed] = useState(false)
  const [changingApprover, setChangingApprover] = useState(false)
  const [returning, setReturning] = useState(false)
  const latest = quotation.id === workflow.quotations.at(-1)?.id
  const valid = new Date(quotation.validUntil).getTime() > now
  const respond = !readOnly && canRespondToQuotation(workflow, quotation, now)
  const limits = workflow.checkoutLimits
  const paymentRemaining = quotation.paymentRemaining ?? quotation.paymentDue
  const remaining = Number(paymentRemaining)
  const acceptanceError =
    !workflow.paymentRequired || remaining === 0
      ? ""
      : quotation.currency !== "PHP"
        ? "Have Billing record the remaining commencement payment against an invoice in the booking currency before accepting."
        : limits && remaining < limits.min
          ? "The remaining payment is below the card minimum. Contact Billing to pay the balance against an invoice before accepting."
          : limits && remaining > limits.max
            ? "Ask the department head for a quotation with a deposit within the card payment limits."
            : !workflow.checkoutMode
              ? "Payment checkout is unavailable. You can accept once it is available."
              : ""
  const internal = workflow.internal
  const canReassignApprover =
    !readOnly &&
    workflow.permissions.manage &&
    workflow.state === "QUOTATION_PENDING" &&
    quotation.status === "PENDING_INTERNAL" &&
    latest &&
    valid &&
    internal?.approvers.length
  const canReviewInternally =
    !readOnly &&
    workflow.permissions.approveQuotation &&
    quotation.status === "PENDING_INTERNAL" &&
    latest &&
    workflow.state === "QUOTATION_PENDING"
  const returnedByApprover = isReturnedByApprover(workflow, quotation)
  return (
    <section className="my-3 w-full max-w-[400px] overflow-hidden rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] shadow-[0_3px_12px_rgb(18_36_73_/_8%)]">
      <header className="flex items-center justify-between gap-3 bg-[var(--portal-brand,#203f8c)] px-4 py-3 text-white">
        <h3
          aria-label={`Quotation · version ${quotation.version}`}
          className="m-0 flex items-center gap-2 text-xs font-semibold"
        >
          <ReceiptText size={15} aria-hidden="true" />
          Quotation · v{quotation.version}
        </h3>
        <Pill
          tone={
            respond
              ? "warning"
              : quotation.status === "ACCEPTED"
                ? "success"
                : quotation.status === "DECLINED"
                  ? "danger"
                  : "info"
          }
        >
          {respond ? "Action required" : humanizeEnum(quotation.status)}
        </Pill>
      </header>
      <div className="space-y-3 p-4 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
        <BookingReference
          label="Quotation reference"
          serviceName={workflow.request.serviceName}
          reference={workflow.request.referenceNumber || workflow.request.id}
        />
        <div>
          <p className="m-0 text-[10px] font-semibold tracking-wide text-[color:var(--portal-muted-foreground,#8791a2)]">
            SCOPE
          </p>
          <p className="m-0 whitespace-pre-wrap text-[color:var(--portal-foreground,#182235)]">
            {quotation.scope}
          </p>
        </div>
        <div>
          <p className="m-0 text-[10px] font-semibold tracking-wide text-[color:var(--portal-muted-foreground,#8791a2)]">
            DELIVERABLES
          </p>
          <ul className="my-0 pl-4">
            {quotation.deliverables.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[230px] border-collapse text-[11px]">
            <caption className="sr-only">Pricing breakdown</caption>
            <thead>
              <tr className="border-b border-[color:var(--portal-border,#e1e6ee)] text-left">
                <th className="pb-2 font-medium">Item</th>
                <th className="px-2 pb-2 text-right font-medium">Qty</th>
                <th className="pb-2 text-right font-medium">Unit price</th>
              </tr>
            </thead>
            <tbody>
              {quotation.lineItems.map((item, index) => (
                <tr key={index}>
                  <td className="py-1.5">{item.description}</td>
                  <td className="px-2 py-1.5 text-right">{item.quantity}</td>
                  <td className="py-1.5 text-right">
                    {workflowMoney(item.unitPrice, quotation.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-xl bg-[var(--portal-selected,#edf2fb)] p-3">
          <p className="m-0 flex justify-between gap-3 font-semibold text-[color:var(--portal-selected-text,#203f8c)]">
            <span>Total</span>
            <span>{workflowMoney(quotation.total, quotation.currency)}</span>
          </p>
          <p className="m-0 mt-2 flex justify-between gap-3 border-t border-[color:var(--portal-border,#d6dfec)] pt-2 text-[color:var(--portal-foreground,#203047)]">
            <span>Due before commencement</span>
            <strong>
              {workflowMoney(quotation.paymentDue, quotation.currency)}
            </strong>
          </p>
          {respond && paymentRemaining !== quotation.paymentDue && (
            <p className="m-0 mt-2 flex justify-between gap-3 text-[color:var(--portal-foreground,#203047)]">
              <span>Remaining after invoice payments</span>
              <strong>
                {workflowMoney(paymentRemaining, quotation.currency)}
              </strong>
            </p>
          )}
        </div>
        <dl className="m-0 grid grid-cols-2 gap-3 rounded-xl border border-[color:var(--portal-border,#e0e6ef)] bg-[var(--portal-control-surface,#f5f6f9)] p-3">
          <div>
            <dt className="text-[10px]">Estimated timeline</dt>
            <dd className="m-0 whitespace-pre-wrap text-[color:var(--portal-foreground,#182235)]">
              {quotation.timeline}
            </dd>
          </div>
          <div>
            <dt className="text-[10px]">Valid until</dt>
            <dd className="m-0 text-[color:var(--portal-foreground,#182235)]">
              {formatDateTime(quotation.validUntil)}
              {!valid && quotation.status === "SENT" ? " · Expired" : ""}
            </dd>
          </div>
          <div className="col-span-2 border-t border-[color:var(--portal-border,#dce3ee)] pt-2">
            <dt className="text-[10px]">Payment terms</dt>
            <dd className="m-0 whitespace-pre-wrap text-[color:var(--portal-foreground,#182235)]">
              {quotation.paymentTerms}
            </dd>
          </div>
        </dl>
        {quotation.decisionNote && (
          <p className="m-0 rounded-lg bg-[var(--portal-control-surface,#f5f7fa)] p-3 whitespace-pre-wrap">
            {quotation.decisionNote}
          </p>
        )}
        {!readOnly && latest && quotation.status === "REVISION_REQUESTED" && (
          <div className="!mt-4 flex flex-col gap-3 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-selected,#edf2fb)] p-4">
            <p className="m-0 font-medium text-[color:var(--portal-selected-text,#294a9b)]">
              {returnedByApprover
                ? workflow.permissions.manage
                  ? "The approver returned this quotation. Prepare a revised quotation."
                  : "Returned to the department. You can review the revised quotation here."
                : workflow.permissions.manage
                  ? "The client requested changes. Prepare a revised quotation for review."
                  : workflow.permissions.isClient
                    ? "Your revision request is awaiting a revised quotation from the department."
                    : "The client requested changes. The department is preparing a revised quotation."}
            </p>
            {workflow.permissions.manage && onPrepareQuotation && (
              <Button
                type="button"
                variant="brand"
                className={`${workflowButton} self-start`}
                disabled={controls.busy}
                onClick={onPrepareQuotation}
              >
                Prepare revised quotation
              </Button>
            )}
          </div>
        )}
        {respond && (
          <Form
            className="-mx-4 !mt-5 space-y-3 border-t border-[color:var(--portal-border,#e1e6ee)] px-4 pt-3"
            onSubmit={async (event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const button = (event.nativeEvent as SubmitEvent).submitter
              const decision =
                button instanceof HTMLButtonElement ? button.value : ""
              if (decision === "ACCEPT" && acceptanceError) return
              if (decision === "ACCEPT" || decision === "REVISE")
                await controls.act({
                  type: "RESPOND_QUOTATION",
                  quotationId: quotation.id,
                  decision,
                  note: String(data.get("note") || ""),
                })
            }}
          >
            <WorkflowField label="Decision note or requested revisions">
              <FormTextarea name="note" rows={2} maxLength={2000} />
            </WorkflowField>
            <label className="flex items-start gap-2 text-[11px]">
              <Checkbox
                name="confirmation"
                required
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-1"
              />
              <span>
                I have reviewed this quotation and confirm my selected decision.
                Only these buttons record formal approval.
              </span>
            </label>
            {acceptanceError && (
              <p role="status" className="m-0">
                {acceptanceError}
              </p>
            )}
            <div className="grid gap-2">
              <Button
                value="ACCEPT"
                variant="brand"
                className={`${workflowButton} gap-2`}
                disabled={
                  controls.busy || !confirmed || Boolean(acceptanceError)
                }
              >
                <Check size={14} aria-hidden="true" />
                Accept quotation
              </Button>
              <Button
                value="REVISE"
                variant="outline"
                className={workflowButton}
                disabled={controls.busy || !confirmed}
              >
                Request revision
              </Button>
            </div>
          </Form>
        )}
        {canReviewInternally &&
          (returning ? (
            <Form
              className="space-y-2"
              onSubmit={async (event) => {
                event.preventDefault()
                const note = String(
                  new FormData(event.currentTarget).get("note") || "",
                ).trim()
                if (!note) {
                  sileo.error({ title: "Say what needs to change" })
                  return
                }
                await controls.act({
                  type: "RETURN_QUOTATION",
                  quotationId: quotation.id,
                  note,
                })
              }}
            >
              <WorkflowField label="What needs to change?">
                <FormTextarea name="note" rows={3} maxLength={2000} required />
              </WorkflowField>
              <p className="m-0 text-[11px]">
                Only the department sees this note. The client is not notified.
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className={workflowButton}
                  disabled={controls.busy}
                  onClick={() => setReturning(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="brand"
                  className={workflowButton}
                  disabled={controls.busy}
                >
                  Return quotation
                </Button>
              </div>
            </Form>
          ) : (
            <div className="grid gap-2">
              {valid ? (
                <Button
                  variant="brand"
                  className={workflowButton}
                  disabled={controls.busy}
                  onClick={() =>
                    void controls.act({
                      type: "APPROVE_QUOTATION",
                      quotationId: quotation.id,
                    })
                  }
                >
                  Approve and send quotation
                </Button>
              ) : (
                <p role="status" className="m-0">
                  This quotation expired before it was approved. Return it so
                  the department can set a new date.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                className={workflowButton}
                disabled={controls.busy}
                onClick={() => setReturning(true)}
              >
                Return for changes
              </Button>
            </div>
          ))}
        {!readOnly &&
          workflow.permissions.manage &&
          latest &&
          quotation.status === "SENT" &&
          onPrepareQuotation && (
            <div className="-mx-4 !mt-5 border-t border-[color:var(--portal-border,#e1e6ee)] px-4 pt-3">
              <Button
                type="button"
                variant="outline"
                className={workflowButton}
                disabled={controls.busy}
                onClick={onPrepareQuotation}
              >
                Create new version
              </Button>
            </div>
          )}
        {!readOnly &&
          quotation.status === "PENDING_INTERNAL" &&
          !workflow.permissions.approveQuotation && (
            <p className="m-0 text-[11px]">
              Awaiting the assigned quotation approver.
            </p>
          )}
        {Boolean(canReassignApprover) &&
          internal &&
          (changingApprover ? (
            <Form
              className="space-y-2"
              onSubmit={async (event) => {
                event.preventDefault()
                const selectedId = new FormData(event.currentTarget).get(
                  "quotationApproverId",
                )
                if (typeof selectedId !== "string" || !selectedId) return
                if (
                  selectedId === internal.quotationApproverId ||
                  (await controls.act({
                    type: "ASSIGN_APPROVERS",
                    quotationApproverId: selectedId,
                  }))
                )
                  setChangingApprover(false)
              }}
            >
              <QuotationApproverField
                approvers={internal.approvers}
                selectedId={internal.quotationApproverId}
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={controls.busy}
                  onClick={() => setChangingApprover(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="brand" disabled={controls.busy}>
                  Save approver
                </Button>
              </div>
            </Form>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={controls.busy}
              onClick={() => setChangingApprover(true)}
            >
              Change approver
            </Button>
          ))}
      </div>
    </section>
  )
}

export function ApprovalConfirmationCard({ workflow }: { workflow: Workflow }) {
  const { formatDateTime } = useDatePreferences()

  const approval = workflow.approval
  if (!approval) return null
  const quotation = workflow.quotations.find(
    (item) => item.id === approval.quotationId,
  )
  return (
    <WorkflowCard
      title="Quotation formally accepted"
      status="APPROVED"
      icon={ShieldCheck}
    >
      <BookingReference
        serviceName={workflow.request.serviceName}
        reference={workflow.request.referenceNumber || workflow.request.id}
        className="mx-0 px-0 pr-[72px]"
      />
      <div className="flex gap-3">
        <ShieldCheck
          size={22}
          aria-hidden="true"
          className="shrink-0 text-[color:var(--portal-selected-text,#203f8c)]"
        />
        <div>
          <p className="m-0">
            {workflow.request.client.fullName || "The client"} accepted
            quotation version {quotation?.version || "—"} for{" "}
            <strong>{workflowMoney(approval.amount, approval.currency)}</strong>
            .
          </p>
          <p className="mt-1 mb-0 text-[10px]">
            {formatDateTime(approval.approvedAt)} · Approval recorded for
            account {approval.approvedById}
          </p>
        </div>
      </div>
    </WorkflowCard>
  )
}

export function AgreementCard({ workflow, controls, readOnly }: CardProps) {
  const agreement = workflow.agreement
  if (!agreement) return null
  const writable =
    !readOnly &&
    ["AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION"].includes(
      workflow.state,
    )
  return (
    <WorkflowCard
      title="Service agreement"
      status={agreement.status}
      icon={FileSignature}
    >
      <BookingReference
        serviceName={workflow.request.serviceName}
        reference={workflow.request.referenceNumber || workflow.request.id}
        className="mx-0 px-0 pr-[72px]"
      />
      <p className="m-0">
        {workflow.approval
          ? "The client's quotation acceptance confirms the service agreement. No separate signature is required."
          : "An agreement is optional for this service."}
      </p>
      <AttachedFile fileId={agreement.documentFileId} workflow={workflow} />
      {(workflow.permissions.manage || workflow.permissions.verifyPayment) &&
        writable &&
        agreement.status === "PENDING" && (
          <Form
            className="flex flex-col gap-2"
            onSubmit={async (event) => {
              event.preventDefault()
              const fileId = await resolveFormFile(
                event.currentTarget,
                controls,
              )
              if (!fileId) return
              await controls.act({
                type: "ATTACH_AGREEMENT",
                fileId,
              })
            }}
          >
            <WorkflowField label="Agreement document" asGroup>
              <WorkflowFileSelect
                workflow={workflow}
                controls={controls}
                required
              />
            </WorkflowField>
            <Button
              variant="outline"
              className={workflowButton}
              disabled={controls.busy}
            >
              Attach agreement document
            </Button>
          </Form>
        )}
      <AttachedFile fileId={agreement.signedFileId} workflow={workflow} />
      {workflow.permissions.isClient && agreement.status === "SUBMITTED" && (
        <p
          role="status"
          className="m-0 rounded-lg bg-[var(--portal-selected,#edf2fb)] p-3 text-xs text-[color:var(--portal-selected-text,#294a9b)]"
        >
          Your signed agreement is awaiting department review.
        </p>
      )}
      {workflow.permissions.isClient &&
        writable &&
        agreement.documentFileId &&
        agreement.status === "PENDING" && (
          <Form
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              const fileId = await resolveFormFile(
                event.currentTarget,
                controls,
              )
              if (!fileId) return
              await controls.act({
                type: "SIGN_AGREEMENT",
                fileId,
              })
            }}
          >
            <WorkflowField label="Signed agreement" asGroup>
              <WorkflowFileSelect
                workflow={workflow}
                controls={controls}
                required
              />
            </WorkflowField>
            <Button
              variant="brand"
              className={workflowButton}
              disabled={controls.busy}
            >
              Submit signed agreement
            </Button>
          </Form>
        )}
      {workflow.permissions.manage &&
        writable &&
        agreement.status === "SUBMITTED" && (
          <Form
            className="grid gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const button = (event.nativeEvent as SubmitEvent).submitter
              await controls.act({
                type: "REVIEW_AGREEMENT",
                approve:
                  button instanceof HTMLButtonElement &&
                  button.value === "approve",
                note: String(data.get("note") || ""),
              })
            }}
          >
            <WorkflowField label="Agreement review note">
              <FormTextarea name="note" rows={2} maxLength={2000} />
            </WorkflowField>
            <div className="flex flex-wrap gap-2">
              <Button
                value="approve"
                variant="brand"
                className={workflowButton}
                disabled={controls.busy}
              >
                Approve agreement
              </Button>
              <Button
                value="reject"
                variant="outline"
                className={workflowButton}
                disabled={controls.busy}
              >
                Return agreement
              </Button>
            </div>
          </Form>
        )}
    </WorkflowCard>
  )
}

export function PaymentVerificationCard({
  workflow,
  controls,
  readOnly,
}: CardProps) {
  const payment = workflow.payment
  if (!payment) return null
  // Nothing to pay and nothing asked for.
  if (!payment.mandatory && Number(payment.amount) === 0) return null
  const writable =
    !readOnly &&
    ["AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION"].includes(
      workflow.state,
    )
  const hostedCheckout =
    workflow.checkoutMode === "xendit-test" ||
    workflow.checkoutMode === "xendit-live"
  const canCheckout =
    hostedCheckout &&
    payment.currency === "PHP" &&
    (!workflow.checkoutLimits ||
      (Number(payment.amount) >= workflow.checkoutLimits.min &&
        Number(payment.amount) <= workflow.checkoutLimits.max))
  const pending = payment.status !== "VERIFIED"
  const refundLabel = paymentRefundLabel(payment)
  const optional = pending && !payment.mandatory
  return (
    <ConversationWorkflowCard
      title="Payment requirement"
      icon={CreditCard}
      status={
        <Pill
          tone={
            refundLabel
              ? "warning"
              : optional
                ? "neutral"
                : pending
                  ? "warning"
                  : "success"
          }
        >
          {refundLabel ??
            (optional ? "Not required" : pending ? "Pending" : "Paid")}
        </Pill>
      }
    >
      <BookingReference
        serviceName={workflow.request.serviceName}
        reference={workflow.request.referenceNumber || workflow.request.id}
      />
      <div className="rounded-xl bg-[var(--portal-selected,#edf2fb)] p-3">
        <p className="m-0 flex items-center justify-between gap-3 font-semibold text-[color:var(--portal-selected-text,#203f8c)]">
          <span>Amount</span>
          <span>{workflowMoney(payment.amount, payment.currency)}</span>
        </p>
      </div>
      {!payment.mandatory && (
        <p className="m-0">
          No mandatory commencement payment for this service.
        </p>
      )}
      {!pending && payment.reference && (
        <p className="m-0">Reference: {payment.reference}</p>
      )}
      {refundLabel && (
        <p role="status" className="m-0">
          Refunded{" "}
          {workflowMoney(payment.refundedAmount ?? "0.00", payment.currency)}.
          {writable &&
            workflow.state === "AGREEMENT_PAYMENT_PENDING" &&
            " Contact Billing to settle any remaining commencement balance against an invoice."}
        </p>
      )}
      {!pending && !refundLabel && payment.sandbox && (
        <p
          role="status"
          className="m-0 rounded-lg bg-[var(--portal-success-surface,#ecfdf3)] p-3 text-xs text-[color:var(--portal-success,#067647)]"
        >
          Test payment completed.
        </p>
      )}
      {workflow.permissions.isClient &&
        writable &&
        payment.mandatory &&
        pending &&
        (canCheckout ? (
          <Suspense>
            <XenditCheckout
              requestId={workflow.request.id}
              controls={controls}
              isTest={workflow.checkoutMode === "xendit-test"}
            />
          </Suspense>
        ) : workflow.checkoutMode === "local-simulator" &&
          payment.status === "PENDING" &&
          payment.currency === "PHP" &&
          Number(payment.amount) > 0 ? (
          <div>
            <p className="m-0">Local test payment. No money will be charged.</p>
            <Button
              type="button"
              variant="brand"
              className={workflowButton}
              disabled={controls.busy}
              onClick={() =>
                void controls.act({ type: "COMPLETE_SANDBOX_PAYMENT" })
              }
            >
              {controls.busy ? "Processing payment." : "Simulate payment"}
            </Button>
            {controls.error && <p role="alert">{controls.error}</p>}
          </div>
        ) : (
          <p role="status" className="m-0">
            {payment.currency !== "PHP"
              ? "This payment requires a PHP quotation. Contact your account manager."
              : hostedCheckout
                ? "This deposit is outside the card payment limits. Contact your account manager."
                : "Payment checkout is currently unavailable."}
          </p>
        ))}
    </ConversationWorkflowCard>
  )
}

export function ProjectActivationCard({ workflow }: { workflow: Workflow }) {
  if (!workflow.project || workflow.state !== "ACTIVE_PROJECT") return null
  const projectHref = workflow.permissions.isClient
    ? `/projects/${encodeURIComponent(workflow.project.id)}`
    : `/project-workspace/${encodeURIComponent(
        workflow.project.workspaceId ?? workflow.project.id,
      )}`
  return (
    <ConversationWorkflowCard
      title="Your project is active"
      icon={Rocket}
      status={<Pill tone="success">Active</Pill>}
    >
      <BookingReference
        serviceName={workflow.request.serviceName}
        reference={workflow.request.referenceNumber || workflow.request.id}
      />
      <p className="m-0 font-semibold [overflow-wrap:anywhere] text-[color:var(--portal-foreground,#182235)]">
        {workflow.project.name}
      </p>
      <Button asChild variant="brand" className={`${workflowButton} w-full`}>
        <Link href={projectHref}>View Project</Link>
      </Button>
    </ConversationWorkflowCard>
  )
}

export function SystemStatusUpdate({
  event,
  booking,
}: {
  event: WorkflowEvent
  booking?: Workflow["request"]
}) {
  return (
    <div className="mx-auto my-3 w-fit max-w-full rounded-xl bg-[var(--portal-selected,#edf2fb)] px-3 py-1.5 text-center text-[11px] leading-5 text-[color:var(--portal-selected-text,#294a9b)]">
      <div className="relative min-w-0">
        {booking && (
          <p className="my-0 font-semibold [overflow-wrap:anywhere]">
            {booking.serviceName} ({booking.referenceNumber || booking.id})
          </p>
        )}
        <p className="my-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {event.summary}
        </p>
      </div>
    </div>
  )
}

export function hasConversationWorkflowCard(
  event: WorkflowEvent,
  workflow: Workflow,
) {
  if (event.type === "WORKFLOW_CANCELLED") return true
  if (event.type === "APPROVAL_CONFIRMED") return false
  if (
    !event.entityId ||
    workflow.events.filter((item) => item.entityId === event.entityId).at(-1)
      ?.id !== event.id
  )
    return false
  return (
    workflow.requirements.some((item) => item.id === event.entityId) ||
    workflow.files.some((item) => item.id === event.entityId) ||
    workflow.consultations.some((item) => item.id === event.entityId) ||
    workflow.quotations.some((item) => item.id === event.entityId) ||
    (workflow.agreement?.id === event.entityId &&
      (workflow.agreement.status !== "APPROVED" ||
        !workflow.approval ||
        Boolean(workflow.payment))) ||
    (workflow.payment?.id === event.entityId &&
      !workflow.events.some(
        (item) => item.entityId === workflow.agreement?.id,
      )) ||
    (workflow.project?.id === event.entityId &&
      workflow.state === "ACTIVE_PROJECT")
  )
}

export function WorkflowEventCard({
  event,
  workflow,
  controls,
  onPrepareQuotation,
  readOnly = false,
}: CardProps & {
  event: WorkflowEvent
}) {
  if (event.type === "WORKFLOW_CANCELLED")
    return <SystemStatusUpdate event={event} booking={workflow.request} />
  if (event.type === "APPROVAL_CONFIRMED") return null
  const historical =
    readOnly || ["CANCELLED", "DECLINED"].includes(workflow.state)
  const latest =
    !event.entityId ||
    workflow.events.filter((item) => item.entityId === event.entityId).at(-1)
      ?.id === event.id
  if (!latest) return null
  const requirement = workflow.requirements.find(
    (item) => item.id === event.entityId,
  )
  if (requirement)
    return (
      <RequirementRequestCard
        requirement={requirement}
        workflow={workflow}
        controls={controls}
        readOnly={historical}
      />
    )
  const file = workflow.files.find((item) => item.id === event.entityId)
  if (file)
    return (
      <>
        <FileSubmissionCard
          file={file}
          requestId={workflow.request.id}
          booking={workflow.request}
        />
      </>
    )
  const consultation = workflow.consultations.find(
    (item) => item.id === event.entityId,
  )
  if (consultation)
    return (
      <ConsultationSchedulingCard
        consultation={consultation}
        workflow={workflow}
        controls={controls}
        readOnly={historical}
      />
    )
  const quotation = workflow.quotations.find(
    (item) => item.id === event.entityId,
  )
  if (quotation)
    return (
      <QuotationProposalCard
        onPrepareQuotation={onPrepareQuotation}
        quotation={quotation}
        workflow={workflow}
        controls={controls}
        readOnly={historical}
      />
    )
  if (workflow.agreement?.id === event.entityId)
    return (
      <div className="space-y-3">
        {(workflow.agreement.status !== "APPROVED" || !workflow.approval) && (
          <AgreementCard
            workflow={workflow}
            controls={controls}
            readOnly={historical}
          />
        )}
        {workflow.payment && (
          <div data-workflow-payment={workflow.payment.id}>
            <PaymentVerificationCard
              workflow={workflow}
              controls={controls}
              readOnly={historical}
            />
          </div>
        )}
      </div>
    )
  if (workflow.payment?.id === event.entityId)
    return (
      <>
        {!workflow.events.some(
          (item) => item.entityId === workflow.agreement?.id,
        ) && (
          <div data-workflow-payment={workflow.payment.id}>
            <PaymentVerificationCard
              workflow={workflow}
              controls={controls}
              readOnly={historical}
            />
          </div>
        )}
      </>
    )
  if (workflow.project?.id === event.entityId)
    return (
      <>
        <ProjectActivationCard workflow={workflow} />
      </>
    )
  return null
}
