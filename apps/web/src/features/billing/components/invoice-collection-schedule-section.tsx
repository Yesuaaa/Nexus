"use client"

import { useId, useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { DateInput } from "@/components/ui/date-input"
import { SidePanelSection } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import {
  canAccessBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"

type Schedule = { expectedCollectionDate: string | null; version: number }

export function InvoiceCollectionScheduleSection({
  invoiceId,
  canManage,
  today,
  onChanged,
}: {
  invoiceId: string
  canManage: boolean
  today: string
  onChanged: () => void
}) {
  const account = usePortalAccount()
  const canRead =
    canAccessBilling(account) &&
    canUseAdminPage(account, "billing-invoices", "read")
  const canEdit = canManage && account.role === "ADMIN"
  const field = useId()
  const path =
    "/api/billing/invoices/" +
    encodeURIComponent(invoiceId) +
    "/collection-schedule"
  const resource = useAsyncResource(
    (signal) => apiRequest<Schedule>(path, { signal }),
    [path],
    {
      enabled: canRead,
      fallbackError: "Could not load the collection schedule.",
    },
  )
  const schedule = resource.data
  const [draft, setDraft] = useState<{ date: string; version: number } | null>(
    null,
  )
  const [clearVersion, setClearVersion] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const savedDate = schedule?.expectedCollectionDate ?? ""
  const date = draft?.date ?? savedDate

  async function save(expectedCollectionDate: string | null, version: number) {
    if (saving) return
    setSaving(true)
    setError("")
    setMessage("")
    try {
      resource.setData(
        await apiRequest<Schedule>(path, {
          method: "PATCH",
          body: JSON.stringify({ expectedCollectionDate, version }),
        }),
      )
      setClearVersion(null)
      setDraft(null)
      setMessage(
        expectedCollectionDate
          ? "Expected collection date saved."
          : "Expected collection date cleared.",
      )
      onChanged()
    } catch (reason) {
      setError(
        errorMessage(reason, "Could not update the collection schedule."),
      )
      setClearVersion(null)
      setDraft(null)
      resource.retry()
    } finally {
      setSaving(false)
    }
  }

  if (!canRead) return null
  return (
    <SidePanelSection title="Collection schedule">
      {resource.loading && <p role="status">Loading collection schedule…</p>}
      {resource.error && (
        <>
          <Alert variant="text">{resource.error}</Alert>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resource.retry}
          >
            Try again
          </Button>
        </>
      )}
      {schedule && (
        <>
          <p className="text-sm text-muted-foreground">
            {savedDate
              ? "Cash Planning uses this date. The contractual due date stays the same."
              : "Cash Planning uses the contractual due date when no expected date is set."}
          </p>
          {canEdit ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (draft && date && date !== savedDate)
                  void save(date, draft.version)
              }}
            >
              <label htmlFor={field}>Expected collection date</label>
              <DateInput
                id={field}
                min={today}
                value={date}
                disabled={saving || resource.loading || !!resource.error}
                onChange={(event) =>
                  setDraft({
                    date: event.target.value,
                    version: draft?.version ?? schedule.version,
                  })
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  type="submit"
                  disabled={
                    saving ||
                    resource.loading ||
                    !!resource.error ||
                    !date ||
                    date < today ||
                    date === savedDate
                  }
                >
                  {saving ? "Saving…" : "Save date"}
                </Button>
                {savedDate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving || resource.loading || !!resource.error}
                    onClick={() => {
                      setError("")
                      setClearVersion(schedule.version)
                    }}
                  >
                    Clear date
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <p>Expected collection date: {savedDate || "Not scheduled"}</p>
          )}
        </>
      )}
      {error && <Alert variant="text">{error}</Alert>}
      {message && <p role="status">{message}</p>}
      {clearVersion !== null && (
        <ConfirmationDialog
          title="Clear expected collection date?"
          description="Cash Planning will use the contractual due date."
          confirmLabel="Clear date"
          pendingLabel="Clearing…"
          pending={saving}
          destructive={false}
          onClose={() => setClearVersion(null)}
          onConfirm={() => void save(null, clearVersion)}
        />
      )}
    </SidePanelSection>
  )
}
