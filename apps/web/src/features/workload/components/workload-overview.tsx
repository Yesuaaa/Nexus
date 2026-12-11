import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useState } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { cn } from "@/lib/utils"
import {
  getWorkloadMetrics,
  roundUtilization,
  type WorkloadStaff,
} from "../model/workload"
import { WorkloadWeekInput } from "./workload-week-input"

const bands = [
  {
    label: "Room",
    range: "Under 50%",
    fill: "bg-emerald-500",
    cell: "bg-emerald-500/15 text-emerald-800 in-[[data-portal-appearance=dark]]:text-emerald-300",
  },
  {
    label: "On track",
    range: "50–79%",
    fill: "bg-blue-500",
    cell: "bg-blue-500/15 text-blue-800 in-[[data-portal-appearance=dark]]:text-blue-300",
  },
  {
    label: "Near limit",
    range: "80–100%",
    fill: "bg-amber-400",
    cell: "bg-amber-500/20 text-amber-900 in-[[data-portal-appearance=dark]]:text-amber-200",
  },
  {
    label: "Over capacity",
    range: "Over 100%",
    fill: "bg-red-500",
    cell: "bg-red-500/15 text-red-800 in-[[data-portal-appearance=dark]]:text-red-300",
  },
  {
    label: "Other",
    range: "Unavailable or needs setup",
    fill: "bg-slate-400",
    cell: "bg-slate-500/10 text-muted-foreground",
  },
] as const

const panel =
  "min-w-0 rounded-xl border border-border bg-card text-card-foreground"
const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const hours = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })

