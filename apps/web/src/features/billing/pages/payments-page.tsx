"use client"
import { useState } from "react"
import { Banknote, CheckCircle2, Clock3, Eye } from "lucide-react"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  DataTableSkeletonRows,
  TableSkeletonBody,
} from "@/components/ui/data-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { Button } from "@/components/ui/button"
import { KpiCards } from "@/components/ui/kpi-cards"
import { Alert } from "@/components/ui/alert"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { money } from "../model/format"
import { humanizeEnum } from "@/lib/format"
import { Pill } from "@/components/ui/pill"
import {
  DataTableEmptyRow,
  DataTableEmptyState,
  DataTableErrorRow,
  managementTableGridClass,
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
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  PaymentDetails,
  invoicePaymentLabel,
  paymentDay,
  type Collection,
} from "../components/payment-details"
import { InvoicePanel, type BillingInvoice } from "../components/invoice-panel"
import { InvoiceDraftPanel } from "../components/invoice-draft-panel"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"

type CollectionPage = { rows: Collection[]; total: number; pageSize: number }
type PaymentSummary = {
  collected: string
  allocated: string
  unallocated: string
}
export function PaymentsPage() {
  const [search, setSearch] = useState("")
  const [source, setSource] = useState("")
  const [allocation, setAllocation] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Collection | null>(null)
  const { query, pending: searchPending } = useTableSearchQuery(search)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<CollectionPage>(
        `/api/billing/payments?${new URLSearchParams({ page: String(page), search: query, source, allocation, status })}`,
        { signal },
      ),
    [page, query, source, allocation, status],
    { fallbackError: "Couldn't load payments." },
  )
  const data = result.data
  const summary = useAsyncResource(
    (signal) =>
      apiRequest<PaymentSummary>("/api/billing/payments/summary", { signal }),
    [],
    { fallbackError: "Couldn't load payment totals." },
  )
  const metrics = [
    {
      label: "Total Collected",
      key: "collected" as const,
      description: "Recognized payments",
      icon: Banknote,
      iconClassName: "text-[color:var(--portal-selected-text,#274b9d)]",
    },
    {
      label: "Allocated Payments",
      key: "allocated" as const,
      description: "Applied to invoices",
      icon: CheckCircle2,
      iconClassName: "text-[color:var(--portal-success,#19703a)]",
    },
    {
      label: "Unallocated Payments",
      key: "unallocated" as const,
      description: "Awaiting allocation",
      icon: Clock3,
      iconClassName: "text-[color:var(--portal-warning,#805316)]",
    },
  ].map(({ key, ...metric }) => {
    const amount = formatPayrollMoney(summary.data?.[key])
    return {
      ...metric,
      value: 0,
      formattedValue: amount.startsWith("₱") ? (
        <span aria-label={amount}>
          <span aria-hidden="true" className="font-medium">
            ₱
          </span>
          <span aria-hidden="true">{amount.slice(1)}</span>
        </span>
      ) : (
        amount
      ),
    }
  })
  const grid = `${managementTableGridClass} grid-cols-[minmax(0,1.3fr)_minmax(120px,140px)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(40px,0.6fr)] @max-[1000px]:relative @max-[1000px]:grid-cols-2 @max-[1000px]:gap-x-4`
  const mobileLabel =
    "mb-1 hidden text-[10px] font-normal text-muted-foreground @max-[1000px]:block"
  const columns = [
    "Client",
    "Amount",
    "Source",
    "Invoice",
    "Allocation",
    "Date",
    "Status",
    "Actions",
  ]
  return (
    <section className="mt-5 grid gap-5">
      <KpiCards
        valueWeight="medium"
        label="Payment totals"
        metrics={metrics}
        pending={summary.loading}
        unavailable={Boolean(summary.error)}
        showCharts={false}
        variant="compact"
        className="md:grid-cols-3"
      />
      {summary.error && (
        <div>
          <Alert>{summary.error}</Alert>
          <Button variant="outline" size="sm" onClick={summary.retry}>
            Try again
          </Button>
        </div>
      )}
      <section aria-label="Payment records" className="min-w-0">
        <div className={`${filterBarClass} pb-4`}>
          <SearchField
            label="Search payments"
            placeholder="Search payments"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Payment source"
            value={source}
            options={[
              { value: "", label: "All sources" },
              { value: "COMMENCEMENT", label: "Commencement" },
              { value: "INVOICE", label: "Invoice payment" },
            ]}
            onChange={(value) => {
              setSource(value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Allocation"
            value={allocation}
            options={[
              { value: "", label: "All allocations" },
              { value: "ALLOCATED", label: "Allocated" },
              { value: "UNALLOCATED", label: "Unallocated" },
            ]}
            onChange={(value) => {
              setAllocation(value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Payment status"
            value={status}
            options={[
              { value: "", label: "All statuses" },
              { value: "PENDING", label: "Pending" },
              { value: "SUBMITTED", label: "Submitted" },
              { value: "VERIFIED", label: "Verified" },
              { value: "RECORDED", label: "Recorded" },
              { value: "REFUNDED", label: "Refunded" },
              { value: "PARTIALLY_REFUNDED", label: "Partially refunded" },
              { value: "TEST", label: "Test payment" },
            ]}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          {(search.trim() || source || allocation || status) && (
            <ClearFiltersButton
              onClear={() => {
                setSearch("")
                setSource("")
                setAllocation("")
                setStatus("")
                setPage(1)
              }}
            />
          )}
        </div>
        <ResponsiveDataTable
          label="Payments"
          aria-busy={searchPending || result.loading}
          className="text-xs"
        >
          <ResponsiveDataTableHeader
            className="@max-[1000px]:hidden"
            rowClassName={grid}
          >
            {columns.map((column) => (
              <ResponsiveDataTableColumnHeader
                key={column}
                className={
                  column === "Amount"
                    ? "pr-2 text-right"
                    : ["Allocation", "Date", "Status", "Actions"].includes(
                          column,
                        )
                      ? "text-center"
                      : undefined
                }
              >
                {column}
              </ResponsiveDataTableColumnHeader>
            ))}
          </ResponsiveDataTableHeader>
          <ResponsiveDataTableBody>
            {searchPending || result.loading ? (
              <DataTableSkeletonRows
                label="payments"
                rowClassName={grid + " min-h-14 px-4 py-3"}
                cellClassNames={[
                  "@max-[1000px]:col-start-1 @max-[1000px]:row-start-1",
                  "@max-[1000px]:col-start-1 @max-[1000px]:row-start-2",
                  "@max-[1000px]:col-start-1 @max-[1000px]:row-start-3",
                  "@max-[1000px]:col-start-2 @max-[1000px]:row-start-3",
                  "@max-[1000px]:col-start-1 @max-[1000px]:row-start-4",
                  "@max-[1000px]:col-start-2 @max-[1000px]:row-start-4",
                  "@max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end",
                  "@max-[1000px]:col-start-2 @max-[1000px]:row-start-2 @max-[1000px]:self-start @max-[1000px]:justify-self-end",
                ]}
              />
            ) : result.error ? (
              <DataTableErrorRow
                message={result.error}
                onRetry={result.retry}
                colSpan={8}
              />
            ) : !data?.rows.length ? (
              <DataTableEmptyRow
                colSpan={columns.length}
                title="No payments found"
                description={
                  query || source || allocation || status
                    ? "Try adjusting your search or filters."
                    : "Payments will appear here when they are recorded."
                }
              />
            ) : (
              data.rows.map((row) => (
                <ResponsiveDataTableRow
                  key={`${row.source}-${row.id}`}
                  variant="directory"
                  className={grid}
                >
                  <ResponsiveDataTableCell className="min-w-0 break-words font-medium @max-[1000px]:col-start-1 @max-[1000px]:row-start-1">
                    <span className={mobileLabel}>Client</span>
                    {row.clientName}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 pr-2 text-right tabular-nums @max-[1000px]:col-start-1 @max-[1000px]:row-start-2 @max-[1000px]:text-left">
                    <span className={mobileLabel}>Amount</span>
                    {money(row.amount, row.currency)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 break-words @max-[1000px]:col-start-1 @max-[1000px]:row-start-3">
                    <span className={mobileLabel}>Source</span>
                    {row.source === "COMMENCEMENT"
                      ? "Commencement"
                      : invoicePaymentLabel(row)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 break-words @max-[1000px]:col-start-2 @max-[1000px]:row-start-3">
                    <span className={mobileLabel}>Invoice</span>
                    {row.invoiceNumber ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 text-center @max-[1000px]:col-start-1 @max-[1000px]:row-start-4 @max-[1000px]:text-left">
                    <span className={mobileLabel}>Allocation</span>
                    <Pill
                      tone={
                        row.allocation === "ALLOCATED" ? "success" : "warning"
                      }
                    >
                      {row.allocation === "ALLOCATED"
                        ? "Allocated"
                        : "Unallocated"}
                    </Pill>
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 text-center @max-[1000px]:col-start-2 @max-[1000px]:row-start-4 @max-[1000px]:text-left">
                    <span className={mobileLabel}>Date</span>
                    {paymentDay(row)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 text-center @max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end">
                    <span className="sr-only">Status: </span>
                    <Pill
                      tone={
                        row.sandbox
                          ? "info"
                          : row.status === "VERIFIED" ||
                              row.status === "RECORDED"
                            ? "success"
                            : "warning"
                      }
                    >
                      {row.sandbox ? "Test payment" : humanizeEnum(row.status)}
                    </Pill>
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="text-center @max-[1000px]:col-start-2 @max-[1000px]:row-start-2 @max-[1000px]:self-start @max-[1000px]:justify-self-end">
                    <Button
                      type="button"
                      variant="rowAction"
                      size={null}
                      aria-label={`View payment for ${row.clientName}`}
                      onClick={() => setSelected(row)}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <HoverTooltip>View payment</HoverTooltip>
                    </Button>
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              ))
            )}
          </ResponsiveDataTableBody>
        </ResponsiveDataTable>
        {data && !result.error && (
          <TablePaginationFooter
            {...pageRange(page, data.pageSize, data.total)}
            total={data.total}
            page={page}
            totalPages={Math.ceil(data.total / data.pageSize)}
            label="Payment pages"
            onPageChange={setPage}
            disabled={searchPending || result.loading}
          />
        )}
      </section>
      <SandboxReconciliation />
      {selected && (
        <PaymentDetails payment={selected} onClose={() => setSelected(null)} />
      )}
    </section>
  )
}

type SandboxAttempt = {
  id: string
  invoiceId: string
  reference: string
  amount: string
  currency: string
  status: string
  exception: string | null
  isTest: boolean
  hosted: boolean
  invoice: { invoiceNumber: string }
}
type SandboxPage = {
  enabled: boolean
  rows: SandboxAttempt[]
  total: number
  pageSize: number
}

function SandboxReconciliation() {
  const account = usePortalAccount()
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState("")
  const [selected, setSelected] = useState<SandboxAttempt | null>(null)
  const [invoice, setInvoice] = useState<BillingInvoice | null>(null)
  const [draft, setDraft] = useState<BillingInvoice | null>(null)
  const [replacement, setReplacement] = useState(false)
  const [openError, setOpenError] = useState("")
  const [openingInvoice, setOpeningInvoice] = useState(false)
  const canReadInvoice = canUseAdminPage(account, "billing-invoices", "read")
  async function openInvoice(attempt: SandboxAttempt) {
    setSelected(null)
    setOpenError("")
    setOpeningInvoice(true)
    try {
      const result = await apiRequest<{ rows: BillingInvoice[] }>(
        `/api/billing/invoices?id=${encodeURIComponent(attempt.invoiceId)}`,
      )
      if (!result.rows[0]) throw new Error("Invoice not found.")
      setInvoice(result.rows[0])
    } catch {
      setOpenError("Could not open the invoice. Try again.")
    } finally {
      setOpeningInvoice(false)
    }
  }
  const { data, loading, error, retry } = useAsyncResource(
    (signal) =>
      apiRequest<SandboxPage>(
        "/api/billing/payments/reconciliation?" +
          new URLSearchParams({ page: String(page), filter }),
        { signal },
      ),
    [page, filter],
  )
  if (!data && error) return <Alert>{error}</Alert>
  if (!data) return <p role="status">Loading checkout attempts…</p>
  if (!data.enabled) return null
  return (
    <section aria-label="Payment reconciliation" className="grid gap-3">
      <h2 className="font-semibold">Payment reconciliation</h2>
      {openError && <Alert>{openError}</Alert>}
      {openingInvoice && <p role="status">Loading invoice details…</p>}
      <div className="flex flex-wrap items-center gap-2.5">
        <FilterSelect
          fitOptions
          label="Reconciliation status"
          value={filter}
          onChange={(value) => {
            setFilter(value)
            setPage(1)
          }}
          options={[
            { value: "", label: "All checkout attempts" },
            { value: "exceptions", label: "Exceptions" },
          ]}
        />
        {filter && (
          <ClearFiltersButton
            onClear={() => {
              setFilter("")
              setPage(1)
            }}
          />
        )}
      </div>
      {error && (
        <div>
          <Alert>{error}</Alert>
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {!error &&
        (loading || data.rows.length ? (
          <Table
            density="directory"
            aria-label="Checkout attempts"
            aria-busy={loading}
          >
            <TableHeader tinted>
              <TableRow>
                {["Invoice", "Reference", "Amount", "Outcome", "Details"].map(
                  (label) => (
                    <TableHead
                      key={label}
                      className={
                        label === "Amount"
                          ? "text-right"
                          : label === "Details"
                            ? "text-center"
                            : undefined
                      }
                    >
                      {label}
                    </TableHead>
                  ),
                )}
              </TableRow>
            </TableHeader>
            {loading ? (
              <TableSkeletonBody label="sandbox attempts" columns={5} />
            ) : (
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.invoice.invoiceNumber}</TableCell>
                    <TableCell>{row.reference}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.currency} {row.amount}
                    </TableCell>
                    <TableCell>
                      <Pill
                        tone={
                          row.status === "EXCEPTION" || row.status === "FAILED"
                            ? "warning"
                            : "neutral"
                        }
                      >
                        {humanizeEnum(row.status)}
                      </Pill>
                      {row.isTest && <Pill tone="warning">Test</Pill>}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        variant="rowAction"
                        size={null}
                        aria-label={`View details for ${row.invoice.invoiceNumber}`}
                        onClick={() => setSelected(row)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <HoverTooltip>View details</HoverTooltip>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            )}
          </Table>
        ) : (
          <DataTableEmptyState
            title="No checkout attempts"
            description="Matching checkout attempts will appear here."
          />
        ))}
      {!!data.total && (
        <TablePaginationFooter
          {...pageRange(page, data.pageSize, data.total)}
          total={data.total}
          page={page}
          totalPages={Math.ceil(data.total / data.pageSize)}
          label="Checkout attempt pages"
          onPageChange={setPage}
          disabled={loading}
        />
      )}
      {selected && (
        <SandboxDetails
          attempt={selected}
          onClose={() => setSelected(null)}
          onViewInvoice={
            canReadInvoice ? () => void openInvoice(selected) : undefined
          }
        />
      )}
      {invoice && (
        <InvoicePanel
          invoice={invoice}
          canManage={
            canManageBilling(account) &&
            canUseAdminPage(account, "billing-invoices", "edit")
          }
          canCreate={
            canManageBilling(account) &&
            canUseAdminPage(account, "billing-invoices", "create")
          }
          onClose={() => setInvoice(null)}
          onChanged={retry}
          onEdit={(item) => {
            setInvoice(null)
            setReplacement(false)
            setDraft(item)
          }}
          onReplace={(item) => {
            setInvoice(null)
            setReplacement(true)
            setDraft(item)
          }}
        />
      )}
      {draft && (
        <InvoiceDraftPanel
          accountId={account.id}
          invoice={draft}
          replacement={replacement}
          onClose={() => setDraft(null)}
          onSaved={retry}
        />
      )}
    </section>
  )
}

function SandboxDetails({
  attempt,
  onClose,
  onViewInvoice,
}: {
  attempt: SandboxAttempt
  onClose: () => void
  onViewInvoice?: () => void
}) {
  const panel = useSidePanel(onClose)
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={attempt.invoice.invoiceNumber}
        eyebrow="Invoice checkout"
        description={
          attempt.hosted ? "Xendit checkout" : "Local simulator outcome"
        }
        meta={
          <Pill tone={attempt.isTest ? "warning" : "neutral"}>
            {attempt.isTest ? "Test payment" : "Live payment"}
          </Pill>
        }
        wrapTitle
      />
      <SidePanelBody density="compact">
        <DetailList layout="summary">
          <DetailItem label="Amount" emphasis>
            {attempt.currency} {attempt.amount}
          </DetailItem>
          <DetailItem label="Outcome">
            {humanizeEnum(attempt.status)}
          </DetailItem>
        </DetailList>
        <SidePanelSection title="Reconciliation details">
          <DetailList layout="stacked">
            <DetailItem label="Reference">{attempt.reference}</DetailItem>
          </DetailList>
        </SidePanelSection>
        {attempt.exception && <Alert>{attempt.exception}</Alert>}
        {attempt.status === "EXCEPTION" && !attempt.isTest && (
          <p className="text-xs text-muted-foreground">
            Open this invoice in Invoices to review the held payment.
          </p>
        )}
      </SidePanelBody>
      <SidePanelFooter>
        {attempt.status === "EXCEPTION" && !attempt.isTest && onViewInvoice && (
          <SidePanelButton onClick={onViewInvoice}>
            View invoice
          </SidePanelButton>
        )}
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}
