import {
  Archive,
  ArchiveRestore,
  Eye,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react"
import type { ReactNode } from "react"
import { AnimatedSlotGridBody } from "@/components/ui/animated-data-row"
import type { TableRecordChange } from "@/components/ui/table-motion"
import { Avatar } from "@/components/ui/avatar"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { Pill } from "@/components/ui/pill"
import {
  RowActionLabel,
  RowActionsMenu,
  type RowActionMenuItem,
} from "@/components/ui/row-actions-menu"
import {
  DataTableErrorRow,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
} from "@/components/ui/responsive-data-table"
import { TableSortButton } from "@/components/ui/table-sort-button"
import { cn } from "@/lib/utils"
import type {
  Client,
  ClientAccountAction,
  ClientSort,
} from "../api/clients-api"

const clientGrid =
  "grid grid-cols-[minmax(180px,1.3fr)_minmax(190px,1.35fr)_minmax(130px,.9fr)_minmax(105px,.7fr)_minmax(110px,.8fr)_72px] items-center gap-3.5 @max-[1000px]:grid-cols-[minmax(0,1fr)_auto]"

type ClientAction = "view" | "edit" | ClientAccountAction

export const clientColumns: { key: ClientSort; label: string }[] = [
  { key: "fullName", label: "Client name" },
  { key: "email", label: "Email address" },
  { key: "isActive", label: "Account status" },
  { key: "createdAt", label: "Date registered" },
]

function registeredDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(value))
}

function ClientRowActions({
  client,
  onView,
  onEdit,
  onAccountAction,
  canDelete,
  archiveView,
}: {
  client: Client
  onView: (client: Client) => void
  onEdit?: (client: Client) => void
  onAccountAction: (client: Client, action: ClientAccountAction) => void
  canDelete: boolean
  archiveView: boolean
}) {
  const label = client.fullName?.trim() || client.email
  const items: RowActionMenuItem<ClientAction>[] = []
  if (archiveView) {
    if (onEdit)
      items.push({
        action: "restore",
        label: (
          <RowActionLabel icon={ArchiveRestore}>Restore account</RowActionLabel>
        ),
      })
  } else {
    items.push({
      action: "view",
      label: <RowActionLabel icon={Eye}>View client details</RowActionLabel>,
    })
    if (onEdit)
      items.push(
        {
          action: "edit",
          label: <RowActionLabel icon={Pencil}>Edit client</RowActionLabel>,
        },
        {
          action: "status",
          label: (
            <RowActionLabel icon={client.isActive ? UserX : UserCheck}>
              {client.isActive ? "Deactivate account" : "Reactivate account"}
            </RowActionLabel>
          ),
          separatorBefore: true,
        },
      )
  }
  if (canDelete)
    items.push({
      action: archiveView ? "permanent" : "archive",
      label: (
        <RowActionLabel icon={archiveView ? Trash2 : Archive}>
          {archiveView ? "Delete permanently" : "Archive account"}
        </RowActionLabel>
      ),
      disabled: client.isActive,
      className:
        "text-[color:var(--portal-danger,#c33945)] hover:bg-[var(--portal-danger-hover,#fff0f1)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[color:var(--portal-danger,#c33945)]",
    })

  if (!items.length) return null
  return (
    <RowActionsMenu
      triggerId={`client-actions-${client.id}`}
      triggerLabel={`More actions for ${label}`}
      menuLabel={`Actions for ${label}`}
      items={items}
      onAction={(action) => {
        if (action === "view") onView(client)
        else if (action === "edit") onEdit?.(client)
        else onAccountAction(client, action)
      }}
    />
  )
}

function clientKey(client: Client) {
  return client.id
}

function clientRowClass(_client: Client, _index: number, isLast: boolean) {
  return cn(
    clientGrid,
    "h-[58px] border-b border-[color:var(--portal-border,#eceef1)] bg-background px-4 py-[7px] text-xs text-foreground hover:bg-[var(--portal-hover,#e8eef2)] @max-[1000px]:h-auto @max-[1000px]:gap-x-3 @max-[1000px]:gap-y-1.5 @max-[1000px]:px-3 @max-[1000px]:py-2.5",
    isLast && "rounded-b-[7px] border-b-0",
  )
}

