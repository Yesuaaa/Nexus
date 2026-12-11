"use client"

import { useState } from "react"
import { Download, ArrowLeft, RefreshCw } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import {
  SidePanelSection,
  DetailItem,
  DetailList,
} from "@/components/ui/side-panel"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { MemberRowSkeleton } from "@/components/ui/panel-loading"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { useAuthenticatedPdfPreview } from "@/features/auth/api/use-authenticated-pdf-preview"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import { formatPayrollMoney } from "../../model/money"
import type { PayrollRunItem } from "../../api/payroll-runs-api"
import {
  payslipStatusTone,
  payslipStatusLabel,
} from "../../model/payroll-documents"

export function usePayslipPreview(payslipId: string, generatedAt: string) {
  return useAuthenticatedPdfPreview(
    payslipId
      ? "/api/payroll/payslips/" + encodeURIComponent(payslipId) + "/preview"
      : "",
    generatedAt,
  )
}

export function PayslipReview({
  item,
  manage,
  busy,
  onBack,
  onChanged,
}: {
  item: PayrollRunItem
  manage: boolean
  busy: boolean
  onBack: () => void
  onChanged: () => void
}) {
  const [regenerating, setRegenerating] = useState(false)
  const { previewLoading, previewUrl, previewError } = usePayslipPreview(
    item.payslip?.id ?? "",
    item.payslip?.generatedAt ?? "",
  )

  async function regenerate() {
    if (!item.payslip || regenerating || busy) return
    setRegenerating(true)
    try {
      await apiRequest(
        "/api/payroll/payslips/" +
          encodeURIComponent(item.payslip.id) +
          "/regenerate",
        { method: "POST" },
      )
      sileo.success({ title: "Payslip regenerated" })
      onChanged()
    } catch (cause) {
      sileo.error({
        title: "Couldn't regenerate the payslip",
        description: errorMessage(cause, ""),
      })
    } finally {
      setRegenerating(false)
    }
  }

  async function download() {
    if (!item.payslip) return
    try {
      await downloadAuthenticatedFile(
        "/api/payroll/payslips/" +
          encodeURIComponent(item.payslip.id) +
          "/download",
        item.payslip.reference + ".pdf",
      )
    } catch {
      sileo.error({ title: "Couldn't download the payslip" })
    }
  }

  return (
    <div className="grid min-w-0 gap-5">
      <SidePanelSection
        title="Payslip review"
        action={
          <Button type="button" size="sm" variant="outline" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Button>
        }
      >
        <DetailList>
          <DetailItem label="Employee">{item.employeeName}</DetailItem>
          <DetailItem label="Employee ID">{item.employeeNumber}</DetailItem>
          <DetailItem label="Net pay">
            <span className="tabular-nums">
              {formatPayrollMoney(item.netAmount)}
            </span>
          </DetailItem>
          <DetailItem label="Payslip status">
            <Pill tone={payslipStatusTone(item.payslipStatus)}>
              {payslipStatusLabel(item.payslipStatus)}
            </Pill>
          </DetailItem>
          <DetailItem label="Publication status">
            {item.payslip?.publishedAt ? (
              <Pill tone="success">Published</Pill>
            ) : item.payslip ? (
              <Pill tone="info">Generated</Pill>
            ) : (
              <Pill tone="neutral">Not generated</Pill>
            )}
          </DetailItem>
        </DetailList>
      </SidePanelSection>
      <SidePanelSection title="PDF preview">
        {previewLoading ? (
          <div aria-busy="true" className="grid gap-2">
            <span className="sr-only" role="status">
              Loading payslip preview…
            </span>
            <MemberRowSkeleton className="py-3" />
            <MemberRowSkeleton className="py-3" />
          </div>
        ) : previewError ? (
          <Alert>{previewError}</Alert>
        ) : previewUrl ? (
          <iframe
            title={`Payslip preview for ${item.employeeName}`}
            src={previewUrl}
            className="h-[min(58dvh,560px)] min-h-[320px] w-full rounded-lg border-0 bg-[var(--portal-elevated,#f4f6f9)]"
          />
        ) : (
          <EmptyState
            title="Payslip not generated"
            description="Generate payslips for this approved run before reviewing a PDF."
            size="sm"
            role="status"
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!item.payslip}
            onClick={() => void download()}
          >
            <Download size={14} aria-hidden="true" />
            Download PDF
          </Button>
          {manage && item.payslip && !item.payslip.publishedAt && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={regenerating || busy}
              onClick={() => void regenerate()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {regenerating ? "Regenerating…" : "Regenerate PDF"}
            </Button>
          )}
        </div>
      </SidePanelSection>
    </div>
  )
}
