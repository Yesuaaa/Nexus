"use client"

import { formatPayrollMoney } from "@/features/payroll/model/money"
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
import { day } from "../model/format"

export type Collection = {
  id: string
  source: "COMMENCEMENT" | "INVOICE"
  clientName: string
  amount: string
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
export function PaymentDetails({
  payment,
  onClose,
}: {
  payment: Collection
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const fields = [
    ["Client", payment.clientName],
    ["Amount", formatPayrollMoney(payment.amount)],
    ...(Number(payment.refundedAmount ?? 0) > 0
      ? [["Refunded", formatPayrollMoney(payment.refundedAmount)]]
      : []),
    [
      "Source",
      payment.source === "COMMENCEMENT"
        ? "Commencement payment"
        : "Invoice payment",
    ],
    ["Invoice", payment.invoiceNumber ?? "Unallocated"],
    ["Date", paymentDay(payment)],
    ["Reference", payment.reference ?? "None"],
    ["Status", payment.sandbox ? "Test payment" : humanizeEnum(payment.status)],
  ]
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Payment details"
        eyebrow="Billing payment"
        description="Collection and allocation information"
      />
      <SidePanelBody density="compact">
        <SidePanelSection title="Collection details">
          <DetailList>
            {fields.map(([label, value]) => (
              <DetailItem key={label} label={label}>
                {value}
              </DetailItem>
            ))}
          </DetailList>
        </SidePanelSection>
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}
