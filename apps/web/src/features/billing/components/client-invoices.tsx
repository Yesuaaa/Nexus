"use client"
import { errorMessage } from "@/lib/error-message"
import { useState } from "react"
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
import { day, invoiceStatus } from "../model/format"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { money } from "../model/format"
import {
  BillingHistoryRow,
  billingHistoryListClass,
} from "./billing-history-row"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

type ClientInvoice = {
  id: string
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
  } | null
  total: string
  collected: string
  outstanding: string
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
  checkouts?: {
    reference: string
    amount: string
    status: string
    exception: string | null
    hosted?: boolean
    isTest?: boolean
  }[]
  payments: {
    amount: string
    paidAt: string
    source: string
    method: string | null
    reference: string | null
  }[]
}

function ClientInvoiceDetails({
  invoice,
  onClose,
  refreshInvoices,
}: {
  invoice: ClientInvoice
  onClose: () => void
  refreshInvoices: () => void
}) {
  const panel = useSidePanel(onClose)
  const params = useSearchParams()
  const returnedFromCheckout = params.get("invoice") === invoice.id
  const path = `${invoicePath}/${encodeURIComponent(invoice.id)}`
  const result = useAsyncResource(
    (signal) => apiRequest<InvoiceDetail>(path, { signal }),
    [path],
    { fallbackError: "Could not load invoice details." },
  )
  const data = result.data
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
  const lastHosted = data?.checkouts?.find(
    (attempt) =>
      attempt.hosted &&
      attempt.isTest === (data.checkoutMode === "xendit-test"),
  )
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
        body: JSON.stringify({ action, reference: pending?.reference }),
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
        const messages: Record<string, string> = {
          checkout: "Xendit is still waiting for payment.",
          confirming:
            "Xendit is confirming the payment. Check again in a moment.",
          verified:
            data?.checkoutMode === "xendit-test"
              ? "Xendit confirmed your test payment."
              : "Xendit confirmed your payment.",
          review: "Your payment is under review.",
          expired: "This checkout has expired.",
        }
        setCheckoutMessage(messages[outcome.status] ?? "")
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
        {returnedFromCheckout && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              window.location.assign(
                `nexus://billing-logs?invoice=${encodeURIComponent(invoice.id)}`,
              )
            }}
          >
            Open in Converyn mobile
          </Button>
        )}
        {result.loading ? (
          <p role="status">Loading invoice details…</p>
        ) : result.error ? (
          <div>
            <Alert>{result.error}</Alert>
            <Button variant="outline" size="sm" onClick={result.retry}>
              Try again
            </Button>
          </div>
        ) : (
          data && (
            <>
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
                  {lastHosted?.status === "EXCEPTION" && (
                    <Alert>Your payment is under review.</Alert>
                  )}
                  {data.checkoutMode === "xendit-test" &&
                    lastHosted?.status === "SUCCEEDED" && (
                      <p>Xendit confirmed your test payment.</p>
                    )}
                  <div className="flex flex-wrap gap-2">
                    {Number(data.outstanding) > 0 &&
                      lastHosted?.status !== "EXCEPTION" &&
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
                    Number(data.outstanding) > 0 && (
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
                  ["Status", invoiceStatus(data.displayStatus).label],
                  ["Total", `₱${data.total}`],
                  ["Paid", `₱${data.collected}`],
                  ["Outstanding", `₱${data.outstanding}`],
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
                      {item.description} · {item.quantity} × ₱{item.unitPrice} =
                      ₱{item.lineTotal}
                    </p>
                  ))}
                  <p>
                    Subtotal ₱{data.itemization.subtotal} · Discount ₱
                    {data.itemization.discount} · Tax (
                    {data.itemization.taxRate}%) ₱{data.itemization.tax}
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
                            ₱{payment.amount}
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
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No payments recorded for this invoice.</p>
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
        <div>
          <Alert>{invoices.error}</Alert>
          <Button variant="outline" size="sm" onClick={invoices.retry}>
            Try again
          </Button>
        </div>
      ) : !invoices.data?.length ? (
        <p className="rounded-lg border border-[#e2e8f0] px-4 py-3 text-xs text-[#52627a]">
          No issued invoices yet.
        </p>
      ) : (
        <ul aria-label="Issued invoices" className={billingHistoryListClass}>
          {invoices.data.map((invoice) => (
            <BillingHistoryRow
              key={invoice.id}
              title={invoice.description}
              subtitle={`${invoice.invoiceNumber} · Due ${day(invoice.dueDate)}`}
              status={invoiceStatus(invoice.displayStatus)}
              actionLabel={`View invoice ${invoice.invoiceNumber}`}
              onOpen={() => setSelected(invoice)}
              fullRowAction
              amount={
                <div className="flex flex-wrap gap-x-4 gap-y-2 @min-[640px]:justify-center">
                  <div>
                    <span className="block text-[11px] font-normal text-[#52627a]">
                      Invoice total
                    </span>
                    {money(invoice.total)}
                  </div>
                  {invoice.displayStatus !== "PAID" &&
                    Number(invoice.outstanding) > 0 && (
                      <div>
                        <span className="block text-[11px] font-normal text-[#52627a]">
                          Outstanding
                        </span>
                        {money(invoice.outstanding)}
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
