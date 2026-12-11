"use client"
import { errorMessage } from "@/lib/error-message"
import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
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
import { InvoicePdfDownload } from "./invoice-pdf-download"
import { PaymentEvidence } from "./payment-evidence"
import { day, invoiceStatus } from "../model/format"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { money as formatMoney } from "../model/format"
import {
  BillingHistoryRow,
  billingHistoryListClass,
} from "./billing-history-row"
import { Alert } from "@/components/ui/alert"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { Button } from "@/components/ui/button"
import {
  hostedCheckoutMessage,
  hostedCheckoutState,
  type InvoiceCheckoutAttempt,
} from "../model/hosted-checkout"

type ClientInvoice = {
  id: string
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
  } | null
  total: string
  collected: string
  outstanding: string
  payableBalance?: string
  bookingClosed?: boolean
  dueDate: string
  displayStatus: string
}
const invoicePath = "/api/request-workflows/billing/invoices"

type InvoiceDetail = ClientInvoice & {
  clientName: string
  service: string
  request: string
  issueDate: string
  paymentTerms: string
  checkoutEnabled?: boolean
  checkoutMode?: "xendit-test" | "xendit-live" | "local-simulator" | null
  checkouts?: InvoiceCheckoutAttempt[]
  commencementAcknowledgmentAvailable?: boolean
  paymentEvidence?: {
    requestId: string
    file: { id: string; name: string; mimeType: string }
  } | null
  payments: {
    id: string
    amount: string
    paidAt: string
    source: string
    method: string | null
    reference: string | null
  }[]
}

