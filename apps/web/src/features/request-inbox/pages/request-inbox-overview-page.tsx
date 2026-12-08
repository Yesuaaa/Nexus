"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageHeaderLink } from "@/components/layout/page-header-link"
import { contentClass, focusRing } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { RowsSkeleton } from "@/components/ui/overview-panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BookingStatusPill } from "@/features/bookings/components/booking-status-pill"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { useAsyncResource } from "@/lib/use-async-resource"
import { cn } from "@/lib/utils"
import { getInboxOverview } from "../api/request-inbox-api"
import {
  RequestAcceptance,
  RequestAging,
  RequestIntakeChart,
} from "../components/request-overview-insights"
import { RequestStatusChart } from "../components/request-status-chart"
import styles from "../styles/request-overview.module.css"

function shortReference(reference: string) {
  return reference.length > 15 ? `${reference.slice(0, 12)}…` : reference
}

export function RequestInboxOverviewPage() {
  const { data, loading, error, retry } = useAsyncResource(
    getInboxOverview,
    [],
    {
      fallbackError: "Couldn't load the request overview.",
    },
  )
  const { formatDate } = useDatePreferences()
  const recentRequests = data?.recentRequests ?? []
  const analytics = error ? undefined : data?.analytics

  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Request overview"
    >
      <PageHeader
        title="Request Overview"
        titleSize="large"
        description={
          data?.department.name && (
            <span className="text-sm [overflow-wrap:anywhere]">
              {data.department.name} Department
            </span>
          )
        }
        actions={
          <PageHeaderLink href="/request-inbox">Open inbox</PageHeaderLink>
        }
      />
      {error && (
        <Alert className="mt-4">
          {error}{" "}
          <Button variant="ghost" size="sm" onClick={retry}>
            Try again
          </Button>
        </Alert>
      )}
      <div className="mt-5 grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:gap-y-6">
        <RequestIntakeChart weeks={analytics?.intake} loading={loading} />
        <div className="grid min-w-0 gap-3.5">
          <RequestAging analytics={analytics} loading={loading} />
          <RequestAcceptance
            acceptance={analytics?.acceptance}
            loading={loading}
          />
        </div>
        <section
          aria-labelledby="recent-requests-heading"
          className="min-w-0"
          aria-busy={loading}
        >
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border pt-1 pb-4">
            <h2
              id="recent-requests-heading"
              className="m-0 text-xl leading-tight font-semibold tracking-[-0.04em] text-foreground sm:text-2xl"
            >
              Recent requests
            </h2>
            {!loading && !error && recentRequests.length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {recentRequests.length} shown
              </span>
            )}
          </header>
          {loading ? (
            <div className="pt-4">
              <RowsSkeleton rows={5} />
            </div>
          ) : error ? (
            <p className="text-sm text-muted-foreground">
              Recent requests are unavailable.
            </p>
          ) : recentRequests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent requests.</p>
          ) : (
            <Table
              aria-label="Recent requests"
              className={cn(
                styles.ledger,
                "[&_td]:px-0 [&_td]:py-2.5 [&_th]:h-9 [&_th]:px-0 [&_th]:font-medium [&_th]:text-muted-foreground",
              )}
            >
              <TableHeader>
                <TableRow className="[--portal-skeleton:transparent]">
                  <TableHead scope="col">Service / Request</TableHead>
                  <TableHead scope="col" className="w-[26%]">
                    Status
                  </TableHead>
                  <TableHead scope="col" className="w-[24%] text-right">
                    Date received
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRequests.map((request) => {
                  const reference = request.referenceNumber ?? request.id
                  return (
                    <TableRow key={request.id}>
                      <TableCell>
                        <Link
                          href={`/request-inbox?request=${encodeURIComponent(request.id)}`}
                          aria-label={`View ${request.service.name} request`}
                          className={cn(
                            "group grid min-h-11 content-center gap-0.5 rounded-md pr-2 no-underline",
                            focusRing,
                            "focus-visible:outline-offset-[-2px]",
                          )}
                        >
                          <span className="flex min-w-0 items-baseline gap-1.5">
                            <span className="min-w-0 text-sm font-semibold text-foreground [overflow-wrap:anywhere] group-hover:underline">
                              {request.service.name}
                            </span>
                            <ArrowUpRight
                              size={13}
                              aria-hidden="true"
                              className="shrink-0 self-center text-[color:var(--portal-selected-text,#203f8c)]"
                            />
                          </span>
                          <span
                            className="text-xs text-muted-foreground tabular-nums"
                            title={reference}
                          >
                            {shortReference(reference)}
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <BookingStatusPill
                          status={request.status}
                          className="bg-transparent px-0 py-0 whitespace-normal text-xs"
                          label={
                            request.status === "SUBMITTED"
                              ? "Pending"
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        <time dateTime={request.createdAt}>
                          {formatDate(request.createdAt)}
                        </time>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </section>
        <RequestStatusChart
          data={data}
          loading={loading}
          unavailable={Boolean(error)}
        />
      </div>
    </main>
  )
}
