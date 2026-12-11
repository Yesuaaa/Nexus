"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import {
  CalendarDays,
  ListTodo,
  ChevronRight,
  TriangleAlert,
  UsersRound,
} from "lucide-react"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Calendar, calendarDate } from "@/components/ui/calendar"
import { KpiCards, type KpiMetric } from "@/components/ui/kpi-cards"
import { pillToneClass, type PillTone } from "@/components/ui/pill"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { ApiError, apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  ClearFiltersButton,
  FilterSelect,
  filterGridClass,
} from "@/components/ui/filter-select"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  calendarConflicts,
  calendarTimeLabel,
  calendarTimeZone,
  calendarEventDate,
  calendarEventPlace,
  calendarEventStatus,
  type CalendarEvent,
  type CalendarResponse,
} from "../model/calendar"
import { errorMessage } from "@/lib/error-message"
import { cn } from "@/lib/utils"

const eventTypes = {
  consultation: {
    label: "Consultation",
    color: "var(--portal-chart-series, #203f8c)",
  },
  meeting: { label: "Meeting", color: "var(--portal-chart-success, #0d9488)" },
  milestone: {
    label: "Milestone",
    color: "var(--portal-chart-warning, #d97706)",
  },
  task: {
    label: "Task deadline",
    color: "var(--portal-chart-purple, #7c3aed)",
  },
  leave: {
    label: "Approved leave",
    color: "var(--portal-chart-leave, #b45309)",
  },
}

const timezone = calendarTimeZone
const dateKey = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone })
const dayLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
})
const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
})
// Agenda rows: borderless, a soft hover wash, and a stretched link overlay.
const eventRowClass =
  "group relative -mx-2 flex gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-[var(--portal-hover,#f6f8fb)] focus-within:bg-[var(--portal-hover,#f6f8fb)] motion-reduce:transition-none"
const mutedText =
  "text-xs leading-5 text-[color:var(--portal-muted-foreground,#8a94a6)]"
const tag = "inline-flex rounded-full px-1.5 text-[10px] leading-4 font-medium"

function meetingLink(event: CalendarEvent) {
  if (!event.endsAt || !event.location) return null
  try {
    const url = new URL(event.location)
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null
  } catch {
    return null
  }
}

function EventAction({
  event,
  join = false,
}: {
  event: CalendarEvent
  join?: boolean
}) {
  const url = join ? meetingLink(event) : null
  if (url)
    return (
      <Button
        asChild
        variant="brand"
        size="sm"
        className="relative z-10 mt-2 shrink-0"
      >
        <a href={url} target="_blank" rel="noopener noreferrer">
          Join meeting
        </a>
      </Button>
    )
  return null
}

function EventRowLink({
  event,
  showChevron,
}: {
  event: CalendarEvent
  showChevron: boolean
}) {
  if (!event.href) return null
  return (
    <Link
      href={event.href}
      aria-label={`View ${event.title}`}
      className="grid size-7 shrink-0 place-items-center self-center text-[color:var(--portal-muted-foreground,#9aa4b5)] transition-colors group-hover:text-[color:var(--portal-selected-text,#203f8c)] after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[color:var(--portal-ring,#294a9b)] motion-reduce:transition-none"
    >
      {showChevron && <ChevronRight size={16} aria-hidden="true" />}
    </Link>
  )
}

function Tag({ tone, children }: { tone: PillTone; children: string }) {
  return <span className={cn(tag, pillToneClass(tone))}>{children}</span>
}

function CalendarFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { id: string; name: string }[]
}) {
  return (
    <FilterSelect
      label={label}
      value={value}
      onChange={onChange}
      triggerClassName="w-[170px]"
      options={[
        { value: "all", label: `All ${label.toLowerCase()}` },
        ...options.map(({ id, name }) => ({ value: id, label: name })),
      ]}
    />
  )
}

