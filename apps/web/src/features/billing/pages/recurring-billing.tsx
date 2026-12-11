"use client"

import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { Eye } from "lucide-react"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import { SearchField } from "@/components/ui/search-field"
import {
  FilterSelect,
  ClearFiltersButton,
  filterBarClass,
} from "@/components/ui/filter-select"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Pill } from "@/components/ui/pill"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  SidePanel,
  SidePanelBody,
  DetailList,
  DetailItem,
  SidePanelSection,
  SidePanelFooter,
  SidePanelButton,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import {
  InvoiceDraftPanel,
  type RecurringTemplate,
} from "../components/invoice-draft-panel"
import { day, money } from "../model/format"

type Schedule = RecurringTemplate & {
  nextDate: string | null
  lastError: string | null
}
type Page<T> = { rows: T[]; pageSize: number; total: number }
type Cycle = {
  id: string
  billingDate: string
  invoice: {
    invoiceNumber: string
    status: string
    total: string
    currency: string
  }
}
const path = "/api/billing/recurring"
const dateLabel = (value: string | null) => (value ? day(value) : "—")

function ScheduleStatus({ schedule }: { schedule: Schedule }) {
  return (
    <Pill
      tone={
        schedule.status === "PAUSED"
          ? "warning"
          : schedule.status === "ACTIVE" && schedule.nextDate
            ? "success"
            : "neutral"
      }
    >
      {schedule.status === "ACTIVE"
        ? schedule.nextDate
          ? "Active"
          : "No future cycles"
        : schedule.status === "PAUSED"
          ? "Paused"
          : "Ended"}
    </Pill>
  )
}

