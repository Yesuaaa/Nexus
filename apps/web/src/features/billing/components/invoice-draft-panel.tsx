"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  SidePanel,
  SidePanelHeader,
  SidePanelSection,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { MoneyInput } from "@/components/ui/money-input"
import { DateInput } from "@/components/ui/date-input"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { FilterSelect } from "@/components/ui/filter-select"
import { SearchField } from "@/components/ui/search-field"
import { ApiError, apiRequest } from "@/features/auth/api/auth-api"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import type { BillingInvoice } from "./invoice-panel"
import {
  clearBillingSubmission,
  readBillingSubmission,
  saveBillingSubmission,
  submissionRefused,
} from "../model/expense-submission"
import { keepTyped, staleSaveMessage } from "../model/stale-save"
import { money } from "../model/format"

type BillingRequest = {
  id: string
  title: string
  referenceNumber: string | null
  currency: string | null
  client: { fullName: string | null; email: string }
  project: { id: string; name: string } | null
  workflow: { quotations: { total: string; currency: string }[] } | null
}
export type RecurringTemplate = {
  id: string
  version: number
  request: Omit<BillingRequest, "workflow">
  client: BillingRequest["client"]
  description: string
  status: "ACTIVE" | "PAUSED" | "ENDED"
  template: {
    items: { description: string; quantity: number; unitPrice: string }[]
    discount: string
    taxRate: string
  }
  startDate: string
  endDate: string | null
  billingDay: number
  dueDays: number
  paymentTerms: string
}
type RequestPage = { rows: BillingRequest[]; total: number; pageSize: number }
type InvoiceSubmission = {
  idempotencyKey: string
  description: string
  requestId?: string
  projectId: string | null
  quotationId: string | null
  total?: string
  items?: { description: string; quantity: number; unitPrice: string }[]
  discount?: string
  taxRate?: string
  issueDate?: string
  dueDate?: string
  replacesInvoiceId?: string
  /** The chosen request, so the form can be refilled. Never sent. */
  request?: BillingRequest | null
}

const formItems = (
  items: { description: string; quantity: number; unitPrice: string }[],
) =>
  items.map(({ description, quantity, unitPrice }) => ({
    description,
    quantity: String(quantity),
    unitPrice,
  }))

/** Form values of the saved record (or of a blank form). */
function savedValues(
  invoice?: BillingInvoice,
  replacement = false,
  schedule?: RecurringTemplate,
) {
  const itemization = schedule?.template ?? invoice?.itemization
  return {
    projectId: invoice?.projectId ?? "",
    description: schedule?.description ?? invoice?.description ?? "",
    total: invoice?.total ?? "",
    items: itemization
      ? formItems(itemization.items)
      : invoice && !replacement
        ? []
        : [
            {
              description: invoice?.description ?? "",
              quantity: "1",
              unitPrice: invoice?.total ?? "",
            },
          ],
    discount: itemization?.discount ?? "0",
    taxRate: itemization?.taxRate ?? "0",
    issueDate:
      schedule?.startDate.slice(0, 10) ?? invoice?.issueDate.slice(0, 10) ?? "",
    dueDate:
      schedule?.endDate?.slice(0, 10) ?? invoice?.dueDate.slice(0, 10) ?? "",
    billingDay: String(schedule?.billingDay ?? 1),
    dueDays: String(schedule?.dueDays ?? 30),
    paymentTerms: schedule?.paymentTerms ?? "",
  }
}

function savedRequest(
  invoice?: BillingInvoice,
  schedule?: RecurringTemplate,
): BillingRequest | null {
  if (schedule)
    return { ...schedule.request, client: schedule.client, workflow: null }
  if (!invoice) return null
  return {
    id: invoice.requestId,
    title: invoice.request.title,
    referenceNumber: invoice.request.referenceNumber,
    currency: invoice.request.currency ?? invoice.currency,
    client: invoice.client,
    project: invoice.request.project,
    workflow: null,
  }
}