export function CalendarPage() {
  const account = usePortalAccount()
  const isClient = account.role === "USER"
  const organization =
    account.permissions.includes("services:read") ||
    account.permissions.includes("workforce:read")
  const [scope, setScope] = useState("mine")
  const [canViewTeam, setCanViewTeam] = useState(false)
  const [eventType, setEventType] = useState("all")
  const [projectId, setProjectId] = useState("all")
  const [departmentId, setDepartmentId] = useState("all")
  const [staffId, setStaffId] = useState("all")
  const [now, setNow] = useState(() => Date.now())
  const today = dateKey.format(now)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selected, setSelected] = useState(today)
  const [allEvents, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let inFlight = false
    const load = () => {
      if (inFlight) return
      inFlight = true
      apiRequest<CalendarEvent[] | CalendarResponse>(
        `/api/projects/calendar${isClient ? "" : `?scope=${scope}&month=${month}`}`,
        {
          signal: controller.signal,
        },
      )
        .then((response) => {
          if (!controller.signal.aborted) {
            const items = Array.isArray(response) ? response : response.events
            setEvents(
              items.sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
            )
            setCanViewTeam(!Array.isArray(response) && response.canViewTeam)
            setError("")
          }
        })
        .catch((reason: unknown) => {
          if (!controller.signal.aborted) {
            // Clients keep what is on screen when only the connection or the
            // server failed. Staff plan around each other, so theirs is cleared.
            if (
              !isClient ||
              (reason instanceof ApiError && reason.status < 500)
            )
              setEvents([])
            setError(errorMessage(reason, "Could not load your calendar."))
          }
        })
        .finally(() => {
          inFlight = false
          if (!controller.signal.aborted) setLoading(false)
        })
    }
    load()
    const stopRefresh = watchVisibleRefresh(load, { poll: false })
    return () => {
      controller.abort()
      stopRefresh()
    }
  }, [isClient, scope, month, revision, account.id])

  const events = allEvents.filter(
    (event) =>
      (eventType === "all" || event.type === eventType) &&
      (projectId === "all" || event.project?.id === projectId) &&
      (departmentId === "all" || event.department?.id === departmentId) &&
      (staffId === "all" ||
        event.staffMembers?.some(({ id }) => id === staffId)),
  )
  const options = (items: { id: string; name: string }[]) =>
    [...new Map(items.map((item) => [item.id, item])).values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    )
  const conflicts = calendarConflicts(allEvents, now)
  const overdue = events.filter(
    (event) => calendarEventStatus(event, today) === "Overdue",
  ).length
  const conflictCount = events.filter((event) => conflicts.has(event.id)).length
  const unassigned = events.filter(
    (event) =>
      event.type === "consultation" &&
      event.unassigned &&
      !event.completed &&
      Date.parse(event.endsAt ?? event.startsAt) > now,
  ).length
  const scheduleMetrics: KpiMetric[] = [
    {
      label: "Scheduled events",
      value: events.length,
      description: organization
        ? "Visible organization events"
        : "Events on your schedule",
      icon: CalendarDays,
      iconClassName: "text-[color:var(--portal-selected-text,#2058d4)]",
    },
    {
      label: "Overdue tasks",
      value: overdue,
      description: "Unfinished past deadlines",
      icon: ListTodo,
      iconClassName: "text-[color:var(--portal-warning,#d97706)]",
    },
    {
      label: "Overlapping appointments",
      value: conflictCount,
      description: "Events sharing staff",
      icon: TriangleAlert,
      iconClassName: "text-[color:var(--portal-warning,#b78112)]",
    },
    {
      label: "Unassigned consultations",
      value: unassigned,
      description: "Upcoming consultations",
      icon: UsersRound,
      iconClassName: "text-[color:var(--portal-success,#159447)]",
    },
  ]

  const byDay: Record<string, CalendarEvent[]> = {}
  for (const event of events) {
    const day = calendarEventDate(event)
    ;(byDay[day] ??= []).push(event)
  }
  const markers = Object.fromEntries(
    Object.entries(byDay).map(([day, items]) => [
      day,
      items.map(({ type, title }) => ({ ...eventTypes[type], title })),
    ]),
  )
  const dayEvents = [...(byDay[selected] ?? [])].sort(
    (a, b) => Number(b.type === "milestone") - Number(a.type === "milestone"),
  )
  const upcoming = events.filter(
    (event) =>
      event.type !== "milestone" &&
      !event.completed &&
      (event.deadline || event.allDay
        ? calendarEventDate(event) >= today
        : Date.parse(event.endsAt ?? event.startsAt) >= now),
  )
  const nextJoin = events.find(
    (event) =>
      (event.type === "meeting" || event.type === "consultation") &&
      !event.completed &&
      Date.parse(event.startsAt) <= now + 15 * 60_000 &&
      Date.parse(event.endsAt ?? event.startsAt) > now &&
      meetingLink(event),
  )
  const comingUp = upcoming
    .filter((event) => calendarEventDate(event) !== selected)
    .slice(0, 3)
  const emptyMessage = loading
    ? "Loading calendar…"
    : error && !allEvents.length
      ? "Calendar unavailable."
      : null
  const hasFilters = [eventType, projectId, departmentId, staffId].some(
    (value) => value !== "all",
  )
  function retry() {
    setLoading(true)
    setRevision((value) => value + 1)
  }

  return (
    <main
      className={`${contentClass} p-[clamp(20px,2.1vw,32px)]`}
      aria-label="Your calendar"
    >
      <PageHeader
        eyebrow="Schedule"
        title="Calendar"
        tone="client"
        mobileActions="stack"
        description={
          isClient
            ? "See your consultations, meetings, and shared project milestones."
            : organization
              ? "Follow schedules and deadlines across departments and projects."
              : "Keep track of your assigned work, meetings, and project deadlines."
        }
        actions={
          isClient ? (
            <PageHeaderButton asChild>
              <Link href="/services">
                <PageHeaderPlusIcon />
                Book a consultation
              </Link>
            </PageHeaderButton>
          ) : undefined
        }
      />
      {error &&
        (isClient ? (
          <DataTableErrorState message={error} onRetry={retry} />
        ) : (
          <Alert variant="text" className="mt-4 text-sm">
            {error}
            <Button
              variant="outline"
              size="sm"
              className="ml-3"
              onClick={retry}
            >
              Try again
            </Button>
          </Alert>
        ))}
      {!isClient && (
        <section className="mt-6 space-y-4" aria-label="Calendar filters">
          <div className={filterGridClass}>
            {!organization && canViewTeam && (
              <FilterSelect
                label="Calendar scope"
                value={scope}
                triggerClassName="w-[170px]"
                options={[
                  { value: "mine", label: "My schedule" },
                  { value: "team", label: "My team" },
                ]}
                onChange={(value) => {
                  setLoading(true)
                  setEvents([])
                  setScope(value)
                  setProjectId("all")
                  setStaffId("all")
                  setDepartmentId("all")
                }}
              />
            )}
            <CalendarFilter
              label="Event types"
              value={eventType}
              onChange={setEventType}
              options={Object.entries(eventTypes).map(([id, item]) => ({
                id,
                name: item.label,
              }))}
            />
            <CalendarFilter
              label="Projects"
              value={projectId}
              onChange={setProjectId}
              options={options(
                allEvents.flatMap((event) =>
                  event.project ? [event.project] : [],
                ),
              )}
            />
            {organization && (
              <>
                <CalendarFilter
                  label="Departments"
                  value={departmentId}
                  onChange={setDepartmentId}
                  options={options(
                    allEvents.flatMap((event) =>
                      event.department ? [event.department] : [],
                    ),
                  )}
                />
                <CalendarFilter
                  label="Staff"
                  value={staffId}
                  onChange={setStaffId}
                  options={options(
                    allEvents.flatMap((event) => event.staffMembers ?? []),
                  )}
                />
              </>
            )}
            {hasFilters && (
              <ClearFiltersButton
                onClear={() => {
                  setEventType("all")
                  setProjectId("all")
                  setDepartmentId("all")
                  setStaffId("all")
                }}
              />
            )}
          </div>
          <KpiCards
            metrics={scheduleMetrics}
            label="Schedule overview"
            pending={loading && allEvents.length === 0}
            unavailable={Boolean(error) && allEvents.length === 0}
            showCharts={false}
            wrapLabels
            className="grid-cols-4 gap-3 max-[1200px]:grid-cols-2 max-[560px]:gap-2"
          />
          {organization && (
            <p className={cn(mutedText, "m-0")}>
              Organization events are shown for planning. Open links are
              available for workflows you can access.
            </p>
          )}
        </section>
      )}
      <div
        className={cn(
          isClient ? "mt-[clamp(30px,4vw,52px)]" : "mt-8",
          "grid items-start gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_320px]",
        )}
      >
        <section className="min-w-0" aria-label="Month calendar">
          <Calendar
            variant="month"
            value={selected}
            today={today}
            markers={markers}
            onSelect={setSelected}
            onViewMonthChange={setMonth}
          />
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            {Object.entries(eventTypes)
              .filter(
                ([key]) => !isClient || (key !== "task" && key !== "leave"),
              )
              .map(([, { color, label }]) => (
                <span
                  key={label}
                  className="flex items-center gap-1.5 text-[11px] text-[color:var(--portal-muted-foreground,#738096)]"
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  {label}
                </span>
              ))}
          </div>
        </section>
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="calendar-day">
            <div className="flex items-baseline justify-between gap-3">
              <h2
                id="calendar-day"
                className="m-0 text-base font-semibold tracking-[-0.01em] text-[color:var(--portal-foreground,#101d35)]"
                aria-live="polite"
              >
                {dayLabel.format(calendarDate(selected))}
              </h2>
              <span className={cn(mutedText, "shrink-0 tabular-nums")}>
                {dayEvents.length} {dayEvents.length === 1 ? "event" : "events"}
              </span>
            </div>
            <p className={cn(mutedText, "m-0")}>Philippine time</p>
            {dayEvents.length ? (
              <ul className="mt-3 max-h-[520px] list-none space-y-0.5 overflow-y-auto p-0">
                {dayEvents.map((event) => {
                  const { color, label } = eventTypes[event.type]
                  const { title, staff } = event
                  const status = calendarEventStatus(event, today)
                  const overlap = !isClient && conflicts.has(event.id)
                  const needsStaff = organization && event.unassigned
                  const time = event.allDay
                    ? "All day"
                    : event.endsAt
                      ? calendarTimeLabel.formatRange(
                          new Date(event.startsAt),
                          new Date(event.endsAt),
                        )
                      : "All day"
                  const details = [
                    staff && `with ${staff}`,
                    event.context,
                    calendarEventPlace(event.location),
                  ].filter(Boolean)
                  return (
                    <li key={event.id} className={eventRowClass}>
                      <span
                        className="w-[3px] shrink-0 self-stretch rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-[11px] leading-4 text-[color:var(--portal-muted-foreground,#8a94a6)] tabular-nums">
                          {time} · {label}
                        </p>
                        <p className="m-0 mt-0.5 text-sm leading-5 font-medium break-words text-[color:var(--portal-foreground,#182235)]">
                          {title}
                        </p>
                        {details.length > 0 && (
                          <p className={cn(mutedText, "m-0 break-words")}>
                            {details.join(" · ")}
                          </p>
                        )}
                        {(status || overlap || needsStaff) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {status && (
                              <Tag
                                tone={
                                  status === "Overdue" ? "danger" : "success"
                                }
                              >
                                {status}
                              </Tag>
                            )}
                            {overlap && (
                              <Tag tone="warning">Schedule overlap</Tag>
                            )}
                            {needsStaff && <Tag tone="warning">Unassigned</Tag>}
                          </div>
                        )}
                        <EventAction
                          event={event}
                          join={event.id === nextJoin?.id}
                        />
                      </div>
                      <EventRowLink event={{ ...event, title }} showChevron />
                    </li>
                  )
                })}
              </ul>
            ) : isClient && error && !loading && !allEvents.length ? (
              <DataTableErrorState
                message="Calendar unavailable."
                announce={false}
              />
            ) : emptyMessage ? (
              <p className={cn(mutedText, "mt-4 mb-0")}>{emptyMessage}</p>
            ) : isClient ? (
              <DataTableEmptyState
                title="No events on this day"
                description="Select a date in the calendar to see its schedule."
                headingLevel={3}
              />
            ) : (
              <div className="mt-4 px-4 py-7 text-center">
                <h3 className="m-0 text-sm font-medium text-[color:var(--portal-secondary-text,#3b4658)]">
                  No events on this day
                </h3>
                <p className={cn(mutedText, "mt-1 mb-0")}>
                  Select a date in the calendar to see its schedule.
                </p>
              </div>
            )}
          </section>
          <section
            aria-labelledby="calendar-upcoming"
            className="border-t border-[color:var(--portal-border,#eceef2)] pt-6"
          >
            <h2
              id="calendar-upcoming"
              className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#101d35)]"
            >
              Coming up next
            </h2>
            {comingUp.length ? (
              <ul className="mt-3 list-none space-y-0.5 p-0">
                {comingUp.map((event) => {
                  const date = calendarDate(calendarEventDate(event))
                  return (
                    <li key={event.id} className={eventRowClass}>
                      <time
                        dateTime={event.startsAt}
                        className="w-9 shrink-0 pt-0.5 text-center leading-none"
                      >
                        <span className="block text-[10px] font-medium tracking-wide text-[color:var(--portal-muted-foreground,#8a94a6)] uppercase">
                          {monthLabel.format(date)}
                        </span>
                        <span className="mt-1 block text-base font-semibold tabular-nums text-[color:var(--portal-foreground,#182235)]">
                          {date.getUTCDate()}
                        </span>
                      </time>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-sm leading-5 font-medium break-words text-[color:var(--portal-foreground,#182235)]">
                          {event.title}
                        </p>
                        <p className={cn(mutedText, "m-0 break-words")}>
                          {event.allDay
                            ? "All day"
                            : event.deadline
                              ? "Due this day"
                              : calendarTimeLabel.format(
                                  new Date(event.startsAt),
                                )}
                          {" · "}
                          {event.context}
                        </p>
                        {event.pending && (
                          <div className="mt-1.5" title="Reschedule pending">
                            <Tag tone="warning">Pending</Tag>
                          </div>
                        )}
                        <EventAction
                          event={event}
                          join={event.id === nextJoin?.id}
                        />
                      </div>
                      <EventRowLink
                        event={event}
                        showChevron={event.id !== nextJoin?.id}
                      />
                    </li>
                  )
                })}
              </ul>
            ) : isClient && error && !loading && !allEvents.length ? (
              <DataTableErrorState
                message="Calendar unavailable."
                announce={false}
              />
            ) : isClient && !emptyMessage ? (
              <DataTableEmptyState title="No other upcoming events." />
            ) : (
              <p className={cn(mutedText, "mt-3 mb-0")}>
                {emptyMessage ?? "No other upcoming events."}
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