function CycleHistory({
  schedule,
  onClose,
  onEdit,
  onTogglePause,
  onEnd,
  onRetry,
}: {
  schedule: Schedule
  onClose: () => void
  onEdit?: () => void
  onTogglePause?: () => void
  onEnd?: () => void
  onRetry?: () => void
}) {
  const panel = useSidePanel(onClose)
  const [page, setPage] = useState(1)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Page<Cycle>>(
        path + "/" + schedule.id + "/cycles?page=" + page,
        { signal },
      ),
    [schedule.id, page],
  )
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={schedule.description}
        eyebrow="Recurring Billing"
        description={schedule.client.fullName ?? schedule.client.email}
        meta={<ScheduleStatus schedule={schedule} />}
        wrapTitle
        wrapDescription
      />
      <SidePanelBody density="compact">
        <Tabs defaultValue="details" className="min-w-0">
          <TabsList
            aria-label="Recurring schedule sections"
            variant="underline"
            className="-mx-6 -mt-5 w-auto max-[560px]:-mx-5"
          >
            <TabsTrigger value="details" variant="underline">
              Details
            </TabsTrigger>
            <TabsTrigger value="history" variant="underline">
              Generated invoices
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="details"
            className="mt-4 gap-4 data-[state=active]:grid"
          >
            <DetailList layout="summary">
              <DetailItem label="Next billing date" emphasis>
                {dateLabel(schedule.nextDate)}
              </DetailItem>
              <DetailItem label="Monthly billing day">
                {schedule.billingDay}
              </DetailItem>
            </DetailList>
            <SidePanelSection title="Schedule details">
              <DetailList layout="stacked">
                <DetailItem label="Request">
                  <span className="block break-words">
                    {schedule.request.title || "Service request"}
                  </span>
                  {schedule.request.referenceNumber && (
                    <span className="block [overflow-wrap:anywhere] text-xs text-muted-foreground">
                      {schedule.request.referenceNumber}
                    </span>
                  )}
                </DetailItem>
                <DetailItem label="Due in">{schedule.dueDays} days</DetailItem>
                <DetailItem label="Starts">
                  {dateLabel(schedule.startDate)}
                </DetailItem>
                <DetailItem label="Ends">
                  {schedule.endDate
                    ? dateLabel(schedule.endDate)
                    : "No end date"}
                </DetailItem>
                {schedule.paymentTerms && (
                  <DetailItem label="Payment terms">
                    {schedule.paymentTerms}
                  </DetailItem>
                )}
              </DetailList>
            </SidePanelSection>
            <SidePanelSection title="Template items">
              <Table density="directory" aria-label="Template items">
                <TableHeader tinted>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-center">Qty</TableHead>
                    <TableHead className="text-right">Unit price</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedule.template.items.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell className="[overflow-wrap:anywhere]">
                        {item.description}
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        {item.quantity}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {money(
                          item.unitPrice,
                          schedule.request.currency ?? undefined,
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <DetailList layout="stacked">
                <DetailItem label="Discount">
                  {money(
                    schedule.template.discount,
                    schedule.request.currency ?? undefined,
                  )}
                </DetailItem>
                <DetailItem label="Tax rate">
                  {schedule.template.taxRate}%
                </DetailItem>
              </DetailList>
            </SidePanelSection>
            {schedule.lastError && <Alert>{schedule.lastError}</Alert>}
            {onEdit && (
              <div className="grid gap-3">
                <Button size="panel" variant="brand" onClick={onEdit}>
                  Edit schedule
                </Button>
                <Button size="panel" variant="outline" onClick={onTogglePause}>
                  {schedule.status === "ACTIVE"
                    ? "Pause schedule"
                    : "Resume schedule"}
                </Button>
                {onRetry && (
                  <Button size="panel" variant="outline" onClick={onRetry}>
                    Retry cycle
                  </Button>
                )}
                <Button size="panel" variant="outline" onClick={onEnd}>
                  End schedule
                </Button>
              </div>
            )}
          </TabsContent>
          <TabsContent
            value="history"
            className="mt-4 gap-3 data-[state=active]:grid"
          >
            {result.loading ? (
              <p role="status">Loading invoice history…</p>
            ) : result.error ? (
              <div>
                <Alert>{result.error}</Alert>
                <Button size="panel" variant="outline" onClick={result.retry}>
                  Try again
                </Button>
              </div>
            ) : result.data?.rows.length ? (
              <>
                <Table density="directory" aria-label="Generated invoices">
                  <TableHeader tinted>
                    <TableRow>
                      {["Billing date", "Invoice", "Status", "Total"].map(
                        (label) => (
                          <TableHead
                            key={label}
                            className={
                              label === "Total" ? "text-right" : undefined
                            }
                          >
                            {label}
                          </TableHead>
                        ),
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.data.rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>{dateLabel(row.billingDate)}</TableCell>
                        <TableCell>{row.invoice.invoiceNumber}</TableCell>
                        <TableCell>
                          <Pill>{row.invoice.status}</Pill>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {money(row.invoice.total, row.invoice.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {result.data.total > result.data.pageSize && (
                  <TablePaginationFooter
                    {...pageRange(
                      page,
                      result.data.pageSize,
                      result.data.total,
                    )}
                    total={result.data.total}
                    page={page}
                    totalPages={Math.ceil(
                      result.data.total / result.data.pageSize,
                    )}
                    onPageChange={setPage}
                    label="Invoice history pages"
                  />
                )}
              </>
            ) : (
              <DataTableEmptyState
                title="No drafts generated yet"
                description="Invoices created by this schedule will appear here."
              />
            )}
          </TabsContent>
        </Tabs>
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}

export function RecurringBillingPage({ description }: { description: string }) {
  const account = usePortalAccount()
  const canManage =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-recurring", "edit")
  const canCreate =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-recurring", "create")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [sort, setSort] = useState("")
  const { query, pending: searchPending } = useTableSearchQuery(search)
  const filtered = Boolean(search.trim() || status)
  const scheduleGrid =
    "grid grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_4.5rem] items-center gap-2"
  const columns = [
    "Schedule",
    "Client",
    "Status",
    "Next billing date",
    "Actions",
  ]
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState<Schedule | "new" | null>(null)
  const [history, setHistory] = useState<Schedule | null>(null)
  const [ending, setEnding] = useState<Schedule | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Page<Schedule> & { schedulingEnabled: boolean }>(
        path +
          "?" +
          new URLSearchParams({
            page: String(page),
            search: query,
            status,
            sort,
          }),
        { signal },
      ),
    [page, query, status, sort],
  )
  // The last row of a page can leave the filter, which also hides the pager.
  if (
    page > 1 &&
    !result.loading &&
    !result.error &&
    result.data?.rows.length === 0
  )
    setPage(page - 1)
  async function change(row: Schedule, action: Schedule["status"] | "retry") {
    setPending(true)
    setError("")
    try {
      await apiRequest(
        path + "/" + row.id + (action === "retry" ? "/retry" : "/status"),
        {
          method: "POST",
          body: JSON.stringify({ status: action, version: row.version }),
        },
      )
      setEnding(null)
    } catch (reason) {
      setError(errorMessage(reason, "Could not update the schedule."))
      setEnding(null)
    } finally {
      setPending(false)
      result.retry()
    }
  }
  return (
    <>
      <PageHeader
        title="Recurring Billing"
        description={description}
        actions={
          canCreate ? (
            <PageHeaderButton onClick={() => setDraft("new")}>
              <PageHeaderPlusIcon /> Create schedule
            </PageHeaderButton>
          ) : undefined
        }
      />
      <section aria-label="Recurring schedules" className="mt-5 grid gap-4">
        <div className={filterBarClass}>
          <SearchField
            label="Search schedules"
            placeholder="Search schedules or clients"
            maxLength={200}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Schedule status"
            value={status}
            options={[
              { value: "", label: "All statuses" },
              { value: "ACTIVE", label: "Active" },
              { value: "PAUSED", label: "Paused" },
              { value: "ENDED", label: "Ended" },
            ]}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Sort schedules"
            value={sort}
            options={[
              { value: "", label: "Newest schedules" },
              { value: "next", label: "Next billing date" },
              { value: "name", label: "Schedule name (A–Z)" },
            ]}
            onChange={(value) => {
              setSort(value)
              setPage(1)
            }}
          />
          {filtered && (
            <ClearFiltersButton
              onClear={() => {
                setSearch("")
                setStatus("")
                setPage(1)
              }}
            />
          )}
        </div>
        {result.data && !result.data.schedulingEnabled && (
          <Alert variant="info">Local draft generation is disabled.</Alert>
        )}
        {error && <Alert>{error}</Alert>}
        {result.error && !searchPending && !result.loading ? (
          <div>
            <Alert>{result.error}</Alert>
            <Button size="panel" variant="outline" onClick={result.retry}>
              Try again
            </Button>
          </div>
        ) : searchPending || result.loading || result.data?.rows.length ? (
          <>
            <ResponsiveDataTable
              label="Recurring schedules"
              className="text-xs"
              aria-busy={searchPending || result.loading}
            >
              <ResponsiveDataTableHeader
                rowClassName={scheduleGrid + " @max-[760px]:sr-only"}
              >
                {columns.map((label, index) => (
                  <ResponsiveDataTableColumnHeader
                    key={label}
                    className={index >= 2 ? "text-center" : undefined}
                  >
                    {label}
                  </ResponsiveDataTableColumnHeader>
                ))}
              </ResponsiveDataTableHeader>
              <ResponsiveDataTableBody>
                {searchPending || result.loading ? (
                  <DataTableSkeletonRows
                    label="recurring schedules"
                    rowClassName={scheduleGrid + " @max-[760px]:grid-cols-2"}
                    cellClassNames={columns.map(() => "")}
                  />
                ) : (
                  result.data?.rows.map((row) => (
                    <ResponsiveDataTableRow
                      key={row.id}
                      variant="directory"
                      className={scheduleGrid + " @max-[760px]:grid-cols-2"}
                    >
                      {[
                        <>
                          <span className="font-medium">{row.description}</span>
                          {row.lastError && (
                            <p className="text-xs text-muted-foreground">
                              Cycle needs attention
                            </p>
                          )}
                        </>,
                        row.client.fullName ?? row.client.email,
                        <ScheduleStatus schedule={row} />,
                        row.nextDate ? day(row.nextDate) : "—",
                      ].map((value, index) => (
                        <ResponsiveDataTableCell
                          key={columns[index]}
                          className={
                            index >= 2
                              ? "@min-[761px]:text-center tabular-nums"
                              : "break-words"
                          }
                        >
                          <span
                            aria-hidden="true"
                            className="mb-0.5 hidden text-muted-foreground @max-[760px]:block"
                          >
                            {columns[index]}
                          </span>
                          {value}
                        </ResponsiveDataTableCell>
                      ))}
                      <ResponsiveDataTableCell>
                        <div className="flex items-center @min-[761px]:justify-center">
                          <Button
                            size={null}
                            variant="rowAction"
                            aria-label={"View details for " + row.description}
                            onClick={() => setHistory(row)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            <HoverTooltip>View details</HoverTooltip>
                          </Button>
                        </div>
                      </ResponsiveDataTableCell>
                    </ResponsiveDataTableRow>
                  ))
                )}
              </ResponsiveDataTableBody>
            </ResponsiveDataTable>{" "}
            {!searchPending &&
              !result.loading &&
              result.data &&
              result.data.total > result.data.pageSize && (
                <TablePaginationFooter
                  {...pageRange(page, result.data.pageSize, result.data.total)}
                  total={result.data.total}
                  page={page}
                  totalPages={Math.ceil(
                    result.data.total / result.data.pageSize,
                  )}
                  onPageChange={setPage}
                  label="Schedule pages"
                />
              )}
          </>
        ) : (
          <DataTableEmptyState
            title={
              filtered ? "No matching schedules" : "No recurring schedules"
            }
            description={
              filtered
                ? "Try adjusting your search or filters."
                : "Monthly invoice schedules will appear here."
            }
          />
        )}
        {draft && (
          <InvoiceDraftPanel
            recurring={{ schedule: draft === "new" ? undefined : draft }}
            onClose={() => setDraft(null)}
            onSaved={() => {
              setPage(1)
              result.retry()
            }}
          />
        )}
        {history && (
          <CycleHistory
            schedule={history}
            onClose={() => setHistory(null)}
            {...(canManage && !pending && history.status !== "ENDED"
              ? {
                  onEdit: () => {
                    setHistory(null)
                    setDraft(history)
                  },
                  onTogglePause: () => {
                    setHistory(null)
                    void change(
                      history,
                      history.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                    )
                  },
                  onEnd: () => {
                    setHistory(null)
                    setEnding(history)
                  },
                  onRetry:
                    history.lastError && result.data?.schedulingEnabled
                      ? () => {
                          setHistory(null)
                          void change(history, "retry")
                        }
                      : undefined,
                }
              : {})}
          />
        )}
        {ending && (
          <ConfirmationDialog
            pending={pending}
            pendingLabel="Ending…"
            onClose={() => setEnding(null)}
            title="End recurring schedule?"
            description="Future drafts stop. Generated invoices stay in Billing."
            confirmLabel="End schedule"
            onConfirm={() => change(ending, "ENDED")}
          />
        )}
      </section>
    </>
  )
}
