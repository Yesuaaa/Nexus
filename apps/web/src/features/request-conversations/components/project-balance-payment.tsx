import { useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { ReceiptText } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { ClientInvoiceDetails } from "@/features/billing/components/client-invoices"
import { money } from "@/features/billing/model/format"
import { errorMessage } from "@/lib/error-message"
import {
  prepareProjectBalancePayment,
  type ProjectBalanceInvoice,
} from "../api/project-conversations-api"

type BalancePayment =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; invoices: ProjectBalanceInvoice[] }

export function useProjectBalancePayment(projectId: string | undefined) {
  const [payment, setPayment] = useState<BalancePayment | null>(null)
  const pending = useRef(false)

  async function open() {
    if (!projectId || pending.current) return
    pending.current = true
    setPayment({ status: "loading" })
    try {
      const { invoices } = await prepareProjectBalancePayment(projectId)
      setPayment({ status: "ready", invoices })
    } catch (error) {
      setPayment({
        status: "error",
        message: errorMessage(error, "Couldn't load the project balance."),
      })
    } finally {
      pending.current = false
    }
  }

  return { payment, open, close: () => setPayment(null) }
}

export function ProjectBalanceCheckout({
  payment,
  onClose,
  onPaymentChanged,
}: {
  payment: BalancePayment
  onClose: () => void
  onPaymentChanged: () => void
}) {
  const returnedInvoice = useSearchParams().get("invoice")
  const [selected, setSelected] = useState<ProjectBalanceInvoice | null>(null)
  const invoices = payment.status === "ready" ? payment.invoices : []
  const invoice = selected ?? (invoices.length === 1 ? invoices[0] : null)

  if (invoice)
    return (
      <ClientInvoiceDetails
        invoice={invoice}
        fromLink={returnedInvoice === invoice.id}
        fromProjectMessages
        onClose={invoices.length > 1 ? () => setSelected(null) : onClose}
        refreshInvoices={onPaymentChanged}
      />
    )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && payment.status !== "loading") onClose()
      }}
    >
      <DialogContent showCloseButton={payment.status !== "loading"}>
        <DialogTitle>Pay remaining balance</DialogTitle>
        <DialogDescription>
          Review the outstanding project invoices.
        </DialogDescription>
        {payment.status === "loading" ? (
          <p role="status" className="text-sm">
            Loading the project balance…
          </p>
        ) : payment.status === "error" ? (
          <Alert>{payment.message}</Alert>
        ) : (
          <ul className="grid gap-2">
            {invoices.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {item.invoiceNumber} · {money(item.amount, item.currency)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelected(item)}
                >
                  Open invoice
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function ProjectBalanceReminder({
  projectId,
  canPay,
  onPaymentChanged,
}: {
  projectId: string
  canPay: boolean
  onPaymentChanged: () => void
}) {
  const checkout = useProjectBalancePayment(projectId)
  return (
    <div className="w-[min(65vw,340px)] max-w-full space-y-2 rounded-xl border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,#f6f8fc)] p-3 text-[color:var(--portal-foreground,#182235)]">
      <p className="flex items-center gap-2 text-xs font-semibold">
        <ReceiptText size={18} aria-hidden="true" />
        Project payment reminder
      </p>
      {canPay && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void checkout.open()}
        >
          Pay remaining balance
        </Button>
      )}
      {checkout.payment && (
        <ProjectBalanceCheckout
          payment={checkout.payment}
          onClose={checkout.close}
          onPaymentChanged={onPaymentChanged}
        />
      )}
    </div>
  )
}
