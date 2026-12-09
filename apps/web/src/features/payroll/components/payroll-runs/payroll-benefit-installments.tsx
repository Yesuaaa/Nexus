"use client"

import { Alert } from "@/components/ui/alert"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatPayrollDate } from "../../model/period-format"
import { formatMoney } from "../../model/payroll-run-view"

type Installment = {
  componentId: string
  earningYear: number
  reference: string
  paymentDate: string | null
  grossAmount: string
  verifiedGross: string
  netPaid: string
  netOutstanding: string | null
  state: string
}

export function PayrollBenefitInstallments({
  employeeId,
}: {
  employeeId: string
}) {
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{ installments: Installment[] }>(
        "/api/payroll/compensation/" +
          encodeURIComponent(employeeId) +
          "/benefit-installments",
        { signal },
      ),
    [employeeId],
  )
  return (
    <SidePanelSection title="Regular payroll installments">
      {resource.error && <Alert>{resource.error}</Alert>}
      {resource.loading && <p role="status">Loading installments…</p>}
      {resource.data?.installments.length === 0 && (
        <p>No approved 13th month installments.</p>
      )}
      {resource.data?.installments.map((row) => (
        <DetailList key={row.componentId}>
          <DetailItem label="Approved installment">
            {row.reference} · {row.earningYear} · {formatMoney(row.grossAmount)}
          </DetailItem>
          <DetailItem label="Verified gross installment">
            {row.paymentDate
              ? formatMoney(row.verifiedGross)
              : "Awaiting full settlement"}
          </DetailItem>
          <DetailItem label="Verified run net paid">
            {formatMoney(row.netPaid)}
          </DetailItem>
          <DetailItem label="Outstanding run net pay">
            {formatMoney(row.netOutstanding)}
          </DetailItem>
          <DetailItem label="Settlement">
            {row.paymentDate
              ? formatPayrollDate(row.paymentDate)
              : row.state.replaceAll("_", " ")}
          </DetailItem>
        </DetailList>
      ))}
    </SidePanelSection>
  )
}
