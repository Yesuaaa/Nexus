"use client"

import { useState } from "react"
import { FileText } from "lucide-react"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
  DetailItem,
  DetailList,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Button } from "@/components/ui/button"
import { PdfPreviewDialog } from "@/components/ui/pdf-preview-dialog"
import { Pill } from "@/components/ui/pill"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { humanizeEnum } from "@/lib/format"
import { formatPayrollMoney } from "../../model/money"
import { formatPayrollDate } from "../../model/period-format"
import {
  type Payslip,
  money,
  payslipStatusTone,
  payslipStatusLabel,
  payrollPeriodLabel,
  timestamp,
} from "../../model/payroll-documents"
import { usePayslipPreview } from "./payslip-review"

export function IndividualPayslipDetails({
  slip,
  onClose,
  onDownload,
  onRaiseConcern,
}: {
  slip: Payslip
  onClose: () => void
  onDownload: () => Promise<void>
  onRaiseConcern?: () => void
}) {
  const panel = useSidePanel(onClose)
  const [previewSession, setPreviewSession] = useState({ open: false, id: 0 })
  const openPreview = () =>
    setPreviewSession((session) => ({ open: true, id: session.id + 1 }))
  const [downloading, setDownloading] = useState(false)
  async function download() {
    setDownloading(true)
    try {
      await onDownload()
    } finally {
      setDownloading(false)
    }
  }
  const preview = usePayslipPreview(
    previewSession.open ? slip.id : "",
    slip.generatedAt + ":" + previewSession.id,
  )
  const status = slip.publishedAt ? "PUBLISHED" : "GENERATED"
  const staff = Boolean(onRaiseConcern)
  const nominalPeriod = staff
    ? payrollPeriodLabel(slip.period.cutoffLabel)
    : slip.period.cutoffLabel
  const coverage =
    slip.period.startDate && slip.period.endDate
      ? `${formatPayrollDate(slip.period.startDate)} – ${formatPayrollDate(slip.period.endDate)}`
      : nominalPeriod
  const period = `${coverage} · ${nominalPeriod} · Revision ${slip.revision}`
  const amount = (value: string) =>
    staff ? money(slip, value) : formatPayrollMoney(value)
  const totals = (
    <>
      <DetailItem label="Gross pay">
        {staff ? amount(slip.gross) : <strong>{amount(slip.gross)}</strong>}
      </DetailItem>
      <DetailItem label="Total deductions">
        {amount(slip.deductions)}
      </DetailItem>
      <DetailItem label="Net pay">
        {staff ? (
          amount(slip.net)
        ) : (
          <strong className="text-sm">{amount(slip.net)}</strong>
        )}
      </DetailItem>
    </>
  )
  const breakdown = (
    <>
      {staff && (
        <SidePanelSection title="Pay summary">
          <DetailList className="tabular-nums">{totals}</DetailList>
        </SidePanelSection>
      )}
      <SidePanelSection title="Employee information">
        <DetailList>
          <DetailItem label="Employee">{slip.employeeName}</DetailItem>
          <DetailItem label="Employee ID">{slip.employeeNumber}</DetailItem>
          <DetailItem label="Frequency">
            {humanizeEnum(slip.period.configuration.frequency)}
          </DetailItem>
          {slip.period.startDate && slip.period.endDate && (
            <DetailItem label="Payroll dates">
              {slip.period.startDate.slice(0, 10)} –{" "}
              {slip.period.endDate.slice(0, 10)}
            </DetailItem>
          )}
        </DetailList>
      </SidePanelSection>
      {(!staff || slip.lines.length > 0) && (
        <SidePanelSection title="Financial breakdown">
          <DetailList className="tabular-nums [&_dt]:min-w-0 [&_dt]:shrink [&_dt]:[overflow-wrap:anywhere] [&_dd]:shrink-0">
            {slip.lines.map((line, index) => (
              <DetailItem
                key={index}
                label={`${humanizeEnum(line.componentType)} · ${line.name}`}
              >
                {amount(line.amount)}
              </DetailItem>
            ))}
            {!staff && totals}
          </DetailList>
        </SidePanelSection>
      )}
      <SidePanelSection title="Document history">
        <DetailList>
          <DetailItem label="Generated at">
            {timestamp(slip.generatedAt)}
          </DetailItem>
          <DetailItem label="Published at">
            {slip.publishedAt
              ? timestamp(slip.publishedAt)
              : "Awaiting publication"}
          </DetailItem>
          <DetailItem label="Reference">{slip.reference}</DetailItem>
        </DetailList>
      </SidePanelSection>
    </>
  )

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      onEscapeKeyDown={(event) => {
        if (previewSession.open) {
          event.preventDefault()
          setPreviewSession((session) => ({ ...session, open: false }))
        }
      }}
    >
      <SidePanelHeader
        title={staff ? "Payslip details" : "Payslip Details"}
        description={period}
        meta={
          <Pill tone={payslipStatusTone(status)}>
            {payslipStatusLabel(status)}
          </Pill>
        }
      />
      {staff ? (
        <SidePanelBody density="compact">{breakdown}</SidePanelBody>
      ) : (
        <Tabs
          defaultValue="overview"
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <TabsList aria-label="Payslip detail sections" variant="underline">
            <TabsTrigger value="overview" variant="underline">
              Overview
            </TabsTrigger>
            <TabsTrigger value="document" variant="underline">
              Document
            </TabsTrigger>
          </TabsList>
          <SidePanelBody className="min-w-0 grid-cols-1">
            <TabsContent value="overview" className="mt-0 min-w-0 space-y-5">
              {breakdown}
            </TabsContent>
            <TabsContent value="document" className="mt-0 min-w-0">
              <SidePanelSection
                title="Payslip document"
                action={
                  <Button variant="outline" size="sm" onClick={openPreview}>
                    Preview PDF
                  </Button>
                }
              >
                <DetailList layout="stacked">
                  <DetailItem label="Document">
                    <FileText
                      size={14}
                      className="mr-1 inline"
                      aria-hidden="true"
                    />
                    {slip.employeeName} · Payslip PDF
                  </DetailItem>
                  <DetailItem label="Payroll period">{period}</DetailItem>
                  <DetailItem label="Format">A4 PDF</DetailItem>
                  <DetailItem label="Reference">{slip.reference}</DetailItem>
                </DetailList>
                {slip.publishedAt && (
                  <p className="m-0 text-xs text-muted-foreground">
                    Published payslips retain their original PDF.
                  </p>
                )}
              </SidePanelSection>
            </TabsContent>
          </SidePanelBody>
        </Tabs>
      )}
      <SidePanelFooter className="flex-wrap justify-between">
        <SidePanelButton variant="secondary" onClick={() => panel.close()}>
          Close
        </SidePanelButton>
        <div className="flex flex-wrap gap-2">
          {onRaiseConcern ? (
            <SidePanelButton
              variant="secondary"
              onClick={() => panel.close(onRaiseConcern)}
            >
              Raise a concern about this payslip
            </SidePanelButton>
          ) : (
            <SidePanelButton
              variant="secondary"
              onClick={(event) => {
                event.currentTarget.focus()
                openPreview()
              }}
            >
              Preview PDF
            </SidePanelButton>
          )}
          <SidePanelButton
            disabled={downloading}
            onClick={() => void download()}
          >
            {downloading ? "Downloading…" : "Download PDF"}
          </SidePanelButton>
        </div>
      </SidePanelFooter>
      {previewSession.open && (
        <PdfPreviewDialog
          title="Payslip PDF preview"
          description={period}
          documentTitle={`Payslip preview for ${slip.employeeName}`}
          preview={preview}
          onClose={() =>
            setPreviewSession((session) => ({ ...session, open: false }))
          }
          onDownload={() => void download()}
          downloading={downloading}
        />
      )}
    </SidePanel>
  )
}