function addDays(week: string, days: number) {
  const date = new Date(`${week}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date
}

function measure(person: WorkloadStaff) {
  const { assigned, availability, capacity, utilization } =
    getWorkloadMetrics(person)
  const remaining =
    person.status === "ACTIVE" &&
    availability !== "Needs setup" &&
    capacity !== null
      ? capacity - assigned
      : null
  const percentage = remaining === null ? null : utilization
  const band =
    remaining !== null && remaining < 0
      ? 3
      : percentage === null
        ? 4
        : percentage < 50
          ? 0
          : percentage < 80
            ? 1
            : 2
  return { assigned, availability, capacity, remaining, percentage, band }
}

export function WorkloadOverview({
  week,
  onWeekChange,
  administrative,
  department,
  staff,
  loading,
  error,
}: {
  week: string
  onWeekChange: (week: string) => void
  administrative: boolean
  department?: string
  staff?: WorkloadStaff[]
  loading: boolean
  error: string
}) {
  const [expanded, setExpanded] = useState(false)
  const weeks = [0, 7, 14, 21]
    .map((offset) => addDays(week, offset))
    .filter((date) => date.getUTCFullYear() <= 9999)
  const endpoint = administrative ? "administrative-workload" : "workload"
  const future = useAsyncResource(
    async (signal) => {
      const responses = await Promise.allSettled(
        weeks.slice(1).map(async (date) => {
          const result = await apiRequest<{
            staff: WorkloadStaff[]
            capabilities?: { read: boolean }
          }>(`/api/${endpoint}?week=${date.toISOString().slice(0, 10)}`, {
            signal,
          })
          if (administrative && !result.capabilities?.read) return null
          return new Map(
            result.staff.map((person) => [person.id, measure(person)]),
          )
        }),
      )
      return responses.map((response) =>
        response.status === "fulfilled" ? response.value : null,
      )
    },
    [endpoint, week],
    { enabled: !!staff && weeks.length > 1 },
  )
  const rows = (staff ?? [])
    .map((person) => ({ person, load: measure(person) }))
    .sort((a, b) =>
      a.load.band === 4 || b.load.band === 4
        ? Number(a.load.band === 4) - Number(b.load.band === 4)
        : (b.load.percentage ?? Infinity) - (a.load.percentage ?? Infinity) ||
          (a.load.remaining ?? 0) - (b.load.remaining ?? 0),
    )
  const counts = bands.map(
    (_, i) => rows.filter(({ load }) => load.band === i).length,
  )
  const known = rows.filter(({ load }) => load.remaining !== null)
  const totalCapacity = known.reduce(
    (sum, { load }) => sum + (load.capacity ?? 0),
    0,
  )
  const average =
    totalCapacity > 0
      ? roundUtilization(
          known.reduce((sum, { load }) => sum + load.assigned, 0),
          totalCapacity,
        )
      : null
  const attention = rows.filter(
    ({ load }) => load.band === 3 || load.availability === "Needs setup",
  )
  const room = rows
    .filter(({ load }) => (load.remaining ?? 0) > 0)
    .sort((a, b) => (b.load.remaining ?? 0) - (a.load.remaining ?? 0))
    .slice(0, 3)
  const managementHref = administrative
    ? "/module/project-management/workload"
    : "/staff-workload"
  const rangeLabel = `${dayLabel.format(weeks[0])} – ${dayLabel.format(addDays(week, weeks.length * 7 - 1))}`

  return (
    <>
      <PageHeader
        title="Staff Workload Overview"
        description={
          staff ? (
            <>
              <span className="block">
                {administrative ? "Staff across all departments" : department}
              </span>
              <span className="mt-1 block text-sm">
                <strong className="text-emerald-800 in-[[data-portal-appearance=dark]]:text-emerald-300">
                  {counts[0]} with room
                </strong>
                {" and "}
                <strong className="text-red-800 in-[[data-portal-appearance=dark]]:text-red-300">
                  {counts[3]} over capacity
                </strong>
                {" in the first week. "}
                {average !== null && (
                  <>
                    <strong>{average}%</strong> utilization across{" "}
                    {known.length} of {rows.length} staff.
                  </>
                )}
              </span>
            </>
          ) : (
            department
          )
        }
        actions={
          <WorkloadWeekInput
            week={week}
            onChange={onWeekChange}
            rangeLabel={rangeLabel}
          />
        }
      />
      {loading && (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          Loading workload…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-5 text-sm">
          {error}
        </p>
      )}
      {staff && (
        <>
          {rows.length > 0 && (
            <div className="my-5">
              <div
                className="flex h-2 gap-0.5 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                {bands.map(
                  ({ label, fill }, i) =>
                    counts[i] > 0 && (
                      <span
                        key={label}
                        className={fill}
                        style={{ flex: counts[i] }}
                      />
                    ),
                )}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {bands.map(({ label, fill }, i) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <span
                      className={cn("size-2 rounded-sm", fill)}
                      aria-hidden="true"
                    />
                    {label} <strong>{counts[i]}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-5 grid items-start gap-4 @min-[740px]:grid-cols-[minmax(0,1fr)_minmax(210px,26%)]">
            <section className={panel} aria-labelledby="capacity-outlook-title">
              <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <h2
                    id="capacity-outlook-title"
                    className="text-sm font-semibold"
                  >
                    Capacity outlook
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Booked hours as a share of recorded capacity after time off.
                  </p>
                </div>
                {rows.length > 8 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? "Show fewer" : `Show all ${rows.length} staff`}{" "}
                    <ArrowRight aria-hidden="true" />
                  </Button>
                )}
              </div>
              {rows.length ? (
                <>
                  <div
                    className="overflow-x-auto focus-visible:outline focus-visible:outline-ring"
                    tabIndex={0}
                    role="region"
                    aria-label="Weekly utilization"
                  >
                    <table
                      aria-label="Capacity outlook"
                      className="w-full min-w-[510px] border-collapse text-xs"
                    >
                      <thead className="border-y border-border text-[11px] text-muted-foreground">
                        <tr>
                          <th scope="col" className="px-4 py-2 text-left">
                            Person
                          </th>
                          {weeks.map((date, index) => (
                            <th
                              scope="col"
                              key={date.toISOString()}
                              className="px-1 py-2 text-center"
                            >
                              {dayLabel.format(date)}
                              <span className="block font-normal">
                                Week {index + 1}
                              </span>
                            </th>
                          ))}
                          <th scope="col" className="px-4 py-2 text-right">
                            First week
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows
                          .slice(0, expanded ? rows.length : 8)
                          .map(({ person, load }) => (
                            <tr
                              key={person.id}
                              className="border-b border-border"
                            >
                              <th
                                scope="row"
                                className="px-4 py-2 text-left font-semibold"
                              >
                                <div className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] text-foreground"
                                  >
                                    {person.fullName
                                      .split(/\s+/)
                                      .slice(0, 2)
                                      .map((word) => word[0])
                                      .join("")}
                                  </span>
                                  <div>
                                    {person.fullName}
                                    <span className="block font-normal text-muted-foreground">
                                      {[
                                        person.position,
                                        administrative
                                          ? person.department?.name
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  </div>
                                </div>
                              </th>
                              {weeks.map((date, index) => {
                                const cell =
                                  index === 0
                                    ? load
                                    : !future.loading
                                      ? future.data?.[index - 1]?.get(person.id)
                                      : undefined
                                return (
                                  <td
                                    key={date.toISOString()}
                                    className="px-1 py-1 text-center"
                                  >
                                    <span
                                      className={cn(
                                        "block rounded px-1 py-1.5 font-semibold tabular-nums",
                                        bands[cell?.band ?? 4].cell,
                                        index === 0 &&
                                          "ring-1 ring-inset ring-blue-500/40",
                                      )}
                                    >
                                      {cell?.percentage != null ? (
                                        `${cell.percentage}%`
                                      ) : cell?.band === 3 ? (
                                        "Over"
                                      ) : (
                                        <span
                                          aria-label={
                                            cell?.availability ?? "No data"
                                          }
                                        >
                                          —
                                        </span>
                                      )}
                                    </span>
                                  </td>
                                )
                              })}
                              <td
                                className={cn(
                                  "px-4 text-right font-medium whitespace-nowrap",
                                  load.band === 3 &&
                                    "text-red-800 in-[[data-portal-appearance=dark]]:text-red-300",
                                )}
                              >
                                {load.remaining === null ||
                                load.availability === "Unavailable"
                                  ? load.availability
                                  : load.remaining < 0
                                    ? `Over by ${hours.format(-load.remaining)}h`
                                    : `${hours.format(load.remaining)}h free`}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 p-4 text-[11px] text-muted-foreground">
                    {bands.map(({ range, fill }) => (
                      <li key={range} className="flex items-center gap-1.5">
                        <span
                          className={cn("size-2 rounded-sm", fill)}
                          aria-hidden="true"
                        />
                        {range}
                      </li>
                    ))}
                  </ul>
                  {future.loading && (
                    <p
                      role="status"
                      className="px-4 pb-4 text-xs text-muted-foreground"
                    >
                      Loading later weeks…
                    </p>
                  )}
                  {!future.loading &&
                    future.data?.some((result) => !result) && (
                      <p className="px-4 pb-4 text-xs text-muted-foreground">
                        Some later weeks could not be loaded.{" "}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={future.retry}
                        >
                          Retry
                        </Button>
                      </p>
                    )}
                </>
              ) : (
                <p className="px-4 pb-4 text-sm text-muted-foreground">
                  No staff found for this week.
                </p>
              )}
            </section>
            <aside className="grid gap-4 @min-[540px]:grid-cols-2 @min-[740px]:grid-cols-1">
              <section className={cn(panel, "p-4")}>
                <h2 className="text-sm font-semibold">Capacity attention</h2>
                {attention.length ? (
                  <ul className="mt-2 divide-y divide-border text-xs">
                    {attention.slice(0, 3).map(({ person, load }) => (
                      <li
                        key={person.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-2 py-2"
                      >
                        <span className="font-medium">{person.fullName}</span>
                        <span className="text-muted-foreground">
                          {load.band === 3
                            ? `${hours.format(-(load.remaining ?? 0))}h over`
                            : "Needs setup"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No overloads or capacity setup issues in the first week.
                  </p>
                )}
                {attention.length > 3 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {attention.length - 3} more in the outlook
                  </p>
                )}
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="mt-3 h-auto w-full px-4 py-2 whitespace-normal"
                >
                  <Link href={managementHref}>
                    Open Staff Workload Management
                  </Link>
                </Button>
              </section>
              <section className={cn(panel, "p-4")}>
                <h2 className="text-sm font-semibold">Most room in week 1</h2>
                {room.length ? (
                  <ul className="mt-3 space-y-3 text-xs">
                    {room.map(({ person, load }) => (
                      <li
                        key={person.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1"
                      >
                        <span className="font-medium">{person.fullName}</span>
                        <span className="font-semibold text-emerald-800 in-[[data-portal-appearance=dark]]:text-emerald-300">
                          {hours.format(load.remaining ?? 0)}h free
                        </span>
                        <span
                          className="col-span-2 h-1 overflow-hidden rounded-full bg-muted"
                          aria-hidden="true"
                        >
                          <span
                            className="block h-full rounded-full bg-emerald-500"
                            style={{
                              width: `${(100 * (load.remaining ?? 0)) / (load.capacity ?? 1)}%`,
                            }}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No recorded spare capacity in the first week.
                  </p>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </>
  )
}
