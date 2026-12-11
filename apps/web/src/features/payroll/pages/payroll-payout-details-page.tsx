"use client"

import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { DetailItem, DetailList, SidePanel, SidePanelBody, SidePanelButton, SidePanelFooter, SidePanelHeader, SidePanelSection, useSidePanel } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { payoutBatchHref } from "@/features/payroll/model/payout-details"
import { formatDateTime, humanizeEnum } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"

type Attempt = { id: string; createdAt: string }
type PayoutDetail = {
  batch: { id: string; period: string; revision: number }
  item: {
    employeeNameSnapshot: string
    employeeNumberSnapshot: string
    amount: string
    approvedNet: string
    destination: { kind: string; masked: string; institutionName?: string } | null
    attempt: (Attempt & { outcome: "SUCCEEDED" | "FAILED" | "PENDING" }) | null
    xenditPayout: {
      status: string
      providerId: string | null
      attempts: (Attempt & { status: string; providerId: string | null; failureCode: string | null })[]
    } | null
  }
}

const outcomes = {
  SUCCEEDED: { label: "Simulated success", tone: "success" },
  FAILED: { label: "Simulated failure", tone: "danger" },
  PENDING: { label: "Simulated pending", tone: "warning" },
} as const

export function PayrollPayoutDetailsPage({ batchId, itemId, onClose }: {
  batchId: string
  itemId: string
  onClose?: () => void
}) {
  const resource = useAsyncResource(
    (signal) => apiRequest<PayoutDetail>(
      `/api/payroll/disbursements/${encodeURIComponent(batchId)}/items/${encodeURIComponent(itemId)}`,
      { signal },
    ),
    [batchId, itemId],
    { fallbackError: "Couldn't load the saved payout details." },
  )
  const detail = resource.data
  const item = detail?.item
  const simulation = item?.attempt
  const provider = item?.xenditPayout
  const status = simulation ? outcomes[simulation.outcome] : null
  const reference = simulation?.id ?? provider?.providerId ?? provider?.attempts[0]?.id
  const timestamp = simulation?.createdAt ?? provider?.attempts[0]?.createdAt
  const description = detail && `${detail.batch.period} · Revision ${detail.batch.revision}`
  const content = (
    <>
      {resource.loading && <p role="status" className="m-0 text-xs text-muted-foreground">Loading payout details…</p>}
      {resource.error && (
        <div className="grid justify-items-start gap-3">
          <Alert role="alert">{resource.error}</Alert>
          <Button variant="outline" onClick={resource.retry}>Try again</Button>
        </div>
      )}
      {item && !resource.error && (
        <div className="grid min-w-0 max-w-2xl gap-5">
          <section aria-label="Saved payout outcome" className="grid min-w-0 gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-[13px] font-[650] tracking-[-0.01em]">{item.employeeNameSnapshot}</h2>
                <p className="m-0 mt-0.5 text-[11px] text-muted-foreground">{item.employeeNumberSnapshot}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {simulation && <Pill tone="neutral">Local simulation</Pill>}
                {status ? <Pill tone={status.tone}>{status.label}</Pill>
                  : provider ? <Pill tone="info">Xendit Test Mode</Pill> : <Pill tone="neutral">No saved attempt</Pill>}
              </div>
            </div>
            <div>
              <p className="m-0 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">Net pay</p>
              <p className="m-0 mt-1 text-2xl leading-tight font-medium tabular-nums">{formatPayrollMoney(item.approvedNet)}</p>
            </div>
            <DetailList>
              {item.amount !== item.approvedNet && <DetailItem label="Payout amount">{formatPayrollMoney(item.amount)}</DetailItem>}
              <DetailItem label="Masked destination">{item.destination
                ? `${item.destination.institutionName ?? humanizeEnum(item.destination.kind)} ${item.destination.masked}`
                : "Unavailable"}</DetailItem>
              {reference && <DetailItem label="Reference"><span className="break-all">{reference}</span></DetailItem>}
              {timestamp && <DetailItem label="Recorded at">{formatDateTime(timestamp, "Asia/Manila")}</DetailItem>}
            </DetailList>
            {simulation && <p className="m-0 text-[11px] text-muted-foreground">This outcome was recorded by the local simulator. No money was sent.</p>}
          </section>
          {provider && (
            <SidePanelSection title="Xendit Test Mode attempts" action={<Pill tone="info">{humanizeEnum(provider.status)}</Pill>}>
              <p className="m-0 text-[11px] text-muted-foreground">Provider test results do not settle employee payroll.</p>
              {provider.attempts.map((attempt) => (
                <div key={attempt.id} className="grid gap-1 border-t border-border pt-3 text-xs">
                  <span>{humanizeEnum(attempt.status)} · {formatDateTime(attempt.createdAt, "Asia/Manila")}</span>
                  <span className="break-all text-muted-foreground">{attempt.providerId ?? attempt.id}</span>
                  {attempt.failureCode && <span>{humanizeEnum(attempt.failureCode)}</span>}
                </div>
              ))}
            </SidePanelSection>
          )}
        </div>
      )}
    </>
  )
  if (onClose) return <PayoutDetailsPanel description={description} onClose={onClose}>{content}</PayoutDetailsPanel>
  return (
    <section className={`${contentClass} min-w-0 p-[clamp(16px,2.1vw,32px)]`}>
      <PageHeader
        title="Payout Details"
        description={description}
        actions={<Button asChild variant="outline"><Link href={payoutBatchHref(batchId)}><ArrowLeft size={16} />Back to batch</Link></Button>}
      />
      <div className="mt-5">{content}</div>
    </section>
  )
}

function PayoutDetailsPanel({ description, onClose, children }: {
  description?: string
  onClose: () => void
  children: React.ReactNode
}) {
  const panel = useSidePanel(onClose)
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader title="Payout Details" description={description} />
      <SidePanelBody>{children}</SidePanelBody>
      <SidePanelFooter><SidePanelButton variant="secondary" onClick={() => panel.close()}>Back to batch</SidePanelButton></SidePanelFooter>
    </SidePanel>
  )
}
