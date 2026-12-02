"use client"

import { Eye } from "lucide-react"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { Pill } from "@/components/ui/pill"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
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
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import {
  InvoiceDraftPanel,
  type RecurringTemplate,
} from "../components/invoice-draft-panel"
import { money } from "../model/format"

type Schedule = RecurringTemplate & {
  status: "ACTIVE" | "PAUSED" | "ENDED"
  nextDate: string | null
  lastError: string | null
}
type Page<T> = { rows: T[]; pageSize: number; total: number }
type Cycle = {
  id: string
  billingDate: string
  invoice: { invoiceNumber: string; status: string; total: string }
}
const path = "/api/billing/recurring"
const dateLabel = (value: string | null) => value?.slice(0, 10) ?? "—"

function CycleHistory({
  schedule,
  onClose,
}: {
  schedule: Schedule
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const [page, setPage] = useState(1)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Page<Cycle>>(
        path + "/" + schedule.id + "/cycles?page=" + page,
        { signal },
      ),
    [schedule.id, page],
  )
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title="Recurring schedule details"
        eyebrow="Recurring Billing"
        description={schedule.description}
      />
      <SidePanelBody density="compact">
        <SidePanelSection title="Schedule details">
          <DetailList layout="stacked">
            <DetailItem label="Client">
              {schedule.client.fullName ?? schedule.client.email}
            </DetailItem>
            <DetailItem label="Request">
              {schedule.request.referenceNumber || schedule.request.title}
            </DetailItem>
            <DetailItem label="Monthly billing day">
              {schedule.billingDay}
            </DetailItem>
            <DetailItem label="Due in">{schedule.dueDays} days</DetailItem>
            <DetailItem label="Starts">
              {dateLabel(schedule.startDate)}
            </DetailItem>
            <DetailItem label="Ends">{dateLabel(schedule.endDate)}</DetailItem>
            {schedule.paymentTerms && (
              <DetailItem label="Payment terms">
                {schedule.paymentTerms}
              </DetailItem>
            )}
          </DetailList>
        </SidePanelSection>
        <SidePanelSection title="Template items">
          <ul aria-label="Template items">
            {schedule.template.items.map((item, index) => (
              <li key={index}>
                {item.quantity} × {item.description} · {money(item.unitPrice)}
              </li>
            ))}
          </ul>
          <p>
            Discount {money(schedule.template.discount)} · Tax{" "}
            {schedule.template.taxRate}%
          </p>
        </SidePanelSection>
        {schedule.lastError && <Alert>{schedule.lastError}</Alert>}
        <SidePanelSection title="Generated invoices">
          {result.loading ? (
            <p role="status">Loading invoice history…</p>
          ) : result.error ? (
            <div>
              <Alert>{result.error}</Alert>
              <Button size="panel" variant="outline" onClick={result.retry}>
                Try again
              </Button>
            </div>
          ) : result.data?.rows.length ? (
            <>
              <Table density="directory" aria-label="Generated invoices">
                <TableHeader tinted>
                  <TableRow>
                    {["Billing date", "Invoice", "Status", "Total"].map(
                      (label) => (
                        <TableHead
                          key={label}
                          className={
                            label === "Total" ? "text-right" : undefined
                          }
                        >
                          {label}
                        </TableHead>
                      ),
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.data.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{dateLabel(row.billingDate)}</TableCell>
                      <TableCell>{row.invoice.invoiceNumber}</TableCell>
                      <TableCell>
                        <Pill>{row.invoice.status}</Pill>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {money(row.invoice.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {result.data.total > result.data.pageSize && (
                <TablePaginationFooter
                  {...pageRange(page, result.data.pageSize, result.data.total)}
                  total={result.data.total}
                  page={page}
                  totalPages={Math.ceil(
                    result.data.total / result.data.pageSize,
                  )}
                  onPageChange={setPage}
                  label="Invoice history pages"
                />
              )}
            </>
          ) : (
            <p>No drafts generated yet.</p>
          )}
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

export function RecurringBillingPage() {
  const account = usePortalAccount()
  const canManage = account.role === "ADMIN"
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState<Schedule | "new" | null>(null)
  const [history, setHistory] = useState<Schedule | null>(null)
  const [ending, setEnding] = useState<Schedule | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Page<Schedule> & { schedulingEnabled: boolean }>(
        path + "?page=" + page,
        { signal },
      ),
    [page],
  )
  async function change(row: Schedule, action: Schedule["status"] | "retry") {
    setPending(true)
    setError("")
    try {
      await apiRequest(
        path + "/" + row.id + (action === "retry" ? "/retry" : "/status"),
        {
          method: "POST",
          body: JSON.stringify({ status: action, version: row.version }),
        },
      )
      setEnding(null)
    } catch (reason) {
      setError(errorMessage(reason, "Could not update the schedule."))
      setEnding(null)
    } finally {
      setPending(false)
      result.retry()
    }
  }
  return (
    <section aria-label="Recurring schedules" className="mt-4 grid gap-3">
      {canManage && (
        <div>
          <Button variant="brand" onClick={() => setDraft("new")}>
            Create schedule
          </Button>
        </div>
      )}
      {result.data && !result.data.schedulingEnabled && (
        <Alert variant="info">Local draft generation is disabled.</Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {result.loading ? (
        <p role="status">Loading recurring schedules…</p>
      ) : result.error ? (
        <div>
          <Alert>{result.error}</Alert>
          <Button size="panel" variant="outline" onClick={result.retry}>
            Try again
          </Button>
        </div>
      ) : result.data?.rows.length ? (
        <>
          <Table density="directory" aria-label="Recurring schedules">
            <TableHeader tinted>
              <TableRow>
                {[
                  "Schedule",
                  "Client",
                  "Status",
                  "Next billing date",
                  "Actions",
                ].map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    {row.description}
                    {row.lastError && (
                      <p className="text-sm text-muted-foreground">
                        Cycle needs attention
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.client.fullName ?? row.client.email}
                  </TableCell>
                  <TableCell>
                    {row.status === "ACTIVE" && !row.nextDate
                      ? "No future cycles"
                      : row.status}
                  </TableCell>
                  <TableCell>{dateLabel(row.nextDate)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size={null}
                        variant="rowAction"
                        aria-label={`View details for ${row.description}`}
                        onClick={() => setHistory(row)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <HoverTooltip>View details</HoverTooltip>
                      </Button>
                      {canManage && row.status !== "ENDED" && (
                        <>
                          <Button
                            size="panel"
                            variant="outline"
                            disabled={pending}
                            onClick={() => setDraft(row)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="panel"
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                              change(
                                row,
                                row.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                              )
                            }
                          >
                            {row.status === "ACTIVE" ? "Pause" : "Resume"}
                          </Button>
                          <Button
                            size="panel"
                            variant="outline"
                            disabled={pending}
                            onClick={() => setEnding(row)}
                          >
                            End
                          </Button>
                          {row.lastError && result.data?.schedulingEnabled && (
                            <Button
                              size="panel"
                              variant="outline"
                              disabled={pending}
                              onClick={() => change(row, "retry")}
                            >
                              Retry cycle
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {result.data.total > result.data.pageSize && (
            <TablePaginationFooter
              {...pageRange(page, result.data.pageSize, result.data.total)}
              total={result.data.total}
              page={page}
              totalPages={Math.ceil(result.data.total / result.data.pageSize)}
              onPageChange={setPage}
              label="Schedule pages"
            />
          )}
        </>
      ) : (
        <EmptyState
          title="No recurring schedules"
          description="Monthly invoice schedules will appear here."
        />
      )}
      {draft && (
        <InvoiceDraftPanel
          recurring={{ schedule: draft === "new" ? undefined : draft }}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setPage(1)
            result.retry()
          }}
        />
      )}
      {history && (
        <CycleHistory schedule={history} onClose={() => setHistory(null)} />
      )}
      {ending && (
        <ConfirmationDialog
          pending={pending}
          pendingLabel="Ending…"
          onClose={() => setEnding(null)}
          title="End recurring schedule?"
          description="Future drafts stop. Generated invoices stay in Billing."
          confirmLabel="End schedule"
          onConfirm={() => change(ending, "ENDED")}
        />
      )}
    </section>
  )
}
