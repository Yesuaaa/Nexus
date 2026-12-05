"use client"

import Link from "next/link"
import { useState } from "react"
import { CheckCircle2, ClipboardList, Clock3, LoaderCircle } from "lucide-react"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { ClientTableSkeleton } from "@/components/ui/client-table-skeleton"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { KpiCards } from "@/components/ui/kpi-cards"
import { usePaginatedList } from "@/components/ui/use-paginated-list"
import { TableSearchStatus } from "@/components/ui/table-search-status"
import { TablePaginationFooter } from "@/components/ui/table-pagination-footer"
import { SearchField } from "@/components/ui/search-field"
import type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"
import { serviceRequestStatusValues } from "@/features/service-operations/model/service-request-contracts"
import { cn } from "@/lib/utils"
import {
  listMyServiceRequests,
  type ClientRequestsResponse,
  type ServiceRequestSummary,
} from "../api/client-services-api"
import { ClientRequestsTable } from "../components/client-requests-table"
import { ClientRequestDetails } from "../components/client-request-details"
import { serviceRequestStatuses } from "../model/service-request-status"

const initial: ClientRequestsResponse = {
  requests: [],
  total: 0,
  page: 1,
  pageSize: 10,
  summary: { total: 0, pending: 0, inProgress: 0, completed: 0, cancelled: 0 },
}

const statusOptions: { value: ServiceRequestStatus | ""; label: string }[] = [
  { value: "", label: "All Statuses" },
  ...serviceRequestStatusValues.map((value) => ({
    value,
    label: serviceRequestStatuses[value].label,
  })),
]
const sortOptions: { value: "asc" | "desc"; label: string }[] = [
  { value: "desc", label: "Newest first" },
  { value: "asc", label: "Oldest first" },
]

function matchesTableSearch(item: ServiceRequestSummary, query: string) {
  return [
    item.title,
    item.referenceNumber,
    item.service.name,
    item.packageName,
    item.package?.name,
  ].some((value) => value?.toLowerCase().includes(query))
}

export function ClientServiceRequestsPage({
  requestId,
}: { requestId?: string } = {}) {
  const [search, setSearch] = useState("")
  const query = search.trim()
  const [status, setStatus] = useState<ServiceRequestStatus | "">("")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")
  const [selected, setSelected] = useState<ServiceRequestSummary | null>(null)
  const [dismissedLinkedRequest, setDismissedLinkedRequest] = useState(false)
  const filtered = Boolean(query || status)

  const list = usePaginatedList({
    params: { search: query, status, sortOrder },
    load: ({ page, signal }) =>
      listMyServiceRequests({ page, search: query, status, sortOrder, signal }),
    rows: (result) => result.requests,
    matches: matchesTableSearch,
    initial,
    refresh: "focus",
    viewKeyFrom: "request",
    fallbackError: "Could not load your service requests.",
    onLoaded: (result) =>
      setSelected((current) =>
        current
          ? (result.requests.find((item) => item.id === current.id) ?? null)
          : null,
      ),
  })
  const { setPage, retry } = list
  const summary = (list.data ?? initial).summary
  const visibleRequest =
    selected ??
    (!dismissedLinkedRequest && requestId
      ? list.data?.requests.find((item) => item.id === requestId)
      : null)

  function clearFilters() {
    setSearch("")
    setStatus("")
    setPage(1)
  }
  const metrics = [
    {
      label: "Total Requests",
      value: summary.total,
      description: "All your service requests",
      icon: ClipboardList,
      iconClassName: "text-[color:var(--portal-selected-text,#2058d4)]",
    },
    {
      label: "Pending",
      value: summary.pending,
      description: "Waiting for Department Head acceptance",
      icon: Clock3,
      iconClassName: "text-[color:var(--portal-warning,#b78112)]",
    },
    {
      label: "In Progress",
      value: summary.inProgress,
      description: "Under review or activated",
      icon: LoaderCircle,
      iconClassName: "text-[color:var(--portal-selected-text,#2058d4)]",
    },
    {
      label: "Concluded",
      value: summary.completed,
      description: "Accomplished service requests",
      icon: CheckCircle2,
      iconClassName: "text-[color:var(--portal-success,#159447)]",
    },
  ]
  return (
    <main
      className={cn(contentClass, "p-[clamp(20px,2.1vw,32px)]")}
      aria-label="Booked requests"
    >
      <PageHeader
        eyebrow="Service requests"
        title="Booked Requests"
        description="Track your requests, review project details, and follow their progress."
        tone="client"
        mobileActions="stack"
        actions={
          <PageHeaderButton asChild>
            <Link href="/services">
              <PageHeaderPlusIcon />
              New Service Request
            </Link>
          </PageHeaderButton>
        }
      />
      <div className="mt-[clamp(30px,4vw,52px)]">
        <KpiCards
          metrics={metrics}
          label="Your request overview"
          pending={!list.hasLoaded}
          unavailable={Boolean(list.error)}
          showCharts={false}
          variant="strip"
          className="grid-cols-4 max-[900px]:grid-cols-2"
        />
      </div>
      <section
        className="@container mt-6 min-w-0 overflow-hidden rounded-[13px] border border-[color:var(--portal-border,#dce3ee)] bg-background"
        aria-label="Request history"
      >
        <div className={`${filterBarClass} p-4`}>
          <SearchField
            label="Search service requests"
            containerClassName="flex-1 rounded-full bg-[var(--portal-canvas,#f4f7f9)]"
            placeholder="Search reference, service or package…"
            value={search}
            maxLength={100}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            label="Filter by request status"
            value={status}
            options={statusOptions}
            triggerClassName="w-[165px]"
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <FilterSelect
            label="Sort service requests"
            value={sortOrder}
            options={sortOptions}
            triggerClassName="w-[160px]"
            onChange={(value) => {
              setSortOrder(value)
              setPage(1)
            }}
          />
          {Boolean(search || status) && (
            <Button
              variant="outline"
              className="h-[34px] text-xs max-[560px]:h-11"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          )}
        </div>
        {!list.hasLoaded ||
        list.searchSkeleton ||
        (list.loading && !list.hasCurrentData && !list.previewing) ? (
          <ClientTableSkeleton
            label="your service requests"
            columns={5}
            gridClassName="grid grid-cols-[minmax(180px,2fr)_minmax(140px,1.2fr)_minmax(100px,1fr)_minmax(100px,1fr)_70px] items-center gap-3.5"
          />
        ) : (
          <ClientRequestsTable
            requests={list.rows}
            viewKey={list.tableViewKey}
            quickKey={query}
            onRowsSettled={list.onRowsSettled}
            loading={list.loading}
            error={list.error}
            onRetry={retry}
            emptyMessage={
              list.loading && list.previewing ? (
                <span role="status">Searching…</span>
              ) : filtered ? (
                "No service requests match your search or filters."
              ) : (
                "No service requests yet. Browse services to get started."
              )
            }
            onView={(request) => {
              setSelected(request)
              retry()
            }}
            onCancelled={retry}
          />
        )}
        <TableSearchStatus
          active={
            list.loading && list.previewing && Boolean(list.preview?.length)
          }
          label="requests"
        />
        {list.footer && (
          <TablePaginationFooter
            {...list.footer}
            label="Service request pages"
            onPageChange={setPage}
            className="px-4 pb-4 text-[color:var(--portal-secondary-text,#52627a)]"
          />
        )}
      </section>
      {visibleRequest && (
        <ClientRequestDetails
          request={visibleRequest}
          onClose={() => {
            setDismissedLinkedRequest(true)
            setSelected(null)
          }}
        />
      )}
    </main>
  )
}
