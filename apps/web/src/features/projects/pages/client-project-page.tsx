"use client"

import { clientProjectChatHref } from "@/features/request-conversations/model/messages-view"

import { HoverTooltip } from "@/components/ui/hover-tooltip"

import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import Link from "next/link"
import { useState } from "react"
import {
  ArrowLeft,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  Eye,
  FileText,
  MessageSquare,
  Info,
} from "lucide-react"
import { sileo } from "@/lib/toast"
import { Alert } from "@/components/ui/alert"
import { Avatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { OverviewPanel } from "@/components/ui/overview-panel"
import { ProgressMeter, StatStrip } from "@/components/ui/stat-strip"
import { ClientProjectSkeleton } from "../components/client-project-skeleton"
import { Pill, pillToneClass, type PillTone } from "@/components/ui/pill"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { ClientPageHeader } from "@/components/layout/client-page-header"
import { rowActionButton } from "@/components/ui/row-action-styles"
import {
  contentClass,
  dashboardCardSurface,
  dashboardHeroSurface,
} from "@/components/layout/styles"
import { useBreadcrumbLabel } from "@/components/layout/breadcrumbs"
import { BookingReference } from "@/features/request-workflow/components/booking-reference"
import { cn } from "@/lib/utils"
import {
  createProjectCancellationRequest,
  createProjectChangeRequest,
  getProject,
  updateProjectBrief,
  type ProjectChangeRequest,
  type ProjectChangeRequestKind,
  type ProjectWorkspace,
} from "../api/projects-api"
import {
  ClientProjectBriefDrawer,
  RequestProjectDialog,
} from "../components/client-project-forms"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  projectProgress,
  statusLabel,
  statusTone,
} from "../model/project-status"

type ClientTab = "overview" | "deliverables" | "notes" | "team"

const projectSteps = ["Planning", "In progress", "Client review", "Complete"]

function changeStatusTone(request: ProjectChangeRequest): PillTone {
  if (request.kind === "CANCELLATION" && request.status === "ACCEPTED")
    return "danger"
  if (request.status === "ACCEPTED") return "success"
  if (request.status === "NOT_APPROVED") return "danger"
  return "warning"
}

