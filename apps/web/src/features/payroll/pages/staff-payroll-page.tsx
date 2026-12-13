"use client"

import { useState } from "react"
import Link from "next/link"
import { Download, Eye } from "lucide-react"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import { Pill } from "@/components/ui/pill"
import { DetailItem, DetailList } from "@/components/ui/side-panel"
import { SegmentMeter } from "@/components/ui/stat-strip"
import { humanizeEnum } from "@/lib/format"
import { cn } from "@/lib/utils"
import { PayslipsTable } from "../components/payroll-documents/payslips-table"
import { PayrollRequestsTable } from "../components/payroll-documents/payroll-requests-table"
import { PayrollDocumentDialogs } from "../components/payroll-documents/payroll-document-dialogs"
import {
  usePayrollDocuments,
  type PayrollDocumentsState,
} from "../hooks/use-payroll-documents"
import {
  concernStatusTone,
  money,
  payrollPeriodLabel,
  type Payslip,
} from "../model/payroll-documents"
import { staffPayrollNavigation } from "../model/staff-payroll-navigation"
import { PayrollDestinations } from "../components/payroll-destinations"

const pageHeaders = {
  overview: {
    title: "My Payroll Overview",
    description: "See your latest net pay, payroll period, and open concerns.",
  },
  payslips: {
    title: "My Payslips",
    description: "View your published payslips and download them as PDFs.",
  },
  concerns: {
    title: "Payroll Concerns",
    description: "Raise a payroll concern and track replies from Payroll.",
  },
} satisfies Record<
  keyof typeof staffPayrollNavigation,
  { title: string; description: string }
>

const payDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "UTC",
})
const publicationDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
})

