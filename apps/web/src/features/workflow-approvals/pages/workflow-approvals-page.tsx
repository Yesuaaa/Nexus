"use client"

import Link from "next/link"
import { useEffect } from "react"
import { ShieldCheck } from "lucide-react"
import { contentClass, focusRing } from "@/components/layout/styles"
import { PageHeader } from "@/components/layout/page-header"
import { Alert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { Pill } from "@/components/ui/pill"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  PaymentVerificationCard,
  QuotationProposalCard,
} from "@/features/request-workflow/components/workflow-cards"
import { useRequestWorkflow } from "@/features/request-workflow/hooks/use-request-workflow"
import type { WorkflowAction } from "@/features/request-workflow/model/workflow"
import { humanizeEnum } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import { cn } from "@/lib/utils"
import { watchVisibleRefresh } from "@/lib/visible-refresh"

type ApprovalRequest = {
  id: string
  title: string
  referenceNumber: string | null
  serviceName: string
  state: string
  awaitingQuotation: boolean
}

function ApprovalReview({
  requestId,
  onDecided,
}: {
  requestId: string
  onDecided: () => void
}) {
  const controls = useRequestWorkflow(requestId)
  const { workflow, loading, error } = controls
  const reviewControls = {
    ...controls,
    act: async (action: WorkflowAction) => {
      const done = await controls.act(action)
      if (done) onDecided()
      return done
    },
  }
  return (
    <section
      aria-label="Request under review"
      className="min-w-0 rounded-xl border border-border p-5 max-[560px]:p-4"
    >
      {loading && !workflow && (
        <p role="status" className="m-0 text-xs text-muted-foreground">
          Loading request…
        </p>
      )}
      {error && <Alert className="mb-4">{error}</Alert>}
      {workflow && (
        <>
          <p className="m-0 text-xs text-muted-foreground">
            {workflow.request.referenceNumber || "Service request"} ·{" "}
            {workflow.request.serviceName}
          </p>
          <h2 className="mt-1 mb-0 text-lg font-semibold wrap-anywhere">
            {workflow.request.title}
          </h2>
          <p className="mt-1 mb-0 text-xs leading-5 text-muted-foreground">
            {workflow.nextAction}
          </p>
          <div className="mt-2 flex flex-wrap items-start gap-x-5">
            {[...workflow.quotations].reverse().map((quotation) => (
              <QuotationProposalCard
                key={quotation.id}
                quotation={quotation}
                workflow={workflow}
                controls={reviewControls}
              />
            ))}
            {workflow.payment && (
              <PaymentVerificationCard
                workflow={workflow}
                controls={reviewControls}
                readOnly
              />
            )}
          </div>
          {!workflow.quotations.length && !workflow.payment && (
            <p className="mt-4 mb-0 text-xs text-muted-foreground">
              No quotation is ready for review yet.
            </p>
          )}
        </>
      )}
    </section>
  )
}

/**
 * Where an assigned approver reads a quotation and approves or returns it.
 * Approvers are not part of the client conversation, so notifications send
 * them here instead of to Messages.
 */
export function WorkflowApprovalsPage({
  requestId,
}: {
  requestId: string | null
}) {
  const { data, error, retry } = useAsyncResource(
    (signal) =>
      apiRequest<{ requests: ApprovalRequest[] }>(
        "/api/request-workflows/approvals",
        { signal },
      ),
    [],
    { fallbackError: "Couldn't load your approvals." },
  )
  useEffect(() => watchVisibleRefresh(retry, { intervalMs: 15_000 }), [retry])
  const requests = [...(data?.requests ?? [])].sort(
    (left, right) =>
      Number(right.awaitingQuotation) - Number(left.awaitingQuotation),
  )
  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Workflow approvals"
    >
      <PageHeader
        title="Workflow Approvals"
        description="Quotations assigned to you for approval before the client sees them."
      />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
        <nav aria-label="Assigned approvals" className="min-w-0">
          {error && !data ? (
            <Alert>{error}</Alert>
          ) : !data ? (
            <p role="status" className="m-0 text-xs text-muted-foreground">
              Loading assigned requests…
            </p>
          ) : !requests.length ? (
            <p className="m-0 text-xs leading-5 text-muted-foreground">
              No quotations are assigned to you.
            </p>
          ) : (
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {requests.map((request) => (
                <li key={request.id}>
                  <Link
                    href={`/workflow-approvals?request=${encodeURIComponent(request.id)}`}
                    aria-current={requestId === request.id ? "page" : undefined}
                    className={cn(
                      "block rounded-xl p-3 text-foreground no-underline hover:bg-[var(--portal-hover,#e9eef5)]",
                      focusRing,
                      requestId === request.id &&
                        "bg-[var(--portal-selected,#eaf0fb)]",
                    )}
                  >
                    <span className="block text-xs font-semibold wrap-anywhere">
                      {request.title}
                    </span>
                    <span className="mt-1 block text-[11px] wrap-anywhere text-muted-foreground">
                      {request.referenceNumber || request.serviceName}
                    </span>
                    <span className="mt-2 block">
                      <Pill
                        tone={request.awaitingQuotation ? "warning" : "neutral"}
                      >
                        {request.awaitingQuotation
                          ? "Needs your approval"
                          : humanizeEnum(request.state)}
                      </Pill>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>
        {requestId ? (
          <ApprovalReview
            key={requestId}
            requestId={requestId}
            onDecided={retry}
          />
        ) : (
          <EmptyState
            icon={ShieldCheck}
            size="lg"
            headingLevel={2}
            title="Select a request"
            description="Open a request to read its quotation, then approve it or return it for changes."
          />
        )}
      </div>
    </main>
  )
}
