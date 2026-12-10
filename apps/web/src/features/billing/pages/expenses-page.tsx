"use client"
import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  Banknote,
  ChevronDown,
  Plus,
  Receipt,
  Tags,
  Pencil,
  Trash2,
} from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import {
  ApiError,
  apiRequest,
  apiStreamRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { readFileBase64 } from "@/lib/file-base64"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import {
  SidePanel,
  SidePanelHeader,
  SidePanelError,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  useSidePanel,
} from "@/components/ui/side-panel"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert } from "@/components/ui/alert"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { MoneyInput } from "@/components/ui/money-input"
import { DateInput } from "@/components/ui/date-input"
import { SearchField } from "@/components/ui/search-field"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
  filterSelectTriggerClass,
  filterSelectLabelWrapClass,
} from "@/components/ui/filter-select"
import { KpiCards } from "@/components/ui/kpi-cards"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { Pill } from "@/components/ui/pill"
import { Skeleton } from "@/components/ui/skeleton"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { day, expenseCategoryTone, money } from "../model/format"
import {
  clearExpenseSubmission,
  readExpenseSubmission,
  saveExpenseSubmission,
  type ExpenseSubmission,
} from "../model/expense-submission"
import { keepTyped, staleSaveMessage } from "../model/stale-save"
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
  vendorBillPayment?: { id: string } | null
  createdBy: { fullName: string | null; email: string }
}
export type ExpenseProject = { id: string; name: string; label?: string }