export function InvoiceDraftPanel({
  invoice: openedInvoice,
  replacement = false,
  recurring,
  accountId,
  onClose,
  onSaved,
}: {
  invoice?: BillingInvoice
  replacement?: boolean
  recurring?: { schedule?: RecurringTemplate }
  accountId?: string
  onClose: () => void
  onSaved: () => void
}) {
  const panel = useSidePanel(onClose)
  // Replaced by the latest saved record after a refused out-of-date edit.
  const [reloaded, setReloaded] = useState<{
    invoice?: BillingInvoice
    schedule?: RecurringTemplate
  }>({})
  const invoice = reloaded.invoice ?? openedInvoice
  const schedule = reloaded.schedule ?? recurring?.schedule
  const [initial] = useState(() => savedValues(invoice, replacement, schedule))
  const [billingDay, setBillingDay] = useState(initial.billingDay)
  const [dueDays, setDueDays] = useState(initial.dueDays)
  const [paymentTerms, setPaymentTerms] = useState(initial.paymentTerms)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(() =>
    savedRequest(invoice, schedule),
  )
  const [projectId, setProjectId] = useState(initial.projectId)
  const [description, setDescription] = useState(initial.description)
  const [total, setTotal] = useState(initial.total)
  const [items, setItems] = useState(initial.items)
  const [discount, setDiscount] = useState(initial.discount)
  const [taxRate, setTaxRate] = useState(initial.taxRate)
  // What the new invoice follows from; a recovered submission brings its own.
  const [source, setSource] = useState({
    requestId: invoice?.requestId,
    quotationId: invoice?.quotationId ?? null,
    replacesInvoiceId: invoice && replacement ? invoice.id : undefined,
  })
  const cents = (value: string) => {
    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null
    const [whole, fraction = ""] = value.split(".")
    return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"))
  }
  const quantitiesValid = items.every(
    (item) =>
      /^\d+$/.test(item.quantity) &&
      Number(item.quantity) >= 1 &&
      Number(item.quantity) <= 10000 &&
      cents(item.unitPrice) !== null,
  )
  const subtotal = quantitiesValid
    ? items.reduce(
        (sum, item) => sum + cents(item.unitPrice)! * BigInt(item.quantity),
        0n,
      )
    : null
  const discountCents = cents(discount)
  const rateBasisPoints = cents(taxRate)
  const preview =
    subtotal !== null &&
    discountCents !== null &&
    discountCents <= subtotal &&
    rateBasisPoints !== null &&
    rateBasisPoints <= 10000n
      ? (() => {
          const taxable = subtotal - discountCents
          const tax = (taxable * rateBasisPoints + 5000n) / 10000n
          const format = (value: bigint) =>
            `${value / 100n}.${String(value % 100n).padStart(2, "0")}`
          return {
            subtotal: format(subtotal),
            tax: format(tax),
            total: format(taxable + tax),
          }
        })()
      : null
  const [issueDate, setIssueDate] = useState(initial.issueDate)
  const [dueDate, setDueDate] = useState(initial.dueDate)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [submission, setSubmission] = useState<InvoiceSubmission | null>()
  const [discarding, setDiscarding] = useState(false)
  const submitting = useRef(false)
  const errorRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" })
  }, [error])
  const isCreate = !recurring && (!invoice || replacement)
  // Reused on every retry, so the API never creates the schedule twice.
  const [scheduleKey] = useState(() => crypto.randomUUID())
  const storageKey = `invoice:${accountId}`
  const saved = useAsyncResource(
    async () => ({
      submission: await readBillingSubmission<InvoiceSubmission>(storageKey),
    }),
    [storageKey],
    {
      enabled: isCreate && Boolean(accountId),
      fallbackError:
        "Could not read the saved invoice submission. Reopen the form to try again.",
    },
  )
  const active = submission === undefined ? saved.data?.submission : submission
  const ready =
    !isCreate ||
    Boolean(accountId && saved.data && !saved.loading && !saved.error)
  const requests = useAsyncResource(
    (signal) =>
      apiRequest<RequestPage>(
        `/api/billing/requests?${new URLSearchParams({ page: String(page), search })}`,
        { signal },
      ),
    [page, search],
    { fallbackError: "Could not load service requests." },
  )
  const settings = useAsyncResource(
    (signal) =>
      apiRequest<{
        configuration: { defaultTerms: string; defaultDueDays: number }
      }>("/api/billing/settings", { signal }),
    [],
    { enabled: !invoice },
  )
  const issueTime = /^\d{4}-\d{2}-\d{2}$/.test(issueDate)
    ? Date.parse(`${issueDate}T00:00:00Z`)
    : NaN
  const suggestedDue =
    Number.isFinite(issueTime) && settings.data
      ? new Date(
          issueTime + settings.data.configuration.defaultDueDays * 86400000,
        )
          .toISOString()
          .slice(0, 10)
      : ""
  function fill(values: ReturnType<typeof savedValues>) {
    setProjectId(values.projectId)
    setDescription(values.description)
    setTotal(values.total)
    setItems(values.items)
    setDiscount(values.discount)
    setTaxRate(values.taxRate)
    setIssueDate(values.issueDate)
    setDueDate(values.dueDate)
    setBillingDay(values.billingDay)
    setDueDays(values.dueDays)
    setPaymentTerms(values.paymentTerms)
  }
  /** Drops the saved submission and puts its values back in the form. */
  async function reopen(saved: InvoiceSubmission) {
    await clearBillingSubmission(storageKey, saved.idempotencyKey)
    fill({
      ...savedValues(),
      projectId: saved.projectId ?? "",
      description: saved.description,
      total: saved.total ?? "",
      items: formItems(saved.items ?? []),
      discount: saved.discount ?? "0",
      taxRate: saved.taxRate ?? "0",
      issueDate: saved.issueDate ?? "",
      dueDate: saved.dueDate ?? "",
    })
    setSource({
      requestId: saved.requestId,
      quotationId: saved.quotationId,
      replacesInvoiceId: saved.replacesInvoiceId,
    })
    // Submissions saved before the request was kept need it chosen again.
    setSelected(
      saved.request ?? (selected?.id === saved.requestId ? selected : null),
    )
    setSubmission(null)
  }
  /**
   * After a refused edit: loads the saved record, keeps what was typed, and
   * returns what to tell the person (nothing if the record didn't change).
   */
  async function reviewLatest() {
    const load = async <T,>(endpoint: string, id: string) => {
      const { rows } = await apiRequest<{ rows: T[] }>(
        `/api/billing/${endpoint}?${new URLSearchParams({ id })}`,
      )
      return rows[0]
    }
    const latest = schedule
      ? { schedule: await load<RecurringTemplate>("recurring", schedule.id) }
      : { invoice: await load<BillingInvoice>("invoices", invoice!.id) }
    if (schedule && latest.schedule?.status === "ENDED")
      return "This schedule has ended, so it can't be edited. What you typed is still here to copy."
    if (!schedule && latest.invoice?.status !== "DRAFT")
      return "This invoice is no longer a draft, so it can't be edited. What you typed is still here to copy."
    const record = latest.schedule ?? latest.invoice
    if (!record || record.version === (schedule ?? invoice)!.version) return
    fill(
      keepTyped(
        {
          projectId,
          description,
          total,
          items,
          discount,
          taxRate,
          issueDate,
          dueDate,
          billingDay,
          dueDays,
          paymentTerms,
        },
        savedValues(invoice, false, schedule),
        savedValues(latest.invoice, false, latest.schedule),
      ),
    )
    if (selected?.id === savedRequest(invoice, schedule)?.id)
      setSelected(savedRequest(latest.invoice, latest.schedule))
    if (latest.invoice)
      setSource({
        requestId: latest.invoice.requestId,
        quotationId: latest.invoice.quotationId,
        replacesInvoiceId: undefined,
      })
    setReloaded(latest)
    return staleSaveMessage(schedule ? "schedule" : "draft")
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !ready) return
    const requestId = selected?.id
    if (!active) {
      const problem = !requestId
        ? "Select a service request."
        : !description.trim()
          ? "Enter a description."
          : items.some((item) => !item.description.trim())
            ? "Enter a description for every item."
            : subtotal !== null &&
                discountCents !== null &&
                discountCents > subtotal
              ? "The discount can't be more than the subtotal."
              : ""
      if (problem) {
        setError(problem)
        return
      }
    }
    setError("")
    setNotice("")
    submitting.current = true
    setPending(true)
    let submitted = active
    try {
      if (!submitted) {
        const fields = {
          requestId,
          projectId: projectId || null,
          quotationId:
            requestId === source.requestId ? source.quotationId : null,
          description,
          ...(!items.length ? { total } : {}),
          ...(items.length
            ? {
                items: items.map((item) => ({
                  ...item,
                  quantity: Number(item.quantity),
                })),
                discount,
                taxRate,
              }
            : {}),
          ...(recurring
            ? {
                startDate: issueDate,
                endDate: dueDate,
                billingDay: Number(billingDay),
                dueDays: Number(dueDays),
                paymentTerms,
                version: schedule?.version,
                ...(schedule ? {} : { idempotencyKey: scheduleKey }),
              }
            : { issueDate, dueDate: dueDate || suggestedDue }),
          ...(invoice && !replacement ? { version: invoice.version } : {}),
        }
        if (isCreate) {
          const next: InvoiceSubmission = {
            ...fields,
            replacesInvoiceId: source.replacesInvoiceId,
            idempotencyKey: crypto.randomUUID(),
            request: selected,
          }
          try {
            await saveBillingSubmission(storageKey, next)
          } catch {
            setSubmission(undefined)
            saved.retry()
            throw new Error(
              "Could not save this invoice for retry. Reopen the form to review it.",
            )
          }
          submitted = next
          setSubmission(next)
        } else {
          await apiRequest(
            recurring
              ? schedule
                ? "/api/billing/recurring/" + encodeURIComponent(schedule.id)
                : "/api/billing/recurring"
              : `/api/billing/invoices/${encodeURIComponent(invoice!.id)}`,
            {
              method: schedule || invoice ? "PATCH" : "POST",
              body: JSON.stringify(fields),
            },
          )
        }
      }
      if (submitted) {
        await apiRequest("/api/billing/invoices", {
          method: "POST",
          body: JSON.stringify({ ...submitted, request: undefined }),
        })
        await clearBillingSubmission(storageKey, submitted.idempotencyKey)
      }
      onSaved()
      panel.close()
    } catch (reason) {
      let message = errorMessage(
        reason,
        recurring
          ? "Could not save the schedule."
          : "Could not save the invoice.",
      )
      const refused = submissionRefused(reason, !active)
      try {
        if (submitted) {
          if (refused) await reopen(submitted)
          else onSaved()
        } else if (recurring && !schedule) {
          if (!refused) {
            onSaved()
            if (!(reason instanceof ApiError) || reason.status >= 500)
              message +=
                " The schedule may already be saved. Saving again won't create a second one."
          }
        } else if (
          !isCreate &&
          reason instanceof ApiError &&
          reason.status === 409
        ) {
          message = (await reviewLatest()) ?? message
          onSaved()
        }
      } catch {
        message = submitted
          ? "Could not clear the saved submission. Reopen the form to review it."
          : `${message} The latest details could not be loaded. Copy what you typed, then reopen this form.`
      }
      setError(message)
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  async function editSubmission() {
    if (!active || submitting.current) return
    submitting.current = true
    setPending(true)
    setError("")
    try {
      await reopen(active)
      setNotice(
        "An earlier attempt may already have created this invoice. Check the invoice list before saving again.",
      )
      onSaved()
    } catch {
      setError("Could not reopen the saved invoice.")
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  async function discard() {
    if (!active || submitting.current) return
    submitting.current = true
    setPending(true)
    try {
      await clearBillingSubmission(storageKey, active.idempotencyKey)
      setDiscarding(false)
      onSaved()
      panel.close()
    } catch {
      setDiscarding(false)
      setError("Could not discard the saved invoice.")
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  const quote = selected?.workflow?.quotations[0]
  const currency = quote?.currency ?? selected?.currency ?? "PHP"
  return (
    <>
      <SidePanel
        open={panel.open}
        onOpenChange={panel.onOpenChange}
        dismissible={false}
        busy={pending}
      >
        <SidePanelHeader
          eyebrow={recurring ? "Recurring Billing" : "Invoice draft"}
          title={
            recurring
              ? schedule
                ? "Edit recurring schedule"
                : "Create recurring schedule"
              : !isCreate
                ? "Edit draft"
                : source.replacesInvoiceId
                  ? "Create replacement invoice"
                  : "Create invoice"
          }
          description={
            recurring
              ? "Generate a draft each billing cycle."
              : "Save invoice details as a draft."
          }
        />
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SidePanelBody density="compact">
            {saved.error && <Alert>{saved.error}</Alert>}
            {active ? (
              <div className="grid gap-2">
                <p className="font-medium">{active.description}</p>
                <p>
                  Retry this saved submission to recover the original invoice if
                  it was created.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  disabled={pending}
                  onClick={() => void editSubmission()}
                >
                  Edit saved details
                </Button>
              </div>
            ) : (
              <>
                {notice && <Alert variant="info">{notice}</Alert>}
                {!schedule && (
                  <>
                    <SearchField
                      label="Search service requests"
                      placeholder="Search requests"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value)
                        setPage(1)
                        setSelected(null)
                        setProjectId("")
                      }}
                    />
                    {requests.error && <Alert>{requests.error}</Alert>}
                    <FilterSelect
                      fitOptions
                      label="Service request"
                      value={selected?.id ?? ""}
                      placeholder={
                        requests.loading
                          ? "Loading requests…"
                          : "Choose a service request"
                      }
                      options={[
                        ...(selected &&
                        !(requests.data?.rows ?? []).some(
                          (item) => item.id === selected.id,
                        )
                          ? [selected]
                          : []),
                        ...(requests.data?.rows ?? []),
                      ].map((item) => ({
                        value: item.id,
                        label: `${item.client.fullName || item.client.email} · ${item.referenceNumber || item.title}`,
                      }))}
                      onChange={(id) => {
                        setSelected(
                          requests.data?.rows.find((item) => item.id === id) ??
                            selected,
                        )
                        if (id !== selected?.id) setProjectId("")
                      }}
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={page <= 1 || requests.loading}
                        onClick={() => setPage(page - 1)}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          requests.loading ||
                          page * (requests.data?.pageSize ?? 10) >=
                            (requests.data?.total ?? 0)
                        }
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </Button>
                    </div>
                    {quote && (
                      <p>
                        Accepted quotation: {quote.currency} {quote.total}.
                        Invoice total can differ.
                      </p>
                    )}
                    {settings.data?.configuration.defaultTerms && (
                      <p>
                        Default terms:{" "}
                        {settings.data.configuration.defaultTerms}
                      </p>
                    )}
                    {!recurring && selected?.project && (
                      <FilterSelect
                        fitOptions
                        label="Project"
                        value={projectId}
                        options={[
                          { value: "", label: "No project" },
                          {
                            value: selected.project.id,
                            label: selected.project.name,
                          },
                        ]}
                        onChange={setProjectId}
                      />
                    )}
                  </>
                )}
                <label htmlFor="draft-description">Description</label>
                <FormTextarea
                  id="draft-description"
                  required
                  maxLength={4000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
                {items.length > 0 ? (
                  <SidePanelSection title="Invoice items">
                    {items.map((item, index) => (
                      <div
                        key={index}
                        className="grid gap-2 border-b border-border pb-3"
                      >
                        <label htmlFor={`item-description-${index}`}>
                          Item {index + 1} description
                        </label>
                        <FormInput
                          id={`item-description-${index}`}
                          required
                          maxLength={300}
                          value={item.description}
                          onChange={(event) =>
                            setItems(
                              items.map((row, i) =>
                                i === index
                                  ? { ...row, description: event.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                        <label htmlFor={`item-quantity-${index}`}>
                          Quantity
                        </label>
                        <FormInput
                          id={`item-quantity-${index}`}
                          type="number"
                          min="1"
                          max="10000"
                          step="1"
                          required
                          value={item.quantity}
                          onChange={(event) =>
                            setItems(
                              items.map((row, i) =>
                                i === index
                                  ? { ...row, quantity: event.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                        <label htmlFor={`item-price-${index}`}>
                          Unit price ({currency})
                        </label>
                        <MoneyInput
                          id={`item-price-${index}`}
                          value={item.unitPrice}
                          requirePositive
                          onValueChange={(value) =>
                            setItems(
                              items.map((row, i) =>
                                i === index
                                  ? { ...row, unitPrice: value }
                                  : row,
                              ),
                            )
                          }
                        />
                        {items.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setItems(items.filter((_, i) => i !== index))
                            }
                          >
                            Remove item {index + 1}
                          </Button>
                        )}
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={items.length >= 30}
                      onClick={() =>
                        setItems([
                          ...items,
                          { description: "", quantity: "1", unitPrice: "" },
                        ])
                      }
                    >
                      Add item
                    </Button>
                    <div className="grid gap-2">
                      <label htmlFor="draft-discount">
                        Discount ({currency})
                      </label>
                      <MoneyInput
                        id="draft-discount"
                        value={discount}
                        onValueChange={setDiscount}
                      />
                      <label htmlFor="draft-tax">Tax rate (%)</label>
                      <FormInput
                        id="draft-tax"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={taxRate}
                        onChange={(event) => setTaxRate(event.target.value)}
                      />
                      {preview && (
                        <p>
                          Subtotal {money(preview.subtotal, currency)} · Tax{" "}
                          {money(preview.tax, currency)} · Total{" "}
                          {money(preview.total, currency)}
                        </p>
                      )}
                      <p>
                        The server verifies the final total after discount and
                        tax.
                      </p>
                    </div>
                  </SidePanelSection>
                ) : (
                  <>
                    <label htmlFor="draft-total">Total ({currency})</label>
                    <MoneyInput
                      id="draft-total"
                      value={total}
                      onValueChange={setTotal}
                      requirePositive
                    />
                  </>
                )}
                <label htmlFor="draft-issue">
                  {recurring ? "Start date" : "Issue date"}
                </label>
                <DateInput
                  id="draft-issue"
                  required
                  value={issueDate}
                  onChange={(event) => setIssueDate(event.target.value)}
                />
                <label htmlFor="draft-due">
                  {recurring ? "End date (optional)" : "Due date"}
                </label>
                <DateInput
                  id="draft-due"
                  required={!recurring}
                  min={issueDate || undefined}
                  value={recurring ? dueDate : dueDate || suggestedDue}
                  onChange={(event) => setDueDate(event.target.value)}
                />
                {recurring && (
                  <>
                    <label htmlFor="recurring-day">Monthly billing day</label>
                    <FormInput
                      id="recurring-day"
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={billingDay}
                      onChange={(event) => setBillingDay(event.target.value)}
                    />
                    <label htmlFor="recurring-due-days">
                      Days until payment is due
                    </label>
                    <FormInput
                      id="recurring-due-days"
                      type="number"
                      min={0}
                      max={365}
                      required
                      value={dueDays}
                      onChange={(event) => setDueDays(event.target.value)}
                    />
                    <label htmlFor="recurring-terms">Payment terms</label>
                    <FormTextarea
                      id="recurring-terms"
                      aria-describedby="recurring-terms-hint"
                      maxLength={2000}
                      value={paymentTerms}
                      onChange={(event) => setPaymentTerms(event.target.value)}
                    />
                    <p
                      id="recurring-terms-hint"
                      className="text-xs text-muted-foreground"
                    >
                      Leave blank to use the default terms.
                    </p>
                  </>
                )}
              </>
            )}
            {error && (
              <div ref={errorRef}>
                <Alert>{error}</Alert>
              </div>
            )}
          </SidePanelBody>
          <SidePanelFooter>
            <SidePanelButton
              variant="secondary"
              type="button"
              onClick={() => panel.close()}
              disabled={pending}
            >
              {active ? "Close" : "Cancel"}
            </SidePanelButton>
            {active && (
              <SidePanelButton
                variant="secondary"
                type="button"
                disabled={pending}
                onClick={() => setDiscarding(true)}
              >
                Discard saved submission
              </SidePanelButton>
            )}
            <SidePanelButton type="submit" disabled={pending || !ready}>
              {pending
                ? "Saving…"
                : active
                  ? "Retry draft"
                  : recurring
                    ? "Save schedule"
                    : "Save draft"}
            </SidePanelButton>
          </SidePanelFooter>
        </form>
      </SidePanel>
      {discarding && (
        <ConfirmationDialog
          title="Discard saved invoice submission?"
          subject={active?.description ?? ""}
          description="An invoice already created by this submission will remain in the invoice list."
          confirmLabel="Discard saved submission"
          pendingLabel="Discarding…"
          pending={pending}
          onClose={() => setDiscarding(false)}
          onConfirm={() => void discard()}
        />
      )}
    </>
  )
}
