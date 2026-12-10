import type { CSSProperties } from "react"
import { CountUp } from "@/components/ui/count-up"
import { DataTableErrorState } from "@/components/ui/responsive-data-table"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { ClientRequestsResponse } from "../api/client-services-api"
import { serviceRequestStatuses } from "../model/service-request-status"

const statusGrid =
  "grid gap-1.5 @min-[18.75rem]:grid-cols-(--request-status-columns)"

export function ClientRequestsSummary({
  summary,
  pending,
  unavailable,
}: {
  summary: ClientRequestsResponse["summary"]
  pending: boolean
  unavailable: boolean
}) {
  const openCount = summary.pending + summary.inProgress
  const hasStatusBreakdown =
    summary.inProgress === 0 ||
    (summary.underConsultation !== undefined && summary.activated !== undefined)
  const statuses = [
    {
      label: serviceRequestStatuses.SUBMITTED.label,
      count: summary.pending,
      className: "bg-[#dfad64] text-[#302212]",
    },
    ...(hasStatusBreakdown
      ? [
          {
            label: serviceRequestStatuses.UNDER_REVIEW.label,
            count: summary.underConsultation ?? 0,
            className: "bg-[#4569c2] text-white",
          },
          {
            label: serviceRequestStatuses.ACTIVATED.label,
            count: summary.activated ?? 0,
            className: "bg-[#2c6c62] text-white",
          },
        ]
      : [
          {
            label: "In progress",
            count: summary.inProgress,
            className: "bg-[#4569c2] text-white",
          },
        ]),
  ]
  const statusColumns = {
    "--request-status-columns": statuses
      .map(({ count }) => `minmax(6rem, ${openCount === 0 ? 1 : count}fr)`)
      .join(" "),
  } as CSSProperties

  return (
    <section
      aria-label="Your request overview"
      aria-busy={pending}
      className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(7rem,21%)_minmax(0,1fr)] sm:px-[22px] sm:py-5 [body[data-portal-appearance=dark]_&]:bg-background"
    >
      <div className="min-w-0">
        <h2 className="m-0 text-xs leading-4 text-muted-foreground">
          Service requests
        </h2>
        {pending ? (
          <Skeleton className="mt-3 h-[52px] w-16" />
        ) : (
          <p className="mt-3 mb-0 text-[52px] leading-none font-semibold tracking-tight text-foreground tabular-nums [overflow-wrap:anywhere]">
            {unavailable ? (
              "—"
            ) : (
              <CountUp value={summary.total} minimumIntegerDigits={2} />
            )}
          </p>
        )}
        <p className="mt-1 mb-0 text-xs leading-4 text-muted-foreground">
          Total requests
        </p>
      </div>
      {pending ? (
        <div className="@container grid gap-3.5">
          <div className={statusGrid} style={statusColumns}>
            {statuses.map(({ label }) => (
              <Skeleton key={label} className="h-[104px] rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-4 w-36 max-w-full" />
        </div>
      ) : unavailable ? (
        <DataTableErrorState
          message="Request data unavailable"
          announce={false}
        />
      ) : (
        <div className="@container min-w-0">
          <dl
            aria-label="Open requests by status"
            className={cn("m-0", statusGrid)}
            style={statusColumns}
          >
            {statuses.map(({ label, count, className }) => (
              <div
                key={label}
                className={cn(
                  "flex min-h-[104px] min-w-0 flex-col rounded-lg px-[min(17px,10%)] py-3.5",
                  className,
                )}
              >
                <dt className="min-h-8 text-[11px] leading-4 font-medium [overflow-wrap:anywhere] sm:text-xs">
                  {label}
                </dt>
                <dd className="m-0 flex flex-1 flex-wrap items-start justify-between gap-x-2 gap-y-1 pt-2 tabular-nums">
                  <span className="min-w-0 text-[36px] leading-none font-semibold tracking-tight [overflow-wrap:anywhere]">
                    <CountUp value={count} minimumIntegerDigits={2} />
                  </span>
                  <span className="ml-auto self-end text-sm leading-4 font-medium">
                    {summary.total > 0
                      ? Math.round((count / summary.total) * 100)
                      : 0}
                    %<span className="sr-only"> of all requests</span>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <ul className="mt-3.5 mb-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-xs leading-4 text-muted-foreground">
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-[var(--portal-chart-success,#2fa47a)]"
              />
              Concluded · {summary.completed.toLocaleString("en-US")}{" "}
              {summary.completed === 1 ? "request" : "requests"}
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-[var(--portal-chart-danger,#c0647f)]"
              />
              Cancelled · {summary.cancelled.toLocaleString("en-US")}{" "}
              {summary.cancelled === 1 ? "request" : "requests"}
            </li>
          </ul>
        </div>
      )}
    </section>
  )
}
