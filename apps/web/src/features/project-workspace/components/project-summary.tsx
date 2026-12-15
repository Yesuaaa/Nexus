"use client"

import type { ReactNode } from "react"
import { Activity, ArrowRight } from "lucide-react"
import { Avatar } from "@/components/ui/avatar"
import Link from "next/link"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  getProjectOverviewAttention,
  summarizeProjectOverview,
  type ProjectOverviewSection,
} from "../model/project-overview-summary"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ProjectActivityList } from "./project-activity-list"
import { ProjectSummaryLayout } from "./project-summary-layout"
import { Pill } from "@/components/ui/pill"
import { ProgressMeter } from "@/components/ui/stat-strip"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import {
  statusLabel,
  statusTone,
} from "@/features/projects/model/project-status"
import { ProjectOverviewTimeline } from "@/features/projects/components/project-overview-layout"
import { BookingReference } from "@/features/request-workflow/components/booking-reference"
import { humanizeEnum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ProjectWorkspaceDetail } from "../api/project-workspace-api"
import { taskStatusLabels, taskStatusTones } from "../model/task-status"

export function ProjectSummary({
  workspace,
  sectionHref,
  departmentName,
  readOnly = false,
  headerActions,
}: {
  workspace: ProjectWorkspaceDetail
  sectionHref: (section: ProjectOverviewSection) => string
  departmentName?: string | null
  readOnly?: boolean
  headerActions?: ReactNode
}) {
  const account = usePortalAccount()
  const summary = summarizeProjectOverview(workspace)
  const attention = getProjectOverviewAttention(
    workspace,
    account.id,
    account.role,
  )
  const { formatDate, formatDateOnly, formatDateTime, timeZone } =
    useDatePreferences()
  const phases = workspace.workstreams.flatMap((stream) =>
    (stream.plan?.phases ?? []).map((phase) => ({ ...phase, stream })),
  )
  const tasks = phases.flatMap((phase) =>
    phase.tasks.map((task) => ({ ...task, stream: phase.stream })),
  )
  const completed = summary.tasks.completed
  const totalTasks = summary.tasks.total
  const percent = totalTasks ? Math.round((completed / totalTasks) * 100) : 0
  const completedPhases = phases.filter(
    (phase) =>
      phase.tasks.length > 0 &&
      phase.tasks.every((task) => task.status === "DONE"),
  ).length
  const deliverables = workspace.workstreams.flatMap(
    (stream) => stream.milestones ?? [],
  )
  const sent = deliverables.filter(
    (item) => item.deliveryStatus === "SENT_TO_CLIENT",
  ).length
  const staff = [
    ...new Map(
      workspace.workstreams.flatMap((stream) =>
        (stream.staff ?? []).map((person) => [person.id, person] as const),
      ),
    ).values(),
  ]
  const leads = [
    ...new Map(
      workspace.workstreams.flatMap((stream) =>
        (stream.staff ?? [])
          .filter((person) => person.isTeamLead)
          .map((person) => [person.id, person] as const),
      ),
    ).values(),
  ]
  const dates = workspace.workstreams
    .flatMap((stream) => (stream.startDate ? [stream.startDate] : []))
    .sort()
  const service =
    workspace.workstreams.length === 1 ? workspace.workstreams[0] : undefined
  const awaitingClientReview = workspace.workstreams.some(
    (stream) =>
      ["IN_PROGRESS", "CLIENT_REVIEW"].includes(stream.status) &&
      stream.milestones?.some(
        (deliverable) =>
          deliverable.deliveryStatus === "SENT_TO_CLIENT" &&
          !deliverable.clientReview,
      ),
  )
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  const upcoming = tasks
    .filter(
      (task) =>
        task.status !== "DONE" &&
        task.dueDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) &&
        task.dueDate >= today,
    )
    .sort(
      (a, b) =>
        (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
        a.title.localeCompare(b.title),
    )
    .slice(0, 5)
  const recent = [...workspace.activity]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 5)
  const action = (label: string, section: ProjectOverviewSection) => (
    <Button asChild variant="ghost" size="sm">
      <Link href={sectionHref(section)}>{label}</Link>
    </Button>
  )
  return (
    <ProjectSummaryLayout
      data={{
        sectionHref,
        hero: readOnly
          ? undefined
          : {
              title: workspace.name,
              status: (
                <Pill tone={statusTone(workspace.status)}>
                  {statusLabel(workspace.status)}
                </Pill>
              ),
              description: attention.items.length
                ? `${attention.items.length} ${attention.items.length === 1 ? "item needs" : "items need"} your attention.`
                : "No items need your attention.",
              actions: (
                <>
                  <Button asChild variant="brand" size="header">
                    <Link href={sectionHref("deliverables")}>
                      View deliverables{" "}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </Button>
                  {headerActions}
                </>
              ),
              metadata: (
                <>
                  {service && <span>{service.serviceName}</span>}
                  <span>{workspace.client.fullName || "Client"}</span>
                  {dates[0] ? (
                    <span>
                      Started{" "}
                      <time dateTime={dates[0]}>{formatDate(dates[0])}</time>
                    </span>
                  ) : (
                    <span>Not started</span>
                  )}
                  {service?.referenceNumber && (
                    <BookingReference
                      inline
                      serviceName="Reference No."
                      reference={service.referenceNumber}
                    />
                  )}
                </>
              ),
            },
        timeline: readOnly ? undefined : (
          <ProjectOverviewTimeline
            status={workspace.status}
            awaitingClientReview={awaitingClientReview}
          />
        ),
        stats: {
          progress: {
            value: totalTasks ? `${percent}%` : "—",
            caption: `${completed} of ${totalTasks} tasks complete`,
            meter: totalTasks ? (
              <ProgressMeter
                value={completed}
                max={totalTasks}
                label="Overall task progress"
                colorClass={
                  readOnly
                    ? "bg-[var(--portal-brand,#294c96)]"
                    : "bg-blue-500 [body[data-portal-appearance=dark]_&]:bg-white"
                }
              />
            ) : undefined,
          },
          phases: {
            value: `${completedPhases} / ${phases.length}`,
            caption: "Completed",
          },
          deliverables: {
            value: `${sent} / ${deliverables.length}`,
            caption: "Sent to client",
          },
          team: { value: String(staff.length), caption: "Members" },
        },
        panels: {
          phases: phases.length ? (
            <ul className="m-0 grid list-none gap-4 p-0">
              {phases.map((phase) => {
                const done = phase.tasks.filter(
                  (task) => task.status === "DONE",
                ).length
                return (
                  <li
                    key={`${phase.stream.id}:${phase.id}`}
                    className="min-w-0"
                  >
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="min-w-0 break-words font-medium">
                        {phase.title}
                        {workspace.workstreams.length > 1 && (
                          <span className="ml-2 font-normal text-[color:var(--portal-muted-foreground,#65718a)]">
                            {phase.stream.serviceName}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[color:var(--portal-muted-foreground,#65718a)]">
                        {phase.tasks.length
                          ? `${Math.round((done / phase.tasks.length) * 100)}%`
                          : "No tasks"}
                      </span>
                    </div>
                    {phase.tasks.length > 0 && (
                      <>
                        <ProgressMeter
                          value={done}
                          max={phase.tasks.length}
                          label={`${phase.title} progress`}
                          colorClass="bg-[var(--portal-brand,#294c96)]"
                        />
                        <p className="mt-1 text-[11px] text-[color:var(--portal-muted-foreground,#65718a)]">
                          {done} of {phase.tasks.length} tasks complete
                        </p>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState
              size="sm"
              description="No project phases have been planned yet."
            />
          ),
          details: (
            <>
              <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 text-xs">
                <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                  Client
                </dt>
                <dd className="m-0 break-words">
                  {workspace.client.fullName || "Client"}
                </dd>
                <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                  Services
                </dt>
                <dd className="m-0 break-words">
                  {workspace.workstreams
                    .map((stream) => stream.serviceName)
                    .join(", ") || "Not specified"}
                </dd>
                <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                  Department
                </dt>
                <dd className="m-0">
                  {departmentName ??
                    account.headOf?.name ??
                    account.department?.name ??
                    "Unavailable"}
                </dd>
                <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                  Status
                </dt>
                <dd className="m-0">
                  <Pill tone={statusTone(workspace.status)}>
                    {humanizeEnum(workspace.status)}
                  </Pill>
                </dd>
                <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                  Started
                </dt>
                <dd className="m-0">
                  {dates[0] ? formatDate(dates[0]) : "Not started"}
                </dd>
                {leads.length > 0 && (
                  <>
                    <dt className="text-[color:var(--portal-muted-foreground,#65718a)]">
                      Team lead{leads.length > 1 ? "s" : ""}
                    </dt>
                    <dd className="m-0 break-words">
                      {leads.map((person) => person.fullName).join(", ")}
                    </dd>
                  </>
                )}
              </dl>
              <h3 className="mt-5 text-xs font-semibold">Project scope</h3>
              {workspace.workstreams.length ? (
                workspace.workstreams.map((stream) => (
                  <div key={stream.id} className="mt-2">
                    {workspace.workstreams.length > 1 && (
                      <p className="mb-1 text-xs font-medium">
                        {stream.serviceName}
                      </p>
                    )}
                    <p className="m-0 whitespace-pre-wrap break-words text-xs leading-5 text-[color:var(--portal-muted-foreground,#60718c)]">
                      {stream.description ||
                        "No project description has been provided."}
                    </p>
                  </div>
                ))
              ) : (
                <p className="mt-2 text-xs text-[color:var(--portal-muted-foreground,#65718a)]">
                  No project description has been provided.
                </p>
              )}
            </>
          ),
          tasks: upcoming.length ? (
            <ul className="m-0 list-none divide-y divide-[color:var(--portal-border,#edf0f4)] p-0">
              {upcoming.map((task) => {
                const assignee = task.stream.staff?.find(
                  (person) => person.id === task.employeeId,
                )
                return (
                  <li
                    key={`${task.stream.id}:${task.id}`}
                    className="flex min-w-0 items-center gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 break-words font-medium">
                        {task.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Pill tone={taskStatusTones[task.status]}>
                          {taskStatusLabels[task.status]}
                        </Pill>
                        {assignee && (
                          <span className="flex items-center gap-1 text-[color:var(--portal-muted-foreground,#65718a)]">
                            <Avatar name={assignee.fullName} size="sm" />
                            {assignee.fullName}
                          </span>
                        )}
                      </div>
                    </div>
                    <time
                      className="shrink-0 text-[color:var(--portal-muted-foreground,#65718a)]"
                      dateTime={task.dueDate ?? undefined}
                    >
                      {formatDateOnly(task.dueDate!)}
                    </time>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState
              size="sm"
              description="No upcoming incomplete tasks with due dates."
            />
          ),
          team: staff.length ? (
            <ul className="m-0 list-none divide-y divide-[color:var(--portal-border,#edf0f4)] p-0">
              {staff.slice(0, 5).map((person) => (
                <li key={person.id} className="flex items-center gap-3 py-2">
                  <Avatar name={person.fullName} />
                  <div className="min-w-0 text-xs">
                    <p className="m-0 break-words font-medium">
                      {person.fullName}
                    </p>
                    <p className="mt-1 text-[color:var(--portal-muted-foreground,#65718a)]">
                      {person.position || "Staff"}
                      {leads.some((lead) => lead.id === person.id)
                        ? " · Team lead"
                        : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState size="sm" description="No staff assigned yet." />
          ),
          activity: recent.length ? (
            <ProjectActivityList
              events={recent}
              formatTimestamp={formatDateTime}
              compact
            />
          ) : (
            <EmptyState
              size="sm"
              icon={Activity}
              description="No project activity yet."
            />
          ),
        },
        attentionTitle: attention.heading,
        attention: (
          <>
            {attention.items.length ? (
              <ul className="m-0 grid list-none gap-2 p-0">
                {attention.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={sectionHref(item.section)}
                      className={cn(
                        "text-[color:var(--portal-selected-text,#294c96)]",
                        readOnly
                          ? "text-xs"
                          : "flex items-center justify-between gap-3 rounded-lg bg-[var(--portal-elevated,#f5f4f1)] px-4 py-3 text-sm font-medium hover:underline",
                        !readOnly &&
                          item.id === "deliverables-ready-to-send" &&
                          "[body[data-portal-appearance=light]_&]:bg-blue-100",
                      )}
                    >
                      {item.label}
                      {!readOnly && (
                        <ArrowRight
                          size={14}
                          aria-hidden="true"
                          className="shrink-0"
                        />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#65718a)]">
                {readOnly
                  ? "No items need oversight."
                  : "You’re all caught up."}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {action(
                summary.notes.available
                  ? `Project notes (${summary.notes.total})`
                  : "Project notes unavailable",
                "notes",
              )}
              {action(
                summary.requests.available
                  ? `Client requests (${summary.requests.total})`
                  : "Client requests unavailable",
                "requests",
              )}
            </div>
          </>
        ),
      }}
    />
  )
}
