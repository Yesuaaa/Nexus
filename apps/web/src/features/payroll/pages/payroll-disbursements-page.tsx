"use client"

import { AccordionSection } from "@/components/ui/simple-accordion"
import { HoverTooltip } from "@/components/ui/hover-tooltip"

import { useState } from "react"
import { PayrollPayoutDetailsPanel } from "../components/payroll-payout-details-panel"
import { PayrollBankFilePreparation } from "../components/payroll-bank-file-preparation"
import {
  Ban,
  Check,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock3,
  Eye,
  Plus,
  Settings2,
} from "lucide-react"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FormInput } from "@/components/ui/form-input"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { MemberRowSkeleton } from "@/components/ui/panel-loading"
import { Pill } from "@/components/ui/pill"
import {
  RowActionLabel,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { SearchField } from "@/components/ui/search-field"
import {
  DetailItem,
  DetailList,
  SidePanelButton,
  SidePanel,
  SidePanelBody,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { EmptyState } from "@/components/ui/empty-state"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { listPayrollRuns } from "@/features/payroll/api/payroll-runs-api"
import { errorMessage } from "@/lib/error-message"
import { formatDateTime, humanizeEnum } from "@/lib/format"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"
import { getPayrollPreferences } from "@/features/payroll/api/payroll-api"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PayrollDestinations } from "@/features/payroll/components/payroll-destinations"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Batch = {
  id: string
  period: string
  runId: string
  runReference?: string
  revision: number
  frequency: string
  status: string
  employeeCount: number
  blockedCount: number
  totalNet: string
  proposedAmount: string
  createdAt: string
}
type Detail = Batch & {
  submittedAt?: string | null
  processing?: {
    status: string
    succeeded: number
    failed: number
    pending: number
  }
  settlement?: {
    approved: string
    paid: string
    outstanding: string
    available: string
    allocated: string
    stale: boolean
  }
  simulatorEnabled: boolean
  xenditSandboxEnabled?: boolean
  xenditDispatchPaused?: boolean
  itemsPage: {
    page: number
    pageSize: number
    total: number
    sort: string
    search: string
    status: string
  }
  items: {
    id: string
    employeeId: string
    employeeNameSnapshot: string
    employeeNumberSnapshot: string
    employeeEmail: string | null
    approvedNet: string
    amount?: string
    destination: {
      kind: string
      masked: string
      institutionName?: string | null
      holderName?: string | null
      currency?: string
    } | null
    attempt: { outcome: string } | null
    xenditPayout?: {
      providerId: string | null
      status: string
      attempts: {
        id: string
        status: string
        providerId: string | null
        failureCode: string | null
        createdAt: string
        nextDispatchAt?: string | null
        requiresProviderInvestigation?: boolean
        events: { id: string; event: string; observedAt: string }[]
      }[]
    } | null
    reason: string
    status: string
  }[]
  history: {
    id: string
    changes: { activity: string }
    createdAt: string
    actorAccountId: string
    actorName: string
  }[]
}
const batchGrid =
  "grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(56px,.65fr)_minmax(105px,1fr)_minmax(76px,.7fr)_minmax(110px,.95fr)_44px] items-center gap-4"

const base = "/api/payroll/disbursements"
const timestamp = (date: string) => formatDateTime(date, "Asia/Manila")
const historyDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  month: "long",
  day: "numeric",
  year: "numeric",
})
const historyDateKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
function groupHistoryByDate(entries: Detail["history"]) {
  const groups = new Map<
    string,
    { key: string; label: string; entries: Detail["history"] }
  >()
  for (const entry of entries) {
    const date = new Date(entry.createdAt)
    const key = historyDateKey.format(date)
    const group = groups.get(key)
    if (group) {
      group.entries.push(entry)
    } else {
      groups.set(key, {
        key,
        label: historyDate.format(date),
        entries: [entry],
      })
    }
  }
  return [...groups.values()]
}
const payoutStatuses = [
  "",
  "BLOCKED",
  "NO_PAYMENT",
  "SUCCEEDED",
  "FAILED",
  "PENDING",
] as const
const payoutGrid =
  "grid grid-cols-[minmax(0,1.45fr)_minmax(88px,.82fr)_minmax(104px,1fr)_minmax(74px,.75fr)_36px] items-center gap-2 @max-[460px]:grid-cols-[minmax(0,1.2fr)_76px_82px_68px_32px]"
const payoutSorts = [
  { value: "NAME_ASC", label: "Name A–Z" },
  { value: "NAME_DESC", label: "Name Z–A" },
  { value: "NET_DESC", label: "Net pay high–low" },
  { value: "NET_ASC", label: "Net pay low–high" },
]

function batchTone(status: string) {
  return status === "COMPLETED"
    ? "success"
    : ["BLOCKED", "PROCESSING", "PARTIALLY_COMPLETED"].includes(status)
      ? "warning"
      : ["CANCELLED", "FAILED"].includes(status)
        ? "danger"
        : "neutral"
}

function payoutTone(status: string) {
  return status === "SUCCEEDED"
    ? "success"
    : status === "FAILED"
      ? "danger"
      : status === "PENDING" || status === "BLOCKED"
        ? "warning"
        : "neutral"
}

