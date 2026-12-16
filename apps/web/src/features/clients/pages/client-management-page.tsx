"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { SidePanelLoading } from "@/components/ui/panel-loading"
import { Archive, Plus, UsersRound } from "lucide-react"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { sileo } from "@/lib/toast"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { usePaginatedList } from "@/components/ui/use-paginated-list"
import { TableSearchStatus } from "@/components/ui/table-search-status"
import { TablePaginationFooter } from "@/components/ui/table-pagination-footer"
import { SearchEmptyState } from "@/components/ui/search-empty-state"
import { SearchField } from "@/components/ui/search-field"
import { cn } from "@/lib/utils"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import {
  listClients,
  type ClientAccountAction,
  type ClientSort,
  type ClientStatus,
  type Client,
} from "../api/clients-api"
import { ClientAccountDialog } from "../components/client-account-dialog"
import { ClientTable } from "../components/client-table"
import type { TableRecordChange } from "@/components/ui/table-motion"
import type { ClientDetailsTab } from "../components/client-details-drawer"

const ClientFormPanel = dynamic(
  () =>
    import("../components/client-form-panel").then(
      (module) => module.ClientFormPanel,
    ),
  { loading: SidePanelLoading },
)
const ClientDetailsDrawer = dynamic(
  () =>
    import("../components/client-details-drawer").then(
      (module) => module.ClientDetailsDrawer,
    ),
  { loading: () => <SidePanelLoading /> },
)

