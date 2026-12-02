"use client"
import { useState } from "react"
import { managementTableRowClass } from "../model/management-table-styles"
import { Banknote, CheckCircle2, Clock3, Eye } from "lucide-react"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { Button } from "@/components/ui/button"
import { KpiCards } from "@/components/ui/kpi-cards"
import { Alert } from "@/components/ui/alert"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { humanizeEnum } from "@/lib/format"
import { Pill } from "@/components/ui/pill"
import { EmptyState } from "@/components/ui/empty-state"
import {
  DataTableErrorRow,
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
import { day } from "../model/format"

type Collection = {
  id: string
  source: "COMMENCEMENT" | "INVOICE"
  clientName: string
  amount: string
  invoiceNumber: string | null
  allocation: string
  paidAt: string | null
  reference: string | null
  status: string
  sandbox: boolean
}
type CollectionPage = { rows: Collection[]; total: number; pageSize: number }
type PaymentSummary = {
  collected: string
  allocated: string
  unallocated: string
}
const paymentDay = ({ paidAt, source }: Collection) =>
  paidAt ? day(paidAt, source === "COMMENCEMENT" ? "Asia/Manila" : "UTC") : "—"
function PaymentDetails({
  payment,
  onClose,
}: {
  payment: Collection
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const fields = [
    ["Client", payment.clientName],
    ["Amount", formatPayrollMoney(payment.amount)],
    [
      "Source",
      payment.source === "COMMENCEMENT"
        ? "Commencement payment"
        : "Invoice payment",
    ],
    ["Invoice", payment.invoiceNumber ?? "Unallocated"],
    ["Date", paymentDay(payment)],
    ["Reference", payment.reference ?? "None"],
    ["Status", payment.sandbox ? "Test payment" : humanizeEnum(payment.status)],
  ]
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Payment details"
        description="Collection and allocation information"
      />
      <SidePanelBody>
        <dl className="grid gap-3">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="m-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </SidePanelBody>
    </SidePanel>
  )
}
export function PaymentsPage() {
  const [search, setSearch] = useState("")
  const [source, setSource] = useState("")
  const [allocation, setAllocation] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Collection | null>(null)
  const { query } = useTableSearchQuery(search)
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
      iconClassName: "text-[#274b9d]",
    },
    {
      label: "Allocated Payments",
      key: "allocated" as const,
      description: "Applied to invoices",
      icon: CheckCircle2,
      iconClassName: "text-[#19703a]",
    },
    {
      label: "Unallocated Payments",
      key: "unallocated" as const,
      description: "Awaiting allocation",
      icon: Clock3,
      iconClassName: "text-[#805316]",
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
  const grid = `${managementTableRowClass} grid-cols-[minmax(0,1.3fr)_minmax(120px,140px)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(40px,0.6fr)]`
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
            label="Payment status"
            value={status}
            options={[
              { value: "", label: "All statuses" },
              { value: "PENDING", label: "Pending" },
              { value: "SUBMITTED", label: "Submitted" },
              { value: "VERIFIED", label: "Verified" },
              { value: "RECORDED", label: "Recorded" },
              { value: "TEST", label: "Test payment" },
            ]}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
        </div>
        <ResponsiveDataTable label="Payments" aria-busy={result.loading}>
          <ResponsiveDataTableHeader
            rowClassName={`${grid} max-[850px]:hidden`}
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
            {result.loading ? (
              <ResponsiveDataTableRow>
                <ResponsiveDataTableCell>
                  <p role="status">Loading payments…</p>
                </ResponsiveDataTableCell>
              </ResponsiveDataTableRow>
            ) : result.error ? (
              <DataTableErrorRow
                message={result.error}
                onRetry={result.retry}
                colSpan={8}
              />
            ) : !data?.rows.length ? (
              <EmptyState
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
                  <ResponsiveDataTableCell className="min-w-0 break-words font-medium">
                    {row.clientName}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="pr-2 text-right tabular-nums">
                    {formatPayrollMoney(row.amount)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 break-words">
                    {row.source === "COMMENCEMENT"
                      ? "Commencement"
                      : "Invoice payment"}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="min-w-0 break-words">
                    {row.invoiceNumber ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="text-center max-[850px]:text-left">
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
                  <ResponsiveDataTableCell className="text-center max-[850px]:text-left">
                    {paymentDay(row)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="text-center max-[850px]:text-left">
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
                  <ResponsiveDataTableCell className="text-center max-[850px]:text-left">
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
            disabled={result.loading}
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
  reference: string
  amount: string
  currency: string
  status: string
  exception: string | null
  invoice: { invoiceNumber: string }
}
type SandboxPage = {
  enabled: boolean
  rows: SandboxAttempt[]
  total: number
  pageSize: number
}

function SandboxReconciliation() {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState("")
  const [selected, setSelected] = useState<SandboxAttempt | null>(null)
  const { data, loading, error, retry } = useAsyncResource(
    (signal) =>
      apiRequest<SandboxPage>(
        "/api/billing/payments/reconciliation?" +
          new URLSearchParams({ page: String(page), filter }),
        { signal },
      ),
    [page, filter],
  )
  if (!data?.enabled) return null
  return (
    <section aria-label="Sandbox reconciliation" className="grid gap-3">
      <h2 className="font-semibold">Sandbox reconciliation</h2>
      <FilterSelect
        label="Reconciliation status"
        value={filter}
        onChange={(value) => {
          setFilter(value)
          setPage(1)
        }}
        options={[
          { value: "", label: "All sandbox attempts" },
          { value: "exceptions", label: "Exceptions" },
        ]}
      />
      {error && (
        <div>
          <Alert>{error}</Alert>
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {loading ? (
        <p role="status">Loading sandbox attempts…</p>
      ) : (
        !error &&
        (data.rows.length ? (
          <Table density="compact" aria-label="Sandbox attempts">
            <TableHeader>
              <TableRow>
                {["Invoice", "Reference", "Amount", "Outcome", "Details"].map(
                  (label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ),
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.invoice.invoiceNumber}</TableCell>
                  <TableCell>{row.reference}</TableCell>
                  <TableCell>
                    {row.currency} {row.amount}
                  </TableCell>
                  <TableCell>{humanizeEnum(row.status)}</TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelected(row)}
                    >
                      View details
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            title="No sandbox attempts"
            description="Matching checkout attempts will appear here."
          />
        ))
      )}
      {!!data.total && (
        <TablePaginationFooter
          {...pageRange(page, data.pageSize, data.total)}
          total={data.total}
          page={page}
          totalPages={Math.ceil(data.total / data.pageSize)}
          label="Sandbox attempt pages"
          onPageChange={setPage}
          disabled={loading}
        />
      )}
      {selected && (
        <SandboxDetails attempt={selected} onClose={() => setSelected(null)} />
      )}
    </section>
  )
}

function SandboxDetails({
  attempt,
  onClose,
}: {
  attempt: SandboxAttempt
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={attempt.invoice.invoiceNumber}
        description="Local simulator outcome"
      />
      <SidePanelBody>
        <p>Reference {attempt.reference}</p>
        <p>
          Amount {attempt.currency} {attempt.amount}
        </p>
        <p>Outcome {humanizeEnum(attempt.status)}</p>
        {attempt.exception && <Alert>{attempt.exception}</Alert>}
      </SidePanelBody>
    </SidePanel>
  )
}
