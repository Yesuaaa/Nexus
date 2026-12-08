"use client"

import Link from "next/link"
import {
  Activity,
  ArrowRight,
  Building2,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Inbox,
} from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { PageHeaderLink } from "@/components/layout/page-header-link"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import {
  SegmentMeter,
  StatStrip,
  type StatStripItem,
} from "@/components/ui/stat-strip"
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

function shortReference(reference: string) {
  return reference.length > 15 ? `${reference.slice(0, 12)}…` : reference
}

export function RequestInboxOverviewPage() {
  const overview = useAsyncResource(getInboxOverview, [], {
    fallbackError: "Couldn't load the request overview.",
  })
  const { formatDate } = useDatePreferences()
  const data = overview.data
  const unavailable = Boolean(overview.error)
  const count = (status: string) => data?.statusCounts[status] ?? 0
  const pending = count("SUBMITTED")
  const underReview = count("UNDER_REVIEW")
  const activated = count("ACTIVATED")
  const total = data?.total ?? 0
  const other = Math.max(0, total - pending - underReview - activated)
  const breakdown = [
    { label: "Awaiting action", value: pending, colorClass: "bg-amber-500" },
    { label: "Under review", value: underReview, colorClass: "bg-blue-600" },
    { label: "Active", value: activated, colorClass: "bg-emerald-600" },
    ...(other
      ? [{ label: "Other statuses", value: other, colorClass: "bg-slate-500" }]
      : []),
  ]
  const metrics: StatStripItem[] = [
    {
      label: "Awaiting action",
      value: String(pending),
      caption: "Requires attention",
      icon: CircleAlert,
      tone: "bg-[#fff3df] text-[#a45b12]",
      href: "/request-inbox?view=pending",
      ariaLabel: "View pending requests",
    },
    {
      label: "Under review",
      value: String(underReview),
      caption: "Being evaluated",
      icon: ClipboardList,
      tone: "bg-[#e8eef8] text-[#284f9e]",
      href: "/request-inbox?view=under-review",
      ariaLabel: "View requests under review",
    },
    {
      label: "Active requests",
      value: String(activated),
      caption: "Currently active",
      icon: Activity,
      tone: "bg-[#e6f4ee] text-[#25745b]",
      href: "/request-inbox?view=activated",
      ariaLabel: "View active requests",
    },
    {
      label: "Total requests",
      value: String(total),
      caption: "Department requests",
      icon: Inbox,
      tone: "bg-[#eef0f3] text-[#596579]",
      href: "/request-inbox",
      ariaLabel: "View all requests",
    },
  ]
  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Request overview"
    >
      <PageHeader
        title="Request Overview"
        description={
          <span className="grid gap-1">
            <span>
              Monitor and manage incoming requests for your department.
            </span>
            {data?.department.name && (
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <Building2 size={14} aria-hidden="true" />
                {data.department.name} Department
              </span>
            )}
          </span>
        }
        actions={
          <PageHeaderLink href="/request-inbox">Open inbox</PageHeaderLink>
        }
      />
      {overview.error && (
        <Alert className="mt-[18px]">
          {overview.error}{" "}
          <Button variant="ghost" size="sm" onClick={overview.retry}>
            Try again
          </Button>
        </Alert>
      )}
      <div className="mt-5 grid gap-4">
        <StatStrip
          layout="cards"
          label="Department request figures"
          pending={overview.loading}
          unavailable={unavailable}
          items={metrics}
        />
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <OverviewPanel
            title="Request distribution"
            description="Current department request status."
            className="bg-card"
          >
            {overview.loading ? (
              <RowsSkeleton />
            ) : unavailable ? (
              <p className="text-xs text-muted-foreground">
                Request distribution is unavailable.
              </p>
            ) : total === 0 ? (
              <p className="text-xs text-muted-foreground">
                No requests are visible to your department.
              </p>
            ) : (
              <>
                <SegmentMeter
                  label="Request distribution"
                  segments={breakdown}
                  size="large"
                />
                <ul className="mt-4 grid list-none gap-3 p-0">
                  {breakdown.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2.5 shrink-0 rounded-full",
                          item.colorClass,
                        )}
                      />
                      <span className="min-w-0 flex-1">{item.label}</span>
                      <span className="font-semibold tabular-nums">
                        {item.value}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {((item.value / total) * 100).toFixed(1)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </OverviewPanel>
          <OverviewPanel
            title="Needs your attention"
            description="Requests requiring department action."
            className="bg-card"
          >
            {overview.loading ? (
              <RowsSkeleton />
            ) : unavailable ? (
              <p className="text-xs text-muted-foreground">
                Pending requests are unavailable.
              </p>
            ) : pending ? (
              <>
                <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
                  <CircleAlert
                    size={18}
                    className="shrink-0 text-amber-700 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="m-0 text-xl font-semibold text-foreground tabular-nums">
                      {pending} pending
                    </p>
                    <p className="m-0 text-xs text-muted-foreground">
                      Awaiting department action
                    </p>
                  </div>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/request-inbox?view=pending">
                    Review pending requests{" "}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </Button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                No requests are awaiting department action.
              </p>
            )}
          </OverviewPanel>
        </div>
        <OverviewPanel
          title="Recent requests"
          description="Latest requests visible to your department."
          className="bg-card"
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href="/request-inbox">
                View all requests <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          {overview.loading ? (
            <RowsSkeleton />
          ) : unavailable ? (
            <p className="text-xs text-muted-foreground">
              Recent requests are unavailable.
            </p>
          ) : !data?.recentRequests.length ? (
            <p className="text-xs text-muted-foreground">
              No requests are visible to your department.
            </p>
          ) : (
            <>
              <Table density="compact" aria-label="Recent requests">
                <TableHeader>
                  <TableRow>
                    <TableHead>Service / Request</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date received</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentRequests.map((request) => (
                    <TableRow key={request.id}>
                      <TableCell>
                        <div className="font-semibold">
                          {request.service.name}
                        </div>
                        <div className="text-muted-foreground">
                          {shortReference(
                            request.referenceNumber ?? request.id,
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <BookingStatusPill
                          status={request.status}
                          label={
                            request.status === "SUBMITTED"
                              ? "Pending"
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <time dateTime={request.createdAt}>
                          {formatDate(request.createdAt)}
                        </time>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="ghost" size="boardAction">
                          <Link
                            href={`/request-inbox?request=${encodeURIComponent(request.id)}`}
                            aria-label={`View ${request.service.name} request`}
                          >
                            <ChevronRight size={16} aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="mt-3 mb-0 text-xs text-muted-foreground">
                Showing {data.recentRequests.length} of {data.total} requests
              </p>
            </>
          )}
        </OverviewPanel>
      </div>
    </main>
  )
}