export function PayrollDisbursementsPage({
  section,
  initialBatchId = "",
  initialPayoutItemId = "",
}: {
  initialBatchId?: string
  initialPayoutItemId?: string
  section: "batches" | "destinations"
}) {
  const account = usePortalAccount()
  const manage =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-disbursements", "edit")
  const canPrepare =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-disbursements", "create")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [runId, setRunId] = useState("")
  const [runSearch, setRunSearch] = useState("")
  const [prepareOpen, setPrepareOpen] = useState(false)
  const [selected, setSelected] = useState(initialBatchId)
  const [payoutDetails, setPayoutDetails] = useState<{
    batchId: string
    itemId: string
  } | null>(
    initialBatchId && initialPayoutItemId
      ? { batchId: initialBatchId, itemId: initialPayoutItemId }
      : null,
  )
  const [detailTab, setDetailTab] = useState(
    initialBatchId ? "payouts" : "source",
  )
  const [itemSearch, setItemSearch] = useState("")
  const [itemStatus, setItemStatus] =
    useState<(typeof payoutStatuses)[number]>("")
  const [itemSort, setItemSort] = useState("NAME_ASC")
  const [itemPage, setItemPage] = useState(1)
  const [itemPageSize, setItemPageSize] = useState(10)
  const [configureItem, setConfigureItem] = useState<string | null>(null)
  const [destinationKind, setDestinationKind] = useState("TEST_BANK")
  const [institution, setInstitution] = useState("BPI")
  const [customInstitution, setCustomInstitution] = useState("")
  const [simulatedHolder, setSimulatedHolder] = useState("Test ")
  const [simulatedReference, setSimulatedReference] = useState("")
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState(false)
  const [confirmSubmission, setConfirmSubmission] = useState(false)
  const [error, setError] = useState("")
  const [simulation, setSimulation] = useState<{
    path: string
    itemId: string
    batchId: string
    outcome: "SUCCEEDED" | "FAILED" | "PENDING"
    employee: string
    idempotencyKey: string
  } | null>(null)
  const preferences = useAsyncResource(getPayrollPreferences, [], {
    enabled: section === "batches" && manage,
  })
  const { query: batchQuery, pending: batchSearchPending } =
    useTableSearchQuery(search)
  const { query: runQuery, pending: runSearchPending } =
    useTableSearchQuery(runSearch)
  const { query: itemQuery, pending: itemSearchPending } =
    useTableSearchQuery(itemSearch)
  function openBatch(id: string) {
    if (id === selected) {
      setSelected(id)
      return
    }
    setItemSearch("")
    setItemStatus("")
    setItemSort("NAME_ASC")
    setItemPage(1)
    setItemPageSize(10)
    setConfigureItem(null)
    setDetailTab("source")
    setSelected(id)
  }
  const runs = useAsyncResource(
    (signal) =>
      listPayrollRuns({
        page: 1,
        search: runQuery,
        status: "APPROVED",
        signal,
      }),
    [runQuery],
    {
      enabled: section === "batches" && canPrepare && !runSearchPending,
      fallbackError: "Couldn't load approved runs.",
    },
  )
  const batches = useAsyncResource(
    (signal) =>
      apiRequest<{
        rows: Batch[]
        page: number
        pageSize: number
        total: number
      }>(
        base +
          "?" +
          new URLSearchParams({
            search: batchQuery,
            status,
            page: String(page),
          }),
        { signal },
      ),
    [batchQuery, status, page, refresh],
    {
      enabled: section === "batches" && !batchSearchPending,
      fallbackError: "Couldn't load disbursement batches.",
    },
  )
  const detail = useAsyncResource(
    (signal) =>
      apiRequest<Detail>(
        base +
          "/" +
          encodeURIComponent(selected) +
          "?" +
          new URLSearchParams({
            page: String(itemPage),
            pageSize: String(itemPageSize),
            search: itemQuery,
            status: itemStatus,
            sort: itemSort,
          }),
        { signal },
      ),
    [
      selected,
      refresh,
      itemPage,
      itemPageSize,
      itemQuery,
      itemStatus,
      itemSort,
    ],
    {
      enabled: Boolean(selected) && !itemSearchPending,
      fallbackError: "Couldn't load batch details.",
    },
  )

  async function mutate(
    path: string,
    body?: object,
    done?: { title: string; description?: string },
    onSaved?: () => void,
  ) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const batch = await apiRequest<Batch>(base + path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      setCancel(false)
      if (path.endsWith("/submit")) setConfirmSubmission(false)
      if (path.endsWith("/simulate")) setSimulation(null)
      openBatch(batch.id)
      if (path.endsWith("/destination")) setConfigureItem(null)
      setRefresh((value) => value + 1)
      if (done) sileo.success(done)
      onSaved?.()
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't update the disbursement batch."))
    } finally {
      setBusy(false)
    }
  }

  function recordSimulation(request: NonNullable<typeof simulation>) {
    return mutate(
      request.path,
      {
        outcome: request.outcome,
        idempotencyKey: request.idempotencyKey,
      },
      {
        title: "Simulation recorded",
        description: `${humanizeEnum(request.outcome)} outcome recorded for ${request.employee}.`,
      },
      () =>
        setPayoutDetails({ batchId: request.batchId, itemId: request.itemId }),
    )
  }

  async function prepareBatch() {
    if (!runId || busy) return
    setBusy(true)
    setError("")
    try {
      await apiRequest<Batch>(base, {
        method: "POST",
        body: JSON.stringify({ runId }),
      })
      setPrepareOpen(false)
      setRunId("")
      setRunSearch("")
      setRefresh((value) => value + 1)
      sileo.success({
        title: "Disbursement batch prepared",
        description: "The batch is ready for review and validation.",
      })
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't prepare the disbursement batch."))
    } finally {
      setBusy(false)
    }
  }

  const result = batches.data
  const batch = detail.data?.id === selected ? detail.data : null
  const eligibleRuns = (runs.data?.rows ?? []).filter(
    (run) => run.status === "APPROVED" && run.latestCalculation,
  )
  const selectedRun = eligibleRuns.find((run) => run.id === runId) ?? null
  if (section === "destinations") {
    return (
      <main
        className={`${contentClass} min-w-0 p-[clamp(16px,2.1vw,32px)]`}
        aria-label="Payout Destinations"
      >
        <PageHeader
          headingId="payout-destinations-heading"
          title="Payout Destinations"
          description="Manage and review employee payout destinations."
        />
        <section
          className="mt-[18px] grid min-w-0 gap-5 max-[767px]:mt-[14px]"
          aria-label="Payout destination management"
        >
          <PayrollDestinations admin canManage={manage} />
        </section>
      </main>
    )
  }
  return (
    <main
      className={`${contentClass} min-w-0 p-[clamp(16px,2.1vw,32px)]`}
      aria-label="Disbursements"
    >
      <PageHeader
        headingId="disbursements-heading"
        title="Batches"
        description="Prepare, review, and track employee payroll disbursements."
        actions={
          canPrepare ? (
            <PageHeaderButton
              type="button"
              disabled={busy}
              onClick={() => {
                setError("")
                setRunId("")
                setRunSearch("")
                setPrepareOpen(true)
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Prepare batch
            </PageHeaderButton>
          ) : (
            <Pill tone="neutral">Read only</Pill>
          )
        }
      />
      <section
        className="@container mt-[18px] min-w-0 max-[767px]:mt-[14px]"
        aria-label="Disbursement batches"
      >
        <div className={`${filterBarClass} pb-4`}>
          <SearchField
            label="Search batches"
            placeholder="Search period or reference…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Batch status"
            triggerClassName="w-[142px]"
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={[
              { value: "", label: "All statuses" },
              ...["DRAFT", "BLOCKED", "CANCELLED"].map((value) => ({
                value,
                label: humanizeEnum(value),
              })),
            ]}
          />
        </div>
        {error && !cancel && !prepareOpen && (
          <Alert className="mb-3">{error}</Alert>
        )}
        {batches.error && !batchSearchPending ? (
          <EmptyState
            title="Disbursement batches couldn't be loaded"
            description={batches.error}
            role="alert"
            action={
              <Button variant="outline" onClick={batches.retry}>
                Try again
              </Button>
            }
          />
        ) : !batches.loading && !batchSearchPending && !result?.rows.length ? (
          <EmptyState
            title={
              search || status ? "No matching batches" : "No batches found"
            }
            description={
              search || status
                ? "Adjust the search or filter to see other batches."
                : "Prepared payroll batches will appear here."
            }
            size="lg"
          />
        ) : (
          <>
            <ResponsiveDataTable
              label="Disbursement batches"
              aria-busy={batches.loading || batchSearchPending}
            >
              <ResponsiveDataTableHeader
                className="@max-[820px]:sr-only"
                rowClassName={`${batchGrid} px-4`}
              >
                <ResponsiveDataTableColumnHeader>
                  Payroll period
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader>
                  Batch reference
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader className="text-center">
                  Employees
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader className="text-right">
                  Proposed amount
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader>
                  Status
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader>
                  Created
                </ResponsiveDataTableColumnHeader>
                <ResponsiveDataTableColumnHeader className="text-center">
                  Details
                </ResponsiveDataTableColumnHeader>
              </ResponsiveDataTableHeader>
              <ResponsiveDataTableBody>
                {batches.loading || batchSearchPending ? (
                  <DataTableSkeletonRows
                    label="disbursement batches"
                    rows={3}
                    rowClassName={`${batchGrid} min-h-14 px-4 py-3 @max-[820px]:grid-cols-2`}
                    cellClassNames={Array.from({ length: 7 }, () => "")}
                  />
                ) : (
                  result?.rows.map((row) => (
                    <ResponsiveDataTableRow
                      key={row.id}
                      variant="directory"
                      className={`${batchGrid} min-h-14 text-xs @max-[820px]:grid-cols-2 @max-[820px]:gap-y-2`}
                    >
                      <ResponsiveDataTableCell className="min-w-0 truncate">
                        <span title={row.period}>{row.period}</span>
                        <span className="block text-muted-foreground">
                          Revision {row.revision}
                        </span>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell
                        className="min-w-0 truncate"
                        title={row.id}
                      >
                        {row.id}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-center tabular-nums">
                        {row.employeeCount}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell
                        className="whitespace-nowrap text-right tabular-nums"
                        title="Current proposed disbursement amount"
                      >
                        {formatPayrollMoney(row.proposedAmount)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        <Pill
                          tone={
                            row.status === "BLOCKED" ? "warning" : "neutral"
                          }
                        >
                          {humanizeEnum(row.status)}
                        </Pill>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="min-w-0 truncate">
                        <span title={timestamp(row.createdAt)}>
                          {timestamp(row.createdAt)}
                        </span>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="flex justify-center">
                        <Button
                          type="button"
                          variant="rowAction"
                          size={null}
                          aria-label={`View disbursement batch ${row.period}`}
                          onClick={() => openBatch(row.id)}
                        >
                          <Eye size={15} aria-hidden="true" />
                          <HoverTooltip>View disbursement batch</HoverTooltip>
                        </Button>
                      </ResponsiveDataTableCell>
                    </ResponsiveDataTableRow>
                  ))
                )}
              </ResponsiveDataTableBody>
            </ResponsiveDataTable>
            {result && !batches.loading && !batchSearchPending && (
              <TablePaginationFooter
                {...pageRange(result.page, result.pageSize, result.total)}
                page={result.page}
                total={result.total}
                totalPages={Math.ceil(result.total / result.pageSize)}
                label="Batch pages"
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </section>
      <Dialog
        open={prepareOpen}
        onOpenChange={(open) => {
          if (busy) return
          setPrepareOpen(open)
          if (!open) setError("")
        }}
      >
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-lg p-0 sm:max-w-xl">
          <DialogHeader className="shrink-0 border-b border-border px-5 py-5 pr-12 text-left sm:px-6 sm:pr-12">
            <DialogTitle>Prepare disbursement batch</DialogTitle>
            <DialogDescription>
              Choose an approved payroll run to prepare a batch for review.
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-h-0 gap-4 overflow-y-auto px-5 py-4 sm:px-6">
            <SearchField
              label="Search approved runs"
              placeholder="Search by run reference or payroll period"
              value={runSearch}
              disabled={busy}
              fullWidth
              onChange={(event) => {
                setRunSearch(event.target.value)
                setRunId("")
              }}
            />
            {runs.error && (
              <Alert as="div" className="flex flex-wrap items-center gap-3">
                <span>{runs.error}</span>
                <Button variant="outline" size="sm" onClick={runs.retry}>
                  Try again
                </Button>
              </Alert>
            )}
            {!runs.error && (runs.loading || runSearchPending) && (
              <div aria-busy="true">
                <span className="sr-only" role="status">
                  Loading approved payroll runs…
                </span>
                <MemberRowSkeleton className="py-3" />
                <MemberRowSkeleton className="py-3" />
              </div>
            )}
            {!runs.error &&
              !runs.loading &&
              !runSearchPending &&
              eligibleRuns.length === 0 && (
                <EmptyState
                  size="sm"
                  title={
                    runSearch ? "No matching approved runs" : "No approved runs"
                  }
                  description={
                    runSearch
                      ? "Adjust the search to find another eligible payroll run."
                      : "Approved payroll runs will appear here once available."
                  }
                />
              )}
            {!runs.error &&
              !runs.loading &&
              !runSearchPending &&
              eligibleRuns.length > 0 && (
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-medium">
                    Approved payroll run
                  </legend>
                  <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                    {eligibleRuns.map((run) => (
                      <label
                        key={run.id}
                        className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60 has-[:checked]:bg-muted has-[:focus-visible]:outline has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-default"
                      >
                        <input
                          type="radio"
                          name="approved-payroll-run"
                          value={run.id}
                          checked={runId === run.id}
                          disabled={busy}
                          onChange={() => setRunId(run.id)}
                          className="size-4 shrink-0 accent-[var(--portal-brand)]"
                        />
                        <span className="grid min-w-0 gap-0.5">
                          <span className="break-words text-sm font-medium">
                            {run.reference ?? run.period.cutoffLabel}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {run.reference && `${run.period.cutoffLabel} · `}
                            Revision {run.latestCalculation?.revision}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            {selectedRun?.latestCalculation && (
              <DetailList>
                <DetailItem label="Frequency">
                  {humanizeEnum(selectedRun.period.frequency)}
                </DetailItem>
                <DetailItem label="Approved revision">
                  <span className="tabular-nums">
                    {selectedRun.latestCalculation.revision}
                  </span>
                </DetailItem>
                <DetailItem label="Employees">
                  <span className="tabular-nums">
                    {selectedRun.latestCalculation.calculatedItemCount}
                  </span>
                </DetailItem>
                <DetailItem label="Approved net payroll">
                  <span className="font-semibold tabular-nums text-[color:var(--portal-foreground,#101d35)]">
                    {formatPayrollMoney(selectedRun.latestCalculation.netTotal)}
                  </span>
                </DetailItem>
              </DetailList>
            )}
            {error && <Alert>{error}</Alert>}
          </div>
          <DialogFooter className="shrink-0 flex-row flex-wrap justify-end gap-2 border-t border-border px-5 py-4 sm:space-x-0 sm:px-6">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setPrepareOpen(false)
                setError("")
              }}
            >
              Cancel
            </Button>
            <Button
              variant="brand"
              disabled={
                !selectedRun?.latestCalculation ||
                runs.loading ||
                runSearchPending ||
                !!runs.error ||
                busy
              }
              onClick={() => void prepareBatch()}
            >
              {busy ? "Preparing…" : "Prepare batch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {selected && (!initialPayoutItemId || !payoutDetails) && (
        <SidePanel
          readable
          layout="responsive"
          open
          onOpenChange={(open) => {
            if (!open) setSelected("")
          }}
          busy={busy}
        >
          <SidePanelHeader
            title="Disbursement Details"
            description={
              batch
                ? `${batch.period} · Revision ${batch.revision}`
                : "Loading disbursement details…"
            }
            meta={
              batch ? (
                <>
                  <Pill
                    tone={batchTone(batch.processing?.status ?? batch.status)}
                  >
                    {batch.processing
                      ? humanizeEnum(batch.processing.status)
                      : batch.status === "BLOCKED"
                        ? "Validated"
                        : humanizeEnum(batch.status)}
                  </Pill>
                  {batch.processing && (
                    <span className="text-xs text-muted-foreground">
                      Xendit Test Mode · {batch.processing.succeeded} successful
                      · {batch.processing.failed} failed or reversed ·{" "}
                      {batch.processing.pending} pending
                    </span>
                  )}
                  {batch.xenditDispatchPaused && (
                    <Pill tone="neutral">New dispatch paused</Pill>
                  )}
                  <span
                    className="max-w-[110px] truncate text-[10px] text-[color:var(--portal-muted-foreground,#738096)]"
                    title={`Batch reference ${selected}`}
                  >
                    Ref {selected.slice(0, 8)}…
                    <span className="sr-only"> {selected}</span>
                  </span>
                </>
              ) : undefined
            }
          />
          <Tabs
            value={detailTab}
            onValueChange={setDetailTab}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
          >
            <div className="flex-none">
              <TabsList
                aria-label="Disbursement detail sections"
                variant="underline"
              >
                <TabsTrigger value="source" variant="underline">
                  Payroll source
                </TabsTrigger>
                <TabsTrigger value="payouts" variant="underline">
                  Employee payouts
                </TabsTrigger>
                <TabsTrigger value="activity" variant="underline">
                  Activity history
                </TabsTrigger>
                <TabsTrigger value="bank-files" variant="underline">
                  Bank files
                </TabsTrigger>
              </TabsList>
            </div>
            <SidePanelBody>
              {detail.error && <Alert>{detail.error}</Alert>}
              {detail.loading && !batch && (
                <div aria-busy="true">
                  <span className="sr-only" role="status">
                    Loading batch details…
                  </span>
                  <MemberRowSkeleton className="py-3" />
                  <MemberRowSkeleton className="py-3" />
                  <MemberRowSkeleton className="py-3" />
                </div>
              )}
              {error &&
                !simulation &&
                !confirmSubmission &&
                !configureItem &&
                !cancel && <Alert role="alert">{error}</Alert>}
              {batch && !detail.error && (
                <>
                  <TabsContent
                    value="bank-files"
                    className="mt-0 grid gap-5 outline-none"
                  >
                    <PayrollBankFilePreparation
                      key={batch.id}
                      batchId={batch.id}
                      manage={manage}
                      validated={batch.status === "BLOCKED"}
                    />
                  </TabsContent>
                  <TabsContent
                    value="source"
                    className="mt-0 grid gap-5 outline-none"
                  >
                    <SidePanelSection title="Payroll source">
                      <DetailList>
                        <DetailItem label="Payroll period">
                          {batch.period}
                        </DetailItem>
                        <DetailItem label="Frequency">
                          {batch.frequency
                            ? humanizeEnum(batch.frequency)
                            : "—"}
                        </DetailItem>
                        <DetailItem label="Revision">
                          {batch.revision}
                        </DetailItem>
                        <DetailItem label="Approved net pay">
                          <span className="font-semibold tabular-nums text-[color:var(--portal-foreground,#101d35)]">
                            {formatPayrollMoney(
                              batch.settlement?.approved ?? batch.totalNet,
                            )}
                          </span>
                        </DetailItem>
                        {batch.settlement && (
                          <>
                            <DetailItem label="Verified paid">
                              {formatPayrollMoney(batch.settlement.paid)}
                            </DetailItem>
                            <DetailItem label="Outstanding">
                              {formatPayrollMoney(batch.settlement.outstanding)}
                            </DetailItem>
                            <DetailItem label="Allocated to this batch">
                              {formatPayrollMoney(batch.settlement.allocated)}
                            </DetailItem>
                            <DetailItem label="Available for disbursement">
                              {formatPayrollMoney(batch.settlement.available)}
                            </DetailItem>
                            {batch.settlement.stale && (
                              <DetailItem label="Batch status">
                                Balance changed. Cancel this batch and prepare
                                it again.
                              </DetailItem>
                            )}
                          </>
                        )}
                        <DetailItem label="Proposed payout">
                          <span className="font-semibold tabular-nums text-[color:var(--portal-secondary-text,#52627a)]">
                            {formatPayrollMoney(batch.proposedAmount)}
                          </span>
                        </DetailItem>
                        <DetailItem label="Blocked employees">
                          <span className="tabular-nums">
                            {batch.blockedCount} of {batch.employeeCount}
                          </span>
                        </DetailItem>
                        <DetailItem label="Payroll run">
                          <span
                            className="block truncate text-[10px]"
                            title={batch.runReference ?? batch.runId}
                          >
                            {batch.runReference ?? batch.runId}
                          </span>
                        </DetailItem>
                      </DetailList>
                    </SidePanelSection>
                  </TabsContent>
                  <TabsContent
                    value="payouts"
                    className="mt-0 grid gap-5 outline-none"
                  >
                    <SidePanelSection
                      title="Employee payouts"
                      action={
                        <Pill tone="neutral">
                          {batch.simulatorEnabled
                            ? "Test environment"
                            : "Transfers disabled"}
                        </Pill>
                      }
                    >
                      <div className="grid gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <SearchField
                            label="Search employees in this batch"
                            placeholder="Search name, email, or employee ID…"
                            value={itemSearch}
                            onChange={(event) => {
                              setItemSearch(event.target.value)
                              setItemPage(1)
                            }}
                            containerClassName="min-w-[190px] flex-1"
                          />
                          <FilterSelect
                            fitOptions
                            label="Payout status"
                            value={itemStatus}
                            onChange={(value) => {
                              setItemStatus(
                                value as (typeof payoutStatuses)[number],
                              )
                              setItemPage(1)
                            }}
                            options={payoutStatuses.map((value) => ({
                              value,
                              label: value
                                ? humanizeEnum(value)
                                : "All statuses",
                            }))}
                          />
                          <FilterSelect
                            fitOptions
                            label="Sort payouts"
                            value={itemSort}
                            onChange={(value) => {
                              setItemSort(value)
                              setItemPage(1)
                            }}
                            options={payoutSorts}
                          />
                        </div>
                        <ResponsiveDataTable
                          label="Employee payouts"
                          aria-busy={detail.loading || itemSearchPending}
                        >
                          <ResponsiveDataTableHeader
                            rowClassName={`${payoutGrid} px-3 text-[11px]`}
                          >
                            <ResponsiveDataTableColumnHeader>
                              Employee
                            </ResponsiveDataTableColumnHeader>
                            <ResponsiveDataTableColumnHeader className="text-right">
                              Net pay
                            </ResponsiveDataTableColumnHeader>
                            <ResponsiveDataTableColumnHeader>
                              Destination
                            </ResponsiveDataTableColumnHeader>
                            <ResponsiveDataTableColumnHeader>
                              Status
                            </ResponsiveDataTableColumnHeader>
                            <ResponsiveDataTableColumnHeader className="text-center">
                              Actions
                            </ResponsiveDataTableColumnHeader>
                          </ResponsiveDataTableHeader>
                          <ResponsiveDataTableBody>
                            {detail.loading || itemSearchPending ? (
                              <DataTableSkeletonRows
                                label="employee payouts"
                                rows={4}
                                rowClassName={`${payoutGrid} min-h-[54px] px-3 py-2 text-[11px]`}
                                cellClassNames={["", "", "", "", ""]}
                              />
                            ) : batch.items.length === 0 ? (
                              <ResponsiveDataTableRow>
                                <ResponsiveDataTableCell
                                  aria-colspan={5}
                                  className="p-4"
                                >
                                  <EmptyState
                                    size="sm"
                                    title="No matching employees"
                                    description="Adjust the search or filters to see payout items."
                                  />
                                </ResponsiveDataTableCell>
                              </ResponsiveDataTableRow>
                            ) : (
                              batch.items.map((item) => {
                                const actionsEnabled =
                                  manage &&
                                  batch.simulatorEnabled &&
                                  batch.status !== "CANCELLED" &&
                                  item.status !== "NO_PAYMENT"
                                const xenditActionEnabled =
                                  manage &&
                                  batch.xenditSandboxEnabled &&
                                  item.status !== "NO_PAYMENT" &&
                                  (Boolean(item.xenditPayout?.providerId) ||
                                    (!batch.submittedAt &&
                                      batch.status === "BLOCKED") ||
                                    Boolean(item.xenditPayout))
                                const latest = item.xenditPayout?.attempts[0]
                                const providerStatus =
                                  latest?.requiresProviderInvestigation
                                    ? "Unresolved"
                                    : item.xenditPayout?.status === "SUBMITTING"
                                      ? latest?.nextDispatchAt &&
                                        !latest.providerId
                                        ? "Queued or recovering"
                                        : "Processing"
                                      : item.xenditPayout
                                        ? humanizeEnum(item.xenditPayout.status)
                                        : null
                                const simulatorActions = actionsEnabled
                                  ? item.attempt
                                    ? [
                                        {
                                          action: "recorded" as const,
                                          label: (
                                            <RowActionLabel icon={CircleCheck}>
                                              Simulation recorded
                                            </RowActionLabel>
                                          ),
                                          disabled: true,
                                        },
                                      ]
                                    : item.destination
                                      ? [
                                          {
                                            action: "SUCCEEDED" as const,
                                            label: (
                                              <RowActionLabel icon={Check}>
                                                Simulate success
                                              </RowActionLabel>
                                            ),
                                          },
                                          {
                                            action: "FAILED" as const,
                                            label: (
                                              <RowActionLabel icon={CircleX}>
                                                Simulate failure
                                              </RowActionLabel>
                                            ),
                                          },
                                          {
                                            action: "PENDING" as const,
                                            label: (
                                              <RowActionLabel icon={Clock3}>
                                                Simulate pending
                                              </RowActionLabel>
                                            ),
                                          },
                                        ]
                                      : [
                                          {
                                            action: "configure" as const,
                                            label: (
                                              <RowActionLabel icon={Settings2}>
                                                Configure test destination
                                              </RowActionLabel>
                                            ),
                                          },
                                        ]
                                  : [
                                      {
                                        action: "unavailable" as const,
                                        label: (
                                          <RowActionLabel
                                            icon={
                                              item.status === "NO_PAYMENT"
                                                ? Ban
                                                : CircleAlert
                                            }
                                          >
                                            {item.status === "NO_PAYMENT"
                                              ? "No payout required"
                                              : "No actions available"}
                                          </RowActionLabel>
                                        ),
                                        disabled: true,
                                      },
                                    ]
                                const actionItems = xenditActionEnabled
                                  ? [
                                      ...(actionsEnabled
                                        ? simulatorActions
                                        : []),
                                      {
                                        action: "xendit-test" as const,
                                        label: (
                                          <RowActionLabel icon={Clock3}>
                                            {item.xenditPayout?.providerId
                                              ? "Check Xendit sandbox payout"
                                              : item.xenditPayout
                                                ? item.xenditPayout.attempts
                                                    .length
                                                  ? "Resume existing Xendit sandbox payout"
                                                  : "Check Xendit sandbox payout"
                                                : "Send Xendit sandbox payout"}
                                          </RowActionLabel>
                                        ),
                                      },
                                      ...(item.xenditPayout?.status ===
                                        "FAILED" &&
                                      item.xenditPayout?.attempts[0]
                                        ?.failureCode ===
                                        "TEMPORARY_TRANSFER_ERROR" &&
                                      item.xenditPayout?.providerId
                                        ? [
                                            {
                                              action: "xendit-retry" as const,
                                              label: (
                                                <RowActionLabel icon={Clock3}>
                                                  Retry failed sandbox payout
                                                </RowActionLabel>
                                              ),
                                            },
                                          ]
                                        : []),
                                    ]
                                  : simulatorActions
                                return (
                                  <ResponsiveDataTableRow
                                    key={item.id}
                                    className={`${payoutGrid} min-h-[54px] border-b border-[color:var(--portal-border,#eceef1)] px-3 py-2 text-[11px] last:border-0`}
                                  >
                                    <ResponsiveDataTableCell className="min-w-0">
                                      <span
                                        className="block truncate font-semibold"
                                        title={item.employeeNameSnapshot}
                                      >
                                        {item.employeeNameSnapshot}
                                      </span>
                                      <span
                                        className="block truncate text-[10px] text-[color:var(--portal-muted-foreground,#738096)]"
                                        title={
                                          item.employeeEmail
                                            ? `${item.employeeNumberSnapshot} · ${item.employeeEmail}`
                                            : item.employeeNumberSnapshot
                                        }
                                      >
                                        {item.employeeNumberSnapshot}
                                        {item.employeeEmail
                                          ? ` · ${item.employeeEmail}`
                                          : ""}
                                      </span>
                                    </ResponsiveDataTableCell>
                                    <ResponsiveDataTableCell className="whitespace-nowrap text-right tabular-nums">
                                      {formatPayrollMoney(
                                        item.amount ?? item.approvedNet,
                                      )}
                                    </ResponsiveDataTableCell>
                                    <ResponsiveDataTableCell
                                      className="min-w-0 truncate text-[10px] text-[color:var(--portal-secondary-text,#52627a)]"
                                      title={
                                        item.destination
                                          ? `Local simulator: ${item.destination.institutionName ?? humanizeEnum(item.destination.kind)} ${item.destination.masked}`
                                          : "No generated test destination"
                                      }
                                    >
                                      {item.destination
                                        ? `${item.destination.institutionName ?? humanizeEnum(item.destination.kind)} ${item.destination.masked}`
                                        : item.status === "BLOCKED"
                                          ? "Test destination required"
                                          : "Not configured"}
                                    </ResponsiveDataTableCell>
                                    <ResponsiveDataTableCell>
                                      <Pill
                                        tone={payoutTone(item.status)}
                                        title={item.reason}
                                      >
                                        {humanizeEnum(item.status)}
                                      </Pill>
                                      {item.xenditPayout && (
                                        <div className="mt-1 text-[10px]">
                                          Xendit test · {providerStatus}
                                          {item.xenditPayout.attempts?.length >
                                            0 && (
                                            <AccordionSection
                                              title={
                                                "Attempt history (" +
                                                item.xenditPayout.attempts
                                                  .length +
                                                ")"
                                              }
                                            >
                                              {item.xenditPayout.attempts.map(
                                                (attempt) => (
                                                  <div key={attempt.id}>
                                                    {attempt.requiresProviderInvestigation && (
                                                      <span className="block">
                                                        Provider investigation
                                                        required
                                                      </span>
                                                    )}
                                                    {!attempt.providerId &&
                                                      attempt.nextDispatchAt &&
                                                      !attempt.requiresProviderInvestigation && (
                                                        <span className="block">
                                                          Dispatch eligible{" "}
                                                          {timestamp(
                                                            attempt.nextDispatchAt,
                                                          )}
                                                        </span>
                                                      )}
                                                    {new Date(
                                                      attempt.createdAt,
                                                    ).toLocaleString()}{" "}
                                                    ·{" "}
                                                    {humanizeEnum(
                                                      attempt.status,
                                                    )}
                                                    {attempt.failureCode
                                                      ? ` · ${attempt.failureCode}`
                                                      : ""}
                                                    {attempt.events.map(
                                                      (event) => (
                                                        <div key={event.id}>
                                                          Webhook: {event.event}{" "}
                                                          ·{" "}
                                                          {new Date(
                                                            event.observedAt,
                                                          ).toLocaleString()}
                                                        </div>
                                                      ),
                                                    )}
                                                  </div>
                                                ),
                                              )}
                                            </AccordionSection>
                                          )}
                                        </div>
                                      )}
                                    </ResponsiveDataTableCell>
                                    <ResponsiveDataTableCell className="flex justify-center">
                                      <RowActionsMenu
                                        triggerLabel={`Actions for ${item.employeeNameSnapshot}`}
                                        menuLabel={`Payout actions for ${item.employeeNameSnapshot}`}
                                        items={
                                          item.attempt || item.xenditPayout
                                            ? [
                                                {
                                                  action:
                                                    "view-payout" as const,
                                                  label: (
                                                    <RowActionLabel icon={Eye}>
                                                      View payout details
                                                    </RowActionLabel>
                                                  ),
                                                },
                                                ...actionItems.filter(
                                                  (entry) =>
                                                    entry.action !==
                                                      "recorded" &&
                                                    entry.action !==
                                                      "unavailable",
                                                ),
                                              ]
                                            : actionItems
                                        }
                                        disabled={
                                          busy ||
                                          (preferences.loading &&
                                            !item.attempt &&
                                            !item.xenditPayout) ||
                                          (!actionsEnabled &&
                                            !xenditActionEnabled &&
                                            !item.attempt &&
                                            !item.xenditPayout)
                                        }
                                        onAction={(action) => {
                                          if (action === "view-payout") {
                                            setPayoutDetails({
                                              batchId: batch.id,
                                              itemId: item.id,
                                            })
                                            return
                                          }
                                          if (action === "xendit-retry") {
                                            void mutate(
                                              `/${batch.id}/items/${item.id}/xendit-test`,
                                              { retry: true },
                                            )
                                            return
                                          }
                                          if (action === "xendit-test") {
                                            void mutate(
                                              `/${batch.id}/items/${item.id}/xendit-test`,
                                              item.xenditPayout?.attempts
                                                .length &&
                                                !item.xenditPayout.providerId
                                                ? { resume: true }
                                                : undefined,
                                            )
                                            return
                                          }
                                          if (action === "configure") {
                                            setError("")
                                            setConfigureItem(item.id)
                                            setDestinationKind("TEST_BANK")
                                            setInstitution("BPI")
                                            setCustomInstitution("")
                                            setSimulatedHolder("Test ")
                                            setSimulatedReference("")
                                            return
                                          }
                                          if (
                                            action === "SUCCEEDED" ||
                                            action === "FAILED" ||
                                            action === "PENDING"
                                          ) {
                                            const request = {
                                              batchId: batch.id,
                                              itemId: item.id,
                                              path:
                                                "/" +
                                                batch.id +
                                                "/items/" +
                                                item.id +
                                                "/simulate",
                                              outcome: action,
                                              employee:
                                                item.employeeNameSnapshot,
                                              idempotencyKey:
                                                crypto.randomUUID(),
                                            } as const
                                            if (
                                              preferences.error ||
                                              preferences.data
                                                ?.requireSimulationConfirmation ===
                                                true
                                            ) {
                                              setError("")
                                              setSimulation(request)
                                            } else {
                                              void recordSimulation(request)
                                            }
                                          }
                                        }}
                                      />
                                    </ResponsiveDataTableCell>
                                  </ResponsiveDataTableRow>
                                )
                              })
                            )}
                          </ResponsiveDataTableBody>
                        </ResponsiveDataTable>
                        {batch.itemsPage && (
                          <TablePaginationFooter
                            {...pageRange(
                              batch.itemsPage.page,
                              batch.itemsPage.pageSize,
                              batch.itemsPage.total,
                            )}
                            page={batch.itemsPage.page}
                            total={batch.itemsPage.total}
                            totalPages={Math.ceil(
                              batch.itemsPage.total / batch.itemsPage.pageSize,
                            )}
                            label="Employee payout pages"
                            itemLabel="employees"
                            disabled={detail.loading || itemSearchPending}
                            onPageChange={setItemPage}
                          />
                        )}
                        <FilterSelect
                          fitOptions
                          label="Employees per page"
                          value={String(itemPageSize)}
                          onChange={(value) => {
                            setItemPageSize(Number(value))
                            setItemPage(1)
                          }}
                          options={[10, 20, 50].map((value) => ({
                            value: String(value),
                            label: `${value} per page`,
                          }))}
                        />
                      </div>
                    </SidePanelSection>
                  </TabsContent>
                  <TabsContent
                    value="activity"
                    className="mt-0 grid gap-5 outline-none"
                  >
                    <SidePanelSection title="Activity history">
                      {batch.history.length ? (
                        <div className="grid gap-5">
                          {groupHistoryByDate(batch.history).map((group) => (
                            <section
                              key={group.key}
                              aria-labelledby={`activity-date-${group.key}`}
                              className="grid gap-2"
                            >
                              <h4
                                id={`activity-date-${group.key}`}
                                className="m-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--portal-muted-foreground,#738096)]"
                              >
                                {group.label}
                              </h4>
                              <ol
                                aria-label={`${group.label} disbursement activity`}
                                className="m-0 list-none p-0"
                              >
                                {group.entries.map((entry) => (
                                  <li
                                    key={entry.id}
                                    className="relative grid gap-1 border-b border-[color:var(--portal-border,#eceef1)] pb-4 pl-5 pt-0 last:border-0 last:pb-0 before:absolute before:left-0 before:top-1.5 before:z-10 before:size-2.5 before:rounded-full before:bg-[var(--portal-brand,#284f9e)] before:ring-4 before:ring-background after:absolute after:bottom-0 after:left-[4px] after:top-4 after:w-px after:bg-[var(--portal-elevated,#dfe6eb)] last:after:hidden"
                                  >
                                    <span className="text-xs font-medium text-[color:var(--portal-foreground,#182235)]">
                                      {humanizeEnum(entry.changes.activity)}
                                    </span>
                                    <span className="text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                                      {timestamp(entry.createdAt)} · Actor{" "}
                                      <span title={entry.actorAccountId}>
                                        {entry.actorName ||
                                          entry.actorAccountId}
                                      </span>
                                    </span>
                                    <span
                                      className="truncate text-[10px] text-[color:var(--portal-muted-foreground,#94a3b8)]"
                                      title={entry.id}
                                    >
                                      Event {entry.id}
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            </section>
                          ))}
                        </div>
                      ) : (
                        <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                          No activity recorded for this batch.
                        </p>
                      )}
                    </SidePanelSection>
                  </TabsContent>
                </>
              )}
            </SidePanelBody>
          </Tabs>
          <SidePanelFooter>
            {manage && batch && batch.status !== "CANCELLED" && (
              <div className="flex flex-wrap justify-end gap-2">
                {!batch.submittedAt && (
                  <SidePanelButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setError("")
                      setCancel(true)
                    }}
                  >
                    Cancel batch
                  </SidePanelButton>
                )}
                {batch.submittedAt && (
                  <SidePanelButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setRefresh((value) => value + 1)}
                  >
                    Refresh progress
                  </SidePanelButton>
                )}
                {!batch.submittedAt &&
                  batch.status === "BLOCKED" &&
                  batch.xenditSandboxEnabled && (
                    <SidePanelButton
                      disabled={
                        busy ||
                        batch.settlement?.stale ||
                        batch.xenditDispatchPaused
                      }
                      onClick={() => {
                        setError("")
                        setConfirmSubmission(true)
                      }}
                    >
                      Submit test payouts
                    </SidePanelButton>
                  )}
                {batch.status === "DRAFT" && (
                  <SidePanelButton
                    disabled={busy || batch.settlement?.stale}
                    onClick={() =>
                      void mutate("/" + batch.id + "/validate", undefined, {
                        title: "Batch validated",
                        description:
                          "The disbursement batch was validated and its audit history was updated.",
                      })
                    }
                  >
                    Validate batch
                  </SidePanelButton>
                )}
              </div>
            )}
          </SidePanelFooter>
        </SidePanel>
      )}
      {payoutDetails && (
        <PayrollPayoutDetailsPanel
          {...payoutDetails}
          onClose={() => setPayoutDetails(null)}
        />
      )}
      {configureItem && batch && (
        <ConfirmationDialog
          title="Configure local simulator destination"
          subject={
            batch.items.find((item) => item.id === configureItem)
              ?.employeeNameSnapshot
          }
          description="Use fictional details only. This local simulator does not send payouts to Xendit."
          confirmLabel="Save destination"
          pendingLabel="Saving…"
          pending={busy}
          destructive={false}
          error={error}
          onClose={() => setConfigureItem(null)}
          onConfirm={() =>
            void mutate(
              "/" + batch.id + "/items/" + configureItem + "/destination",
              {
                kind: destinationKind,
                institutionName:
                  institution === "other" ? customInstitution : institution,
                holderName: simulatedHolder,
                testReference: simulatedReference,
                currency: "PHP",
              },
              {
                title: "Test destination configured",
                description:
                  "The generated sandbox destination was saved. It does not enable production payouts.",
              },
            )
          }
        >
          <label className="mt-4 grid gap-2 text-sm">
            Test destination type
            <Select
              value={destinationKind}
              onValueChange={(value) => {
                setDestinationKind(value)
                setInstitution(value === "TEST_BANK" ? "BPI" : "GCash")
              }}
            >
              <SelectTrigger aria-label="Test destination type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TEST_BANK">Test bank</SelectItem>
                <SelectItem value="TEST_EWALLET">Test e-wallet</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="mt-4 grid gap-2 text-sm">
            Simulated institution
            <Select value={institution} onValueChange={setInstitution}>
              <SelectTrigger aria-label="Simulated institution">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(destinationKind === "TEST_BANK"
                  ? ["BPI", "BDO", "Metrobank", "UnionBank"]
                  : ["GCash", "Maya"]
                ).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
                <SelectItem value="other">Other / custom</SelectItem>
              </SelectContent>
            </Select>
          </label>
          {institution === "other" && (
            <label className="mt-4 grid gap-2 text-sm">
              Custom institution name
              <FormInput
                value={customInstitution}
                onChange={(event) => setCustomInstitution(event.target.value)}
                maxLength={60}
                required
              />
            </label>
          )}
          <label className="mt-4 grid gap-2 text-sm">
            Fictional holder name (begin with Test)
            <FormInput
              value={simulatedHolder}
              onChange={(event) => setSimulatedHolder(event.target.value)}
              maxLength={60}
              required
            />
          </label>
          <label className="mt-4 grid gap-2 text-sm">
            Four fictional display digits
            <FormInput
              value={simulatedReference}
              onChange={(event) => setSimulatedReference(event.target.value)}
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              required
            />
          </label>
          <p className="mt-4 text-sm text-muted-foreground">Currency: PHP</p>
        </ConfirmationDialog>
      )}
      {confirmSubmission && batch && (
        <ConfirmationDialog
          title="Submit batch to Xendit Test Mode?"
          description="The worker will queue individual test payouts using this approved payroll revision."
          confirmLabel="Submit test payouts"
          pendingLabel="Submitting…"
          pending={busy}
          destructive={false}
          error={error}
          onClose={() => setConfirmSubmission(false)}
          onConfirm={() =>
            void mutate(
              "/" + batch.id + "/submit",
              {},
              { title: "Test payouts queued" },
            )
          }
        />
      )}
      {cancel && batch && (
        <ConfirmationDialog
          title="Cancel batch?"
          description="This closes the batch and preserves its audit history."
          confirmLabel="Cancel batch"
          cancelLabel="Keep batch"
          pendingLabel="Cancelling…"
          pending={busy}
          error={error}
          onClose={() => setCancel(false)}
          onConfirm={() =>
            void mutate("/" + batch.id + "/cancel", undefined, {
              title: "Batch cancelled",
              description:
                "The disbursement batch was cancelled and its audit history was preserved.",
            })
          }
        />
      )}
      {simulation && (
        <ConfirmationDialog
          title="Record sandbox simulation?"
          subject={simulation.employee}
          description={`Record a ${humanizeEnum(simulation.outcome).toLowerCase()} outcome for this test payout.`}
          confirmLabel="Record simulation"
          pendingLabel="Recording…"
          pending={busy}
          error={error}
          destructive={false}
          onClose={() => setSimulation(null)}
          onConfirm={() => void recordSimulation(simulation)}
        />
      )}
    </main>
  )
}
