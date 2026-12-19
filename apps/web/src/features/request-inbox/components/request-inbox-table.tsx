import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { Eye, MessageSquare, Trash2 } from "lucide-react"
import { AnimatedSlotGridBody } from "@/components/ui/animated-data-row"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import {
  RowActionLabel,
  RowActionsMenu,
  type RowActionMenuItem,
} from "@/components/ui/row-actions-menu"
import { TableSortButton } from "@/components/ui/table-sort-button"
import { Pill } from "@/components/ui/pill"
import {
  DataTableErrorRow,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
} from "@/components/ui/responsive-data-table"
import { BookingStatusPill } from "@/features/bookings/components/booking-status-pill"
import { cn } from "@/lib/utils"
import type { InboxRequest, InboxSort } from "../api/request-inbox-api"

const grid =
  "grid grid-cols-[minmax(120px,1.2fr)_minmax(120px,1.2fr)_minmax(130px,1.2fr)_minmax(100px,1fr)_minmax(100px,1fr)_112px] items-center gap-3.5 @max-[1000px]:grid-cols-[minmax(0,1fr)_auto]"

function rowClass(_request: InboxRequest, _index: number, isLast: boolean) {
  return cn(
    grid,
    "h-[58px] border-b border-[color:var(--portal-border,#eceef1)] bg-background px-4 py-[7px] text-xs text-foreground transition-colors hover:bg-[var(--portal-hover,#e8eef2)] @max-[1000px]:h-auto @max-[1000px]:px-3 @max-[1000px]:py-2.5 @max-[1000px]:gap-y-2",
    isLast && "rounded-b-[7px] border-b-0",
  )
}

function requestKey(request: InboxRequest) {
  return request.id
}

function StatusCell({ request }: { request: InboxRequest }) {
  if (request.status === "SUBMITTED") return <Pill tone="warning">Pending</Pill>
  return <BookingStatusPill status={request.status} />
}

type InboxAction = "view" | "chat" | "delete"

/** Mirrors the API rule: only bookings closed before any department took them. */
function canDeleteRequest(request: InboxRequest) {
  return (
    !request.acceptedDepartmentId &&
    (request.status === "CLOSED" || request.status === "CANCELLED")
  )
}

const dangerItem =
  "text-[color:var(--portal-danger,#c33945)] hover:bg-[var(--portal-danger-hover,#fff0f1)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[color:var(--portal-danger,#c33945)] focus-visible:bg-[var(--portal-danger-hover,#fff0f1)]"

function RequestInboxRowActions({
  request,
  readOnly,
  onView,
  onGoToChat,
  onDelete,
}: {
  request: InboxRequest
  readOnly: boolean
  onView: (request: InboxRequest) => void
  onGoToChat: (request: InboxRequest) => void
  onDelete: (request: InboxRequest) => void
}) {
  const itemLabel = request.referenceNumber ?? request.id
  const items: RowActionMenuItem<InboxAction>[] = [
    {
      action: "view",
      label: (
        <RowActionLabel icon={Eye}>
          {readOnly ? "Inspect request" : "Review request"}
        </RowActionLabel>
      ),
    },
  ]
  if (!readOnly) {
    items.push({
      action: "chat",
      label: <RowActionLabel icon={MessageSquare}>Go to chat</RowActionLabel>,
    })
    if (canDeleteRequest(request))
      items.push({
        action: "delete",
        label: <RowActionLabel icon={Trash2}>Delete request</RowActionLabel>,
        className: dangerItem,
        separatorBefore: true,
      })
  }
  return (
    <RowActionsMenu
      triggerId={`request-actions-${request.id}`}
      triggerLabel={`More actions for request ${request.id}`}
      menuLabel={`Actions for request ${itemLabel}`}
      items={items}
      onAction={(action) => {
        if (action === "view") onView(request)
        else if (action === "chat") onGoToChat(request)
        else onDelete(request)
      }}
    />
  )
}

