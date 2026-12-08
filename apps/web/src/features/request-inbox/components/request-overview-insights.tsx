import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { InboxOverviewAnalytics } from "../api/request-inbox-api"
import styles from "../styles/request-overview.module.css"

const number = new Intl.NumberFormat("en-PH")
const utcDate = new Intl.DateTimeFormat("en-PH", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
})

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return "<1 min"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

export function RequestIntakeChart({
  weeks,
  loading,
}: {
  weeks?: InboxOverviewAnalytics["intake"]
  loading: boolean
}) {
  const total = weeks?.reduce((sum, week) => sum + week.count, 0) ?? 0
  const peak = Math.max(1, ...(weeks?.map((week) => week.count) ?? []))
  const first = weeks?.[0]
  const last = weeks?.at(-1)

  return (
    <section
      aria-labelledby="request-intake-heading"
      aria-busy={loading}
      className={cn(
        "flex min-w-0 flex-col self-stretch rounded-[24px] p-5 sm:p-6",
        (loading || weeks) && "min-h-72 lg:min-h-80",
        styles.intake,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="request-intake-heading" className="m-0 text-base font-semibold">
          Request intake
        </h2>
        {first && last && (
          <p className="m-0 text-xs text-[color:var(--intake-muted)]">
            {utcDate.formatRange(
              new Date(first.startDate),
              new Date(last.endDate),
            )}{" "}
            · UTC
          </p>
        )}
      </header>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-13 w-32" />
          <Skeleton className="mt-6 min-h-28 flex-1" />
        </>
      ) : !weeks ? (
        <p className="mt-4 mb-0 text-sm text-[color:var(--intake-muted)]">
          Intake data is unavailable.
        </p>
      ) : (
        <>
          <p className="mt-2 mb-0 flex flex-wrap items-baseline gap-x-2.5">
            <strong className="text-[clamp(2.75rem,5vw,4rem)] leading-none font-semibold tracking-[-0.065em] tabular-nums">
              {number.format(total)}
            </strong>
            <span className="text-sm text-[color:var(--intake-muted)]">
              received in the last 28 days
            </span>
          </p>
          <ul
            aria-label="Intake by week"
            className="m-0 mt-5 grid min-h-36 flex-1 list-none grid-cols-4 gap-2 p-0 sm:gap-5"
          >
            {weeks.map(({ startDate, endDate, count }, index) => (
              <li
                key={startDate}
                className="grid min-w-0 grid-rows-[minmax(0,1fr)_auto]"
              >
                <div
                  className={cn(
                    "flex flex-col items-center justify-end pt-6",
                    styles.plot,
                  )}
                >
                  <div
                    className={cn(
                      "relative w-3/4 max-w-28 rounded-t-md",
                      index === weeks.length - 1
                        ? styles.currentBar
                        : styles.intakeBar,
                    )}
                    style={{ height: `${(count / peak) * 100}%` }}
                  >
                    <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs font-semibold tabular-nums">
                      {number.format(count)}
                    </span>
                  </div>
                </div>
                <span className="pt-2 text-center text-xs text-[color:var(--intake-muted)]">
                  <span className="sr-only"> requests, week of </span>
                  <time dateTime={startDate.slice(0, 10)}>
                    {utcDate.format(new Date(startDate))}
                  </time>
                  <span className="sr-only">
                    {" "}
                    to {utcDate.format(new Date(endDate))}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 mb-0 text-xs text-[color:var(--intake-muted)]">
            Week starting · Requests currently visible to your department
          </p>
        </>
      )}
    </section>
  )
}

export function RequestAging({
  analytics,
  loading,
}: {
  analytics?: InboxOverviewAnalytics
  loading: boolean
}) {
  const aging = analytics?.aging
  const ranges = [
    { label: "Under 24h", count: aging?.underDay ?? 0, tone: styles.ageRecent },
    {
      label: "1–2 days",
      count: aging?.oneToTwoDays ?? 0,
      tone: styles.ageMiddle,
    },
    {
      label: "3+ days",
      count: aging?.threeOrMoreDays ?? 0,
      tone: styles.ageOld,
    },
  ]
  const oldest = aging?.oldest
  const wait =
    oldest && analytics
      ? duration(
          (Date.parse(analytics.asOf) - Date.parse(oldest.createdAt)) / 1000,
        )
      : null

  return (
    <OverviewPanel
      title="Waiting for acceptance"
      titleClassName="text-base tracking-[-0.02em]"
      className="rounded-[22px] bg-card"
      action={
        <Link
          href="/request-inbox?view=pending"
          className={cn(
            "inline-flex min-h-7 shrink-0 items-center gap-1 rounded text-xs font-semibold text-[color:var(--portal-selected-text,#203f8c)] hover:underline",
            focusRing,
          )}
        >
          Pending inbox <ChevronRight size={13} aria-hidden="true" />
        </Link>
      }
    >
      {loading ? (
        <RowsSkeleton rows={2} />
      ) : !aging ? (
        <p className="m-0 text-xs text-muted-foreground">
          Waiting times are unavailable.
        </p>
      ) : !oldest ? (
        <p className="m-0 text-sm text-muted-foreground">
          No requests are waiting for acceptance.
        </p>
      ) : (
        <>
          <div
            className="flex h-2 overflow-hidden rounded-full bg-muted"
            aria-hidden="true"
          >
            {ranges.map(({ label, count, tone }) => (
              <span
                key={label}
                className={cn("basis-0", tone)}
                style={{ flexGrow: count }}
              />
            ))}
          </div>
          <dl className="m-0 mt-2.5 grid grid-cols-3 gap-1.5">
            {ranges.map(({ label, count, tone }) => (
              <div key={label} className="grid justify-items-start gap-0.5">
                <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", tone)}
                    aria-hidden="true"
                  />
                  {label}
                </dt>
                <dd className="m-0 text-lg leading-tight font-semibold text-foreground tabular-nums">
                  {number.format(count)}
                </dd>
              </div>
            ))}
          </dl>
          <Link
            href={`/request-inbox?request=${encodeURIComponent(oldest.id)}`}
            className={cn(
              "mt-3 grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md border-t border-border pt-2.5 no-underline hover:text-[color:var(--portal-selected-text,#203f8c)]",
              focusRing,
            )}
          >
            <span className="min-w-0">
              <span className="block text-xs text-muted-foreground">
                Longest waiting
              </span>
              <span
                className="block truncate text-sm font-semibold"
                title={oldest.service.name}
              >
                {oldest.service.name}
              </span>
              {oldest.referenceNumber && (
                <span className="sr-only"> {oldest.referenceNumber}</span>
              )}
            </span>
            <span className="text-sm font-semibold text-[color:var(--portal-warning,#805316)] tabular-nums">
              {wait}
            </span>
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </>
      )}
    </OverviewPanel>
  )
}

export function RequestAcceptance({
  acceptance,
  loading,
}: {
  acceptance?: InboxOverviewAnalytics["acceptance"]
  loading: boolean
}) {
  return (
    <OverviewPanel
      title="Time to acceptance"
      titleClassName="text-base tracking-[-0.02em]"
      variant="compact"
      className="rounded-[20px] bg-[color-mix(in_srgb,var(--card)_78%,var(--portal-selected,#e5edfc))]"
    >
      {loading ? (
        <Skeleton className="h-8 w-32" />
      ) : !acceptance ? (
        <p className="m-0 text-xs text-muted-foreground">
          Acceptance timing is unavailable.
        </p>
      ) : acceptance.medianSeconds === null ? (
        <p className="m-0 text-xs text-muted-foreground">
          No recorded acceptances in the last 28 days.
        </p>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <strong className="text-[clamp(1.65rem,2.8vw,2.25rem)] leading-none font-semibold tracking-[-0.05em] tabular-nums">
            {duration(acceptance.medianSeconds)}
          </strong>
          <span className="text-xs text-muted-foreground">
            Median · {number.format(acceptance.count)} accepted in the last 28
            days
          </span>
        </div>
      )}
    </OverviewPanel>
  )
}
