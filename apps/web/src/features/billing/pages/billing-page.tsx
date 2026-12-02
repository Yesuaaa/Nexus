"use client"

import { useState } from "react"
import {
  managementRecordsClass,
  managementToolbarClass,
  managementTableRowClass,
} from "../model/management-table-styles"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import { Banknote, Clock3, TriangleAlert, Eye } from "lucide-react"
import { KpiCards } from "@/components/ui/kpi-cards"
import { Alert } from "@/components/ui/alert"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { day } from "../model/format"
import { contentClass } from "@/components/layout/styles"
import { EmptyState } from "@/components/ui/empty-state"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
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
import { Pill } from "@/components/ui/pill"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { RecurringBillingPage } from "./recurring-billing"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { InvoicePanel, type BillingInvoice } from "../components/invoice-panel"
import { InvoiceDraftPanel } from "../components/invoice-draft-panel"
import { PaymentsPage } from "./payments-page"
import { BillingOverview } from "./billing-overview"
import { ExpensesPage } from "./expenses-page"
import { BillingReport } from "./billing-report"
import { BillingSettings } from "./billing-settings"

type InvoiceList = {
  rows: BillingInvoice[]
  total: number
  page: number
  pageSize: number
}

function Invoices() {
  const account = usePortalAccount()
  const [selected, setSelected] = useState<BillingInvoice | null>(null)
  const [draft, setDraft] = useState<BillingInvoice | "new" | null>(null)
  const [replacement, setReplacement] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const [due, setDue] = useState("")
  const { query } = useTableSearchQuery(search)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<InvoiceList>(
        `/api/billing/invoices?${new URLSearchParams({ page: String(page), search: query, status, clientId, due })}`,
        { signal },
      ),
    [page, query, status, clientId, due],
    { fallbackError: "Couldn't load invoices." },
  )
  const data = result.data
  const summary = useAsyncResource(
    (signal) =>
      apiRequest<{
        totals: { invoiced: string; outstanding: string; overdue: string }
      }>("/api/billing/overview", { signal }),
    [],
    { fallbackError: "Couldn't load invoice totals." },
  )
  const clients = useAsyncResource(
    (signal) =>
      apiRequest<{ id: string; label: string }[]>(
        "/api/billing/invoice-clients",
        { signal },
      ),
    [],
    { fallbackError: "Couldn't load clients." },
  )
  const metrics = [
    {
      label: "Total Invoiced",
      key: "invoiced" as const,
      description: "Issued invoice value",
      icon: Banknote,
      iconClassName: "text-[#274b9d]",
    },
    {
      label: "Outstanding Balance",
      key: "outstanding" as const,
      description: "Awaiting collection",
      icon: Clock3,
      iconClassName: "text-[#805316]",
    },
    {
      label: "Overdue Balance",
      key: "overdue" as const,
      description: "Past due payments",
      icon: TriangleAlert,
      iconClassName: "text-[#b4234d]",
    },
  ].map(({ key, ...metric }) => {
    const amount = formatPayrollMoney(summary.data?.totals[key])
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
  const columns = [
    "Invoice #",
    "Client",
    "Service",
    "Due Date",
    "Total",
    "Outstanding",
    "Status",
    "Actions",
  ]
  const grid = `${managementTableRowClass} grid-cols-[1.1fr_1.2fr_1.2fr_1fr_1fr_1fr_1fr_auto]`
  return (
    <>
      <PageHeader
        title="Invoices"
        description="Review invoices and their outstanding balances."
        actions={
          account.role === "ADMIN" ? (
            <PageHeaderButton
              onClick={() => {
                setReplacement(false)
                setDraft("new")
              }}
            >
              <PageHeaderPlusIcon /> Create invoice
            </PageHeaderButton>
          ) : undefined
        }
      />
      <section className="mt-5 grid gap-5">
        <KpiCards
          valueWeight="medium"
          label="Invoice totals"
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
        <section className={managementRecordsClass}>
          <h2 className="m-0 text-base font-semibold">Invoice records</h2>
          <p className="mt-1 mb-4 text-xs text-muted-foreground">
            Manage invoices and track payment balances.
          </p>
          <div className={managementToolbarClass}>
            <SearchField
              label="Search invoices"
              placeholder="Search invoices"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
            <FilterSelect
              label="Invoice status"
              value={status}
              options={[
                { value: "", label: "All statuses" },
                { value: "DRAFT", label: "Draft" },
                { value: "ISSUED", label: "Issued (all payment states)" },
                { value: "CANCELLED", label: "Cancelled" },
                { value: "PAID", label: "Paid" },
                { value: "PARTIALLY_PAID", label: "Partially paid" },
                { value: "OVERDUE", label: "Overdue" },
              ]}
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
            {clients.data && (
              <FilterSelect
                label="Client"
                value={clientId}
                options={[
                  { value: "", label: "All clients" },
                  ...clients.data.map((client) => ({
                    value: client.id,
                    label: client.label,
                  })),
                ]}
                onChange={(value) => {
                  setClientId(value)
                  setPage(1)
                }}
              />
            )}
            {clients.error && <Alert>{clients.error}</Alert>}
            <FilterSelect
              label="Due date"
              value={due}
              options={[
                { value: "", label: "All due dates" },
                { value: "PAST", label: "Past due date" },
                { value: "NEXT_30", label: "Next 30 days" },
              ]}
              onChange={(value) => {
                setDue(value)
                setPage(1)
              }}
            />
          </div>
          <ResponsiveDataTable label="Invoices" aria-busy={result.loading}>
            <ResponsiveDataTableHeader
              rowClassName={`${grid} max-[850px]:hidden`}
            >
              {columns.map((column) => (
                <ResponsiveDataTableColumnHeader
                  key={column}
                  className={
                    column === "Total" || column === "Outstanding"
                      ? "text-right"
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
                    <p role="status">Loading invoices…</p>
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
                  title="No invoices found"
                  description={
                    query || status || clientId || due
                      ? "Try a different search."
                      : "Invoices will appear here when they are created."
                  }
                />
              ) : (
                data.rows.map((invoice) => (
                  <ResponsiveDataTableRow
                    key={invoice.id}
                    variant="compact"
                    className={grid}
                  >
                    <ResponsiveDataTableCell className="font-medium">
                      {invoice.invoiceNumber}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      {invoice.client.fullName || invoice.client.email}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      {invoice.request.service?.name ?? invoice.request.title}
                      {invoice.request.service?.name && (
                        <span className="block text-muted-foreground">
                          {invoice.description}
                        </span>
                      )}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      {day(invoice.dueDate)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right tabular-nums">
                      {formatPayrollMoney(invoice.total)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right tabular-nums">
                      {formatPayrollMoney(invoice.outstanding)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <Pill
                        tone={
                          invoice.displayStatus === "PAID"
                            ? "success"
                            : invoice.displayStatus === "OVERDUE"
                              ? "danger"
                              : invoice.displayStatus === "PARTIALLY_PAID"
                                ? "warning"
                                : invoice.displayStatus === "ISSUED"
                                  ? "info"
                                  : "neutral"
                        }
                      >
                        {(
                          {
                            PAID: "Paid",
                            OVERDUE: "Overdue",
                            PARTIALLY_PAID: "Partially paid",
                            ISSUED: "Issued",
                            DRAFT: "Draft",
                            CANCELLED: "Cancelled",
                          } as Record<string, string>
                        )[invoice.displayStatus] ?? invoice.displayStatus}
                      </Pill>
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="boardAction"
                        aria-label={`View invoice ${invoice.invoiceNumber}`}
                        onClick={() => setSelected(invoice)}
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
              label="Invoice pages"
              onPageChange={setPage}
              disabled={result.loading}
            />
          )}
        </section>
        {selected && (
          <InvoicePanel
            invoice={selected}
            canManage={account.role === "ADMIN"}
            onClose={() => setSelected(null)}
            onChanged={() => {
              result.retry()
              summary.retry()
            }}
            onEdit={(invoice) => {
              setReplacement(false)
              setDraft(invoice)
            }}
            onReplace={(invoice) => {
              setReplacement(true)
              setDraft(invoice)
            }}
          />
        )}
        {draft && (
          <InvoiceDraftPanel
            invoice={draft === "new" ? undefined : draft}
            replacement={replacement}
            onClose={() => setDraft(null)}
            onSaved={() => {
              result.retry()
              summary.retry()
              clients.retry()
            }}
          />
        )}
      </section>
    </>
  )
}
export function BillingPage({
  title,
  description,
  invoices,
}: {
  title: string
  description: string
  invoices: boolean
}) {
  return (
    <main className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}>
      {title !== "Expenses" && !invoices && (
        <PageHeader title={title} description={description} />
      )}
      {invoices ? (
        <Invoices />
      ) : title === "Overview" ? (
        <BillingOverview />
      ) : title === "Recurring Billing" ? (
        <RecurringBillingPage />
      ) : title === "Payments" ? (
        <PaymentsPage />
      ) : title === "Expenses" ? (
        <ExpensesPage description={description} />
      ) : ["Revenue", "Collections", "Receivables", "Expense Summary"].includes(
          title,
        ) ? (
        <BillingReport title={title} />
      ) : [
          "Billing Configuration",
          "Payment Methods",
          "Invoice Numbering",
        ].includes(title) ? (
        <BillingSettings title={title} />
      ) : (
        <div className="mt-5">
          <EmptyState
            title={title}
            description={`The ${title.toLowerCase()} workspace is being prepared.`}
          />
        </div>
      )}
    </main>
  )
}
