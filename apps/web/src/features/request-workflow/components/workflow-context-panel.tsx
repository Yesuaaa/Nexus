"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { Form } from "@/components/ui/form"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"

import { useEffect, useRef, type ReactNode } from "react"
import {
  CalendarDays,
  ChevronDown,
  Clock3,
  ExternalLink,
  MapPin,
  Video,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { DetailList, DetailItem } from "@/components/ui/side-panel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  FileSubmissionCard,
  ProjectActivationCard,
  ConsultationLocation,
  getConsultationMeetingUrl,
} from "./workflow-cards"
import { cn } from "@/lib/utils"
import type { WorkflowControls } from "../hooks/use-request-workflow"
import type { Workflow, WorkflowAction } from "../model/workflow"
import { paymentRefundLabel } from "../model/workflow"
import {
  WorkflowBadge,
  WorkflowField,
  workflowButton,
} from "./workflow-primitives"

export function WorkflowDisclosure({
  id,
  title,
  children,
  open = false,
}: {
  id?: string
  title: string
  children: ReactNode
  open?: boolean
}) {
  return (
    <details
      id={id}
      open={open}
      className="group overflow-hidden rounded-xl border border-[color:var(--portal-border,#e8ebef)] bg-transparent"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-[color:var(--portal-foreground,#182235)] [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="space-y-3 border-t border-[color:var(--portal-border,#eceef1)] px-4 py-3 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
        {children}
      </div>
    </details>
  )
}

function ActionForm({
  controls,
  action,
  children,
  label,
  readOnly = false,
  onComplete,
  onCancel,
  inline = false,
  destructive = false,
}: {
  controls?: WorkflowControls
  action: (data: FormData) => WorkflowAction
  children?: ReactNode
  label: string
  readOnly?: boolean
  onComplete?: () => void
  onCancel?: () => void
  inline?: boolean
  destructive?: boolean
}) {
  if (readOnly || !controls) return <div>{children}</div>
  const submitClass = cn(
    workflowButton,
    destructive &&
      "border border-[color:var(--portal-danger-border,#b42318)] bg-background text-[color:var(--portal-danger,#b42318)] hover:bg-[var(--portal-danger-hover,#fef3f2)] hover:text-[color:var(--portal-danger,#912018)] disabled:opacity-50",
  )
  return (
    <Form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        if (await controls.act(action(new FormData(form)))) {
          form.reset()
          onComplete?.()
        }
      }}
    >
      {children}
      {inline ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-[color:var(--portal-border,#e8ebef)] pt-3">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              className="h-9 min-w-[92px] text-[11px]"
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          <Button className={submitClass} disabled={controls.busy}>
            {controls.busy ? "Saving…" : label}
          </Button>
        </div>
      ) : (
        <Button className={submitClass} disabled={controls.busy}>
          {controls.busy ? "Saving…" : label}
        </Button>
      )}
    </Form>
  )
}

export function WorkflowContextPanel({
  workflow,
  controls,
  id,
  hidden = false,
  onViewEvent,
  conversationOverview,
  conversationInfo,
  bookingSelector,
  activeTab = "conversation",
  informationView = false,
  bookingSummary,
  hasSelectedBooking,
  contextLabel = "Request context",
  summaryLabel = "Request details and actions",
  className,
}: {
  workflow: Workflow | null
  controls?: WorkflowControls
  id?: string
  hidden?: boolean
  onViewEvent?: (entityId: string) => void
  conversationOverview?: ReactNode
  conversationInfo?: ReactNode
  bookingSelector?: ReactNode
  activeTab?: string
  informationView?: boolean
  bookingSummary?: ReactNode
  hasSelectedBooking: boolean
  contextLabel?: string
  summaryLabel?: string
  className?: string
}) {
  const { formatDate, formatTime } = useDatePreferences()

  const detailsRef = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const screen = window.matchMedia("(min-width: 1024px)")
    const update = () => {
      if (detailsRef.current)
        detailsRef.current.open = informationView || screen.matches
    }
    update()
    screen.addEventListener("change", update)
    return () => screen.removeEventListener("change", update)
  }, [informationView])
  const terminal = Boolean(
    workflow &&
    ["ACTIVE_PROJECT", "DECLINED", "CANCELLED"].includes(workflow.state),
  )
  const sectionId = (name: string) => `${id ?? "request-context"}-${name}`
  return (
    <aside
      onClickCapture={(event) => {
        if (!onViewEvent || !(event.target instanceof Element)) return
        const link = event.target.closest('a[href^="#workflow-"]')
        const href = link?.getAttribute("href")
        if (!href) return
        event.preventDefault()
        onViewEvent(href.slice("#workflow-".length))
      }}
      id={id}
      aria-hidden={hidden}
      inert={hidden}
      aria-label={contextLabel}
      className={cn(
        "m-3 shrink-0 overflow-x-hidden overflow-y-auto rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-[var(--portal-elevated,#f1f3f6)] px-3 py-3 transition-[width,max-height,opacity,transform,padding,margin,border-color] duration-[240ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none max-[1023px]:w-auto max-[1023px]:shrink max-[1023px]:overflow-hidden",
        informationView
          ? "m-0 min-h-0 w-full flex-1 rounded-none border-0 p-4 max-[1023px]:max-h-none max-[1023px]:overflow-y-auto"
          : hidden
            ? "m-0 w-0 min-w-0 translate-x-2 border-0 px-0 opacity-0 pointer-events-none max-[1199px]:w-0 max-[1023px]:max-h-0 max-[1023px]:translate-x-0 max-[1023px]:translate-y-2 max-[1023px]:px-4 max-[1023px]:py-0 max-[1023px]:opacity-0"
            : "w-[300px] max-[1199px]:w-[270px] max-[1023px]:max-h-[calc(50dvh+64px)] max-[1023px]:translate-x-0 max-[1023px]:translate-y-0 max-[1023px]:opacity-100",
        className,
      )}
    >
      <details
        ref={detailsRef}
        className="group/context min-w-[238px] min-[1200px]:min-w-[268px] max-[1023px]:min-w-0"
        open
      >
        <summary
          className={cn(
            "hidden cursor-pointer list-none items-center justify-between py-3 text-xs font-semibold [&::-webkit-details-marker]:hidden",
            !informationView && "max-[1023px]:flex",
          )}
        >
          {summaryLabel}
          <ChevronDown
            size={14}
            className="group-open/context:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="w-full min-w-0">
          <div
            className={cn(
              "grid items-start gap-4",
              bookingSelector &&
                !informationView &&
                "min-[800px]:grid-cols-[minmax(220px,0.65fr)_minmax(0,1.5fr)]",
            )}
          >
            {bookingSelector && (
              <div className="min-w-0">
                {activeTab === "conversation"
                  ? conversationOverview
                  : bookingSelector}
              </div>
            )}
            <div className="min-w-0 space-y-3">
              {activeTab !== "conversation" && bookingSummary}
              <TabsContent
                value="conversation"
                forceMount
                className="mt-0 space-y-3 data-[state=inactive]:hidden"
              >
                {!bookingSelector && conversationOverview}
                {conversationInfo}
                {workflow && <ProjectActivationCard workflow={workflow} />}
                {workflow && (
                  <>
                    <WorkflowDisclosure
                      title={`Requirements · ${workflow.requirements.filter((item) => item.status === "COMPLETED").length}/${workflow.requirements.length}`}
                      open
                    >
                      <ul className="m-0 list-none space-y-2 p-0">
                        {workflow.requirements.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-2"
                          >
                            <a
                              href={`#workflow-${item.id}`}
                              className="text-[11px] text-[color:var(--portal-selected-text,#203f8c)] underline-offset-2 hover:underline"
                            >
                              {item.title}
                              {item.mandatory ? " *" : ""}
                            </a>
                            <WorkflowBadge value={item.status} checklist />
                          </li>
                        ))}
                      </ul>
                      {!workflow.requirements.length && (
                        <p className="m-0 text-[11px]">
                          No additional requirements requested.
                        </p>
                      )}
                    </WorkflowDisclosure>
                    {/* Latest quotation is available in the conversation timeline.
            <WorkflowDisclosure title="Latest quotation">
              <p className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
                {workflowMoney(latest.total, latest.currency)}
              </p>
              <WorkflowBadge value={latest.status} />
              <p className="m-0 text-[11px]">
                Version {latest.version} · {latest.timeline}
              </p>
              {latest.status === "PENDING_INTERNAL" ? (
                <QuotationProposalCard
                  quotation={latest}
                  workflow={workflow}
                  controls={controls}
                />
              ) : (
                <a
                  href={`#workflow-${latest.id}`}
                  className="text-[11px] text-[color:var(--portal-selected-text,#203f8c)] hover:underline"
                >
                  View quotation and decision
                </a>
              )}
            </WorkflowDisclosure>
          )}
          */}
                    {workflow.approval && (
                      <WorkflowDisclosure
                        id={sectionId("commencement")}
                        title="Commencement checklist"
                        open
                      >
                        <ul className="m-0 list-none space-y-2 p-0">
                          <li className="flex justify-between gap-2 text-[11px]">
                            <span>Client approval</span>
                            <WorkflowBadge value="COMPLETED" checklist />
                          </li>
                          {workflow.payment && (
                            <li className="flex justify-between gap-2 text-[11px]">
                              <a
                                href={`#workflow-${workflow.payment.id}`}
                                className="text-[color:var(--portal-selected-text,#203f8c)]"
                              >
                                Payment{workflow.payment.mandatory ? " *" : ""}
                              </a>
                              <WorkflowBadge
                                value={
                                  !workflow.payment.mandatory &&
                                  workflow.payment.amount === "0.00"
                                    ? "NOT_REQUIRED"
                                    : (paymentRefundLabel(workflow.payment) ??
                                      workflow.payment.status)
                                }
                                checklist
                              />
                            </li>
                          )}
                          {workflow.requirements
                            .filter((item) => item.mandatory)
                            .map((item) => (
                              <li
                                key={item.id}
                                className="flex items-start justify-between gap-2 border-t border-[color:var(--portal-border,#e8ebef)] pt-2 text-[11px]"
                              >
                                <a
                                  href={`#workflow-${item.id}`}
                                  className="min-w-0 break-words text-[color:var(--portal-selected-text,#203f8c)]"
                                >
                                  {item.title} (required)
                                </a>
                                <WorkflowBadge value={item.status} checklist />
                              </li>
                            ))}
                        </ul>
                      </WorkflowDisclosure>
                    )}
                    {(workflow.permissions.manage ||
                      workflow.permissions.isClient) &&
                      workflow.consultations.some(
                        (item) => item.status === "SCHEDULED",
                      ) && (
                        <WorkflowDisclosure
                          id={sectionId("scheduled-consultation")}
                          title="Scheduled consultation"
                        >
                          {workflow.consultations
                            .filter((item) => item.status === "SCHEDULED")
                            .map((consultation) => {
                              const startsAt = new Date(consultation.startsAt)
                              const endsAt = new Date(consultation.endsAt)
                              const meetingUrl = getConsultationMeetingUrl(
                                consultation.location,
                              )
                              return (
                                <div
                                  key={consultation.id}
                                  className="overflow-hidden rounded-xl border border-[color:var(--portal-brand-hover,#1b367a)] bg-[linear-gradient(145deg,var(--portal-brand,#2b5bbb),var(--portal-brand-hover,#203f8c))] text-white shadow-[0_8px_20px_rgb(32_63_140_/_20%)]"
                                >
                                  <div className="flex items-start justify-between gap-3 border-b border-white/15 px-3.5 py-3">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white shadow-[0_4px_10px_rgb(12_35_93_/_20%)]">
                                        <CalendarDays
                                          size={15}
                                          aria-hidden="true"
                                        />
                                      </span>
                                      <div className="min-w-0">
                                        <p className="m-0 truncate text-[11px] font-semibold text-white">
                                          Consultation appointment
                                        </p>
                                        <p className="m-0 text-[10px] text-blue-100">
                                          Confirmed schedule
                                        </p>
                                      </div>
                                    </div>
                                    <span className="shrink-0 rounded-full border border-white/20 bg-white/15 px-2 py-1 text-[9px] font-semibold tracking-[0.04em] text-white uppercase">
                                      Scheduled
                                    </span>
                                  </div>
                                  <div className="space-y-3 px-3.5 py-3 text-[11px] text-blue-50">
                                    <div className="flex items-start gap-2.5">
                                      <CalendarDays
                                        size={14}
                                        aria-hidden="true"
                                        className="mt-0.5 shrink-0 text-blue-100"
                                      />
                                      <div>
                                        <p className="m-0 font-medium text-white">
                                          {formatDate(startsAt)}
                                        </p>
                                        <p className="m-0 flex items-center gap-1 text-[10px] text-blue-100">
                                          <Clock3
                                            size={11}
                                            aria-hidden="true"
                                          />
                                          {formatTime(startsAt)} –{" "}
                                          {formatTime(endsAt)}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                      <MapPin
                                        size={14}
                                        aria-hidden="true"
                                        className="mt-0.5 shrink-0 text-blue-100"
                                      />
                                      <div className="min-w-0 break-words">
                                        <p className="m-0 text-[10px] text-blue-100">
                                          Location
                                        </p>
                                        <ConsultationLocation
                                          location={consultation.location}
                                          className="text-white"
                                          showJoinButton={false}
                                        />
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {meetingUrl && (
                                        <a
                                          href={meetingUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          aria-label="Join consultation"
                                          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--portal-border,#e0e6ef)] bg-[var(--portal-elevated,white)] p-0 text-[color:var(--portal-selected-text,#203f8c)] transition-colors hover:bg-[var(--portal-hover,#eff6ff)]"
                                        >
                                          <Video size={12} aria-hidden="true" />
                                        </a>
                                      )}
                                      <a
                                        href={`#workflow-${consultation.id}`}
                                        className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/35 bg-white/10 px-2.5 py-2 text-center text-[9px] leading-4 font-semibold text-white transition-colors hover:bg-white/20"
                                      >
                                        View details and reschedule
                                        <ExternalLink
                                          size={12}
                                          aria-hidden="true"
                                        />
                                      </a>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                        </WorkflowDisclosure>
                      )}
                    {/* Workflow action forms are opened from the + menu.
          {workflow.permissions.manage &&
            (beforeApproval ||
              ["AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION"].includes(
                workflow.state,
              )) && (
              <>
                <WorkflowDisclosure
                  id={sectionId("request-information")}
                  title="Request information"
                >
                  <ActionForm
                    controls={controls}
                    label="Request requirement"
                    action={(data) => ({
                      type: "REQUEST_REQUIREMENT",
                      title: String(data.get("title")),
                      details: String(data.get("details") || ""),
                      mandatory: data.get("mandatory") === "on",
                    })}
                  >
                    <WorkflowField label="Requirement title">
                      <input
                        name="title"
                        required
                        maxLength={200}
                        className={workflowInput}
                      />
                    </WorkflowField>
                    <WorkflowField label="Instructions">
                      <textarea
                        name="details"
                        rows={3}
                        maxLength={4000}
                        className={workflowInput}
                      />
                    </WorkflowField>
                    <label className="flex items-center gap-2 text-[11px]">
                      <Checkbox
                        name="mandatory"
                        defaultChecked
                        
                      />
                      Required before activation
                    </label>
                  </ActionForm>
                </WorkflowDisclosure>
                {workflow.state === "CONSULTATION" && (
                  <WorkflowDisclosure
                    id={sectionId("schedule-consultation")}
                    title="Schedule consultation"
                  >
                    <ActionForm
                      controls={controls}
                      label="Schedule consultation"
                      action={(data) => ({
                        type: "SCHEDULE_CONSULTATION",
                        startsAt: new Date(
                          String(data.get("startsAt")),
                        ).toISOString(),
                        endsAt: new Date(
                          String(data.get("endsAt")),
                        ).toISOString(),
                        location: String(data.get("location")),
                        notes: String(data.get("notes") || ""),
                      })}
                    >
                      <WorkflowField label="Starts">
                        <input
                          name="startsAt"
                          type="datetime-local"
                          required
                          className={workflowInput}
                        />
                      </WorkflowField>
                      <WorkflowField label="Ends">
                        <input
                          name="endsAt"
                          type="datetime-local"
                          required
                          className={workflowInput}
                        />
                      </WorkflowField>
                      <WorkflowField label="Location or meeting link">
                        <input
                          name="location"
                          required
                          maxLength={1000}
                          className={workflowInput}
                        />
                      </WorkflowField>
                      <WorkflowField label="Consultation notes">
                        <textarea
                          name="notes"
                          maxLength={2000}
                          rows={2}
                          className={workflowInput}
                        />
                      </WorkflowField>
                    </ActionForm>
                  </WorkflowDisclosure>
                )}
                {workflow.state === "CONSULTATION" && (
                  <div className="py-3">
                    <Button
                      disabled={Boolean(controls?.busy)}
                      className={`${workflowButton} w-full`}
                      onClick={() =>
                        void controls?.act({ type: "PREPARE_QUOTATION" })
                      }
                    >
                      Continue to quotation
                    </Button>
                    <p className="mt-2 mb-0 text-[10px] leading-5 text-[color:var(--portal-muted-foreground,#8791a2)]">
                      {workflow.consultationRequired
                        ? "Complete the required consultation and requirements first."
                        : "Review requirements before preparing the proposal."}
                    </p>
                  </div>
                )}
              </>
            )}
          */}
                    {/* Quotation forms are opened from the + menu.
          {canQuote && (
            <WorkflowDisclosure title="Create quotation">
              <QuotationForm workflow={workflow} controls={controls} />
              {workflow.request.pricingModel === "FIXED" && (
                <div className="border-t border-[color:var(--portal-border,#e1e6ee)] pt-3">
                  <p className="mt-0 text-[11px]">
                    Use the fixed package price to prepare the quotation for
                    formal client approval.
                  </p>
                  <Button
                    variant="outline"
                    className={workflowButton}
                    disabled={Boolean(controls?.busy)}
                    onClick={() =>
                      void controls?.act({ type: "FIXED_QUOTATION" })
                    }
                  >
                    Use fixed package price
                  </Button>
                </div>
              )}
            </WorkflowDisclosure>
          )}
          */}
                  </>
                )}
              </TabsContent>
              {bookingSelector && (
                <TabsContent
                  value="bookings"
                  forceMount
                  className="mt-0 space-y-3 data-[state=inactive]:hidden"
                >
                  {hasSelectedBooking && (
                    <WorkflowDisclosure title="Service details" open>
                      {workflow ? (
                        <DetailList className="border-0 px-0">
                          {[
                            ["Service", workflow.request.serviceName],
                            [
                              "Package",
                              workflow.request.packageName ||
                                "Standard service",
                            ],
                            [
                              "Request reference",
                              workflow.request.referenceNumber ||
                                workflow.request.id,
                            ],
                            [
                              "Expected timeline",
                              workflow.request.expectedTimeline ||
                                "Not specified",
                            ],
                            [
                              "Project goals",
                              workflow.request.goals || "Not provided",
                            ],
                            [
                              "Submitted requirements",
                              workflow.request.requirements || "Not provided",
                            ],
                          ].map(([label, value]) => (
                            <DetailItem key={label} label={label}>
                              <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                                {value}
                              </span>
                            </DetailItem>
                          ))}
                        </DetailList>
                      ) : (
                        <p
                          role="status"
                          className="m-0 text-[11px] text-[color:var(--portal-secondary-text,#52627a)]"
                        >
                          {controls?.error || "Loading service details…"}
                        </p>
                      )}
                    </WorkflowDisclosure>
                  )}

                  {workflow &&
                    (workflow.permissions.manage ||
                      workflow.permissions.isClient) &&
                    !terminal &&
                    workflow.state !== "PENDING_REVIEW" && (
                      <WorkflowDisclosure
                        id={sectionId("workflow-controls")}
                        key={workflow.request.id}
                        title="Booking controls"
                      >
                        {workflow.permissions.manage &&
                          (workflow.state === "ON_HOLD" ? (
                            <ActionForm
                              controls={controls}
                              label="Resume workflow"
                              action={(data) => ({
                                type: "RESUME",
                                note: String(data.get("note")),
                              })}
                            >
                              <WorkflowField label="Resume note">
                                <FormInput
                                  name="note"
                                  required
                                  maxLength={2000}
                                />
                              </WorkflowField>
                            </ActionForm>
                          ) : (
                            <ActionForm
                              controls={controls}
                              label="Put on hold"
                              action={(data) => ({
                                type: "HOLD",
                                note: String(data.get("note")),
                              })}
                            >
                              <WorkflowField label="Reason for hold">
                                <FormInput
                                  name="note"
                                  required
                                  maxLength={2000}
                                />
                              </WorkflowField>
                            </ActionForm>
                          ))}
                        {workflow.payment &&
                        Number(workflow.payment.amount) >
                          Number(workflow.payment.refundedAmount ?? 0) &&
                        workflow.payment.status !== "PENDING" ? (
                          <p className="m-0 text-xs">
                            This booking has a recorded payment and cannot be
                            cancelled.
                          </p>
                        ) : (
                          <ActionForm
                            controls={controls}
                            label="Cancel booking"
                            destructive
                            action={(data) => ({
                              type: "CANCEL",
                              note: String(data.get("note")),
                            })}
                          >
                            <WorkflowField label="Cancellation reason">
                              <FormTextarea
                                name="note"
                                required
                                maxLength={2000}
                                rows={2}
                              />
                            </WorkflowField>
                            <label className="flex items-start gap-2 text-[10px]">
                              <Checkbox required className="mt-1" />
                              Cancel {workflow.request.serviceName} (
                              {workflow.request.referenceNumber ||
                                workflow.request.id}
                              ).
                            </label>
                          </ActionForm>
                        )}
                      </WorkflowDisclosure>
                    )}
                  {!hasSelectedBooking && (
                    <p className="rounded-xl border border-[color:var(--portal-border,#e8ebef)] bg-transparent p-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                      Select a booked service to view its details.
                    </p>
                  )}
                </TabsContent>
              )}
              {bookingSelector && (
                <TabsContent
                  value="files"
                  forceMount
                  className="mt-0 space-y-3 data-[state=inactive]:hidden"
                >
                  {workflow && (
                    <WorkflowDisclosure title="Files and media" open>
                      <p className="m-0 text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                        Files for the selected booking
                      </p>
                      <Tabs defaultValue="files">
                        <TabsList variant="underline" className="px-0">
                          <TabsTrigger value="files" variant="underline">
                            Files (
                            {
                              workflow.files.filter(
                                (file) =>
                                  !file.mimeType.startsWith("image/") &&
                                  !file.mimeType.startsWith("video/"),
                              ).length
                            }
                            )
                          </TabsTrigger>
                          <TabsTrigger value="media" variant="underline">
                            Media (
                            {
                              workflow.files.filter(
                                (file) =>
                                  file.mimeType.startsWith("image/") ||
                                  file.mimeType.startsWith("video/"),
                              ).length
                            }
                            )
                          </TabsTrigger>
                        </TabsList>
                        {["files", "media"].map((category) => {
                          const files = workflow.files.filter(
                            (file) =>
                              (file.mimeType.startsWith("image/") ||
                                file.mimeType.startsWith("video/")) ===
                              (category === "media"),
                          )
                          return (
                            <TabsContent
                              key={category}
                              value={category}
                              className="space-y-2"
                            >
                              {files.length ? (
                                files.map((file) => (
                                  <FileSubmissionCard
                                    key={file.id}
                                    file={file}
                                    requestId={workflow.request.id}
                                    className="w-full"
                                  />
                                ))
                              ) : (
                                <p className="m-0 text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                                  No {category} for this booking.
                                </p>
                              )}
                            </TabsContent>
                          )
                        })}
                      </Tabs>
                    </WorkflowDisclosure>
                  )}

                  {!hasSelectedBooking && (
                    <p className="rounded-xl border border-[color:var(--portal-border,#e8ebef)] bg-transparent p-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                      Select a booked service to view its files and media.
                    </p>
                  )}
                  {hasSelectedBooking && !workflow && (
                    <p
                      role="status"
                      className="rounded-xl border border-[color:var(--portal-border,#e8ebef)] bg-transparent p-4 text-xs text-[color:var(--portal-secondary-text,#52627a)]"
                    >
                      {controls?.error || "Loading files and media..."}
                    </p>
                  )}
                </TabsContent>
              )}
            </div>
          </div>
        </div>
      </details>
    </aside>
  )
}
