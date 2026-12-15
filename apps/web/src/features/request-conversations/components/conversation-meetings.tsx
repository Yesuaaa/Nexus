"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { Form } from "@/components/ui/form"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  CalendarClock,
  CalendarDays,
  CircleX,
  CheckCircle2,
  Clock3,
  Copy,
  Link2,
  MapPin,
  Video,
} from "lucide-react"
import { sileo } from "@/lib/toast"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { Pill } from "@/components/ui/pill"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { DateInput } from "@/components/ui/date-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { WorkflowDraftFrame } from "@/features/request-workflow/components/workflow-draft-frame"
import { BookingReference } from "@/features/request-workflow/components/booking-reference"
import {
  WorkflowDraftFooter,
  draftSecondaryButton,
  draftPrimaryButton,
} from "@/features/request-workflow/components/workflow-draft-footer"
import {
  WorkflowField,
  workflowInput,
  workflowButton,
} from "@/features/request-workflow/components/workflow-primitives"
import { getConsultationMeetingUrl } from "@/features/request-workflow/components/workflow-cards"
import { humanizeEnum } from "@/lib/format"
import {
  scheduleMeeting,
  updateMeeting,
  type ConversationBooking,
  type ConversationMeeting,
  type MeetingAction,
  type MeetingSchedule,
} from "../api/request-conversations-api"
import { meetingInputValue, meetingStart } from "../model/meeting-time"
import { errorMessage } from "@/lib/error-message"

const skippedTime =
  "The clocks change on that day and this time doesn't exist. Choose another time."

/** Date and time in the person's saved time zone, as shown on the card. */
function MeetingTimeInput({
  defaultValue,
  className,
}: {
  defaultValue?: string
  className: string
}) {
  const { timeZone } = useDatePreferences()
  return (
    <DateInput
      // The typed time would mean another moment if the saved zone changed.
      key={timeZone}
      name="startsAt"
      type="datetime-local"
      required
      min={meetingInputValue(new Date(), timeZone)}
      defaultValue={defaultValue && meetingInputValue(defaultValue, timeZone)}
      timeZone={timeZone}
      title={`Time zone: ${timeZone}`}
      className={className}
    />
  )
}

function scheduleFrom(data: FormData, startsAt: Date): MeetingSchedule {
  return {
    startsAt: startsAt.toISOString(),
    endsAt: new Date(
      startsAt.getTime() + Number(data.get("duration")) * 60_000,
    ).toISOString(),
    location: String(data.get("location")),
  }
}

