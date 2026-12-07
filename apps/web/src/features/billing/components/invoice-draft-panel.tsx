"use client"
import { useRef, useState, type FormEvent } from "react"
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
import { apiRequest } from "@/features/auth/api/auth-api"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import type { BillingInvoice } from "./invoice-panel"
import {
  clearBillingSubmission,
  readBillingSubmission,
  saveBillingSubmission,
} from "../model/expense-submission"

type BillingRequest = {
  id: string
  title: string
  referenceNumber: string | null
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
type InvoiceSubmission = Record<string, unknown> & {
  idempotencyKey: string
  description: string
}
export function InvoiceDraftPanel({
  invoice,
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
  const schedule = recurring?.schedule
  const [billingDay, setBillingDay] = useState(
    String(schedule?.billingDay ?? 1),
  )
  const [dueDays, setDueDays] = useState(String(schedule?.dueDays ?? 30))
  const [paymentTerms, setPaymentTerms] = useState(schedule?.paymentTerms ?? "")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<BillingRequest | null>(() =>
    schedule
      ? { ...schedule.request, client: schedule.client, workflow: null }
      : invoice
        ? {
            id: invoice.requestId,
            title: invoice.request.title,
            referenceNumber: invoice.request.referenceNumber,
            client: invoice.client,
            project: invoice.request.project,
            workflow: null,
          }
        : null,
  )
  const [projectId, setProjectId] = useState(invoice?.projectId ?? "")
  const [description, setDescription] = useState(
    schedule?.description ?? invoice?.description ?? "",
  )
  const [total, setTotal] = useState(invoice?.total ?? "")
  const [items, setItems] = useState(
    () =>
      (schedule?.template ?? invoice?.itemization)?.items.map(
        ({ description, quantity, unitPrice }) => ({
          description,
          quantity: String(quantity),
          unitPrice,
        }),
      ) ??
      (invoice && !replacement
        ? []
        : [
            {
              description: invoice?.description ?? "",
              quantity: "1",
              unitPrice: invoice?.total ?? "",
            },
          ]),
  )
  const [discount, setDiscount] = useState(
    schedule?.template.discount ?? invoice?.itemization?.discount ?? "0",
  )
  const [taxRate, setTaxRate] = useState(
    schedule?.template.taxRate ?? invoice?.itemization?.taxRate ?? "0",
  )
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
  const [issueDate, setIssueDate] = useState(
    schedule?.startDate.slice(0, 10) ?? invoice?.issueDate.slice(0, 10) ?? "",
  )
  const [dueDate, setDueDate] = useState(
    schedule?.endDate?.slice(0, 10) ?? invoice?.dueDate.slice(0, 10) ?? "",
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [submission, setSubmission] = useState<InvoiceSubmission | null>()
  const [discarding, setDiscarding] = useState(false)
  const submitting = useRef(false)
  const isCreate = !recurring && (!invoice || replacement)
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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !ready) return
    const requestId = selected?.id
    if (!active && !requestId) {
      setError("Select a service request.")
      return
    }
    setError("")
    submitting.current = true
    setPending(true)
    let submitted = active
    try {
      if (!submitted) {
        const fields = {
          requestId,
          projectId: projectId || null,
          quotationId:
            invoice && requestId === invoice.requestId
              ? invoice.quotationId
              : null,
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
              }
            : { issueDate, dueDate: dueDate || suggestedDue }),
          ...(invoice && !replacement ? { version: invoice.version } : {}),
          ...(invoice && replacement ? { replacesInvoiceId: invoice.id } : {}),
        }
        if (isCreate) {
          const next = { ...fields, idempotencyKey: crypto.randomUUID() }
          try {
            await saveBillingSubmission(storageKey, next)
          } catch {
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
          body: JSON.stringify(submitted),
        })
        await clearBillingSubmission(storageKey, submitted.idempotencyKey)
      }
      onSaved()
      panel.close()
    } catch (reason) {
      setError(errorMessage(reason, "Could not save the invoice."))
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
  return (
    <>
      <SidePanel
        open={panel.open}
        onOpenChange={panel.onOpenChange}
        busy={pending}
      >
        <SidePanelHeader
          eyebrow={recurring ? "Recurring Billing" : "Invoice draft"}
          title={
            recurring
              ? schedule
                ? "Edit recurring schedule"
                : "Create recurring schedule"
              : replacement
                ? "Create replacement invoice"
                : invoice
                  ? "Edit draft"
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
              </div>
            ) : (
              <>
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
                      adaptiveWidth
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
                        adaptiveWidth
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
                          Unit price (PHP)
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
                      <label htmlFor="draft-discount">Discount (PHP)</label>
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
                        value={taxRate}
                        onChange={(event) => setTaxRate(event.target.value)}
                      />
                      {preview && (
                        <p>
                          Subtotal ₱{preview.subtotal} · Tax ₱{preview.tax} ·
                          Total ₱{preview.total}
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
                    <label htmlFor="draft-total">Total (PHP)</label>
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
                      maxLength={2000}
                      value={paymentTerms}
                      onChange={(event) => setPaymentTerms(event.target.value)}
                    />
                  </>
                )}
              </>
            )}
            {error && <Alert>{error}</Alert>}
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
