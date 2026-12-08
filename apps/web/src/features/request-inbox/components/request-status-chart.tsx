import { useId } from "react"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { InboxOverview, InboxView } from "../api/request-inbox-api"
import styles from "../styles/request-overview.module.css"

const stages = [
  { status: "SUBMITTED", label: "Awaiting action", view: "pending" },
  { status: "UNDER_REVIEW", label: "Under review", view: "under-review" },
  { status: "ACTIVATED", label: "Active", view: "activated" },
  { status: "CONCLUDED", label: "Concluded", view: "concluded" },
  { status: "CANCELLED", label: "Cancelled", view: "cancelled" },
] as const

type StatusRow = { label: string; count: number; view?: InboxView }

const formatCount = new Intl.NumberFormat("en-PH")

export function RequestStatusChart({
  data,
  loading,
  unavailable,
}: {
  data: InboxOverview | undefined
  loading: boolean
  unavailable: boolean
}) {
  const headingId = useId()
  const total = data?.total ?? 0
  const counts = data?.statusCounts ?? {}
  const rows: StatusRow[] = stages.map(({ status, label, view }) => ({
    label,
    view,
    // The cancelled inbox filter also includes declined (CLOSED) requests.
    count:
      (counts[status] ?? 0) + (view === "cancelled" ? (counts.CLOSED ?? 0) : 0),
  }))
  const other = total - rows.reduce((sum, row) => sum + row.count, 0)
  if (other > 0) rows.push({ label: "Other statuses", count: other })

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={loading}
      className={cn(
        "portal-content-card min-w-0 rounded-[22px] border border-border bg-card p-5",
        styles.queue,
      )}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border pb-3">
        <h2 id={headingId} className="m-0 text-base font-semibold">
          Request queue
        </h2>
        {loading ? (
          <Skeleton className="h-6 w-14" />
        ) : (
          <p className="m-0 flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-xl leading-none font-semibold tracking-[-0.035em] tabular-nums [overflow-wrap:anywhere]">
              {unavailable ? "—" : formatCount.format(total)}
            </span>
            <span className="text-xs text-[color:var(--queue-muted)]">
              total requests
            </span>
          </p>
        )}
      </header>
      {loading ? (
        <div className="mt-5 grid gap-4" aria-hidden="true">
          {stages.map(({ status }) => (
            <Skeleton key={status} className="h-7 w-full" />
          ))}
        </div>
      ) : unavailable ? (
        <p className="mt-4 mb-0 text-sm text-[color:var(--queue-muted)]">
          Request counts are unavailable.
        </p>
      ) : total === 0 ? (
        <p className="mt-4 mb-0 text-sm text-[color:var(--queue-muted)]">
          No requests are visible to your department.
        </p>
      ) : (
        <ul className="-mx-2 mt-2 mb-0 list-none p-0">
          {rows.map(({ label, count, view }) => {
            const share = (count / total) * 100
            const countLabel = formatCount.format(count)
            const shareLabel = `${share.toFixed(1)}%`
            const className = cn(
              "grid min-w-0 grid-cols-[minmax(0,1fr)_auto_6ch_1rem] items-baseline gap-x-2 gap-y-1 rounded-lg px-2 py-2 text-xs",
              view === "pending" && count > 0 && styles.pending,
            )
            const content = (
              <>
                <span className="min-w-0 font-medium">{label}</span>
                <span className="text-right font-semibold text-[color:var(--queue-fill)] tabular-nums">
                  {countLabel}
                </span>
                <span className="text-right text-xs text-[color:var(--queue-muted)] tabular-nums">
                  {shareLabel}
                </span>
                {view && (
                  <ArrowUpRight
                    size={14}
                    aria-hidden="true"
                    className="self-center text-[color:var(--queue-muted)]"
                  />
                )}
                <span className={styles.track} aria-hidden="true">
                  <span style={{ width: `${Math.min(share, 100)}%` }} />
                </span>
              </>
            )
            return (
              <li key={label}>
                {view ? (
                  <Link
                    href={`/request-inbox?view=${view}`}
                    aria-label={`${label}, ${countLabel} ${count === 1 ? "request" : "requests"}, ${shareLabel} of total`}
                    className={cn(
                      className,
                      "text-foreground no-underline hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                    )}
                  >
                    {content}
                  </Link>
                ) : (
                  <div className={className}>{content}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