export function ExpenseProjectPicker({
  project,
  onChange,
  filter = false,
  endpoint = "/api/billing/expense-projects",
  label,
}: {
  project: ExpenseProject | null
  onChange: (project: ExpenseProject | null) => void
  filter?: boolean
  endpoint?: string
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const projectMenu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => {
      projectMenu.current?.querySelector("input")?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open])
  const { query, pending } = useTableSearchQuery(search)
  const projects = useAsyncResource(
    (signal) =>
      apiRequest<ExpenseProject[]>(
        `${endpoint}?${new URLSearchParams({ search: query })}`,
        { signal },
      ),
    [query],
    { enabled: open, fallbackError: "Could not search projects." },
  )
  const loading = pending || projects.loading
  const available = loading || projects.error ? [] : (projects.data ?? [])
  const emptyLabel = filter ? "All projects" : "No project"
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearch("")
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="panel"
          aria-label={
            label ?? (filter ? "Filter expenses by project" : "Expense project")
          }
          className={
            filterSelectTriggerClass +
            " " +
            filterSelectLabelWrapClass +
            " w-48 min-w-0 max-w-full justify-between font-normal"
          }
        >
          <span className="text-left">{project?.name ?? emptyLabel}</span>
          <ChevronDown
            className="size-4 shrink-0 opacity-50"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-[min(22rem,calc(100vw-16px))]"
        ref={projectMenu}
      >
        <div className="p-1">
          <SearchField
            fullWidth
            label="Search projects"
            placeholder="Search projects…"
            maxLength={100}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" || event.key === "Tab") return
              if (event.key === "ArrowDown") {
                event.preventDefault()
                projectMenu.current
                  ?.querySelector<HTMLElement>('[role="menuitemradio"]')
                  ?.focus()
              }
              if (event.key === "Enter") event.preventDefault()
              event.stopPropagation()
            }}
          />
        </div>
        <DropdownMenuRadioGroup
          value={project?.id ?? ""}
          onValueChange={(id) => {
            onChange(available.find((option) => option.id === id) ?? null)
          }}
        >
          <DropdownMenuRadioItem value="" className="text-xs">
            {emptyLabel}
          </DropdownMenuRadioItem>
          {available.map((option) => (
            <DropdownMenuRadioItem
              key={option.id}
              value={option.id}
              className="text-xs [overflow-wrap:anywhere]"
            >
              {option.label ?? option.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {loading && (
          <div role="status" className="grid gap-2 px-2 py-2">
            <span className="sr-only">Searching projects…</span>
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-8 w-full" />
            ))}
          </div>
        )}
        {!loading && projects.error && <Alert>{projects.error}</Alert>}
        {!loading && !projects.error && available.length === 0 && (
          <p role="status" className="px-2 py-2 text-xs">
            No matching projects.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
type ExpensePage = {
  rows: Expense[]
  total: number
  pageSize: number
  summary: { amount: string; topCategory: string | null }
  categories: string[]
}

const metricIcon = "text-[color:var(--portal-selected-text,#294a9b)]"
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
  const [downloading, setDownloading] = useState(false)
  async function downloadReceipt() {
    setDownloading(true)
    setError("")
    try {
      await downloadAuthenticatedFile(path, expense.receipt?.name ?? "receipt")
    } catch (reason) {
      setError(errorMessage(reason, "Could not download receipt."))
    } finally {
      setDownloading(false)
    }
  }
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Expense receipt"
        eyebrow="Expense"
        description={expense.receipt?.name ?? ""}
        wrapDescription
      />
      <SidePanelBody density="compact">
        {result.loading && <p role="status">Loading receipt…</p>}
        {result.error && (
          <SidePanelError message={result.error} onRetry={result.retry} />
        )}
        {error && <Alert>{error}</Alert>}
        {url && !result.error && (
          <iframe
            title="Receipt preview"
            src={url}
            className="h-[65dvh] min-h-48 w-full rounded-lg border border-border"
          />
        )}
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
        <SidePanelButton
          type="button"
          disabled={downloading}
          onClick={() => void downloadReceipt()}
        >
          {downloading ? "Downloading…" : "Download receipt"}
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}
const expenseValues = (expense?: Expense) => ({
  description: expense?.description ?? "",
  category: expense?.category ?? "",
  value: expense?.amount ?? "",
  date: expense?.expenseDate.slice(0, 10) ?? "",
  vendor: expense?.vendor ?? "",
  reference: expense?.reference ?? "",
  note: expense?.note ?? "",
  project: expense?.project ?? null,
})
function ExpenseForm({
  expense: openedExpense,
  accountId,
  recovered,
  onClose,
  onSaved,
}: {
  expense?: Expense
  accountId: string
  recovered?: ExpenseSubmission
  onClose: () => void
  onSaved: () => void
}) {
  const panel = useSidePanel(onClose)
  // Replaced by the latest saved expense after a refused out-of-date edit.
  const [expense, setExpense] = useState(openedExpense)
  const [initial] = useState(() => expenseValues(expense))
  const [description, setDescription] = useState(initial.description)
  const [category, setCategory] = useState(initial.category)
  const [value, setValue] = useState(initial.value)
  const [date, setDate] = useState(initial.date)
  const [vendor, setVendor] = useState(initial.vendor)
  const [reference, setReference] = useState(initial.reference)
  const [note, setNote] = useState(initial.note)
  const [project, setProject] = useState(initial.project)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [removeReceipt, setRemoveReceipt] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [submission, setSubmission] = useState(recovered)
  const [discarding, setDiscarding] = useState(false)
  const submitting = useRef(false)
  /** After a refused edit: loads the saved expense and keeps what was typed. */
  async function reviewLatest(opened: Expense) {
    const { rows } = await apiRequest<ExpensePage>(
      `/api/billing/expenses?${new URLSearchParams({ id: opened.id })}`,
    )
    const latest = rows[0]
    if (!latest)
      return "This expense was deleted. What you typed is still here to copy."
    if (latest.version === opened.version) return
    const next = keepTyped(
      {
        description,
        category,
        value,
        date,
        vendor,
        reference,
        note,
        project,
      },
      expenseValues(opened),
      expenseValues(latest),
    )
    setDescription(next.description)
    setCategory(next.category)
    setValue(next.value)
    setDate(next.date)
    setVendor(next.vendor)
    setReference(next.reference)
    setNote(next.note)
    setProject(next.project)
    setExpense(latest)
    return staleSaveMessage("expense")
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setPending(true)
    setError("")
    let active = submission
    try {
      if (!active) {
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
        const fields = {
          description,
          category,
          amount: value,
          expenseDate: date,
          vendor,
          reference,
          note,
          projectId: project?.id ?? null,
          receipt: attachment,
        }
        if (expense) {
          await apiRequest(
            `/api/billing/expenses/${encodeURIComponent(expense.id)}`,
            {
              method: "PATCH",
              body: JSON.stringify({ ...fields, version: expense.version }),
            },
          )
        } else {
          const next = { ...fields, idempotencyKey: crypto.randomUUID() }
          try {
            await saveExpenseSubmission(accountId, next)
          } catch {
            throw new Error(
              "Could not save this submission for retry. Close and reopen the form before trying again.",
            )
          }
          active = next
          setSubmission(next)
        }
      }
      if (active) {
        await apiRequest("/api/billing/expenses", {
          method: "POST",
          body: JSON.stringify(active),
        })
        await clearExpenseSubmission(accountId, active.idempotencyKey)
      }
      onSaved()
      panel.close()
    } catch (reason) {
      const message = errorMessage(reason, "Could not save expense.")
      setError(message)
      if (
        expense &&
        reason instanceof ApiError &&
        [404, 409].includes(reason.status)
      ) {
        try {
          setError((await reviewLatest(expense)) ?? message)
          onSaved()
        } catch {
          setError(
            `${message} The latest details could not be loaded. Copy what you typed, then reopen this form.`,
          )
        }
      }
      if (
        active &&
        reason instanceof ApiError &&
        reason.status === 400 &&
        !recovered
      ) {
        try {
          await clearExpenseSubmission(accountId, active.idempotencyKey)
          setSubmission(undefined)
        } catch {
          setError(
            "Could not clear the saved submission. Reopen the form to review it.",
          )
        }
      }
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  async function discard() {
    if (!submission || submitting.current) return
    submitting.current = true
    setPending(true)
    try {
      await clearExpenseSubmission(accountId, submission.idempotencyKey)
      setDiscarding(false)
      onSaved()
      panel.close()
    } catch {
      setError("Could not discard the saved submission.")
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  return (
    <>
      <SidePanel
        open={panel.open}
        onOpenChange={panel.onOpenChange}
        dismissible={false}
        busy={pending}
      >
        <SidePanelHeader
          title={expense ? "Edit expense" : "Record expense"}
          description={expense?.description ?? "Record an operational expense."}
          closeDisabled={pending}
          wrapDescription
        />
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
          <SidePanelBody density="compact">
            {submission ? (
              <>
                <Alert variant="info">
                  This expense may already be recorded. Retrying sends the same
                  submission.
                </Alert>
                <p>
                  {submission.description} · {money(submission.amount)}
                </p>
                <p>
                  {submission.category} · {day(submission.expenseDate)}
                </p>
                {submission.receipt && (
                  <p>Receipt: {submission.receipt.name}</p>
                )}
              </>
            ) : (
              <>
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
                  onChange={(event) =>
                    setReceipt(event.target.files?.[0] ?? null)
                  }
                />
                {expense?.receipt && (
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={removeReceipt}
                      disabled={Boolean(receipt)}
                      onChange={(event) =>
                        setRemoveReceipt(event.target.checked)
                      }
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
              </>
            )}
            {error && <Alert>{error}</Alert>}
          </SidePanelBody>
          <SidePanelFooter>
            <SidePanelButton
              type="button"
              variant="secondary"
              onClick={() => panel.close()}
              disabled={pending}
            >
              {submission ? "Close" : "Cancel"}
            </SidePanelButton>
            {submission && (
              <SidePanelButton
                type="button"
                variant="secondary"
                onClick={() => setDiscarding(true)}
                disabled={pending}
              >
                Discard saved submission
              </SidePanelButton>
            )}
            <SidePanelButton type="submit" disabled={pending}>
              {pending
                ? "Saving…"
                : submission
                  ? "Retry expense"
                  : "Save expense"}
            </SidePanelButton>
          </SidePanelFooter>
        </form>
      </SidePanel>
      {discarding && (
        <ConfirmationDialog
          title="Discard saved submission?"
          subject={submission?.description ?? ""}
          description="The expense may already have been recorded. Check the expense list before entering it again."
          confirmLabel="Discard saved submission"
          pendingLabel="Discarding…"
          pending={pending}
          error={error}
          onClose={() => setDiscarding(false)}
          onConfirm={() => void discard()}
        />
      )}
    </>
  )
}
export function ExpensesPage({ description }: { description: string }) {
  const params = useSearchParams()
  const account = usePortalAccount()
  const canCreate =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-expenses", "create")
  const canEdit =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-expenses", "edit")
  const canDelete =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-expenses", "delete")
  const canManage = canEdit || canDelete
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [project, setProject] = useState<ExpenseProject | null>(() => {
    const id = params.get("projectId")
    return id
      ? { id, name: params.get("projectName") || "Selected project" }
      : null
  })
  const projectId = project?.id ?? ""
  const [from, setFrom] = useState(() => params.get("from") ?? "")
  const [to, setTo] = useState(() => params.get("to") ?? "")
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Expense | "new" | null>(null)
  const [recovered, setRecovered] = useState<ExpenseSubmission>()
  const [openingExpense, setOpeningExpense] = useState(false)
  const [openError, setOpenError] = useState("")
  const [receiptPreview, setReceiptPreview] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const { query, pending: searchPending } = useTableSearchQuery(search)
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
  async function openExpenseForm() {
    setOpeningExpense(true)
    setOpenError("")
    try {
      setRecovered(await readExpenseSubmission(account.id))
      setEditing("new")
    } catch {
      setOpenError(
        "Could not read saved expense submissions. Try opening the form again.",
      )
    } finally {
      setOpeningExpense(false)
    }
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
        {
          method: "DELETE",
          body: JSON.stringify({ version: deleting.version }),
        },
      )
      setDeleting(null)
      if (data?.rows.length === 1 && page > 1) setPage(page - 1)
      else result.retry()
    } catch (reason) {
      setError(errorMessage(reason, "Could not delete expense."))
      if (reason instanceof ApiError && reason.status === 409) {
        setDeleting(null)
        result.retry()
      }
    } finally {
      setPending(false)
    }
  }
  const grid = `grid items-center gap-3 @max-[720px]:grid-cols-2 ${
    canManage
      ? "grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(6rem,1fr)_minmax(6rem,1fr)_minmax(0,1fr)_5rem]"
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
        title="Expense Records"
        description={description}
        mobileActions="stack"
        actions={
          <div className="flex flex-wrap gap-2">
            {canCreate && (
              <Button
                variant="brand"
                size="header"
                disabled={openingExpense}
                onClick={() => void openExpenseForm()}
              >
                <Plus aria-hidden="true" />
                Add Expense
              </Button>
            )}
          </div>
        }
      />
      {openError && <Alert>{openError}</Alert>}
      {error && !deleting && <Alert>{error}</Alert>}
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
        <section aria-label="Expense records" className="min-w-0">
          <div className={`${filterBarClass} pb-4`}>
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
              fitOptions
              label="Expense category"
              value={category}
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
            {filtered && <ClearFiltersButton onClear={clearFilters} />}
          </div>
          <ResponsiveDataTable
            label="Expenses"
            aria-busy={searchPending || result.loading}
            className="text-xs"
          >
            <ResponsiveDataTableHeader
              className="@max-[720px]:sr-only"
              rowClassName={grid}
            >
              {columns.map((label) => (
                <ResponsiveDataTableColumnHeader
                  key={label}
                  className={
                    label === "Amount"
                      ? "text-right"
                      : ["Category", "Date", "Actions"].includes(label)
                        ? "text-center"
                        : undefined
                  }
                >
                  {label}
                </ResponsiveDataTableColumnHeader>
              ))}
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {searchPending || result.loading ? (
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
                <DataTableEmptyRow
                  colSpan={columns.length}
                  title={
                    filtered
                      ? "No expenses match these filters"
                      : "No expenses recorded"
                  }
                  description={
                    filtered ? undefined : "Recorded expenses will appear here."
                  }
                />
              ) : (
                data.rows.map((expense) => (
                  <ResponsiveDataTableRow
                    key={expense.id}
                    variant="directory"
                    className={grid}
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
                          size="panel"
                          variant="outline"
                          onClick={(event) => {
                            event.currentTarget.focus()
                            setReceiptPreview(expense)
                          }}
                        >
                          View {expense.receipt.name}
                        </Button>
                      )}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 text-center @max-[720px]:text-left">
                      <Pill tone={expenseCategoryTone(expense.category ?? "")}>
                        {expense.category || "Uncategorized"}
                      </Pill>
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-right tabular-nums @max-[720px]:text-left">
                      {money(expense.amount)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="text-center @max-[720px]:text-left">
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
                        <div className="flex flex-wrap justify-center gap-1 @max-[720px]:justify-start">
                          {canEdit && !expense.vendorBillPayment && (
                            <Button
                              size={null}
                              variant="rowAction"
                              aria-label={`Edit ${expense.description}`}
                              onClick={() => setEditing(expense)}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <HoverTooltip>Edit expense</HoverTooltip>
                            </Button>
                          )}
                          {canDelete && !expense.vendorBillPayment && (
                            <Button
                              size={null}
                              variant="rowAction"
                              aria-label={`Delete ${expense.description}`}
                              onClick={() => {
                                setError("")
                                setDeleting(expense)
                              }}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <HoverTooltip>Delete expense</HoverTooltip>
                            </Button>
                          )}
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
              disabled={searchPending || result.loading}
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
          accountId={account.id}
          recovered={editing === "new" ? recovered : undefined}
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
