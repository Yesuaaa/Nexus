"use client"
import { errorMessage } from "@/lib/error-message"
import { useState } from "react"
import {
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  useSidePanel,
} from "@/components/ui/side-panel"
import { InvoicePdfDownload } from "./invoice-pdf-download"
import { day } from "../model/format"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { money } from "../model/format"
import {
  BillingHistoryRow,
  billingHistoryListClass,
} from "./billing-history-row"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import type { PillTone } from "@/components/ui/pill"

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
  checkouts?: {
    reference: string
    amount: string
    status: string
    exception: string | null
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
}: {
  invoice: ClientInvoice
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const path = `${invoicePath}/${encodeURIComponent(invoice.id)}`
  const result = useAsyncResource(
    (signal) => apiRequest<InvoiceDetail>(path, { signal }),
    [path],
    { fallbackError: "Could not load invoice details." },
  )
  const data = result.data
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutError, setCheckoutError] = useState("")
  const pending = data?.checkouts?.find(
    (attempt) => attempt.status === "PENDING",
  )
  async function checkout(action: "start" | "succeed" | "fail") {
    setCheckoutBusy(true)
    setCheckoutError("")
    try {
      await apiRequest(path + "/checkout", {
        method: "POST",
        body: JSON.stringify({ action, reference: pending?.reference }),
      })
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
        description="Invoice details and payment history"
      />
      <SidePanelBody>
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
              {data.checkoutEnabled && (
                <section aria-label="Sandbox checkout" className="grid gap-2">
                  <h3 className="font-semibold">Sandbox checkout</h3>
                  <p className="text-sm">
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
                      className="grid gap-1 text-sm"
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
                </section>
              )}
              <InvoicePdfDownload
                path={`${path}/pdf`}
                number={data.invoiceNumber}
              />
              <dl className="grid grid-cols-2 gap-3 text-sm">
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
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="m-0 break-words">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="whitespace-pre-wrap break-words">
                {data.description}
              </p>
              {data.itemization && (
                <section aria-label="Invoice items">
                  <h3 className="font-semibold">Invoice items</h3>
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
                </section>
              )}
              {data.paymentTerms && (
                <section>
                  <h3 className="font-semibold">Payment terms</h3>
                  <p className="whitespace-pre-wrap break-words">
                    {data.paymentTerms}
                  </p>
                </section>
              )}
              <section aria-label="Payment history">
                <h3 className="font-semibold">Payment history</h3>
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
              </section>
            </>
          )
        )}
      </SidePanelBody>
    </SidePanel>
  )
}

function invoiceStatus(status: string): { label: string; tone: PillTone } {
  switch (status) {
    case "PAID":
      return { label: "Paid", tone: "success" }
    case "ISSUED":
      return { label: "Issued", tone: "info" }
    case "OVERDUE":
      return { label: "Overdue", tone: "danger" }
    case "PARTIALLY_PAID":
      return { label: "Partially paid", tone: "warning" }
    case "DRAFT":
      return { label: "Draft", tone: "neutral" }
    default:
      return { label: status, tone: "neutral" }
  }
}

export function ClientInvoices() {
  const [selected, setSelected] = useState<ClientInvoice | null>(null)
  const invoices = useAsyncResource(
    (signal) =>
      apiRequest<ClientInvoice[]>(invoicePath, {
        signal,
      }),
    [],
    { fallbackError: "Could not load invoices." },
  )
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
      {selected && (
        <ClientInvoiceDetails
          invoice={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