export function ClientInvoiceDetails({
  invoice,
  fromLink,
  fromProjectMessages = false,
  onClose,
  refreshInvoices,
}: {
  invoice: Pick<ClientInvoice, "id" | "invoiceNumber" | "currency">
  /** Opened by a link, such as the return from Xendit. */
  fromLink: boolean
  fromProjectMessages?: boolean
  onClose: () => void
  refreshInvoices: () => void
}) {
  const panel = useSidePanel(onClose)
  const path = `${invoicePath}/${encodeURIComponent(invoice.id)}`
  const result = useAsyncResource(
    (signal) => apiRequest<InvoiceDetail>(path, { signal }),
    [path],
    { fallbackError: "Could not load invoice details." },
  )
  const data = result.data
  const payable = data?.payableBalance ?? data?.outstanding
  const money = (value: string) =>
    formatMoney(value, data?.currency ?? invoice.currency)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutError, setCheckoutError] = useState("")
  const [checkoutMessage, setCheckoutMessage] = useState("")
  const hosted =
    data?.checkoutMode === "xendit-test" || data?.checkoutMode === "xendit-live"
  const pending = data?.checkouts?.find(
    (attempt) =>
      attempt.status === "PENDING" &&
      Boolean(attempt.hosted) === hosted &&
      (!hosted || attempt.isTest === (data?.checkoutMode === "xendit-test")),
  )
  const testMode = data?.checkoutMode === "xendit-test"
  const {
    latest: lastHosted,
    underReview,
    refundedAmount,
  } = hostedCheckoutState(data?.checkouts, testMode)
  const returnedCheckout =
    fromLink && hosted ? (pending?.reference ?? null) : null
  const { retry } = result
  // Clients often get back before Xendit tells us about the payment, so ask
  // once instead of showing a paid invoice as unpaid.
  useEffect(() => {
    if (!returnedCheckout) return
    const controller = new AbortController()
    void apiRequest<{ status: string }>(path + "/checkout", {
      method: "POST",
      body: JSON.stringify({ action: "check", reference: returnedCheckout }),
      signal: controller.signal,
    })
      .then(({ status }) => {
        if (controller.signal.aborted) return
        setCheckoutMessage(hostedCheckoutMessage(status, testMode))
        if (status === "checkout" || status === "confirming") return
        refreshInvoices()
        retry()
      })
      .catch(() => {
        // "Check payment status" is still there to try again.
      })
    return () => controller.abort()
  }, [path, refreshInvoices, retry, returnedCheckout, testMode])
  async function checkout(action: "start" | "succeed" | "fail" | "check") {
    setCheckoutBusy(true)
    setCheckoutError("")
    setCheckoutMessage("")
    try {
      const outcome = await apiRequest<{
        status: string
        checkoutUrl?: string
      }>(path + "/checkout", {
        method: "POST",
        body: JSON.stringify({
          action,
          reference: pending?.reference,
          ...(fromProjectMessages ? { fromProjectMessages: true } : {}),
        }),
      })
      if (
        hosted &&
        outcome.status === "checkout" &&
        action === "start" &&
        outcome.checkoutUrl
      ) {
        window.location.assign(outcome.checkoutUrl)
        return
      }
      if (hosted) {
        setCheckoutMessage(hostedCheckoutMessage(outcome.status, testMode))
        refreshInvoices()
      }
      result.retry()
    } catch (error) {
      setCheckoutError(errorMessage(error, "Could not update checkout."))
    } finally {
      setCheckoutBusy(false)
    }
  }
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={invoice.invoiceNumber}
        eyebrow="Invoice"
        description="Invoice details and payment history"
      />
      <SidePanelBody density="compact">
        {result.loading ? (
          <p role="status">Loading invoice details…</p>
        ) : result.error ? (
          <DataTableErrorState message={result.error} onRetry={result.retry} />
        ) : (
          data && (
            <>
              {data.bookingClosed && (
                <Alert>Payment collection is closed for this booking.</Alert>
              )}
              {!data.bookingClosed && data.currencyOnHold && (
                <Alert>
                  Payment is on hold because the invoice currency differs from
                  the agreed booking currency. Contact Billing about this
                  invoice.
                </Alert>
              )}
              {!data.bookingClosed &&
                !data.currencyOnHold &&
                payable !== undefined &&
                Number(payable) < Number(data.outstanding) && (
                  <Alert>
                    Your accepted quotation limits what you owe for this
                    booking. The amount payable on this invoice is{" "}
                    {money(payable)}.
                  </Alert>
                )}
              {hosted && (
                <SidePanelSection title="Xendit checkout">
                  {data.checkoutMode === "xendit-test" && (
                    <p className="text-xs">
                      Use a Xendit test card. Test payments leave your balance
                      unchanged.
                    </p>
                  )}
                  {checkoutError && <Alert>{checkoutError}</Alert>}
                  {checkoutMessage && <p role="status">{checkoutMessage}</p>}
                  {underReview && <Alert>Your payment is under review.</Alert>}
                  {refundedAmount && (
                    <p>
                      Your card payment of {money(refundedAmount)} was refunded.
                    </p>
                  )}
                  {data.checkoutMode === "xendit-test" &&
                    lastHosted?.status === "SUCCEEDED" && (
                      <p>Xendit confirmed your test payment.</p>
                    )}
                  <div className="flex flex-wrap gap-2">
                    {Number(payable) > 0 &&
                      !underReview &&
                      !(
                        data.checkoutMode === "xendit-test" &&
                        lastHosted?.status === "SUCCEEDED"
                      ) && (
                        <Button
                          size="sm"
                          disabled={checkoutBusy}
                          onClick={() => checkout("start")}
                        >
                          {pending ? "Return to Xendit" : "Pay with Xendit"}
                        </Button>
                      )}
                    {pending && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={checkoutBusy}
                        onClick={() => checkout("check")}
                      >
                        Check payment status
                      </Button>
                    )}
                  </div>
                </SidePanelSection>
              )}
              {data.checkoutEnabled && !hosted && (
                <SidePanelSection title="Sandbox checkout">
                  <p className="text-xs">
                    Simulated payments leave your invoice balance unchanged.
                  </p>
                  {checkoutError && <Alert>{checkoutError}</Alert>}
                  {pending ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={checkoutBusy}
                        onClick={() => checkout("succeed")}
                      >
                        Simulate payment of {money(pending.amount)}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={checkoutBusy}
                        onClick={() => checkout("fail")}
                      >
                        Simulate failure
                      </Button>
                    </div>
                  ) : (
                    Number(payable) > 0 && (
                      <div>
                        <Button
                          size="sm"
                          disabled={checkoutBusy}
                          onClick={() => checkout("start")}
                        >
                          Pay invoice (sandbox)
                        </Button>
                      </div>
                    )
                  )}
                  {!!data.checkouts?.length && (
                    <ul
                      aria-label="Sandbox payment history"
                      className="grid gap-1 text-xs"
                    >
                      {data.checkouts.map((attempt) => (
                        <li key={attempt.reference}>
                          {money(attempt.amount)} ·{" "}
                          {attempt.status.toLowerCase()}
                          {attempt.exception && " · " + attempt.exception}
                        </li>
                      ))}
                    </ul>
                  )}
                </SidePanelSection>
              )}
              <InvoicePdfDownload
                path={`${path}/pdf`}
                number={data.invoiceNumber}
              />
              <DetailList layout="stacked">
                {[
                  ["Billed to", data.clientName],
                  ["Service", data.service],
                  ["Request", data.request],
                  ["Issued", day(data.issueDate)],
                  ["Due", day(data.dueDate)],
                  [
                    "Status",
                    invoiceStatus(
                      data.displayStatus,
                      data.currencyOnHold,
                      data.bookingClosed,
                    ).label,
                  ],
                  ["Total", money(data.total)],
                  ["Paid", money(data.collected)],
                  ["Payable balance", money(payable ?? data.outstanding)],
                ].map(([label, value]) => (
                  <DetailItem key={label} label={label}>
                    {value}
                  </DetailItem>
                ))}
              </DetailList>
              <p className="whitespace-pre-wrap break-words">
                {data.description}
              </p>
              {data.itemization && (
                <SidePanelSection title="Invoice items">
                  {data.itemization.items.map((item, index) => (
                    <p key={index}>
                      {item.description} · {item.quantity} ×{" "}
                      {money(item.unitPrice)} = {money(item.lineTotal)}
                    </p>
                  ))}
                  <p>
                    Subtotal {money(data.itemization.subtotal)} · Discount{" "}
                    {money(data.itemization.discount)} · Tax (
                    {data.itemization.taxRate}%) {money(data.itemization.tax)}
                  </p>
                </SidePanelSection>
              )}
              {data.paymentTerms && (
                <SidePanelSection title="Payment terms">
                  <p className="whitespace-pre-wrap break-words">
                    {data.paymentTerms}
                  </p>
                </SidePanelSection>
              )}
              <SidePanelSection title="Payment history">
                {data.payments.length ? (
                  <ul className="divide-y divide-border pl-0">
                    {data.payments.map((payment, index) => (
                      <li className="list-none py-2" key={index}>
                        <div className="flex flex-wrap justify-between gap-2">
                          <span>{payment.source}</span>
                          <span className="tabular-nums">
                            {money(payment.amount)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground break-words">
                          {[
                            payment.paidAt
                              ? day(payment.paidAt)
                              : "Date unavailable",
                            payment.method,
                            payment.reference,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {payment.id &&
                          payment.source === "Invoice payment" &&
                          Number(payment.amount) > 0 && (
                            <PaymentEvidence
                              acknowledgmentPath={`${path}/payments/${encodeURIComponent(payment.id)}/acknowledgment`}
                            />
                          )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <DataTableEmptyState title="No payments recorded for this invoice." />
                )}
                {(data.commencementAcknowledgmentAvailable ??
                  data.payments.some(
                    (payment) => payment.source === "Commencement payment",
                  )) && (
                  <PaymentEvidence
                    acknowledgmentPath={`${path}/payment-acknowledgment`}
                    directFile={data.paymentEvidence?.file}
                    directPath={
                      data.paymentEvidence
                        ? `/api/request-workflows/${encodeURIComponent(data.paymentEvidence.requestId)}/files/${encodeURIComponent(data.paymentEvidence.file.id)}`
                        : undefined
                    }
                  />
                )}
              </SidePanelSection>
            </>
          )
        )}
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}

export function ClientInvoices() {
  const returnedInvoice = useSearchParams().get("invoice")
  const [dismissedReturn, setDismissedReturn] = useState(false)
  const [selected, setSelected] = useState<ClientInvoice | null>(null)
  const invoices = useAsyncResource(
    (signal) =>
      apiRequest<ClientInvoice[]>(invoicePath, {
        signal,
      }),
    [],
    { fallbackError: "Could not load invoices." },
  )
  const visibleInvoice =
    selected ??
    (!dismissedReturn
      ? invoices.data?.find((invoice) => invoice.id === returnedInvoice)
      : undefined)
  return (
    <section className="mt-6" aria-labelledby="issued-invoices-heading">
      <h2 id="issued-invoices-heading" className="mb-3 text-base font-semibold">
        Issued invoices
      </h2>
      {invoices.loading ? (
        <p role="status">Loading invoices…</p>
      ) : invoices.error ? (
        <DataTableErrorState
          message={invoices.error}
          onRetry={invoices.retry}
        />
      ) : !invoices.data?.length ? (
        <DataTableEmptyState title="No issued invoices yet." />
      ) : (
        <ul aria-label="Issued invoices" className={billingHistoryListClass}>
          {invoices.data.map((invoice) => (
            <BillingHistoryRow
              key={invoice.id}
              title={invoice.description}
              subtitle={`${invoice.invoiceNumber} · Due ${day(invoice.dueDate)}`}
              status={invoiceStatus(
                invoice.displayStatus,
                invoice.currencyOnHold,
                invoice.bookingClosed,
              )}
              actionLabel={`View invoice ${invoice.invoiceNumber}`}
              onOpen={() => setSelected(invoice)}
              fullRowAction
              amount={
                <div className="flex flex-wrap gap-x-4 gap-y-2 @min-[640px]:justify-center">
                  <div>
                    <span className="block text-[11px] font-normal text-[#52627a]">
                      Invoice total
                    </span>
                    {formatMoney(invoice.total, invoice.currency)}
                  </div>
                  {invoice.displayStatus !== "PAID" &&
                    Number(invoice.outstanding) > 0 && (
                      <div>
                        <span className="block text-[11px] font-normal text-[#52627a]">
                          {invoice.currencyOnHold && !invoice.bookingClosed
                            ? "Balance on hold"
                            : "Payable balance"}
                        </span>
                        {formatMoney(
                          invoice.currencyOnHold && !invoice.bookingClosed
                            ? invoice.outstanding
                            : (invoice.payableBalance ?? invoice.outstanding),
                          invoice.currency,
                        )}
                      </div>
                    )}
                </div>
              }
            />
          ))}
        </ul>
      )}
      {visibleInvoice && (
        <ClientInvoiceDetails
          key={visibleInvoice.id}
          invoice={visibleInvoice}
          fromLink={!selected}
          refreshInvoices={invoices.retry}
          onClose={() => {
            setDismissedReturn(true)
            setSelected(null)
          }}
        />
      )}
    </section>
  )
}