export function ClientTable({
  clients,
  recordChange,
  viewKey,
  quickKey,
  onRowsSettled,
  loading,
  error,
  emptyMessage,
  onRetry,
  sortBy,
  sortOrder,
  onSort,
  onView,
  onEdit,
  onAccountAction,
  canDelete,
  archiveView = false,
}: {
  clients: Client[]
  recordChange?: TableRecordChange & { before?: Client }
  viewKey: string
  quickKey: string
  onRowsSettled?: () => void
  loading: boolean
  error: string
  emptyMessage: ReactNode
  onRetry: () => void
  sortBy: ClientSort
  sortOrder: "asc" | "desc"
  onSort: (key: ClientSort) => void
  onView: (client: Client) => void
  onEdit?: (client: Client) => void
  onAccountAction: (client: Client, action: ClientAccountAction) => void
  canDelete: boolean
  archiveView?: boolean
}) {
  const initialLoading = loading && viewKey === ""

  function heading(key: ClientSort) {
    return (
      <ResponsiveDataTableColumnHeader
        aria-sort={
          sortBy === key
            ? sortOrder === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <TableSortButton
          label={clientColumns.find((column) => column.key === key)!.label}
          direction={sortBy === key ? sortOrder : null}
          onClick={() => onSort(key)}
        />
      </ResponsiveDataTableColumnHeader>
    )
  }

  return (
    <ResponsiveDataTable label="Clients" aria-busy={loading}>
      <ResponsiveDataTableHeader
        className="@max-[1000px]:hidden"
        compactSortClassName="@min-[1000px]:hidden"
        rowClassName={clientGrid}
      >
        {heading("fullName")}
        {heading("email")}
        <ResponsiveDataTableColumnHeader>
          Contact number
        </ResponsiveDataTableColumnHeader>
        {heading("isActive")}
        {heading("createdAt")}
        <ResponsiveDataTableColumnHeader>
          Actions
        </ResponsiveDataTableColumnHeader>
      </ResponsiveDataTableHeader>

      {initialLoading || error ? (
        <ResponsiveDataTableBody>
          {initialLoading ? (
            <DataTableSkeletonRows
              label="clients"
              rowClassName={cn(
                clientGrid,
                "h-[58px] px-4 py-[7px] @max-[1000px]:h-auto @max-[1000px]:gap-x-3 @max-[1000px]:gap-y-1.5 @max-[1000px]:px-3 @max-[1000px]:py-2.5",
              )}
              cellClassNames={[
                "@max-[1000px]:col-start-1 @max-[1000px]:row-start-1",
                "@max-[1000px]:col-start-1 @max-[1000px]:row-start-2",
                "@max-[1000px]:col-span-2 @max-[1000px]:row-start-3",
                "@max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end",
                "@max-[1000px]:col-start-1 @max-[1000px]:row-start-4",
                "@max-[1000px]:col-start-2 @max-[1000px]:row-start-2 @max-[1000px]:self-start @max-[1000px]:justify-self-end",
              ]}
              cellSkeletonClassNames={[
                "size-8 rounded-full",
                "h-3 w-4/5",
                "h-3 w-3/5",
                "h-5 w-14 rounded",
                "h-3 w-20",
                "size-8",
              ]}
            />
          ) : (
            <DataTableErrorRow message={error} onRetry={onRetry} colSpan={6} />
          )}
        </ResponsiveDataTableBody>
      ) : (
        <AnimatedSlotGridBody
          items={clients}
          viewKey={viewKey}
          quickKey={quickKey}
          onRowsSettled={onRowsSettled}
          animateRows
          autoRowHeight
          getKey={clientKey}
          recordChange={recordChange}
          rowClassName={clientRowClass}
          emptyContent={emptyMessage}
          ariaBusy={loading}
          className="relative min-w-0 overflow-x-clip"
          renderRow={(client) => {
            const before =
              recordChange?.kind === "update" && recordChange.id === client.id
                ? recordChange.before
                : undefined
            return (
              <>
                <ResponsiveDataTableCell
                  data-table-cell-highlight={
                    before && before.fullName !== client.fullName
                      ? true
                      : undefined
                  }
                  className="min-w-0 @max-[1000px]:col-start-1 @max-[1000px]:row-start-1"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      name={client.fullName?.trim() || client.email}
                      className="size-8"
                    />
                    <span className="min-w-0 truncate font-semibold">
                      {client.fullName?.trim() || "Name not provided"}
                    </span>
                  </div>
                </ResponsiveDataTableCell>
                <ResponsiveDataTableCell
                  data-table-cell-highlight={
                    before && before.email !== client.email ? true : undefined
                  }
                  className="min-w-0 truncate text-[color:var(--portal-secondary-text,#52627a)] @max-[1000px]:col-start-1 @max-[1000px]:row-start-2 @max-[1000px]:break-all @max-[1000px]:whitespace-normal"
                >
                  {client.email}
                </ResponsiveDataTableCell>
                <ResponsiveDataTableCell
                  data-table-cell-highlight={
                    before && before.contactNumber !== client.contactNumber
                      ? true
                      : undefined
                  }
                  className="min-w-0 truncate text-[color:var(--portal-secondary-text,#52627a)] @max-[1000px]:col-span-2 @max-[1000px]:row-start-3 @max-[1000px]:whitespace-normal"
                >
                  <span className="hidden @max-[1000px]:inline">Contact: </span>
                  <span className="break-all">
                    {client.contactNumber?.trim() || "Not provided"}
                  </span>
                </ResponsiveDataTableCell>
                <ResponsiveDataTableCell
                  data-table-cell-highlight={
                    before && before.isActive !== client.isActive
                      ? true
                      : undefined
                  }
                  className="@max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end"
                >
                  <Pill
                    tone={
                      archiveView
                        ? "neutral"
                        : client.isActive
                          ? "success"
                          : "danger"
                    }
                  >
                    {archiveView
                      ? "Archived"
                      : client.isActive
                        ? "Active"
                        : "Inactive"}
                  </Pill>
                </ResponsiveDataTableCell>
                <ResponsiveDataTableCell className="min-w-0 truncate text-[color:var(--portal-secondary-text,#52627a)] @max-[1000px]:col-start-1 @max-[1000px]:row-start-4 @max-[1000px]:whitespace-normal">
                  <span className="hidden @max-[1000px]:inline">
                    Registered:{" "}
                  </span>
                  <time dateTime={client.createdAt}>
                    {registeredDate(client.createdAt)}
                  </time>
                </ResponsiveDataTableCell>
                <ResponsiveDataTableCell className="@max-[1000px]:col-start-2 @max-[1000px]:row-start-2 @max-[1000px]:self-start @max-[1000px]:justify-self-end">
                  <ClientRowActions
                    client={client}
                    onView={onView}
                    onEdit={onEdit}
                    onAccountAction={onAccountAction}
                    canDelete={canDelete}
                    archiveView={archiveView}
                  />
                </ResponsiveDataTableCell>
              </>
            )
          }}
        />
      )}
    </ResponsiveDataTable>
  )
}
