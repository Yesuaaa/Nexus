"use client"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { FormInput } from "@/components/ui/form-input"
import { Pill } from "@/components/ui/pill"
import {
  SidePanelSection,
  DetailList,
  DetailItem,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"

type Destination = {
  id: string
  employeeId: string
  status: string
  channel: string
  masked: string
  holderName: string
  submittedBy: string
  submitterName?: string
  reviewedBy: string | null
  reviewerName?: string | null
  reviewedAt: string | null
  reason: string | null
  employee?: { fullName: string; employeeId: string }
}

function DestinationHistory({ id }: { id: string }) {
  const history = useAsyncResource(
    (signal) =>
      apiRequest<{
        events: {
          id: string
          action: string
          actorId: string
          actorName: string
          createdAt: string
          reason: string | null
        }[]
      }>(
        `/api/payroll/disbursements/destinations/${encodeURIComponent(id)}/history`,
        { signal },
      ),
    [id],
  )
  return (
    <div>
      {history.error && <Alert>{history.error}</Alert>}
      {history.loading && <p>Loading history…</p>}
      {history.data?.events.map((event) => (
        <p key={event.id} className="text-xs">
          {event.action} · {event.actorName || event.actorId} ·{" "}
          {new Date(event.createdAt).toLocaleString()}
          {event.reason ? ` · ${event.reason}` : ""}
        </p>
      ))}
    </div>
  )
}

export function PayrollDestinations({
  admin = false,
  canManage = false,
}: {
  admin?: boolean
  canManage?: boolean
}) {
  const [refresh, setRefresh] = useState(0)
  const [status, setStatus] = useState("")
  const [fixture, setFixture] = useState("GCASH_TEST")
  const [search, setSearch] = useState("")
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [historyId, setHistoryId] = useState("")
  const path = admin
    ? "/api/payroll/disbursements/destinations"
    : "/api/staff/my-payroll/destinations"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{ destinations: Destination[] }>(
        `${path}${admin ? `?${new URLSearchParams({ status, search })}` : ""}`,
        { signal },
      ),
    [path, status, search, refresh],
    { fallbackError: "Couldn't load payment details." },
  )
  const items = (resource.data?.destinations ?? []).filter(
    (item) =>
      !search ||
      `${item.employee?.fullName ?? ""} ${item.employee?.employeeId ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  async function change(url: string, body: object) {
    setBusy(true)
    setError("")
    try {
      await apiRequest(url, { method: "POST", body: JSON.stringify(body) })
      setReasons({})
      setRefresh((value) => value + 1)
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't update payment details."))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SidePanelSection
      title={admin ? "Payout destination review" : "My payment details"}
    >
      <p className="m-0 text-sm text-muted-foreground">
        Test destinations use synthetic details. Do not enter real account
        information.
      </p>
      {admin ? (
        <div className="flex flex-wrap gap-2">
          <FormInput
            aria-label="Search employees"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employees"
          />
          <FilterSelect
            label="Destination status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "All statuses" },
              ...["DRAFT", "PENDING", "APPROVED", "REJECTED", "INACTIVE"].map(
                (value) => ({ value, label: value }),
              ),
            ]}
          />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <FilterSelect
            label="Test destination type"
            value={fixture}
            onChange={setFixture}
            options={[
              { value: "GCASH_TEST", label: "Test GCash" },
              { value: "BPI_TEST", label: "Test BPI bank account" },
            ]}
          />
          <Button
            disabled={busy}
            onClick={() => void change(path, { fixture })}
          >
            Add test destination
          </Button>
        </div>
      )}
      {(resource.error || error) && <Alert>{error || resource.error}</Alert>}
      {resource.loading && <p>Loading payment details…</p>}
      {!resource.loading && !items.length && <p>No destinations found.</p>}
      {items.map((item) => (
        <div key={item.id} className="grid gap-2">
          <DetailList>
            {admin && (
              <DetailItem label="Employee">
                {item.employee?.fullName ?? item.employeeId}
              </DetailItem>
            )}
            <DetailItem label="Destination">
              {item.channel === "PH_BPI" ? "BPI" : "GCash"} · {item.masked}
            </DetailItem>
            <DetailItem label="Account holder">{item.holderName}</DetailItem>
            <DetailItem label="Status">
              <Pill
                tone={
                  item.status === "APPROVED"
                    ? "success"
                    : item.status === "REJECTED"
                      ? "danger"
                      : "neutral"
                }
              >
                {item.status}
              </Pill>
            </DetailItem>
            <DetailItem label="Submitted by">
              {item.submitterName ?? item.submittedBy}
            </DetailItem>
            {item.reviewedBy && (
              <DetailItem label="Reviewed by">
                {item.reviewerName ?? item.reviewedBy}
              </DetailItem>
            )}
            {item.reviewedAt && (
              <DetailItem label="Reviewed at">
                {new Date(item.reviewedAt).toLocaleString()}
              </DetailItem>
            )}
            {item.reason && (
              <DetailItem label="Reason">{item.reason}</DetailItem>
            )}
          </DetailList>
          {!admin && item.status === "DRAFT" && (
            <Button
              disabled={busy}
              onClick={() => void change(`${path}/${item.id}/submit`, {})}
            >
              Submit for approval
            </Button>
          )}
          {!admin && ["DRAFT", "PENDING", "APPROVED"].includes(item.status) && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void change(`${path}/${item.id}/withdraw`, {})}
            >
              Withdraw destination
            </Button>
          )}
          {admin && (
            <div>
              <Button
                variant="outline"
                onClick={() =>
                  setHistoryId(historyId === item.id ? "" : item.id)
                }
              >
                {historyId === item.id ? "Hide history" : "View history"}
              </Button>
              {historyId === item.id && <DestinationHistory id={item.id} />}
            </div>
          )}
          {admin && canManage && item.status === "PENDING" && (
            <div className="grid gap-2">
              <FormInput
                aria-label={`Rejection reason for ${item.employee?.fullName ?? "employee"}`}
                value={reasons[item.id] ?? ""}
                onChange={(event) =>
                  setReasons((current) => ({
                    ...current,
                    [item.id]: event.target.value,
                  }))
                }
                placeholder="Rejection reason"
              />
              <div className="flex gap-2">
                <Button
                  disabled={busy}
                  onClick={() =>
                    void change(`${path}/${item.id}/decision`, {
                      action: "APPROVE",
                    })
                  }
                >
                  Approve
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || (reasons[item.id] ?? "").trim().length < 5}
                  onClick={() =>
                    void change(`${path}/${item.id}/decision`, {
                      action: "REJECT",
                      reason: reasons[item.id] ?? "",
                    })
                  }
                >
                  Reject
                </Button>
              </div>
            </div>
          )}
        </div>
      ))}
    </SidePanelSection>
  )
}
