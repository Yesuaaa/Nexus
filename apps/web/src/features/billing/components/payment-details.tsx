"use client"

import { humanizeEnum } from "@/lib/format"
import {
  SidePanel,
  SidePanelBody,
  DetailList,
  DetailItem,
  SidePanelSection,
  SidePanelFooter,
  SidePanelButton,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Pill } from "@/components/ui/pill"
import { day, money } from "../model/format"
import { PaymentEvidence } from "./payment-evidence"

export type Collection = {
  id: string
  source: "COMMENCEMENT" | "INVOICE"
  clientName: string
  amount: string
  currency: string
  refundedAmount?: string
  invoiceNumber: string | null
  allocation: string
  paidAt: string | null
  reference: string | null
  status: string
  sandbox: boolean
}
export const paymentDay = ({ paidAt, source }: Collection) =>
  paidAt ? day(paidAt, source === "COMMENCEMENT" ? "Asia/Manila" : "UTC") : "—"
/** Xendit invoice refunds are stored as negative invoice payments. */
export const invoicePaymentLabel = ({ amount }: Collection) =>
  Number(amount) < 0 ? "Invoice refund" : "Invoice payment"
export function PaymentDetails({
  payment,
  onClose,
}: {
  payment: Collection
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const fields = [
    ...(payment.refundedAmount && Number(payment.refundedAmount) > 0
      ? [["Refunded", money(payment.refundedAmount, payment.currency)]]
      : []),
    [
      "Source",
      payment.source === "COMMENCEMENT"
        ? "Commencement payment"
        : invoicePaymentLabel(payment),
    ],
    [
      payment.invoiceNumber?.includes(", ") ? "Invoices" : "Invoice",
      payment.invoiceNumber ?? "Unallocated",
    ],
  ]
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Payment details"
        eyebrow={payment.reference ?? "Billing payment"}
        description={payment.clientName}
        meta={
          <Pill tone={payment.sandbox ? "warning" : "neutral"}>
            {payment.sandbox ? "Test payment" : humanizeEnum(payment.status)}
          </Pill>
        }
        wrapDescription
      />
      <SidePanelBody density="compact">
        <DetailList layout="summary">
          <DetailItem label="Amount" emphasis>
            {money(payment.amount, payment.currency)}
          </DetailItem>
          <DetailItem label="Date">{paymentDay(payment)}</DetailItem>
        </DetailList>
        <SidePanelSection title="Collection details">
          <DetailList>
            {fields.map(([label, value]) => (
              <DetailItem key={label} label={label}>
                {value}
              </DetailItem>
            ))}
          </DetailList>
        </SidePanelSection>
        {payment.source === "COMMENCEMENT" &&
          ["VERIFIED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(
            payment.status,
          ) && (
            <SidePanelSection title="Payment evidence">
              <PaymentEvidence
                metadataPath={`/api/billing/payments/${encodeURIComponent(payment.id)}/evidence`}
              />
            </SidePanelSection>
          )}
        {payment.source === "INVOICE" && Number(payment.amount) > 0 && (
          <SidePanelSection title="Payment acknowledgment">
            <PaymentEvidence
              acknowledgmentPath={`/api/billing/payments/${encodeURIComponent(payment.id)}/invoice-acknowledgment`}
            />
          </SidePanelSection>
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
