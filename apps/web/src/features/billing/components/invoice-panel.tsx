"use client"
import { useState, type FormEvent } from "react"
import {
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  DetailList,
  DetailItem,
  SidePanelSection,
  SidePanelFooter,
  SidePanelButton,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Pill } from "@/components/ui/pill"
import { day, invoiceStatus, money } from "../model/format"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert } from "@/components/ui/alert"
import { MoneyInput } from "@/components/ui/money-input"
import { DateInput } from "@/components/ui/date-input"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { ApiError, apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { FilterSelect } from "@/components/ui/filter-select"
import { InvoiceDeliveryHistory } from "./invoice-delivery-history"
import { InvoiceCollectionScheduleSection } from "./invoice-collection-schedule-section"
import { InvoicePdfDownload } from "./invoice-pdf-download"
import type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"

// The API rejects payment dates after today's date in Manila.
const manilaToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(
    new Date(),
  )

export type BillingInvoice = {
  id: string
  requestId: string
  quotationId: string | null
  invoiceNumber: string
  description: string
  itemization?: {
    items: {
      description: string
      quantity: number
      unitPrice: string
      lineTotal: string
    }[]
    subtotal: string
    discount: string
    taxRate: string
    tax: string
    total: string
  } | null
  version: number
  status: "DRAFT" | "ISSUED" | "CANCELLED"
  issueDate: string
  dueDate: string
  client: { fullName: string | null; email: string }
  request: {
    title: string
    service?: { name: string }
    referenceNumber: string | null
    status: ServiceRequestStatus
    project: { id: string; name: string } | null
  }
  projectId: string | null
  projectName?: string | null
  total: string
  collected: string
  outstanding: string
  displayStatus: string
  payments: {
    id: string
    amount: string
    paidAt: string
    reference: string | null
    methodLabel: string | null
    note: string | null
  }[]
  workflowPayment: {
    amount: string
    refundedAmount?: string
    reference: string | null
  } | null
}
export function InvoicePanel({
  invoice: openedInvoice,
  canManage,
  onClose,
  onChanged,
  onEdit,
  onReplace,
}: {
  invoice: BillingInvoice
  canManage: boolean
  onClose: () => void
  onChanged: () => void
  onEdit: (invoice: BillingInvoice) => void
  onReplace: (invoice: BillingInvoice) => void
}) {
  const panel = useSidePanel(onClose)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [refreshedInvoice, setRefreshedInvoice] =
    useState<BillingInvoice | null>(null)
  const invoice = refreshedInvoice ?? openedInvoice
  const [confirmation, setConfirmation] = useState<
    "issue" | "cancel" | "commencement" | null
  >(null)
  const eligible = useAsyncResource(
    (signal) =>
      apiRequest<{
        payment: { id: string; amount: string; reference: string | null } | null
      }>(
        `/api/billing/invoices/${encodeURIComponent(invoice.id)}/commencement`,
        { signal },
      ),
    [invoice.id],
    {
      enabled: canManage && invoice.status === "ISSUED",
      fallbackError: "Could not check commencement payments.",
    },
  )
  const [showPayment, setShowPayment] = useState(false)
  const canRecordPayment =
    canManage &&
    invoice.status === "ISSUED" &&
    invoice.outstanding !== "0.00" &&
    invoice.request.status !== "CLOSED" &&
    invoice.request.status !== "CANCELLED"
  const [amount, setAmount] = useState("")
  const [paidAt, setPaidAt] = useState("")
  const [reference, setReference] = useState("")
  const [note, setNote] = useState("")
  const [methodId, setMethodId] = useState("")
  const methods = useAsyncResource(
    (signal) =>
      apiRequest<{ methods: { id: string; label: string }[] }>(
        "/api/billing/settings",
        { signal },
      ),
    [],
    {
      enabled: canManage && invoice.status === "ISSUED",
      fallbackError: "Could not load payment methods.",
    },
  )
  const [key] = useState(() => crypto.randomUUID())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function send(action: string, body: object) {
    setPending(true)
    setError("")
    try {
      await apiRequest(
        `/api/billing/invoices/${encodeURIComponent(invoice.id)}/${action}`,
        { method: "POST", body: JSON.stringify(body) },
      )
      onChanged()
      panel.close()
    } catch (reason) {
      setError(errorMessage(reason, "Couldn't update this invoice."))
      if (
        action === "cancel" &&
        reason instanceof ApiError &&
        reason.status === 409
      ) {
        onChanged()
        try {
          const { rows } = await apiRequest<{ rows: BillingInvoice[] }>(
            "/api/billing/invoices?" + new URLSearchParams({ id: invoice.id }),
          )
          if (rows[0]) {
            setRefreshedInvoice(rows[0])
            setConfirmation(null)
          }
        } catch {
          setError(
            "Couldn't refresh the invoice. Close it and reopen it to review the latest details.",
          )
        }
      }
    } finally {
      setPending(false)
    }
  }
  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void send("payments", {
      amount,
      paidAt,
      reference,
      note,
      methodId,
      idempotencyKey: key,
    })
  }
  const status = invoiceStatus(invoice.displayStatus)
  const rows = [
    ["Service request", invoice.request.title],
    [
      "Project",
      invoice.projectId
        ? (invoice.projectName ??
          (invoice.request.project?.id === invoice.projectId
            ? invoice.request.project.name
            : "Project"))
        : "None",
    ],
    ["Description", invoice.description],
    ["Issue date", day(invoice.issueDate)],
  ]
  const details = (
    <>
      <DetailList layout="summary">
        <DetailItem label="Outstanding" emphasis>
          {money(invoice.outstanding)}
        </DetailItem>
        <DetailItem label="Due date">{day(invoice.dueDate)}</DetailItem>
        <DetailItem label="Total">{money(invoice.total)}</DetailItem>
        <DetailItem label="Collected">{money(invoice.collected)}</DetailItem>
      </DetailList>
      {(invoice.status === "ISSUED" || invoice.status === "DRAFT") && (
        <SidePanelSection title="Invoice document">
          <InvoicePdfDownload
            path={`/api/billing/invoices/${encodeURIComponent(invoice.id)}/pdf`}
            number={invoice.invoiceNumber}
            open={previewOpen}
            onOpenChange={setPreviewOpen}
          />
        </SidePanelSection>
      )}
      {canManage &&
        invoice.status === "CANCELLED" &&
        invoice.payments.length === 0 &&
        !invoice.workflowPayment && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onReplace(invoice)
              panel.close()
            }}
          >
            Create replacement invoice
          </Button>
        )}
      {invoice.itemization && (
        <SidePanelSection title="Invoice items">
          {invoice.itemization.items.map((item, index) => (
            <p key={index}>
              {item.description} · {item.quantity} × ₱{item.unitPrice} = ₱
              {item.lineTotal}
            </p>
          ))}
          <p>
            Subtotal: ₱{invoice.itemization.subtotal} · Discount: ₱
            {invoice.itemization.discount}
          </p>
          <p>
            Tax ({invoice.itemization.taxRate}%): ₱{invoice.itemization.tax}
          </p>
        </SidePanelSection>
      )}
      <DetailList layout="stacked">
        {rows.map(([label, value]) => (
          <DetailItem key={label} label={label}>
            {value}
          </DetailItem>
        ))}
      </DetailList>
      {invoice.status === "ISSUED" && (
        <InvoiceCollectionScheduleSection
          key={invoice.id}
          invoiceId={invoice.id}
          canManage={canManage && Number(invoice.outstanding) > 0}
          today={manilaToday()}
          onChanged={onChanged}
        />
      )}
      <SidePanelSection title="Payment history">
        {invoice.workflowPayment && (
          <p>
            Commencement payment: ₱{invoice.workflowPayment.amount}{" "}
            {invoice.workflowPayment.reference}
          </p>
        )}
        {Number(invoice.workflowPayment?.refundedAmount ?? 0) > 0 && (
          <p>Commencement refund: ₱{invoice.workflowPayment?.refundedAmount}</p>
        )}
        {invoice.payments.length ? (
          <ul>
            {invoice.payments.map((payment) => (
              <li key={payment.id}>
                ₱{payment.amount} · {payment.paidAt.slice(0, 10)}{" "}
                {payment.reference} {payment.methodLabel} {payment.note}
              </li>
            ))}
          </ul>
        ) : (
          !invoice.workflowPayment && (
            <p className="text-sm text-muted-foreground">
              No payments recorded.
            </p>
          )
        )}
      </SidePanelSection>
      {canManage && invoice.status === "DRAFT" && (
        <Button
          variant="outline"
          onClick={() => panel.close(() => onEdit(invoice))}
        >
          Edit draft
        </Button>
      )}
      {canManage && invoice.status === "DRAFT" && (
        <Button variant="brand" onClick={() => setConfirmation("issue")}>
          Issue invoice
        </Button>
      )}
      {canRecordPayment && (
        <Button variant="brand" onClick={() => setShowPayment(true)}>
          Record payment
        </Button>
      )}
      {canManage &&
        invoice.status !== "CANCELLED" &&
        (!invoice.workflowPayment ||
          Number(invoice.workflowPayment.refundedAmount ?? 0) >=
            Number(invoice.workflowPayment.amount)) &&
        !invoice.payments.length && (
          <Button variant="outline" onClick={() => setConfirmation("cancel")}>
            Cancel invoice
          </Button>
        )}
      {showPayment && canRecordPayment && (
        <form className="grid gap-3" onSubmit={submitPayment}>
          <label htmlFor="invoice-payment-amount">Amount (PHP)</label>
          <MoneyInput
            id="invoice-payment-amount"
            value={amount}
            onValueChange={setAmount}
            requirePositive
          />
          <label htmlFor="invoice-payment-date">Payment date</label>
          <DateInput
            id="invoice-payment-date"
            required
            max={manilaToday()}
            value={paidAt}
            onChange={(event) => setPaidAt(event.target.value)}
          />
          <label htmlFor="invoice-payment-reference">
            Reference (optional)
          </label>
          <FormInput
            id="invoice-payment-reference"
            maxLength={300}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
          />
          <FilterSelect
            adaptiveWidth
            label="Payment method"
            value={methodId}
            options={[
              { value: "", label: "No method specified" },
              ...(methods.data?.methods ?? []).map((method) => ({
                value: method.id,
                label: method.label,
              })),
            ]}
            onChange={setMethodId}
          />
          {methods.error && <Alert>{methods.error}</Alert>}
          <label htmlFor="invoice-payment-note">Note (optional)</label>
          <FormTextarea
            id="invoice-payment-note"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" variant="brand" disabled={pending}>
            {pending ? "Saving…" : "Save payment"}
          </Button>
        </form>
      )}
      {canManage && eligible.data?.payment && (
        <Button
          variant="outline"
          onClick={() => setConfirmation("commencement")}
        >
          Apply commencement payment (₱{eligible.data.payment.amount})
        </Button>
      )}
      {eligible.error && <Alert>{eligible.error}</Alert>}
      {error && !confirmation && <Alert>{error}</Alert>}
    </>
  )
  return (
    <>
      <SidePanel
        open={panel.open}
        onOpenChange={panel.onOpenChange}
        busy={pending}
        onEscapeKeyDown={(event) => {
          if (previewOpen) {
            event.preventDefault()
            setPreviewOpen(false)
          }
        }}
      >
        <SidePanelHeader
          title={invoice.invoiceNumber}
          eyebrow="Invoice"
          description={invoice.client.fullName || invoice.client.email}
          meta={<Pill tone={status.tone}>{status.label}</Pill>}
          wrapTitle
          wrapDescription
        />
        <SidePanelBody density="compact">
          {invoice.status === "ISSUED" ? (
            <Tabs defaultValue="details" className="min-w-0">
              <TabsList
                aria-label="Invoice sections"
                variant="underline"
                className="-mx-6 -mt-5 w-auto max-[560px]:-mx-5"
              >
                <TabsTrigger value="details" variant="underline">
                  Details
                </TabsTrigger>
                <TabsTrigger value="delivery" variant="underline">
                  Delivery
                </TabsTrigger>
              </TabsList>
              <TabsContent
                value="details"
                className="mt-4 gap-4 data-[state=active]:grid"
              >
                {details}
              </TabsContent>
              <TabsContent value="delivery" className="mt-4">
                <InvoiceDeliveryHistory
                  invoiceId={invoice.id}
                  canManage={canManage}
                />
              </TabsContent>
            </Tabs>
          ) : (
            details
          )}
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            disabled={pending}
            onClick={() => panel.close()}
          >
            Close
          </SidePanelButton>
        </SidePanelFooter>
      </SidePanel>
      {confirmation && (
        <ConfirmationDialog
          title={
            confirmation === "issue"
              ? "Issue invoice?"
              : confirmation === "commencement"
                ? "Apply commencement payment?"
                : "Cancel invoice?"
          }
          subject={invoice.invoiceNumber}
          description={
            confirmation === "issue"
              ? "Issued invoice details cannot be edited."
              : confirmation === "commencement"
                ? "Apply this verified payment to the invoice balance."
                : "Cancellation is final."
          }
          confirmLabel={
            confirmation === "issue"
              ? "Issue invoice"
              : confirmation === "commencement"
                ? "Apply payment"
                : "Cancel invoice"
          }
          pendingLabel="Saving…"
          pending={pending}
          destructive={confirmation === "cancel"}
          error={error}
          onClose={() => {
            setConfirmation(null)
            setError("")
          }}
          onConfirm={() =>
            void send(
              confirmation,
              confirmation === "commencement"
                ? { workflowPaymentId: eligible.data?.payment?.id }
                : { version: invoice.version },
            )
          }
        />
      )}
    </>
  )
}
