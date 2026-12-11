"use client"

import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { useState } from "react"
import Link from "next/link"
import { redirect, useSearchParams } from "next/navigation"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { managementTableRowClass } from "../model/management-table-styles"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import {
  ArrowUpRight,
  Banknote,
  Clock3,
  TriangleAlert,
  Eye,
} from "lucide-react"
import { KpiCards } from "@/components/ui/kpi-cards"
import { Alert } from "@/components/ui/alert"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { day, invoiceStatus, money } from "../model/format"
import { contentClass } from "@/components/layout/styles"
import { EmptyState } from "@/components/ui/empty-state"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import {
  DataTableEmptyRow,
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
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { InvoicePanel, type BillingInvoice } from "../components/invoice-panel"
import { InvoiceDraftPanel } from "../components/invoice-draft-panel"
import { PaymentsPage } from "./payments-page"
import { BillingOverview } from "./billing-overview"
import { VendorBillsPage } from "./vendor-bills-page"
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
  const canViewTotals = canUseAdminPage(account, "billing-overview", "read")
  const canCreate =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-invoices", "create")
  const [selected, setSelected] = useState<BillingInvoice | null>(null)
  const [draft, setDraft] = useState<BillingInvoice | "new" | null>(null)
  const [replacement, setReplacement] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState("")
  const [clientId, setClientId] = useState("")
  const [due, setDue] = useState("")
  const { query, pending: searchPending } = useTableSearchQuery(search)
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
    { fallbackError: "Couldn't load invoice totals.", enabled: canViewTotals },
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
      iconClassName: "text-[color:var(--portal-selected-text,#274b9d)]",
    },
    {
      label: "Outstanding Balance",
      key: "outstanding" as const,
      description: "Awaiting collection",
      icon: Clock3,
      iconClassName: "text-[color:var(--portal-warning,#805316)]",
    },
    {
      label: "Overdue Balance",
      key: "overdue" as const,
      description: "Past due payments",
      icon: TriangleAlert,
      iconClassName: "text-[color:var(--portal-danger,#b4234d)]",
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
    "Payable balance",
    "Status",
    "Actions",
  ]
  const grid = `${managementTableRowClass} grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3.5rem]`
  return (
    <>
      <PageHeader
        title="Invoices"
        description="Review invoices and their outstanding balances."
        actions={
          canCreate ? (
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
        {canViewTotals && (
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
        )}
        {summary.error && (
          <div>
            <Alert>{summary.error}</Alert>
            <Button variant="outline" size="sm" onClick={summary.retry}>
              Try again
            </Button>
          </div>
        )}
        <section aria-label="Invoice records" className="min-w-0">
          <div className={`${filterBarClass} pb-4`}>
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
              fitOptions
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
                fitOptions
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
              fitOptions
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
            {(search.trim() || status || clientId || due) && (
              <ClearFiltersButton
                onClear={() => {
                  setSearch("")
                  setStatus("")
                  setClientId("")
                  setDue("")
                  setPage(1)
                }}
              />
            )}
          </div>
          <ResponsiveDataTable
            label="Invoices"
            aria-busy={searchPending || result.loading}
            className="text-xs"
          >
            <ResponsiveDataTableHeader
              rowClassName={`${grid} max-[850px]:hidden`}
            >
              {columns.map((column) => (
                <ResponsiveDataTableColumnHeader
                  key={column}
                  className={
                    column === "Total" || column === "Payable balance"
                      ? "text-right"
                      : ["Service", "Due Date", "Status", "Actions"].includes(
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
                  label="invoices"
                  rowClassName={grid + " min-h-14 px-4 py-3"}
                  cellClassNames={columns.map(() => "")}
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
                    variant="directory"
                    className={grid}
                  >
                    <ResponsiveDataTableCell className="min-w-0 break-words font-medium">
                      {invoice.invoiceNumber}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 break-words">
                      {invoice.client.fullName || invoice.client.email}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 break-words text-center max-[850px]:text-left">
                      {invoice.request.service?.name ?? invoice.request.title}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-center max-[850px]:text-left">
                      {day(invoice.dueDate)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right tabular-nums">
                      {money(invoice.total, invoice.currency)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right tabular-nums">
                      {money(
                        invoice.payableBalance ?? invoice.outstanding,
                        invoice.currency,
                      )}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="flex items-center justify-center max-[850px]:justify-start">
                      <Pill
                        tone={
                          invoiceStatus(
                            invoice.displayStatus,
                            invoice.currencyOnHold,
                            invoice.bookingClosed,
                          ).tone
                        }
                      >
                        {
                          invoiceStatus(
                            invoice.displayStatus,
                            invoice.currencyOnHold,
                            invoice.bookingClosed,
                          ).label
                        }
                      </Pill>
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="flex items-center justify-center max-[850px]:justify-start">
                      <Button
                        type="button"
                        variant="rowAction"
                        size={null}
                        aria-label={`View invoice ${invoice.invoiceNumber}`}
                        onClick={(event) => {
                          event.currentTarget.focus()
                          setSelected(invoice)
                        }}
                      >
                        <Eye size={14} aria-hidden="true" />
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
              disabled={searchPending || result.loading}
            />
          )}
        </section>
        {selected && (
          <InvoicePanel
            invoice={selected}
            canManage={
              canManageBilling(account) &&
              canUseAdminPage(account, "billing-invoices", "edit")
            }
            canCreate={canCreate}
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
            accountId={account.id}
            key={`${account.id}:${draft === "new" ? draft : draft.id}`}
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
function ExpensesDestination() {
  const account = usePortalAccount()
  const query = useSearchParams()
  const canReadRecords = canUseAdminPage(account, "billing-expenses", "read")
  const canReadReports = canUseAdminPage(account, "billing-reports", "read")
  const summary =
    canReadReports && (!canReadRecords || query.get("view") === "summary")
  const params = new URLSearchParams(query)
  params.delete("view")
  return redirect(
    `/billing-finance/reports/expenses/${summary ? "overview" : "records"}${params.size ? "?" + params : ""}`,
  )
}

export function BillingPage({
  title,
  description,
  invoices,
  report,
}: {
  title: string
  description: string
  invoices: boolean
  report?: { title: string; view: "overview" | "records" }
}) {
  const account = usePortalAccount()
  return (
    <main className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}>
      {title !== "Overview" &&
        title !== "Expenses" &&
        title !== "Expense Records" &&
        title !== "Recurring Billing" &&
        title !== "Vendor Bills" &&
        !invoices && (
          <PageHeader
            title={title}
            description={description}
            actions={
              title === "Payroll Report" &&
              canAccessRoute(account, "/module/payroll/reconciliation") ? (
                <Button asChild variant="brandOutline" size="header">
                  <Link href="/module/payroll/reconciliation">
                    View Payroll Reconciliation{" "}
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )}
      {invoices ? (
        <Invoices />
      ) : title === "Overview" ? (
        <BillingOverview description={description} />
      ) : title === "Recurring Billing" ? (
        <RecurringBillingPage description={description} />
      ) : title === "Vendor Bills" ? (
        <VendorBillsPage description={description} />
      ) : title === "Payments" ? (
        <PaymentsPage />
      ) : title === "Expenses" ? (
        <ExpensesDestination />
      ) : title === "Expense Records" ? (
        <ExpensesPage description={description} />
      ) : report ? (
        <BillingReport
          key={title}
          title={report.title}
          reportView={report.view}
        />
      ) : [
          "Expense Overview",
          "Cash Planning",
          "Project Financial Performance",
        ].includes(title) ? (
        <BillingReport title={title} />
      ) : title === "Billing Settings" ? (
        <BillingSettings />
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
