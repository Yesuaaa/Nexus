"use client"
import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowUpRight, Banknote, Plus, Receipt, Tags } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import {
  apiRequest,
  apiStreamRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { readFileBase64 } from "@/lib/file-base64"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canManageBilling } from "@/features/auth/model/permissions"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import {
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  SidePanelFooter,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert } from "@/components/ui/alert"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { MoneyInput } from "@/components/ui/money-input"
import { DateInput } from "@/components/ui/date-input"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { EmptyState } from "@/components/ui/empty-state"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { FilterSelect } from "@/components/ui/filter-select"
import { KpiCards } from "@/components/ui/kpi-cards"
import { Pill } from "@/components/ui/pill"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { day, money } from "../model/format"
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

type Expense = {
  id: string
  description: string
  category: string
  amount: string
  expenseDate: string
  vendor: string | null
  reference: string | null
  note: string | null
  version: number
  project?: ExpenseProject | null
  receipt?: { name: string } | null
  createdBy: { fullName: string | null; email: string }
}
type ExpenseProject = { id: string; name: string }

function ExpenseProjectPicker({
  project,
  onChange,
  filter = false,
}: {
  project: ExpenseProject | null
  onChange: (project: ExpenseProject | null) => void
  filter?: boolean
}) {
  const [search, setSearch] = useState("")
  const { query } = useTableSearchQuery(search)
  const projects = useAsyncResource(
    (signal) =>
      apiRequest<ExpenseProject[]>(
        `/api/billing/expense-projects?${new URLSearchParams({ search: query })}`,
        { signal },
      ),
    [query],
    { enabled: Boolean(query), fallbackError: "Could not search projects." },
  )
  const options = projects.data ?? []
  const available =
    project && !options.some((option) => option.id === project.id)
      ? [project, ...options]
      : options
  return (
    <div className="flex flex-wrap gap-2">
      <SearchField
        label={
          filter
            ? "Search projects to filter expenses"
            : "Search projects for expense"
        }
        placeholder="Search projects…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <FilterSelect
        label={filter ? "Filter expenses by project" : "Expense project"}
        value={project?.id ?? ""}
        options={[
          { value: "", label: filter ? "All projects" : "No project" },
          ...available.map((option) => ({
            value: option.id,
            label: option.name,
          })),
        ]}
        onChange={(id) =>
          onChange(available.find((option) => option.id === id) ?? null)
        }
      />
      {projects.loading && <p role="status">Searching projects…</p>}
      {projects.error && <Alert>{projects.error}</Alert>}
      {query && projects.data?.length === 0 && <p>No matching projects.</p>}
    </div>
  )
}
type ExpensePage = {
  rows: Expense[]
  total: number
  pageSize: number
  summary: { amount: string; topCategory: string | null }
  categories: string[]
}

