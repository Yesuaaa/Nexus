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
import { day, invoiceStatus, money as formatMoney } from "../model/format"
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
import { PaymentEvidence } from "./payment-evidence"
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
  currency: string
  currencyOnHold?: boolean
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
    currency?: string | null
    status: ServiceRequestStatus
    project: { id: string; name: string } | null
  }
  /** Set (even if blank) on drafts a recurring schedule generated. */
  recurringTerms?: string | null
  projectId: string | null
  projectName?: string | null
  total: string
  collected: string
  outstanding: string
  payableBalance?: string
  bookingClosed?: boolean
  displayStatus: string
  payments: {
    id: string
    amount: string
    paidAt: string
    reference: string | null
    methodLabel: string | null
    note: string | null
    commencementCredit?: boolean
  }[]
  workflowPayment: {
    amount: string
    refundedAmount?: string
    reference: string | null
  } | null
  /** Live Xendit captures that were held for review on this invoice. */
  heldCaptures?: HeldCapture[]
  /** A live Xendit checkout on this invoice may still capture. */
  checkoutPending?: boolean
  hasPostedCollections?: boolean
  hasNetCollections?: boolean
}

type HeldCapture = {
  id: string
  paymentId: string | null
  status: "EXCEPTION" | "REFUNDED" | "SUCCEEDED"
  reason: string | null
  capturedAt: string | null
  captured: string
  refunded: string
  remaining: string
  applied: string
  refunds: { id: string; amount: string; refundedAt: string }[]
}

const heldCaptureStatus: Record<HeldCapture["status"], string> = {
  EXCEPTION: "Held for review",
  REFUNDED: "Refunded in full",
  SUCCEEDED: "Applied to invoice",
}