const statusOptions: { value: ClientStatus; label: string }[] = [
  { value: "", label: "All Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
]

const sortOptions: {
  value: `${ClientSort}:${"asc" | "desc"}`
  label: string
}[] = [
  { value: "createdAt:desc", label: "Newest registered" },
  { value: "createdAt:asc", label: "Oldest registered" },
  { value: "fullName:asc", label: "Name: A to Z" },
  { value: "fullName:desc", label: "Name: Z to A" },
  { value: "email:asc", label: "Email: A to Z" },
  { value: "email:desc", label: "Email: Z to A" },
  { value: "isActive:desc", label: "Active first" },
  { value: "isActive:asc", label: "Inactive first" },
]

function matchesTableSearch(item: Client, query: string) {
  return [item.fullName, item.email].some((value) =>
    value?.toLowerCase().includes(query),
  )
}

export function ClientManagementPage() {
  const account = usePortalAccount()
  const canCreate = hasPermission(account, Permissions.CLIENTS_CREATE)
  const canEdit = canUseAdminPage(account, "clients", "edit", false)
  const canDelete = canUseAdminPage(account, "clients", "delete", false)
  const [accountTarget, setAccountTarget] = useState<{
    client: Client
    action: ClientAccountAction
  } | null>(null)
  const [archiveView, setArchiveView] = useState(false)
  const [recordChange, setRecordChange] = useState<
    TableRecordChange & { before?: Client }
  >()
  const [formTarget, setFormTarget] = useState<Client | "create" | null>(null)
  const [selectedClient, setSelectedClient] = useState<{
    client: Client
    tab: ClientDetailsTab
  } | null>(null)
  const [search, setSearch] = useState("")
  const query = search.trim()
  const [status, setStatus] = useState<ClientStatus>("")
  const [sortBy, setSortBy] = useState<ClientSort>("createdAt")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")
  const filtered = Boolean(query || status)

  const list = usePaginatedList({
    params: { search: query, status, sortBy, sortOrder, archived: archiveView },
    load: ({ page, signal }) =>
      listClients({
        search: query,
        status,
        page,
        sortBy,
        sortOrder,
        archived: archiveView,
        signal,
      }),
    rows: (result) => result.clients,
    matches: matchesTableSearch,
    initial: { clients: [], total: 0, page: 1, pageSize: 10 },
    fallbackError: "Could not load clients.",
  })
  const { setPage } = list

  function sort(key: ClientSort) {
    setSortOrder(sortBy === key && sortOrder === "asc" ? "desc" : "asc")
    setSortBy(key)
    setPage(1)
  }
  function clearFilters() {
    setSearch("")
    setStatus("")
    setPage(1)
  }

  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Client management"
    >
      <PageHeader
        headingId="client-directory-heading"
        title="Client Management"
        description="Create and manage client accounts and contact information."
        actions={
          canCreate && (
            <PageHeaderButton
              type="button"
              onClick={() => setFormTarget("create")}
            >
              <Plus size={16} aria-hidden="true" />
              Create Client
            </PageHeaderButton>
          )
        }
      />
      <section
        aria-label="Client directory"
        className="@container mt-[18px] min-w-0 max-[767px]:mt-[14px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 max-[560px]:flex-col max-[560px]:items-stretch">
          <ManagementViewToggle
            active={archiveView}
            ariaLabel="Client view"
            views={[
              { value: false, label: "Clients", icon: UsersRound },
              { value: true, label: "Archive", icon: Archive },
            ]}
            className="order-last max-[560px]:order-first max-[560px]:w-full"
            onChange={(value) => {
              setArchiveView(value)
              setSearch("")
              setStatus("")
              setPage(1)
            }}
          />
          <div className={`${filterBarClass} min-w-0 max-[560px]:w-full`}>
            <SearchField
              label="Search clients"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name or email…"
            />
            <FilterSelect
              label="Filter by account status"
              value={status}
              options={statusOptions}
              triggerClassName="w-[135px]"
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
            <div className="hidden @max-[1000px]:block max-[560px]:w-full">
              <FilterSelect
                label="Sort clients"
                value={`${sortBy}:${sortOrder}`}
                options={sortOptions}
                triggerClassName="w-[180px]"
                onChange={(value) => {
                  const [key, order] = value.split(":")
                  setSortBy(key as ClientSort)
                  setSortOrder(order as "asc" | "desc")
                  setPage(1)
                }}
              />
            </div>
            {filtered && <ClearFiltersButton onClear={clearFilters} />}
          </div>
        </div>
        <ClientTable
          recordChange={recordChange}
          clients={list.rows}
          viewKey={list.tableViewKey}
          onRowsSettled={list.onRowsSettled}
          quickKey={query}
          loading={list.loading}
          error={list.error}
          emptyMessage={
            query ? (
              <SearchEmptyState query={query} />
            ) : filtered ? (
              "No clients match the selected filters."
            ) : archiveView ? (
              "No archived clients."
            ) : (
              "No clients registered yet."
            )
          }
          sortBy={sortBy}
          sortOrder={sortOrder}
          onRetry={list.retry}
          onSort={sort}
          onView={(client) => setSelectedClient({ client, tab: "overview" })}
          onEdit={canEdit ? setFormTarget : undefined}
          archiveView={archiveView}
          canDelete={canDelete}
          onAccountAction={(client, action) =>
            setAccountTarget({ client, action })
          }
        />
        <TableSearchStatus
          active={
            list.loading && list.previewing && Boolean(list.preview?.length)
          }
          label="clients"
        />
        {list.footer && (
          <TablePaginationFooter
            {...list.footer}
            label="Client pages"
            onPageChange={(nextPage) => {
              setPage(nextPage)
            }}
          />
        )}
      </section>
      {formTarget && (formTarget === "create" ? canCreate : canEdit) && (
        <ClientFormPanel
          client={formTarget === "create" ? null : formTarget}
          canChangePassword={account.role === "SUPERADMIN"}
          onClose={() => setFormTarget(null)}
          onSaved={(saved) => {
            setRecordChange({
              id: saved.id,
              kind: formTarget === "create" ? "insert" : "update",
              before: formTarget === "create" ? undefined : formTarget,
            })
            sileo.success({
              title:
                formTarget === "create" ? "Client created" : "Client updated",
              description: "Client information was saved successfully.",
            })
            setFormTarget(null)
            list.retry()
          }}
        />
      )}
      {accountTarget && (
        <ClientAccountDialog
          client={accountTarget.client}
          action={accountTarget.action}
          onClose={() => setAccountTarget(null)}
          onSaved={() => {
            setRecordChange({
              id: accountTarget.client.id,
              kind: accountTarget.action === "status" ? "update" : "remove",
              before: accountTarget.client,
            })
            list.retry()
          }}
        />
      )}
      {selectedClient && (
        <ClientDetailsDrawer
          key={selectedClient.client.id}
          client={selectedClient.client}
          initialTab={selectedClient.tab}
          onClose={() => setSelectedClient(null)}
        />
      )}
    </main>
  )
}