function ScheduleFields({ meeting }: { meeting?: ConversationMeeting }) {
  const duration = meeting
    ? (new Date(meeting.endsAt).getTime() -
        new Date(meeting.startsAt).getTime()) /
      60_000
    : 30
  return (
    <>
      <div className="grid grid-cols-1 gap-3 @[360px]:grid-cols-2">
        <WorkflowField label="Date and time">
          <MeetingTimeInput
            defaultValue={meeting?.proposedStartsAt ?? meeting?.startsAt}
            className={`${workflowInput} h-10`}
          />
        </WorkflowField>
        <WorkflowField label="Duration" asGroup>
          <Select name="duration" defaultValue={String(duration)}>
            <SelectTrigger
              aria-label="Duration"
              className={`${workflowInput} h-10 shadow-none`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([15, 30, 45, 60, 90, 120, duration])]
                .sort((a, b) => a - b)
                .map((minutes) => (
                  <SelectItem key={minutes} value={String(minutes)}>
                    {minutes} minutes
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </WorkflowField>
      </div>
      <WorkflowField label="Meeting link or location">
        <FormInput
          name="location"
          required
          maxLength={1000}
          defaultValue={meeting?.location}
          placeholder="Meeting link or office address"
          className="text-xs"
        />
      </WorkflowField>
    </>
  )
}

export function ScheduleConversationMeeting({
  conversationId,
  bookings,
  saveMeeting = scheduleMeeting,
  project = false,
  onClose,
  onSaved,
}: {
  conversationId: string
  bookings: ConversationBooking[]
  saveMeeting?: typeof scheduleMeeting
  project?: boolean
  onClose: () => void
  onSaved: (meeting: ConversationMeeting) => void
}) {
  const { timeZone } = useDatePreferences()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [bookingIds, setBookingIds] = useState<string[]>([])
  const pending = useRef<{ payload: string; id: string } | null>(null)
  const inFlight = useRef(false)
  const hasEndedBooking = bookingIds.some(
    (id) => !bookings.some((booking) => booking.id === id),
  )
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (inFlight.current || hasEndedBooking) return
    const data = new FormData(event.currentTarget)
    const startsAt = meetingStart(String(data.get("startsAt")), timeZone)
    if (!startsAt) return setError(skippedTime)
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      const input = {
        ...scheduleFrom(data, startsAt),
        notes: String(data.get("notes") || ""),
        bookingIds: [...bookingIds].sort(),
      }
      const payload = JSON.stringify(input)
      if (pending.current?.payload !== payload)
        pending.current = { payload, id: crypto.randomUUID() }
      const { meeting } = await saveMeeting(conversationId, {
        ...input,
        clientActionId: pending.current.id,
      })
      onSaved(meeting)
      sileo.success({ title: "Meeting scheduled" })
      onClose()
    } catch (reason) {
      const message = errorMessage(
        reason,
        "Couldn't schedule this meeting. Try again.",
      )
      setError(message)
      sileo.error({ title: "Meeting not scheduled", description: message })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const scheduler = (
    <WorkflowDraftFrame
      title="Schedule consultation/meeting"
      status="Draft · Not sent"
      description={
        project
          ? "Send a consultation invitation to this project chat."
          : "Arrange a consultation or meeting with the client."
      }
      onClose={onClose}
      closeDisabled={busy}
      meetingLayout
    >
      <Form
        onSubmit={(event) => void submit(event)}
        className="@container space-y-4"
      >
        <fieldset
          disabled={busy}
          className="m-0 min-w-0 space-y-4 border-0 p-0 pb-4"
        >
          {bookings.length > 0 && (
            <fieldset className="m-0 grid min-w-0 gap-2 rounded-lg border border-border p-3 text-xs">
              <legend className="font-semibold">Consultation bookings</legend>
              <p className="m-0 text-muted-foreground">
                Select the bookings this consultation applies to. Leave all
                unchecked for a general meeting.
              </p>
              {bookings.map((booking) => (
                <label key={booking.id} className="flex items-start gap-2">
                  <Checkbox
                    className="mt-0.5"
                    checked={bookingIds.includes(booking.id)}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setBookingIds((previous) =>
                        checked
                          ? [...previous, booking.id]
                          : previous.filter((id) => id !== booking.id),
                      )
                    }}
                  />
                  <span className="min-w-0 wrap-anywhere">
                    {booking.serviceName} ·{" "}
                    {booking.referenceNumber || booking.id}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {hasEndedBooking && (
            <Alert variant="text">
              A selected booking has ended.
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setBookingIds((previous) =>
                    previous.filter((id) =>
                      bookings.some((booking) => booking.id === id),
                    ),
                  )
                }
              >
                Remove ended bookings
              </Button>
            </Alert>
          )}
          <WorkflowField label="Meeting topic">
            <FormInput
              name="notes"
              maxLength={2000}
              placeholder="What would you like to discuss?"
              className="text-xs"
            />
          </WorkflowField>
          <ScheduleFields />
        </fieldset>
        {error && <Alert variant="text">{error}</Alert>}
        <WorkflowDraftFooter fullBleed>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
            className={draftSecondaryButton}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || hasEndedBooking}
            variant="brand"
            className={draftPrimaryButton}
          >
            {busy ? "Sending…" : "Send invitation"}
          </Button>
        </WorkflowDraftFooter>
      </Form>
    </WorkflowDraftFrame>
  )
  if (!project) return scheduler
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !inFlight.current) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100%-32px)] max-w-lg border-0 bg-transparent p-0 shadow-none"
      >
        <DialogTitle className="sr-only">Project consultation</DialogTitle>
        <DialogDescription className="sr-only">
          Choose a time and location to invite project chat participants.
        </DialogDescription>
        {scheduler}
      </DialogContent>
    </Dialog>
  )
}

