"use client"
import { useState } from "react"
import { Banknote, CheckCircle2, Clock3, Eye } from "lucide-react"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { FilterSelect } from "@/components/ui/filter-select"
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
  const grid =
    "grid grid-cols-[1.2fr_1fr_1.2fr_1fr_1fr_1fr_1fr_auto] items-center gap-x-5 gap-y-3 max-[850px]:grid-cols-2"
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
      <section className="min-w-0 rounded-xl border border-border bg-background p-4">
        <h2 className="m-0 text-base font-semibold">Payment records</h2>
        <p className="mt-1 mb-4 text-xs text-muted-foreground">
          Review and track recorded collections.
        </p>
        <div className="mb-4 flex flex-wrap gap-3">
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
                className={column === "Amount" ? "text-right" : undefined}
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
                  variant="compact"
                  className={grid}
                >
                  <ResponsiveDataTableCell className="font-medium">
                    {row.clientName}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell className="text-right tabular-nums">
                    {formatPayrollMoney(row.amount)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell>
                    {row.source === "COMMENCEMENT"
                      ? "Commencement"
                      : "Invoice payment"}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell>
                    {row.invoiceNumber ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell>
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
                  <ResponsiveDataTableCell>
                    {paymentDay(row)}
                  </ResponsiveDataTableCell>
                  <ResponsiveDataTableCell>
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
                  <ResponsiveDataTableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="boardAction"
                      aria-label={`View payment for ${row.clientName}`}
                      onClick={() => setSelected(row)}
                    >
                      <Eye size={16} aria-hidden="true" />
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
      {selected && (
        <PaymentDetails payment={selected} onClose={() => setSelected(null)} />
      )}
    </section>
  )
}