const metricIcon = "text-[#294a9b]"
function ExpenseReceiptPanel({
  expense,
  onClose,
}: {
  expense: Expense
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const path = `/api/billing/expenses/${encodeURIComponent(expense.id)}/receipt`
  const result = useAsyncResource(
    async (signal) => {
      const response = await apiStreamRequest(path, { signal })
      const file = await response.blob()
      if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type))
        throw new Error("Unsupported receipt format.")
      signal.throwIfAborted()
      return URL.createObjectURL(file)
    },
    [path],
    { fallbackError: "Could not open the receipt." },
  )
  const url = result.data
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  const [error, setError] = useState("")
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Expense receipt"
        description={expense.receipt?.name ?? ""}
      />
      <SidePanelBody>
        {result.loading && <p role="status">Loading receipt…</p>}
        {result.error && <Alert>{result.error}</Alert>}
        {error && <Alert>{error}</Alert>}
        {url && !result.error && (
          <iframe
            title="Receipt preview"
            src={url}
            className="min-h-96 w-full rounded-lg border border-border"
          />
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setError("")
            void downloadAuthenticatedFile(
              path,
              expense.receipt?.name ?? "receipt",
            ).catch((reason) =>
              setError(errorMessage(reason, "Could not download receipt.")),
            )
          }}
        >
          Download receipt
        </Button>
      </SidePanelBody>
    </SidePanel>
  )
}
function ExpenseForm({
  expense,
  onClose,
  onSaved,
}: {
  expense?: Expense
  onClose: () => void
  onSaved: () => void
}) {
  const panel = useSidePanel(onClose)
  const [description, setDescription] = useState(expense?.description ?? "")
  const [category, setCategory] = useState(expense?.category ?? "")
  const [value, setValue] = useState(expense?.amount ?? "")
  const [date, setDate] = useState(expense?.expenseDate.slice(0, 10) ?? "")
  const [vendor, setVendor] = useState(expense?.vendor ?? "")
  const [reference, setReference] = useState(expense?.reference ?? "")
  const [note, setNote] = useState(expense?.note ?? "")
  const [project, setProject] = useState(expense?.project ?? null)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [removeReceipt, setRemoveReceipt] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError("")
    try {
      if (receipt && (!receipt.size || receipt.size > 5 * 1024 * 1024))
        throw new Error("Choose a nonempty receipt up to 5 MB.")
      const attachment = receipt
        ? {
            uploadId: crypto.randomUUID(),
            name: receipt.name,
            mimeType:
              receipt.type ||
              (/\.pdf$/i.test(receipt.name)
                ? "application/pdf"
                : /\.png$/i.test(receipt.name)
                  ? "image/png"
                  : "image/jpeg"),
            content: await readFileBase64(receipt),
          }
        : removeReceipt
          ? null
          : undefined
      await apiRequest(
        expense
          ? `/api/billing/expenses/${encodeURIComponent(expense.id)}`
          : "/api/billing/expenses",
        {
          method: expense ? "PATCH" : "POST",
          body: JSON.stringify({
            description,
            category,
            amount: value,
            expenseDate: date,
            vendor,
            reference,
            note,
            projectId: project?.id ?? null,
            receipt: attachment,
            ...(expense ? { version: expense.version } : {}),
          }),
        },
      )
      onSaved()
      panel.close()
    } catch (reason) {
      setError(errorMessage(reason, "Could not save expense."))
    } finally {
      setPending(false)
    }
  }
  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
    >
      <SidePanelHeader
        title={expense ? "Edit expense" : "Record expense"}
        description="Record an operational expense."
      />
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
        <SidePanelBody>
          <label htmlFor="expense-description">Description</label>
          <FormInput
            id="expense-description"
            required
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <ExpenseProjectPicker project={project} onChange={setProject} />
          <label htmlFor="expense-receipt">
            Receipt (optional, up to 5 MB)
          </label>
          <FormInput
            id="expense-receipt"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
          />
          {expense?.receipt && (
            <label className="flex items-center gap-2">
              <Checkbox
                checked={removeReceipt}
                disabled={Boolean(receipt)}
                onChange={(event) => setRemoveReceipt(event.target.checked)}
              />
              Remove {expense.receipt.name}
            </label>
          )}
          <label htmlFor="expense-category">Category</label>
          <FormInput
            id="expense-category"
            required
            maxLength={100}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          />
          <label htmlFor="expense-amount">Amount (PHP)</label>
          <MoneyInput
            id="expense-amount"
            value={value}
            onValueChange={setValue}
            requirePositive
          />
          <label htmlFor="expense-date">Expense date</label>
          <DateInput
            id="expense-date"
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <label htmlFor="expense-vendor">Vendor (optional)</label>
          <FormInput
            id="expense-vendor"
            maxLength={300}
            value={vendor}
            onChange={(event) => setVendor(event.target.value)}
          />
          <label htmlFor="expense-reference">Reference (optional)</label>
          <FormInput
            id="expense-reference"
            maxLength={300}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
          />
          <label htmlFor="expense-note">Note (optional)</label>
          <FormTextarea
            id="expense-note"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {error && <Alert>{error}</Alert>}
        </SidePanelBody>
        <SidePanelFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => panel.close()}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" variant="brand" disabled={pending}>
            {pending ? "Saving…" : "Save expense"}
          </Button>
        </SidePanelFooter>
      </form>
    </SidePanel>
  )
}
export function ExpensesPage({ description }: { description: string }) {
  const canManage = canManageBilling(usePortalAccount())
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [project, setProject] = useState<ExpenseProject | null>(null)
  const projectId = project?.id ?? ""
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Expense | "new" | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const { query } = useTableSearchQuery(search)
  const invalidRange = Boolean(from && to && from > to)
  const filtered = Boolean(search || category || from || to || projectId)
  function clearFilters() {
    setSearch("")
    setCategory("")
    setProject(null)
    setFrom("")
    setTo("")
    setPage(1)
  }
  const result = useAsyncResource(
    (signal) =>
      apiRequest<ExpensePage>(
        `/api/billing/expenses?${new URLSearchParams({ page: String(page), search: query, category, from, to, projectId })}`,
        { signal },
      ),
    [page, query, category, from, to, projectId],
    { enabled: !invalidRange, fallbackError: "Could not load expenses." },
  )
  const data =
    !invalidRange && !result.loading && !result.error ? result.data : undefined
  async function remove() {
    if (!deleting) return
    setPending(true)
    setError("")
    try {
      await apiRequest(
        `/api/billing/expenses/${encodeURIComponent(deleting.id)}`,
        { method: "DELETE" },
      )
      setDeleting(null)
      if (data?.rows.length === 1 && page > 1) setPage(page - 1)
      else result.retry()
    } catch (reason) {
      setError(errorMessage(reason, "Could not delete expense."))
    } finally {
      setPending(false)
    }
  }
  const grid = `grid items-center gap-3 @max-[720px]:grid-cols-2 ${
    canManage
      ? "grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(6rem,1fr)_minmax(6rem,1fr)_minmax(0,1fr)_auto]"
      : "grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(6rem,1fr)_minmax(6rem,1fr)_minmax(0,1fr)]"
  }`
  const columns = [
    "Description",
    "Category",
    "Amount",
    "Date",
    "Created by",
    ...(canManage ? ["Actions"] : []),
  ]
  const metrics = [
    {
      label: "Total Expenses",
      value: 0,
      formattedValue: data?.summary ? money(data.summary.amount) : undefined,
      description: "Selected filters",
      icon: Banknote,
      iconClassName: metricIcon,
    },
    {
      label: "Expense Records",
      value: data?.total ?? 0,
      description: "Matching records",
      icon: Receipt,
      iconClassName: metricIcon,
    },
    {
      label: "Top Category",
      value: 0,
      formattedValue: (
        <span className="text-base [overflow-wrap:anywhere]">
          {data?.summary?.topCategory ?? "No matching category"}
        </span>
      ),
      description: "Highest expenditure",
      icon: Tags,
      iconClassName: metricIcon,
    },
  ]
  return (
    <>
      <PageHeader
        title="Expenses"
        description={description}
        mobileActions="stack"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="brandOutline" size="header">
              <Link href="/billing-finance/reports/expense-summary">
                View Expense Summary
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            {canManage && (
              <Button
                variant="brand"
                size="header"
                onClick={() => setEditing("new")}
              >
                <Plus aria-hidden="true" />
                Add Expense
              </Button>
            )}
          </div>
        }
      />
      <div className="mt-5 grid min-w-0 gap-5">
        <KpiCards
          valueWeight="medium"
          label="Expense totals"
          metrics={metrics}
          pending={result.loading}
          unavailable={!data?.summary}
          showCharts={false}
          variant="compact"
          className="sm:grid-cols-3"
        />
        <section className="min-w-0 rounded-xl border border-border bg-background p-4">
          <h2 className="mb-4 text-base font-semibold">Expense records</h2>
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <SearchField
              label="Search expenses"
              placeholder="Search expenses..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
            <ExpenseProjectPicker
              filter
              project={project}
              onChange={(value) => {
                setProject(value)
                setPage(1)
              }}
            />
            <FilterSelect
              label="Expense category"
              value={category}
              triggerClassName="w-40"
              options={[
                { value: "", label: "All Categories" },
                ...[
                  ...new Set([
                    ...(result.data?.categories ?? []),
                    ...(category ? [category] : []),
                  ]),
                ].map((value) => ({ value, label: value })),
              ]}
              onChange={(value) => {
                setCategory(value)
                setPage(1)
              }}
            />
            <div className="grid min-w-0 grid-cols-2 gap-2.5">
              <DateInput
                aria-label="From date"
                triggerLabel={from ? `From ${day(from)}` : "From date"}
                triggerSize="toolbar"
                value={from}
                onDateSelect={(value) => {
                  setFrom(value)
                  setPage(1)
                }}
              />
              <DateInput
                aria-label="To date"
                triggerLabel={to ? `To ${day(to)}` : "To date"}
                triggerSize="toolbar"
                value={to}
                onDateSelect={(value) => {
                  setTo(value)
                  setPage(1)
                }}
              />
            </div>
            <Button
              variant="outline"
              size="panel"
              onClick={clearFilters}
              disabled={!filtered}
            >
              Clear filters
            </Button>
          </div>
          <ResponsiveDataTable label="Expenses" aria-busy={result.loading}>
            <ResponsiveDataTableHeader
              className="@max-[720px]:sr-only"
              rowClassName={`${grid} bg-transparent`}
            >
              {columns.map((label) => (
                <ResponsiveDataTableColumnHeader
                  key={label}
                  className={
                    label === "Amount" || label === "Actions"
                      ? "text-right"
                      : undefined
                  }
                >
                  {label}
                </ResponsiveDataTableColumnHeader>
              ))}
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {result.loading ? (
                <DataTableSkeletonRows
                  label="expenses"
                  rowClassName={`${grid} px-4 py-3`}
                  cellClassNames={columns.map(() => "")}
                />
              ) : invalidRange ? (
                <ResponsiveDataTableRow>
                  <ResponsiveDataTableCell
                    aria-colspan={columns.length}
                    className="p-4"
                  >
                    <Alert>
                      Choose an end date on or after the start date.
                    </Alert>
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              ) : result.error ? (
                <DataTableErrorRow
                  message={result.error}
                  onRetry={result.retry}
                  colSpan={columns.length}
                />
              ) : !data?.rows.length ? (
                <ResponsiveDataTableRow>
                  <ResponsiveDataTableCell
                    aria-colspan={columns.length}
                    className="p-4"
                  >
                    <EmptyState
                      title={
                        filtered
                          ? "No expenses match these filters"
                          : "No expenses recorded"
                      }
                      description={
                        filtered
                          ? undefined
                          : "Recorded expenses will appear here."
                      }
                      action={
                        filtered ? (
                          <Button
                            variant="outline"
                            size="panel"
                            onClick={clearFilters}
                          >
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              ) : (
                data.rows.map((expense) => (
                  <ResponsiveDataTableRow
                    key={expense.id}
                    variant="compact"
                    className={`${grid} min-h-11 text-xs`}
                  >
                    <ResponsiveDataTableCell className="min-w-0 font-medium [overflow-wrap:anywhere]">
                      {expense.description}
                      {expense.project && (
                        <p className="text-xs text-muted-foreground">
                          Project: {expense.project.name}
                        </p>
                      )}
                      {expense.receipt && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setReceiptPreview(expense)}
                        >
                          View {expense.receipt.name}
                        </Button>
                      )}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 [overflow-wrap:anywhere]">
                      <Pill tone="neutral">
                        {expense.category || "Uncategorized"}
                      </Pill>
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right font-semibold tabular-nums @max-[720px]:text-left">
                      {money(expense.amount)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      {day(expense.expenseDate.slice(0, 10))}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="hidden text-muted-foreground @max-[720px]:inline">
                        Created by:{" "}
                      </span>
                      {expense.createdBy.fullName || expense.createdBy.email}
                    </ResponsiveDataTableCell>
                    {canManage && (
                      <ResponsiveDataTableCell>
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditing(expense)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDeleting(expense)}
                          >
                            Delete
                          </Button>
                        </div>
                      </ResponsiveDataTableCell>
                    )}
                  </ResponsiveDataTableRow>
                ))
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
          {!invalidRange && result.data && !result.error && (
            <TablePaginationFooter
              {...pageRange(page, result.data.pageSize, result.data.total)}
              total={result.data.total}
              page={page}
              totalPages={Math.ceil(result.data.total / result.data.pageSize)}
              label="Expense pages"
              onPageChange={setPage}
              disabled={result.loading}
            />
          )}
        </section>
      </div>
      {receiptPreview && (
        <ExpenseReceiptPanel
          expense={receiptPreview}
          onClose={() => setReceiptPreview(null)}
        />
      )}
      {editing && (
        <ExpenseForm
          expense={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={result.retry}
        />
      )}
      {deleting && (
        <ConfirmationDialog
          title="Delete expense?"
          subject={deleting.description}
          description="This permanently removes the expense record."
          confirmLabel="Delete expense"
          pendingLabel="Deleting…"
          pending={pending}
          error={error}
          onClose={() => {
            setDeleting(null)
            setError("")
          }}
          onConfirm={() => void remove()}
        />
      )}
    </>
  )
}