function LatestPayslip({
  payslip,
  documents,
}: {
  payslip: Payslip
  documents: PayrollDocumentsState
}) {
  const net = Number(payslip.net)
  const deductions = Number(payslip.deductions)
  const noDeductions = deductions === 0
  const showMeter =
    Number.isFinite(net) &&
    Number.isFinite(deductions) &&
    net >= 0 &&
    deductions > 0
  const breakdown = [
    {
      title: "Earnings",
      lines: payslip.lines.filter(
        (line) =>
          line.componentType === "BASE_EARNING" ||
          line.componentType === "ALLOWANCE",
      ),
      totalLabel: "Gross pay",
      total: payslip.gross,
    },
    {
      title: "Deductions",
      lines: payslip.lines.filter((line) => line.componentType === "DEDUCTION"),
      totalLabel: "Total deductions",
      total: payslip.deductions,
    },
  ]

  return (
    <OverviewPanel
      accessibleLabel={payrollPeriodLabel(payslip.period.cutoffLabel)}
      title={
        payslip.period.startDate && payslip.period.endDate
          ? payDate.formatRange(
              new Date(payslip.period.startDate),
              new Date(payslip.period.endDate),
            )
          : payrollPeriodLabel(payslip.period.cutoffLabel)
      }
      description={payrollPeriodLabel(payslip.period.cutoffLabel)}
      inlineDescription
      action={
        payslip.publishedAt && (
          <Pill tone="info">
            Published {publicationDate.format(new Date(payslip.publishedAt))}
          </Pill>
        )
      }
      className="bg-card"
    >
      <div className="border-y border-border py-5 sm:py-7">
        <p className="m-0 text-sm text-muted-foreground">Net pay</p>
        <p className="m-0 mt-1 text-[clamp(1.75rem,5vw,3rem)] leading-tight font-medium tracking-tight text-foreground tabular-nums [overflow-wrap:anywhere]">
          {money(payslip, payslip.net)}
        </p>
        {noDeductions ? (
          <p className="mt-2 mb-0 text-sm text-muted-foreground">
            No deductions this period
          </p>
        ) : showMeter ? (
          <div className="mt-5">
            <SegmentMeter
              label="Take-home pay and deductions"
              segments={[
                {
                  label: "Take-home pay",
                  value: net,
                  colorClass: "bg-primary",
                },
                {
                  label: "Deductions",
                  value: deductions,
                  colorClass: "bg-muted-foreground",
                },
              ]}
            />
            <p className="mt-2 mb-0 text-xs text-muted-foreground">
              {money(payslip, payslip.net)} take-home ·{" "}
              {money(payslip, payslip.deductions)} deducted
            </p>
          </div>
        ) : null}
      </div>
      <div className="grid gap-4 py-5 sm:grid-cols-2">
        {breakdown.map(({ title, lines, totalLabel, total }) => (
          <section key={title} className="min-w-0">
            <h3 className="mt-0 mb-2 text-sm font-medium">{title}</h3>
            {title === "Deductions" && noDeductions ? (
              <p className="m-0 py-2.5 text-sm text-muted-foreground">
                None this period
              </p>
            ) : (
              <DetailList layout="rows" className="tabular-nums">
                {lines.map((line, index) => (
                  <DetailItem key={index} label={line.name}>
                    {money(payslip, line.amount)}
                  </DetailItem>
                ))}
                <DetailItem label={totalLabel} emphasis>
                  {money(payslip, total)}
                </DetailItem>
              </DetailList>
            )}
          </section>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button size="sm" onClick={() => documents.setSlip(payslip)}>
          <Eye size={16} aria-hidden="true" />
          View payslip
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void documents.download(payslip)}
        >
          <Download size={16} aria-hidden="true" />
          Download PDF
        </Button>
      </div>
    </OverviewPanel>
  )
}

export function StaffPayrollPage({
  view,
}: {
  view: keyof typeof staffPayrollNavigation
}) {
  const [destinationOpen, setDestinationOpen] = useState(false)
  const documents = usePayrollDocuments({ staffView: view })
  const { overview, startRequest } = documents
  const latest = overview.data?.linked ? overview.data.latestPayslip : null
  const openConcerns = overview.data?.linked
    ? overview.data.openConcernCount
    : 0
  const inReview =
    openConcerns === 1 &&
    overview.data?.recentRequests.find(
      (request) => request.status === "IN_REVIEW",
    )

  return (
    <main className={cn(contentClass, "min-w-0 p-[clamp(16px,2.1vw,32px)]")}>
      <PageHeader
        headingId="my-payroll-heading"
        {...pageHeaders[view]}
        mobileActions="stack"
        actions={
          view === "overview" && overview.data?.linked ? (
            <PageHeaderButton onClick={() => setDestinationOpen(true)}>
              My payment destination
            </PageHeaderButton>
          ) : view === "concerns" && overview.data?.linked ? (
            <PageHeaderButton onClick={startRequest}>
              Raise a concern
            </PageHeaderButton>
          ) : undefined
        }
      />
      <div className="grid min-w-0 gap-5 pt-5">
        {overview.error && (
          <Alert as="div" className="flex flex-wrap items-center gap-2">
            <span>{overview.error}</span>
            <Button variant="outline" size="sm" onClick={overview.retry}>
              Try again
            </Button>
          </Alert>
        )}
        {overview.data && !overview.data.linked && (
          <Alert>Your account has no linked employee record.</Alert>
        )}
        {view === "overview" && (
          <>
            {overview.data?.linked && destinationOpen && (
              <PayrollDestinations onClose={() => setDestinationOpen(false)} />
            )}
            {overview.loading ? (
              <OverviewPanel title="Latest payslip">
                <RowsSkeleton rows={3} />
              </OverviewPanel>
            ) : latest ? (
              <LatestPayslip payslip={latest} documents={documents} />
            ) : overview.data?.linked ? (
              <EmptyState title="No payslips available." headingLevel={2} />
            ) : null}
            {overview.data?.linked && (
              <section
                aria-label="Payroll concern actions"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
                  <span>
                    {openConcerns > 0
                      ? `${openConcerns} open payroll ${openConcerns === 1 ? "concern" : "concerns"}`
                      : "No open payroll concerns"}
                  </span>
                  {inReview && (
                    <Pill tone={concernStatusTone(inReview.status)}>
                      {humanizeEnum(inReview.status)}
                    </Pill>
                  )}
                  {openConcerns > 0 && (
                    <Button asChild variant="link" size={null}>
                      <Link href={staffPayrollNavigation.concerns.href}>
                        View status
                      </Link>
                    </Button>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={startRequest}>
                  Raise a concern
                </Button>
              </section>
            )}
          </>
        )}
        {view === "payslips" && <PayslipsTable documents={documents} />}
        {view === "concerns" && <PayrollRequestsTable documents={documents} />}
      </div>
      <PayrollDocumentDialogs documents={documents} />
    </main>
  )
}