export function InvoicePanel({
  invoice: openedInvoice,
  canManage,
  canCreate = false,
  onClose,
  onChanged,
  onEdit,
  onReplace,
}: {
  invoice: BillingInvoice
  canManage: boolean
  /** A replacement is a new invoice, so it needs the create permission. */
  canCreate?: boolean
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
  const money = (value: string) => formatMoney(value, invoice.currency)
  const [confirmation, setConfirmation] = useState<
    "issue" | "cancel" | "commencement" | "apply" | null
  >(null)
  const [applyTarget, setApplyTarget] = useState<HeldCapture | null>(null)
  const heldCaptures = invoice.heldCaptures ?? []
  // A held capture blocks other payments and cancellation until it is
  // applied to the invoice or refunded in Xendit.
  const captureHeld = heldCaptures.some(
    (capture) => capture.status === "EXCEPTION",
  )
  const requestOpen =
    invoice.request.status !== "CLOSED" &&
    invoice.request.status !== "CANCELLED"
  // A recurring draft must stay linked to its original request.
  const canMoveDraft = invoice.recurringTerms == null
  // The API refuses to apply a held capture once its request is closed or
  // cancelled, or while another live checkout may still capture.
  const canApplyHeld =
    canManage &&
    invoice.status === "ISSUED" &&
    requestOpen &&
    !invoice.checkoutPending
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
  // The API refuses other payments and cancellation in both cases.
  const cardPaymentOpen = captureHeld || Boolean(invoice.checkoutPending)
  const payableBalance = invoice.payableBalance ?? invoice.outstanding
  const canRecordPayment =
    canManage &&
    !cardPaymentOpen &&
    !invoice.currencyOnHold &&
    invoice.status === "ISSUED" &&
    Number(payableBalance) > 0 &&
    requestOpen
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
      if (reason instanceof ApiError && reason.status === 409) {
        onChanged()
        eligible.retry()
        try {
          const { rows } = await apiRequest<{ rows: BillingInvoice[] }>(
            "/api/billing/invoices?" + new URLSearchParams({ id: invoice.id }),
          )
          if (rows[0]) {
            if (rows[0].version !== invoice.version)
              setError(
                "Invoice changed by someone else. The latest details are shown. Review them, then try again.",
              )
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
  const status = invoiceStatus(
    invoice.displayStatus,
    invoice.currencyOnHold,
    !requestOpen,
  )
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
      {!requestOpen && invoice.status === "ISSUED" && (
        <Alert>Payment collection is closed for this booking.</Alert>
      )}
      {requestOpen && invoice.currencyOnHold && (
        <Alert>
          Payment is on hold because the invoice currency differs from the
          agreed booking currency. Reconcile the invoice with the booking before
          collecting payment.
        </Alert>
      )}
      {requestOpen &&
        !invoice.currencyOnHold &&
        invoice.status === "ISSUED" &&
        Number(payableBalance) < Number(invoice.outstanding) && (
          <Alert>
            The accepted quotation limits what can be collected to{" "}
            {money(payableBalance)}. Review the remaining invoice balance in
            Billing.
          </Alert>
        )}
      <DetailList layout="summary">
        <DetailItem label="Payable balance" emphasis>
          {money(payableBalance)}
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
      {canCreate &&
        requestOpen &&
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
              {item.description} · {item.quantity} × {money(item.unitPrice)} ={" "}
              {money(item.lineTotal)}
            </p>
          ))}
          <p>
            Subtotal: {money(invoice.itemization.subtotal)} · Discount:{" "}
            {money(invoice.itemization.discount)}
          </p>
          <p>
            Tax ({invoice.itemization.taxRate}%):{" "}
            {money(invoice.itemization.tax)}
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
          canManage={
            canManage &&
            !invoice.currencyOnHold &&
            requestOpen &&
            Number(payableBalance) > 0
          }
          today={manilaToday()}
          onChanged={onChanged}
        />
      )}
      {heldCaptures.length > 0 && (
        <SidePanelSection title="Held card payments">
          {captureHeld && (
            <Alert>
              {!requestOpen
                ? "A card payment captured by Xendit is held for review. The service request is closed or cancelled, so the payment can no longer be applied to this invoice: refund it in Xendit."
                : invoice.checkoutPending
                  ? "A card payment captured by Xendit is held for review, and another card checkout on this invoice is still in progress. Apply the held payment once that checkout finishes, or refund it in Xendit."
                  : "A card payment captured by Xendit is held for review. Apply it to this invoice, or refund it in Xendit, before recording other payments or cancelling the invoice."}
            </Alert>
          )}
          <ul aria-label="Held card payments" className="grid gap-3 pl-0">
            {heldCaptures.map((capture) => (
              <li key={capture.id} className="grid list-none gap-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>{heldCaptureStatus[capture.status]}</span>
                  <span className="tabular-nums">
                    {money(capture.captured)}
                  </span>
                </div>
                <p className="break-words text-xs text-muted-foreground">
                  {[
                    capture.capturedAt
                      ? `Captured ${day(capture.capturedAt, "Asia/Manila")}`
                      : null,
                    capture.paymentId,
                    capture.reason,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="text-xs">
                  Refunded {money(capture.refunded)} ·{" "}
                  {capture.status === "SUCCEEDED"
                    ? `Applied ${money(capture.applied)}`
                    : `Still held ${money(capture.remaining)}`}
                </p>
                {capture.refunds.map((refund) => (
                  <p
                    key={refund.id}
                    className="break-words text-xs text-muted-foreground"
                  >
                    Xendit refund {money(refund.amount)} ·{" "}
                    {day(refund.refundedAt, "Asia/Manila")} · {refund.id}
                  </p>
                ))}
                {canApplyHeld &&
                  !invoice.currencyOnHold &&
                  capture.status === "EXCEPTION" &&
                  (Number(capture.remaining) > Number(invoice.outstanding) ? (
                    <p className="text-xs">
                      This is more than the {money(invoice.outstanding)}{" "}
                      outstanding, so it can&apos;t be applied as it is. Refund
                      the extra amount in Xendit first.
                    </p>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setApplyTarget(capture)
                        setConfirmation("apply")
                      }}
                    >
                      Apply {money(capture.remaining)} to invoice
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
        </SidePanelSection>
      )}
      <SidePanelSection title="Payment history">
        {invoice.workflowPayment && (
          <p>
            Commencement payment: {money(invoice.workflowPayment.amount)}{" "}
            {invoice.workflowPayment.reference}
          </p>
        )}
        {invoice.workflowPayment && (
          <PaymentEvidence
            metadataPath={`/api/billing/invoices/${encodeURIComponent(invoice.id)}/payment-evidence`}
          />
        )}
        {Number(invoice.workflowPayment?.refundedAmount ?? 0) > 0 && (
          <p>
            Commencement refund:{" "}
            {money(invoice.workflowPayment?.refundedAmount ?? "0")}
          </p>
        )}
        {invoice.payments.length ? (
          <ul>
            {invoice.payments.map((payment) => (
              <li key={payment.id}>
                {Number(payment.amount) < 0 && "Refund "}
                {money(payment.amount)} · {payment.paidAt.slice(0, 10)}{" "}
                {payment.reference} {payment.methodLabel} {payment.note}
                {Number(payment.amount) > 0 && !payment.commencementCredit && (
                  <PaymentEvidence
                    acknowledgmentPath={`/api/billing/invoices/${encodeURIComponent(invoice.id)}/payments/${encodeURIComponent(payment.id)}/acknowledgment`}
                  />
                )}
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
      {canManage && invoice.status === "DRAFT" && !requestOpen && (
        <p className="text-sm text-muted-foreground">
          {canMoveDraft
            ? "The service request is closed or cancelled, so this draft can't be issued. Edit it to choose another request, or cancel it."
            : "The service request is closed or cancelled, so this draft can't be edited or issued. You can cancel it."}
        </p>
      )}
      {canManage &&
        invoice.status === "DRAFT" &&
        (requestOpen || canMoveDraft) && (
          <Button
            variant="outline"
            onClick={() => panel.close(() => onEdit(invoice))}
          >
            Edit draft
          </Button>
        )}
      {canManage && invoice.status === "DRAFT" && requestOpen && (
        <Button variant="brand" onClick={() => setConfirmation("issue")}>
          Issue invoice
        </Button>
      )}
      {canManage &&
        invoice.status === "ISSUED" &&
        invoice.checkoutPending &&
        !captureHeld && (
          <p className="text-sm text-muted-foreground">
            A card checkout on this invoice is still in progress. You can record
            other payments or cancel the invoice once it finishes.
          </p>
        )}
      {canRecordPayment && (
        <Button variant="brand" onClick={() => setShowPayment(true)}>
          Record payment
        </Button>
      )}
      {canManage &&
        !cardPaymentOpen &&
        invoice.status !== "CANCELLED" &&
        (!invoice.workflowPayment ||
          Number(invoice.workflowPayment.refundedAmount ?? 0) >=
            Number(invoice.workflowPayment.amount)) &&
        !(
          invoice.hasNetCollections ??
          invoice.hasPostedCollections ??
          invoice.payments.length > 0
        ) && (
          <Button variant="outline" onClick={() => setConfirmation("cancel")}>
            Cancel invoice
          </Button>
        )}
      {showPayment && canRecordPayment && (
        <form className="grid gap-3" onSubmit={submitPayment}>
          <label htmlFor="invoice-payment-amount">
            Amount ({invoice.currency || "PHP"})
          </label>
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
            aria-describedby="invoice-payment-reference-hint"
            maxLength={300}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
          />
          <p
            id="invoice-payment-reference-hint"
            className="text-xs text-muted-foreground"
          >
            Each receipt reference can be recorded once. If one transfer pays
            several invoices, give each part its own suffix (for example
            BDO-555-A and BDO-555-B).
          </p>
          <FilterSelect
            fitOptions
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
      {canManage && !cardPaymentOpen && eligible.data?.payment && (
        <Button
          variant="outline"
          onClick={() => setConfirmation("commencement")}
        >
          Apply commencement payment ({money(eligible.data.payment.amount)})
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
                  canManage={
                    canManage && requestOpen && !invoice.currencyOnHold
                  }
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
                : confirmation === "apply"
                  ? "Apply held card payment?"
                  : "Cancel invoice?"
          }
          subject={invoice.invoiceNumber}
          description={
            confirmation === "issue"
              ? "Issued invoice details cannot be edited."
              : confirmation === "commencement"
                ? "Apply this verified payment to the invoice balance."
                : confirmation === "apply" && applyTarget
                  ? `Record ${money(applyTarget.remaining)} (captured ${money(applyTarget.captured)} less ${money(applyTarget.refunded)} refunded) as a Xendit payment on this invoice. Nexus first checks the payment with Xendit and also deducts any refund not yet shown here. Later Xendit refunds reverse it.`
                  : "Cancellation is final."
          }
          confirmLabel={
            confirmation === "issue"
              ? "Issue invoice"
              : confirmation === "commencement" || confirmation === "apply"
                ? "Apply payment"
                : "Cancel invoice"
          }
          pendingLabel="Saving…"
          pending={pending}
          destructive={confirmation === "cancel"}
          error={error}
          onClose={() => {
            setConfirmation(null)
            setApplyTarget(null)
            setError("")
          }}
          onConfirm={() =>
            void (confirmation === "apply"
              ? applyTarget &&
                send(
                  `checkouts/${encodeURIComponent(applyTarget.id)}/apply`,
                  {},
                )
              : send(
                  confirmation,
                  confirmation === "commencement"
                    ? { workflowPaymentId: eligible.data?.payment?.id }
                    : { version: invoice.version },
                ))
          }
        />
      )}
    </>
  )
}