export function RequestInboxTable({
  requests,
  loading,
  error,
  viewKey,
  quickKey,
  onRowsSettled,
  onRetry,
  onView,
  onGoToChat,
  onDelete,
  sortBy,
  sortDir,
  onSort,
  readOnly = false,
}: {
  requests: InboxRequest[]
  loading: boolean
  error: string
  viewKey: string
  quickKey: string
  onRowsSettled?: () => void
  onRetry: () => void
  onView: (request: InboxRequest) => void
  onGoToChat: (request: InboxRequest) => void
  onDelete: (request: InboxRequest) => void
  sortBy: InboxSort
  sortDir: "asc" | "desc"
  onSort: (column: InboxSort) => void
  readOnly?: boolean
}) {
  const { formatDate } = useDatePreferences()
  return (
    <ResponsiveDataTable
      label={readOnly ? "Organization service requests" : "Department requests"}
      aria-busy={loading}
    >
      <ResponsiveDataTableHeader
        className="@max-[1000px]:hidden"
        compactSortClassName="@min-[1000px]:hidden"
        style={{ color: "var(--portal-foreground, #070f1f)" }}
        rowClassName={cn(grid, "!text-foreground")}
      >
        {(
          [
            ["service", "Service"],
            ["reference", "Reference"],
            ["client", "Client"],
            ["status", "Status"],
            ["createdAt", "Date requested"],
          ] as const
        ).map(([column, label]) => (
          <ResponsiveDataTableColumnHeader
            key={column}
            className="!text-[color:var(--portal-foreground,#070f1f)]"
            style={{ color: "var(--portal-foreground, #070f1f)" }}
            aria-sort={
              sortBy === column
                ? sortDir === "asc"
                  ? "ascending"
                  : "descending"
                : "none"
            }
          >
            <TableSortButton
              label={label}
              direction={sortBy === column ? sortDir : null}
              className="min-h-9 whitespace-nowrap !text-[color:var(--portal-foreground,#070f1f)] @max-[1000px]:min-h-11"
              ariaLabel={`Sort by ${label.toLowerCase()}${sortBy === column ? `, ${sortDir === "asc" ? "ascending" : "descending"}` : ""}`}
              onClick={() => onSort(column)}
            />
          </ResponsiveDataTableColumnHeader>
        ))}
        <ResponsiveDataTableColumnHeader
          className="flex items-center justify-end !text-[color:var(--portal-foreground,#070f1f)] @max-[1000px]:hidden"
          style={{ color: "var(--portal-foreground, #070f1f)" }}
        >
          Actions
        </ResponsiveDataTableColumnHeader>
      </ResponsiveDataTableHeader>
      {loading && viewKey === "" ? (
        <ResponsiveDataTableBody>
          <DataTableSkeletonRows
            label="requests"
            rowClassName={cn(
              grid,
              "h-[58px] px-4 py-[7px] @max-[1000px]:h-auto @max-[1000px]:px-3 @max-[1000px]:py-2.5 @max-[1000px]:gap-y-2",
            )}
            cellClassNames={[
              "@max-[1000px]:col-start-1 @max-[1000px]:row-start-1",
              "@max-[1000px]:col-span-2 @max-[1000px]:row-start-2",
              "@max-[1000px]:col-span-2 @max-[1000px]:row-start-3",
              "@max-[1000px]:col-span-2 @max-[1000px]:row-start-4",
              "@max-[1000px]:col-span-2 @max-[1000px]:row-start-5",
              "@max-[1000px]:col-start-2 @max-[1000px]:row-start-1",
            ]}
          />
        </ResponsiveDataTableBody>
      ) : error ? (
        <ResponsiveDataTableBody>
          <DataTableErrorRow message={error} onRetry={onRetry} colSpan={6} />
        </ResponsiveDataTableBody>
      ) : (
        <AnimatedSlotGridBody
          items={requests}
          getKey={requestKey}
          rowClassName={rowClass}
          viewKey={viewKey}
          quickKey={quickKey}
          onRowsSettled={onRowsSettled}
          animateRows
          autoRowHeight
          ariaBusy={loading}
          defaultRowHeight={58}
          className="relative min-w-0 overflow-x-clip"
          emptyContent="No requests match this view."
          renderRow={(request) => (
            <>
              <div
                role="cell"
                className="min-w-0 @max-[1000px]:col-start-1 @max-[1000px]:row-start-1"
              >
                <p className="m-0 truncate font-semibold">
                  <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                    Service
                  </span>
                  {request.service.name}
                </p>
              </div>
              <div
                role="cell"
                className="min-w-0 @max-[1000px]:col-span-2 @max-[1000px]:row-start-2"
              >
                <p className="m-0 truncate text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
                  <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                    Reference
                  </span>
                  <span>{request.referenceNumber || request.id}</span>
                </p>
              </div>
              <div
                role="cell"
                className="min-w-0 @max-[1000px]:col-span-2 @max-[1000px]:row-start-3"
              >
                <p className="m-0 truncate font-medium">
                  <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                    Client
                  </span>
                  {request.client.fullName || "Client"}
                </p>
                <p className="mt-1 mb-0 truncate text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                  {request.client.email}
                </p>
              </div>
              <div
                role="cell"
                className="@max-[1000px]:col-span-2 @max-[1000px]:row-start-4"
              >
                <StatusCell request={request} />
              </div>
              <div
                role="cell"
                className="text-[color:var(--portal-secondary-text,#52627a)] @max-[1000px]:col-span-2 @max-[1000px]:row-start-5"
              >
                <span className="mr-2 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                  Requested
                </span>
                <time dateTime={request.createdAt}>
                  {formatDate(request.createdAt)}
                </time>
              </div>
              <div
                role="cell"
                className="flex items-center justify-end @max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end"
              >
                <RequestInboxRowActions
                  request={request}
                  readOnly={readOnly}
                  onView={onView}
                  onGoToChat={onGoToChat}
                  onDelete={onDelete}
                />
              </div>
            </>
          )}
        />
      )}
    </ResponsiveDataTable>
  )
}