export function ConversationMeetingCard({
  meeting,
  conversationId,
  saveMeeting = updateMeeting,
  project = false,
  isManager,
  canAct,
  canJoin = canAct,
  onSaved,
  onRefresh,
}: {
  meeting: ConversationMeeting
  conversationId: string
  saveMeeting?: typeof updateMeeting
  project?: boolean
  isManager: boolean
  canAct: boolean
  canJoin?: boolean
  onSaved: (meeting: ConversationMeeting) => void
  onRefresh: () => void
}) {
  const { formatDate, formatDateTime, formatTime, timeZone } =
    useDatePreferences()

  const [form, setForm] = useState<"reschedule" | "request" | null>(null)
  const [confirming, setConfirming] = useState<"COMPLETE" | "CANCEL" | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const inFlight = useRef(false)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    const startsAt = new Date(meeting.startsAt).getTime()
    const remaining =
      (startsAt > Date.now() ? startsAt : new Date(meeting.endsAt).getTime()) -
      Date.now()
    const boundary =
      remaining > 0 && remaining < 2_147_483_647
        ? window.setTimeout(() => setNow(Date.now()), remaining + 20)
        : undefined
    return () => {
      window.clearInterval(timer)
      if (boundary !== undefined) window.clearTimeout(boundary)
    }
  }, [meeting.startsAt, meeting.endsAt, now])
  async function act(action: MeetingAction) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await saveMeeting(
        conversationId,
        meeting.id,
        meeting.version,
        action,
      )
      onSaved(result.meeting)
      setForm(null)
      setConfirming(null)
      sileo.success({ title: "Meeting updated" })
    } catch (reason) {
      const message = errorMessage(
        reason,
        "Couldn't update this meeting. Try again.",
      )
      setError(message)
      sileo.error({ title: "Meeting not updated", description: message })
      onRefresh()
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const elapsed =
    meeting.status === "SCHEDULED" && new Date(meeting.endsAt).getTime() <= now
  const scheduled = meeting.status === "SCHEDULED" && !elapsed
  const meetingUrl = getConsultationMeetingUrl(meeting.location)
  const duration = Math.round(
    (new Date(meeting.endsAt).getTime() -
      new Date(meeting.startsAt).getTime()) /
      60_000,
  )
  return (
    <section className="my-3 w-full max-w-[390px] overflow-hidden rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] shadow-[0_3px_12px_rgb(18_36_73_/_8%)]">
      <header className="flex items-center justify-between gap-3 bg-[var(--portal-brand,#203f8c)] px-4 py-3 text-white">
        <h3
          aria-label="Consultation/meeting"
          className="m-0 flex items-center gap-2 text-xs font-semibold"
        >
          <CalendarDays size={15} aria-hidden="true" />
          Consultation
        </h3>
        <Pill tone={meeting.status === "CANCELLED" ? "danger" : "success"}>
          {humanizeEnum(elapsed ? "COMPLETED" : meeting.status)}
        </Pill>
      </header>
      <div className="space-y-3 p-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
        {meeting.bookings.map(({ booking }) => (
          <BookingReference
            key={booking.id}
            serviceName={booking.service.name}
            reference={booking.referenceNumber || booking.id}
          />
        ))}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="m-0 min-w-0 whitespace-pre-wrap text-base font-semibold text-[color:var(--portal-foreground,#182235)]">
            {meeting.notes ||
              (project ? "Project consultation" : "General meeting")}
          </p>
          {!project && !meeting.bookings.length && (
            <Pill tone="neutral">General consultation</Pill>
          )}
        </div>
        <div className="rounded-xl border border-[color:var(--portal-border,#e0e6ef)] bg-[var(--portal-control-surface,#f5f6f9)] p-3">
          <div className="flex items-start gap-2.5">
            <Clock3
              size={14}
              className="mt-0.5 shrink-0 text-[color:var(--portal-muted-foreground,#8791a2)]"
              aria-hidden="true"
            />
            <div>
              <time
                dateTime={meeting.startsAt}
                className="block font-semibold text-[color:var(--portal-foreground,#182235)]"
              >
                {formatDate(meeting.startsAt)}
              </time>
              <p className="m-0">
                {formatTime(meeting.startsAt)} – {formatTime(meeting.endsAt)} ·{" "}
                {duration} min
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-[color:var(--portal-border,#e0e6ef)] pt-3">
            {meetingUrl ? (
              <Link2
                size={14}
                className="shrink-0 text-[color:var(--portal-selected-text,#203f8c)]"
                aria-hidden="true"
              />
            ) : (
              <MapPin size={14} className="shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 break-all text-[color:var(--portal-selected-text,#203f8c)]">
              {meeting.location}
            </span>
            {meetingUrl && (
              <Button
                type="button"
                variant="ghost"
                className="h-8 gap-1 px-1 text-[10px] text-[color:var(--portal-secondary-text,#52627a)]"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(meetingUrl)
                    sileo.success({ title: "Meeting link copied" })
                  } catch {
                    sileo.error({ title: "Couldn't copy meeting link" })
                  }
                }}
              >
                <Copy size={12} aria-hidden="true" />
                Copy
              </Button>
            )}
          </div>
        </div>
        {meetingUrl && scheduled && canJoin && (
          <a
            href={meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-9 items-center justify-center gap-2 rounded-lg bg-[var(--portal-brand,#203f8c)] px-3 py-2 font-semibold text-white no-underline hover:bg-[var(--portal-brand-hover,#193576)]"
          >
            <Video size={15} aria-hidden="true" />
            Join meeting
          </a>
        )}
        {scheduled && meeting.proposedStartsAt && (
          <div className="flex flex-col gap-3 rounded-lg border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-hover,#f1f4fa)] p-3 text-[color:var(--portal-selected-text,#344b70)]">
            <p className="m-0 font-semibold text-[color:var(--portal-foreground,#182235)]">
              Reschedule requested
            </p>
            <dl className="m-0 grid gap-3">
              <div className="grid gap-1">
                <dt className="font-semibold">Requested date and time</dt>
                <dd className="m-0">
                  {formatDateTime(meeting.proposedStartsAt)}
                </dd>
              </div>
              <div className="grid gap-1">
                <dt className="font-semibold">Reason</dt>
                <dd className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {meeting.rescheduleNote}
                </dd>
              </div>
            </dl>
            <p className="m-0 border-t border-[color:var(--portal-border,#dce3ee)] pt-3 text-[11px] leading-5">
              The existing schedule remains until the department head confirms a
              change.
            </p>
            {isManager && canAct && (
              <Button
                className={workflowButton}
                variant="outline"
                disabled={busy}
                onClick={() => void act({ type: "KEEP_SCHEDULE" })}
              >
                Keep existing schedule
              </Button>
            )}
          </div>
        )}
        {scheduled && canAct && (
          <>
            <div className="-mx-4 flex flex-wrap justify-end gap-2 border-t border-[color:var(--portal-border,#e8ebef)] px-4 pt-3">
              {isManager ? (
                <>
                  <Button
                    type="button"
                    variant="brand"
                    className="h-9 gap-1.5 px-3 text-[11px]"
                    disabled={
                      busy || new Date(meeting.startsAt).getTime() > now
                    }
                    onClick={() => setConfirming("COMPLETE")}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Mark as done
                  </Button>
                  <Button
                    variant="brand"
                    className="h-9 gap-1.5 px-3 text-[11px]"
                    disabled={busy}
                    onClick={() => setForm("reschedule")}
                  >
                    <CalendarClock size={14} aria-hidden="true" />
                    {meeting.proposedStartsAt
                      ? "Review reschedule"
                      : "Reschedule meeting"}
                  </Button>
                  <Button
                    variant="outline"
                    className="h-9 gap-1.5 border-[color:var(--portal-danger-border,#f0c5cd)] bg-[var(--portal-danger-hover,#fff2f4)] px-3 text-[11px] text-[color:var(--portal-danger,#a32940)] hover:bg-[var(--portal-danger-hover,#ffe2e7)] hover:text-[color:var(--portal-danger,#842034)]"
                    disabled={busy}
                    onClick={() => setConfirming("CANCEL")}
                  >
                    <CircleX size={14} aria-hidden="true" />
                    Cancel meeting
                  </Button>
                </>
              ) : (
                <Button
                  variant="brand"
                  className="h-9 gap-1.5 px-3 text-[11px]"
                  disabled={busy || Boolean(meeting.proposedStartsAt)}
                  onClick={() => setForm("request")}
                >
                  <CalendarClock size={14} aria-hidden="true" />
                  Request reschedule
                </Button>
              )}
            </div>
          </>
        )}
        <Dialog
          open={form !== null && scheduled && canAct}
          onOpenChange={(open) => {
            if (!open && !busy) setForm(null)
          }}
        >
          <DialogContent
            className="max-h-[85dvh] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-xl border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-foreground,#182235)]"
            overlayClassName="bg-[var(--portal-backdrop,rgb(20_33_61_/_35%))]"
            showCloseButton={!busy}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault()
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault()
            }}
          >
            <DialogTitle className="pr-8 text-sm">
              {form === "request" ? "Request reschedule" : "Reschedule meeting"}
            </DialogTitle>
            <DialogDescription className="text-xs leading-5">
              {form === "request"
                ? "Suggest a new meeting time and explain why you need to reschedule."
                : "Choose a new date, time, and location for this meeting."}
            </DialogDescription>
            <Form
              className="@container space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                const startsAt = meetingStart(
                  String(data.get("startsAt")),
                  timeZone,
                )
                if (!startsAt) return setError(skippedTime)
                void act(
                  form === "request"
                    ? {
                        type: "REQUEST_RESCHEDULE",
                        startsAt: startsAt.toISOString(),
                        note: String(data.get("note")),
                      }
                    : { type: "RESCHEDULE", ...scheduleFrom(data, startsAt) },
                )
              }}
            >
              <fieldset
                disabled={busy}
                className="m-0 min-w-0 space-y-3 border-0 p-0"
              >
                {form === "request" ? (
                  <>
                    <WorkflowField label="Requested date and time">
                      <MeetingTimeInput className={workflowInput} />
                    </WorkflowField>
                    <WorkflowField label="Reason for rescheduling">
                      <FormTextarea
                        name="note"
                        required
                        maxLength={2000}
                        rows={2}
                      />
                    </WorkflowField>
                  </>
                ) : (
                  <ScheduleFields key={meeting.version} meeting={meeting} />
                )}
                {error && <Alert variant="text">{error}</Alert>}
                <div className="flex flex-wrap justify-end gap-2 border-t border-[color:var(--portal-border,#e8ebef)] pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className={workflowButton}
                    onClick={() => setForm(null)}
                  >
                    Close
                  </Button>
                  <Button
                    type="submit"
                    variant="brand"
                    className={workflowButton}
                  >
                    {busy
                      ? "Saving…"
                      : form === "request"
                        ? "Send reschedule request"
                        : "Confirm new schedule"}
                  </Button>
                </div>
              </fieldset>
            </Form>
          </DialogContent>
        </Dialog>
        {confirming && scheduled && isManager && canAct && (
          <ConfirmationDialog
            {...(confirming === "COMPLETE"
              ? {
                  title: "Mark consultation as done?",
                  description: project
                    ? "Confirm that the project consultation has finished."
                    : "Confirm that the consultation has finished. Linked bookings can proceed to quotation once all required information is complete.",
                  confirmLabel: "Mark as done",
                  destructive: false,
                }
              : {
                  title: "Cancel this meeting?",
                  description:
                    "The client will see that it was cancelled. You can't undo this, but you can schedule a new meeting.",
                  confirmLabel: "Cancel meeting",
                  cancelLabel: "Keep meeting",
                })}
            pendingLabel="Saving…"
            pending={busy}
            error={error}
            onClose={() => {
              if (!busy) setConfirming(null)
            }}
            onConfirm={() => void act({ type: confirming })}
          />
        )}
        {error && !confirming && <Alert variant="text">{error}</Alert>}
      </div>
    </section>
  )
}
