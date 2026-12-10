import { Pill } from "@/components/ui/pill"
import {
  DataTableErrorRow,
  ResponsiveDataTable,
  ResponsiveDataTableHeader,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { MemberIdentity } from "@/components/ui/member-identity"
import {
  RowActionLabel,
  RowActionsMenu,
  type RowActionMenuItem,
} from "@/components/ui/row-actions-menu"
import { Check, Eye, X } from "lucide-react"
import { attendanceDate } from "../model/attendance"
import type { AttendanceAdjustment } from "../api/attendance-api"
import { AttendanceTableEmpty } from "./attendance-shared"

const grid =
  "grid grid-cols-[minmax(150px,1.2fr)_minmax(80px,.6fr)_minmax(130px,1fr)_minmax(130px,1fr)_minmax(160px,1.3fr)_minmax(155px,1fr)_56px] items-center gap-3.5 @max-[1000px]:grid-cols-[minmax(0,1fr)_auto]"

const rowClass = `${grid} min-h-[58px] border-b border-[color:var(--portal-border,#eceef1)] bg-background px-4 py-[7px] text-xs text-foreground hover:bg-[var(--portal-hover,#e8eef2)] last:border-b-0 @max-[1000px]:gap-x-4 @max-[1000px]:gap-y-[10px] @max-[1000px]:py-[14px]`

type ReviewAction = "approve" | "reject"
type TableAction = ReviewAction | "view"

const adjustmentStatusLabels = {
  PENDING: "Pending",
  VERIFIED: "Verified",
  APPROVED: "Approved",
  REJECTED: "Rejected",
} as const

const reviewActionItems: RowActionMenuItem<ReviewAction>[] = [
  {
    action: "approve",
    label: <RowActionLabel icon={Check}>Approve request</RowActionLabel>,
  },
  {
    action: "reject",
    label: <RowActionLabel icon={X}>Reject request</RowActionLabel>,
    className: "text-destructive",
  },
]

const viewDetailsAction: RowActionMenuItem<"view"> = {
  action: "view",
  label: <RowActionLabel icon={Eye}>View details</RowActionLabel>,
}

function adjustmentActions(
  item: AttendanceAdjustment,
  canReview: boolean,
): RowActionMenuItem<TableAction>[] {
  const items: RowActionMenuItem<TableAction>[] = []
  items.push(viewDetailsAction)

  if (canReview) {
    items.push(
      ...reviewActionItems
        .filter((entry) =>
          entry.action === "approve"
            ? item.capabilities?.approve || item.capabilities?.verify
            : item.capabilities?.reject,
        )
        .map((entry) =>
          entry.action === "approve" && item.capabilities?.verify
            ? {
                ...entry,
                label: (
                  <RowActionLabel icon={Check}>
                    {item.type === "OVERTIME"
                      ? "Verify overtime"
                      : "Verify correction"}
                  </RowActionLabel>
                ),
              }
            : entry,
        ),
    )
  }

  return items
}

export function AttendanceAdjustmentTable({
  items,
  zone,
  canReview,
  actorId,
  isHR = false,
  loading = false,
  error = "",
  onRetry,
  onReview,
  onViewDetails,
}: {
  items: AttendanceAdjustment[]
  zone: string
  canReview: boolean
  actorId: string
  isHR?: boolean
  loading?: boolean
  error?: string
  onRetry?: () => void
  onReview: (
    request: AttendanceAdjustment,
    decision: "APPROVED" | "REJECTED",
  ) => void
  onViewDetails: (request: AttendanceAdjustment) => void
}) {
  return (
    <ResponsiveDataTable label="Attendance requests" aria-busy={loading}>
      <ResponsiveDataTableHeader
        className="@max-[1000px]:sr-only"
        rowClassName={`${grid} items-center`}
      >
        <ResponsiveDataTableColumnHeader>
          Employee
        </ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader>
          Request type
        </ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader>Start</ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader>End</ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader>
          Reason
        </ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader>
          Status
        </ResponsiveDataTableColumnHeader>
        <ResponsiveDataTableColumnHeader className="text-right">
          Actions
        </ResponsiveDataTableColumnHeader>
      </ResponsiveDataTableHeader>
      <ResponsiveDataTableBody>
        {loading ? (
          <DataTableSkeletonRows
            label="attendance requests"
            rows={5}
            rowClassName={rowClass}
            cellClassNames={[
              "@max-[1000px]:col-span-2 @max-[1000px]:col-start-1 @max-[1000px]:row-start-1",
              "@max-[1000px]:col-span-2 @max-[1000px]:row-start-5",
              "@max-[1000px]:col-start-1 @max-[1000px]:row-start-2",
              "@max-[1000px]:col-start-2 @max-[1000px]:row-start-2",
              "@max-[1000px]:col-span-2 @max-[1000px]:col-start-1 @max-[1000px]:row-start-3",
              "@max-[1000px]:col-start-1 @max-[1000px]:row-start-4",
              "justify-self-end @max-[1000px]:col-start-2 @max-[1000px]:row-start-4",
            ]}
            cellSkeletonClassNames={[
              "h-8 w-4/5",
              "h-5 w-20 rounded",
              "h-3 w-4/5",
              "h-3 w-4/5",
              "h-3 w-11/12",
              "h-5 w-16 rounded",
              "size-8",
            ]}
          />
        ) : error ? (
          <DataTableErrorRow
            message={error}
            colSpan={7}
            onRetry={() => onRetry?.()}
          />
        ) : !items.length ? (
          <AttendanceTableEmpty
            colSpan={7}
            message="No requests. Submit an attendance correction to get started. Overtime is submitted automatically at clock-out."
          />
        ) : (
          items.map((item) => (
            <ResponsiveDataTableRow key={item.id} className={rowClass}>
              <ResponsiveDataTableCell className="min-w-0 @max-[1000px]:col-span-2 @max-[1000px]:col-start-1 @max-[1000px]:row-start-1">
                <MemberIdentity
                  member={item.employee}
                  secondaryText={
                    item.type === "OVERTIME"
                      ? `${item.overtimeMinutes} minutes requested`
                      : item.sessionId
                        ? "Session correction"
                        : "Missing attendance"
                  }
                />
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="min-w-0 @max-[1000px]:col-span-2 @max-[1000px]:row-start-5">
                <Pill tone={item.type === "OVERTIME" ? "warning" : "info"}>
                  {item.type === "OVERTIME" ? "Overtime" : "Correction"}
                </Pill>
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="min-w-0 text-[color:var(--portal-muted-foreground,#65718a)] @max-[1000px]:col-start-1 @max-[1000px]:row-start-2">
                <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                  Start
                </span>
                {attendanceDate(item.proposedStartedAt, zone)}
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="min-w-0 text-[color:var(--portal-muted-foreground,#65718a)] @max-[1000px]:col-start-2 @max-[1000px]:row-start-2">
                <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                  End
                </span>
                {attendanceDate(item.proposedEndedAt, zone)}
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="min-w-0 leading-5 break-words @max-[1000px]:col-span-2 @max-[1000px]:col-start-1 @max-[1000px]:row-start-3">
                <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                  Reason
                </span>
                <p className="m-0 whitespace-pre-wrap text-[color:var(--portal-muted-foreground,#65718a)]">
                  {item.reason}
                </p>
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="min-w-0 @max-[1000px]:col-start-1 @max-[1000px]:row-start-4">
                <span className="mr-1.5 hidden text-[color:var(--portal-muted-foreground,#738096)] @max-[1000px]:inline">
                  Status
                </span>
                <Pill
                  tone={
                    item.status === "APPROVED"
                      ? "success"
                      : item.status === "REJECTED"
                        ? "danger"
                        : item.status === "VERIFIED"
                          ? "info"
                          : "warning"
                  }
                >
                  {adjustmentStatusLabels[item.status]}
                </Pill>
                {item.requestedById === actorId &&
                  item.status === "PENDING" && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Awaiting another authorized reviewer.
                    </p>
                  )}
                {item.status === "VERIFIED" && !isHR && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Awaiting HR approval
                  </p>
                )}
              </ResponsiveDataTableCell>
              <ResponsiveDataTableCell className="justify-self-end @max-[1000px]:col-start-2 @max-[1000px]:row-start-4">
                {adjustmentActions(item, canReview).length > 0 && (
                  <RowActionsMenu
                    triggerId={`attendance-adjustment-actions-${item.id}`}
                    triggerLabel={`More actions for ${item.employee.fullName}'s request`}
                    menuLabel={`Actions for ${item.employee.fullName}'s request`}
                    items={adjustmentActions(item, canReview)}
                    onAction={(action) => {
                      if (action === "view") onViewDetails(item)
                      else
                        onReview(
                          item,
                          action === "approve" ? "APPROVED" : "REJECTED",
                        )
                    }}
                  />
                )}
              </ResponsiveDataTableCell>
            </ResponsiveDataTableRow>
          ))
        )}
      </ResponsiveDataTableBody>
    </ResponsiveDataTable>
  )
}