function changeStatusLabel(request: ProjectChangeRequest) {
  if (request.kind === "CANCELLATION" && request.status === "ACCEPTED")
    return "Cancelled"
  const { status } = request
  if (status === "ACCEPTED") return "Accepted"
  if (status === "NOT_APPROVED") return "Not approved"
  return "Under review"
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ClientProjectPage({
  projectId,
  initialTab = "overview",
}: {
  projectId: string
  initialTab?: ClientTab
}) {
  const { formatDate } = useDatePreferences()
  const {
    data: project,
    error,
    loading,
    setData: setProject,
  } = useAsyncResource<ProjectWorkspace>(
    (signal) => getProject(projectId, signal),
    [projectId],
    { fallbackError: "Couldn't load this project." },
  )
  const [tab] = useState<ClientTab>(initialTab)
  const pageClass = cn(
    contentClass,
    tab === "overview"
      ? "p-4 md:p-[clamp(20px,2.1vw,32px)]"
      : "p-6 max-[767px]:p-4",
  )
  const [now] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)

  useBreadcrumbLabel(projectId, project?.name)

  const progress = project?.progress ?? { completed: 0, total: 0 }
  const progressPercent = projectProgress({
    completedTasks: progress.completed,
    taskCount: progress.total,
  })
  const deliverables = project?.deliverables ?? []
  const clientNotes = project?.notes ?? []
  const changeRequests = project?.changeRequests ?? []
  const pendingChange = changeRequests.some(
    (request) => request.kind === "CHANGE" && request.status === "PENDING",
  )
  const pendingCancellation = changeRequests.some(
    (request) =>
      request.kind === "CANCELLATION" && request.status === "PENDING",
  )
  const editable =
    project?.status === "IN_PROGRESS" || project?.status === "ON_HOLD"
  const canRequestChange = editable && !pendingChange
  const canRequestCancellation =
    editable && !!project?.request && !pendingCancellation
  const cancellationDisabledReason = pendingCancellation
    ? "A cancellation request is already under review."
    : !project?.request
      ? "Cancellation requests need a linked booking so the Department Head can review them."
      : !editable
        ? "This project is no longer active."
        : null
  const canStartProjectRequest = canRequestChange || canRequestCancellation
  const defaultRequestKind: ProjectChangeRequestKind = canRequestChange
    ? "CHANGE"
    : "CANCELLATION"

  async function saveBrief(brief: { name: string; description: string }) {
    if (busy) return false
    setBusy(true)
    try {
      setProject(await updateProjectBrief(projectId, brief))
      sileo.success({ title: "Project brief updated" })
      return true
    } catch (reason) {
      sileo.error({
        title: "Couldn't update the brief",
        description: errorMessage(reason, "Please try again."),
      })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function submitProjectRequest(
    kind: ProjectChangeRequestKind,
    details: string,
  ) {
    if (busy) return
    setBusy(true)
    try {
      const update =
        kind === "CANCELLATION"
          ? createProjectCancellationRequest(projectId, details)
          : createProjectChangeRequest(projectId, details)
      setProject(await update)
      setRequestOpen(false)
      sileo.success({
        title:
          kind === "CANCELLATION"
            ? "Cancellation request sent for review"
            : "Change request sent",
      })
    } catch (reason) {
      sileo.error({
        title:
          kind === "CANCELLATION"
            ? "Couldn't send the cancellation request"
            : "Couldn't send the change request",
        description: errorMessage(reason, "Please try again."),
      })
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className={pageClass}>
        <ClientProjectSkeleton />
      </main>
    )
  }
  if (error || !project) {
    return (
      <main className={pageClass}>
        <Alert as="div" className="rounded-xl p-5 text-sm">
          {error || "This project could not be found."}
        </Alert>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/projects">
            <ArrowLeft size={16} />
            Back to My Projects
          </Link>
        </Button>
      </main>
    )
  }

  const projectHref = `/projects/${encodeURIComponent(project.id)}`
  const deliverablesHref = `${projectHref}?tab=deliverables`
  const [projectTitle, ...subtitle] = project.name.split(" — ")
  const projectSubtitle = subtitle.join(" — ")
  // Reviews close when a project is cancelled.
  const reviewsClosed = project.status === "CANCELLED"
  const awaitingReview = deliverables.filter(
    (deliverable) =>
      !reviewsClosed &&
      !deliverable.clientReviews.some(
        (review) => review.workflowFileId === deliverable.workflowFile.id,
      ),
  )
  const openRequests = changeRequests.filter(
    (request) => request.status === "PENDING",
  ).length
  const startedDate = project.startDate ? formatDate(project.startDate) : null
  const daysIn = project.startDate
    ? Math.max(
        0,
        Math.floor((now - Date.parse(project.startDate)) / 86_400_000),
      )
    : null
  const team = project.team
  const activeStep = {
    PLANNED: 0,
    IN_PROGRESS: awaitingReview.length ? 2 : 1,
    COMPLETED: 3,
    ON_HOLD: null,
    CANCELLED: null,
  }[project.status]

  const teamSummary = (
    <div>
      {team && team.memberCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 border-b border-border pb-3">
          <ul
            aria-hidden="true"
            className="m-0 flex list-none -space-x-1.5 p-0"
          >
            {team.memberInitials.map((initials, index) => (
              <li key={index} className="rounded-full ring-2 ring-card">
                <Avatar name={null} initials={initials} size="sm" />
              </li>
            ))}
            {team.memberCount > team.memberInitials.length && (
              <li className="rounded-full ring-2 ring-card">
                <Avatar
                  name={null}
                  initials={`+${team.memberCount - team.memberInitials.length}`}
                  size="sm"
                />
              </li>
            )}
          </ul>
          <span className="text-xs text-muted-foreground">
            {team.memberCount} {team.memberCount === 1 ? "member" : "members"}
          </span>
        </div>
      )}
      <p className="m-0 text-xs font-medium">Team lead</p>
      <p className="mt-1 mb-0 text-xs text-muted-foreground">
        {team?.leadInitials || "No team lead assigned."}
      </p>
    </div>
  )

  return (
    <main className={pageClass}>
      {tab !== "overview" && (
        <ClientPageHeader
          eyebrow="Project Overview"
          title={
            <span className="[overflow-wrap:anywhere]">{project.name}</span>
          }
          description={project.request?.service.name || "Project"}
          actions={
            <Pill
              tone={statusTone(project.status)}
              className="tracking-normal capitalize"
            >
              {statusLabel(project.status)}
            </Pill>
          }
        />
      )}
      <Tabs value={tab}>
        <TabsContent value="overview" className="mt-0 grid gap-2">
          <div className="grid gap-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
            <section
              className={cn(
                "min-w-0 rounded-xl border border-border p-4 md:p-6",
                dashboardHeroSurface,
              )}
            >
              <ClientPageHeader
                layout="hero"
                eyebrow={
                  <Pill tone={statusTone(project.status)}>
                    {statusLabel(project.status)}
                  </Pill>
                }
                title={
                  <span className="[overflow-wrap:anywhere]">
                    {projectTitle}
                    {projectSubtitle && (
                      <>
                        <span className="sr-only"> — </span>
                        <span className="block text-[color:var(--portal-selected-text,#2456b6)]">
                          {projectSubtitle}
                        </span>
                      </>
                    )}
                  </span>
                }
                description={
                  awaitingReview.length
                    ? `${awaitingReview.length} deliverable${awaitingReview.length === 1 ? " needs" : "s need"} your review.`
                    : "No deliverables need your review."
                }
                actions={
                  <>
                    <Button asChild variant="brand" size="header">
                      <Link href={deliverablesHref}>View deliverables</Link>
                    </Button>
                    {editable && (
                      <Button
                        type="button"
                        variant="outline"
                        size="header"
                        disabled={!canStartProjectRequest || busy}
                        onClick={() => setRequestOpen(true)}
                      >
                        {canStartProjectRequest
                          ? "New project request"
                          : "Request under review"}
                      </Button>
                    )}
                  </>
                }
              />
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
                {project.request?.service.name && (
                  <span>{project.request.service.name}</span>
                )}
                {startedDate ? (
                  <span>
                    Started{" "}
                    <time dateTime={project.startDate ?? undefined}>
                      {startedDate}
                    </time>
                  </span>
                ) : (
                  <span>Not started</span>
                )}
                {project.request?.referenceNumber ? (
                  <BookingReference
                    inline
                    serviceName="Reference No."
                    reference={project.request.referenceNumber}
                  />
                ) : (
                  <dl className="m-0 flex gap-x-2">
                    <dt>Reference No.</dt>
                    <dd className="m-0">—</dd>
                  </dl>
                )}
              </div>
            </section>
            <StatStrip
              items={[
                {
                  label: "Complete",
                  value: `${progressPercent}%`,
                  caption: progress.total
                    ? `${progress.completed} of ${progress.total} tasks done`
                    : "No tasks scheduled yet",
                  icon: CircleCheck,
                  tone: "",
                  meter: (
                    <ProgressMeter
                      value={progressPercent}
                      max={100}
                      label="Task progress"
                      colorClass="bg-blue-500 [body[data-portal-appearance=dark]_&]:bg-white"
                    />
                  ),
                },
                {
                  label: "To review",
                  value: String(awaitingReview.length),
                  caption: "Waiting for your feedback",
                  icon: Eye,
                  tone: "",
                },
                {
                  label: "Open requests",
                  value: String(openRequests),
                  caption: "Scope changes or cancellations",
                  icon: ClipboardList,
                  tone: "",
                },
                {
                  label: "Days in",
                  value: daysIn === null ? "—" : String(daysIn),
                  caption: startedDate
                    ? `Since ${startedDate}`
                    : "Project has yet to start",
                  icon: CalendarDays,
                  tone: "",
                },
              ]}
              label="Project activity"
              columns={2}
              appearance="feature"
              pending={false}
              unavailable={false}
              hoverEffects={false}
              className="max-[560px]:grid-cols-2"
            />
          </div>

          {activeStep !== null && (
            <section
              aria-label="Project timeline"
              className={cn(
                "min-w-0 rounded-xl border border-border px-4 py-3 md:px-6",
                dashboardCardSurface,
              )}
            >
              <ol className="mx-1.5 my-0 grid list-none grid-cols-[repeat(3,minmax(0,1fr))_0] p-0">
                {projectSteps.map((step, index) => {
                  const current = index === activeStep
                  const reached = index <= activeStep
                  const first = index === 0
                  const last = index === projectSteps.length - 1
                  return (
                    <li
                      key={step}
                      aria-current={current ? "step" : undefined}
                      className="relative min-w-0"
                    >
                      {!last && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute inset-x-0 top-1.5 h-px",
                            index < activeStep
                              ? "bg-[var(--portal-brand,#244993)]"
                              : "bg-border",
                          )}
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "relative z-10 block size-3 -translate-x-1/2 rounded-full border-2",
                          reached
                            ? "border-[var(--portal-brand,#244993)] bg-[var(--portal-brand,#244993)]"
                            : cn("border-border", dashboardCardSurface),
                          current &&
                            "ring-2 ring-[var(--portal-brand,#244993)]/35",
                        )}
                      />
                      <div
                        className={cn(
                          "mt-2 w-max max-w-[min(24vw,8rem)] wrap-break-word",
                          !first && !last && "-translate-x-1/2 text-center",
                          last && "-translate-x-full text-right",
                        )}
                      >
                        <p
                          className={cn(
                            "m-0 text-xs",
                            reached
                              ? "font-medium text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {step}
                        </p>
                        <p className="mt-0.5 mb-0 text-[11px] text-muted-foreground">
                          {current
                            ? project.status === "COMPLETED"
                              ? "Done"
                              : "You are here"
                            : index < activeStep
                              ? "Done"
                              : "Up next"}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}

          <div className="grid items-start gap-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="grid min-w-0 gap-2">
              <OverviewPanel
                title="Needs your attention"
                variant="compact"
                className={dashboardCardSurface}
              >
                {awaitingReview.length ? (
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {awaitingReview.slice(0, 3).map((deliverable) => (
                      <li
                        key={deliverable.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--portal-elevated,#f5f4f1)] px-3 py-2"
                      >
                        <div className="min-w-0 text-sm">
                          <p className="m-0 font-semibold">
                            Review your deliverable
                          </p>
                          <p className="m-0 break-words text-xs text-muted-foreground">
                            {deliverable.title}
                          </p>
                        </div>
                        <Button asChild variant="brand" size="header">
                          <Link
                            href={`${projectHref}/deliverables/${encodeURIComponent(deliverable.id)}`}
                          >
                            Open deliverable
                          </Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-sm text-muted-foreground">
                    You’re all caught up.
                  </p>
                )}
              </OverviewPanel>
              <OverviewPanel
                title="Project brief"
                variant="compact"
                className={dashboardCardSurface}
                action={
                  editable &&
                  !pendingCancellation && (
                    <Button
                      type="button"
                      variant="link"
                      size={null}
                      onClick={() => setBriefOpen(true)}
                    >
                      Edit brief
                    </Button>
                  )
                }
              >
                <p className="m-0 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
                  {project.description ||
                    "No project brief has been added yet."}
                </p>
              </OverviewPanel>
            </div>
            <div className="grid min-w-0 gap-2">
              <OverviewPanel
                title="Project team"
                variant="compact"
                className={dashboardCardSurface}
              >
                {teamSummary}
              </OverviewPanel>
              <OverviewPanel
                title="Latest notes"
                variant="compact"
                className={dashboardCardSurface}
              >
                {clientNotes.length ? (
                  <>
                    <p className="m-0 line-clamp-2 text-sm break-words">
                      {clientNotes[0].content}
                    </p>
                    <p className="mt-2 mb-0 text-xs text-muted-foreground">
                      {clientNotes.length} approved note
                      {clientNotes.length === 1 ? "" : "s"} shared with you.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="m-0 text-xs font-medium">
                      Nothing shared yet
                    </p>
                    <p className="mt-1 mb-0 text-xs text-muted-foreground">
                      No notes have been shared with you yet.
                    </p>
                  </>
                )}
              </OverviewPanel>
              <OverviewPanel
                title="Project requests"
                variant="compact"
                className={dashboardCardSurface}
                action={
                  editable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canStartProjectRequest || busy}
                      onClick={() => setRequestOpen(true)}
                    >
                      New request
                    </Button>
                  )
                }
              >
                {changeRequests.length ? (
                  <ul className="mt-4 list-none divide-y divide-[color:var(--portal-border,#e9edf2)] p-0">
                    {changeRequests.map((request) => (
                      <li
                        key={request.id}
                        className="py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${pillToneClass(changeStatusTone(request))}`}
                          >
                            {changeStatusLabel(request)}
                          </span>
                          <span className="text-[11px] text-[color:var(--portal-muted-foreground,#71839d)]">
                            Sent {formatDate(request.createdAt)}
                          </span>
                        </div>
                        <p className="mt-3 mb-0 text-[11px] font-medium text-[color:var(--portal-muted-foreground,#60718c)]">
                          {request.kind === "CANCELLATION"
                            ? "Cancellation request"
                            : "Change request"}
                        </p>
                        <p className="mt-3 mb-0 whitespace-pre-wrap text-xs leading-5 text-[color:var(--portal-foreground,#26364e)] [overflow-wrap:anywhere]">
                          {request.details}
                        </p>
                        {request.responseNote && (
                          <p className="mt-2 mb-0 rounded-lg bg-[var(--portal-elevated,#f5f7fa)] px-3 py-2 text-xs leading-5 text-[color:var(--portal-muted-foreground,#60718c)]">
                            <span className="font-medium text-[color:var(--portal-foreground,#26364e)]">
                              Department response:{" "}
                            </span>
                            {request.responseNote}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-4 flex items-start gap-3 rounded-lg bg-[var(--portal-elevated,#f7f9fc)] p-4">
                    <Info
                      size={17}
                      className="mt-0.5 shrink-0 text-[color:var(--portal-muted-foreground,#58729e)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="m-0 text-xs font-semibold">
                        No project requests yet
                      </p>
                      <p className="mt-1 mb-0 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
                        {project.request
                          ? "Scope changes and cancellation requests will appear here."
                          : "Scope change requests will appear here."}
                      </p>
                    </div>
                  </div>
                )}
              </OverviewPanel>
            </div>
          </div>
        </TabsContent>
        <TabsContent value="notes" className="mt-5">
          <section aria-label="Project notes">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-semibold">Project notes</h2>
                <p className="mt-1 mb-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                  Approved notes the project team has shared with you.
                </p>
              </div>
            </div>
            {clientNotes.length ? (
              <div className="grid gap-3">
                {clientNotes.map((note) => (
                  <article
                    key={note.id}
                    className="rounded-xl border border-[color:var(--portal-border,#dce3eb)] bg-[var(--portal-elevated,white)] p-5"
                  >
                    <p className="m-0 whitespace-pre-wrap text-sm leading-6 text-[color:var(--portal-foreground,#263247)] [overflow-wrap:anywhere]">
                      {note.content}
                    </p>
                    <p className="mt-3 mb-0 text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                      {note.author.fullName || "Project team"} · Shared{" "}
                      {formatDate(note.submittedAt)}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No notes shared yet"
                description="Approved project notes will appear here when the team shares them with you."
                size="md"
              />
            )}
          </section>
        </TabsContent>
        <TabsContent value="team" className="mt-5">
          <section aria-label="Project team">
            <div className="mb-4">
              <h2 className="m-0 text-base font-semibold">Project team</h2>
              <p className="mt-1 mb-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                People assigned to this project.
              </p>
            </div>
            <div className="max-w-lg rounded-xl border border-border bg-card p-5">
              {teamSummary}
            </div>
          </section>
        </TabsContent>
        <TabsContent
          value="deliverables"
          className="mt-5 space-y-4 rounded-xl border border-[color:var(--portal-border,#dce3eb)] bg-[var(--portal-elevated,white)] p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="m-0 text-base font-semibold">
                Shared deliverables
              </h2>
              <p className="mt-1 mb-0 text-xs text-[color:var(--portal-muted-foreground,#71839d)]">
                Files the project team has reviewed and shared with you.
              </p>
            </div>
            <span className="text-xs text-[color:var(--portal-muted-foreground,#71839d)]">
              {deliverables.length}{" "}
              {deliverables.length === 1 ? "file" : "files"}
            </span>
          </div>
          {deliverables.length ? (
            <ul className="m-0 grid list-none gap-2 p-0">
              {deliverables.map((deliverable) => {
                const review = deliverable.clientReviews.find(
                  (item) => item.workflowFileId === deliverable.workflowFile.id,
                )
                const reviewLabel = review
                  ? review.status === "APPROVED"
                    ? "Approved"
                    : "Revision requested"
                  : reviewsClosed
                    ? "Not reviewed"
                    : "Awaiting your review"
                return (
                  <li
                    key={deliverable.id}
                    className="grid min-h-[66px] grid-cols-[minmax(0,1fr)_minmax(0,150px)_minmax(0,120px)_32px] items-center gap-x-4 gap-y-2 rounded-xl border border-[color:var(--portal-border,#e1e7ef)] bg-[var(--portal-elevated,#f4f7fb)] px-4 py-2 max-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,130px)_32px] max-[767px]:grid-cols-[minmax(0,1fr)_32px]"
                  >
                    <div className="flex min-w-0 items-center gap-3 lg:border-r lg:border-[color:var(--portal-border,#e1e7ef)] lg:pr-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-current text-[color:var(--portal-chart-purple,#6b46e5)]">
                        <FileText size={17} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="m-0 break-words text-xs font-medium text-[color:var(--portal-foreground,#18263b)]">
                          {deliverable.title}
                        </p>
                        <p className="mt-1 mb-0 truncate text-[11px] text-[color:var(--portal-muted-foreground,#71839d)]">
                          {deliverable.workflowFile.name} ·{" "}
                          {formatBytes(deliverable.workflowFile.size)}
                        </p>
                      </div>
                    </div>
                    <Pill
                      tone={
                        review?.status === "APPROVED"
                          ? "success"
                          : review?.status === "REVISION_REQUESTED"
                            ? "danger"
                            : reviewsClosed
                              ? "neutral"
                              : "warning"
                      }
                      className="max-[767px]:col-start-1 max-[767px]:row-start-2"
                    >
                      {reviewLabel}
                    </Pill>
                    <span className="text-xs text-[color:var(--portal-muted-foreground,#60718c)] max-[1024px]:col-start-1 max-[1024px]:row-start-2 max-[767px]:row-start-3">
                      {deliverable.sentToClientAt
                        ? formatDate(deliverable.sentToClientAt)
                        : formatDate(deliverable.workflowFile.createdAt)}
                    </span>
                    <Link
                      href={`/projects/${encodeURIComponent(project.id)}/deliverables/${encodeURIComponent(deliverable.id)}`}
                      className={`${rowActionButton} justify-self-end max-[1024px]:col-start-3 max-[1024px]:row-start-1 max-[767px]:col-start-2`}
                      aria-label={`View ${deliverable.title}`}
                    >
                      <Eye size={16} aria-hidden="true" />
                      <HoverTooltip>View deliverable</HoverTooltip>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState
              as="section"
              size="lg"
              icon={FileText}
              title="No deliverables shared yet"
              description="When your project team shares a reviewed file, you can open it here and approve it or request a revision."
              className="bg-white/60"
            />
          )}
        </TabsContent>
      </Tabs>

      <Link
        href={clientProjectChatHref(project.id)}
        aria-label="Open project chat"
        className="fixed right-6 bottom-6 z-20 grid size-14 place-items-center rounded-full bg-[var(--portal-brand,#203f8c)] text-white shadow-[0_10px_26px_rgb(20_30_50_/_18%)] transition-colors hover:bg-[var(--portal-brand-hover,#172f70)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--portal-ring,#294a9b)] max-[767px]:right-4 max-[767px]:bottom-4"
      >
        <MessageSquare size={24} strokeWidth={1.8} aria-hidden="true" />
      </Link>

      {briefOpen && (
        <ClientProjectBriefDrawer
          name={project.name}
          description={project.description ?? ""}
          busy={busy}
          onClose={() => setBriefOpen(false)}
          onSave={saveBrief}
        />
      )}
      <RequestProjectDialog
        key={requestOpen ? "request-open" : "request-closed"}
        open={requestOpen}
        busy={busy}
        changeAvailable={canRequestChange}
        cancellationAvailable={canRequestCancellation}
        cancellationDisabledReason={cancellationDisabledReason}
        defaultKind={defaultRequestKind}
        onOpenChange={setRequestOpen}
        onSubmit={(kind, details) => void submitProjectRequest(kind, details)}
      />
    </main>
  )
}
