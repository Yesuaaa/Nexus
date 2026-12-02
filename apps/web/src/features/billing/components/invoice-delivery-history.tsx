"use client"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"

type History = {
  enabled: boolean
  recipient: string
  total: number
  pageSize: number
  rows: {
    id: string
    kind: string
    recipient: string
    outcome: string
    createdAt: string
    failure: string | null
  }[]
}

export function InvoiceDeliveryHistory({
  invoiceId,
  canManage,
}: {
  invoiceId: string
  canManage: boolean
}) {
  const [page, setPage] = useState(1)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [failure, setFailure] = useState("")
  const endpoint =
    "/api/billing/invoices/" + encodeURIComponent(invoiceId) + "/delivery"
  const { data, error, loading, retry } = useAsyncResource(
    (signal) => apiRequest<History>(endpoint + "?page=" + page, { signal }),
    [endpoint, page],
  )
  async function send() {
    if (!data || pending) return
    setPending(true)
    setFailure("")
    setMessage("")
    try {
      const result = await apiRequest<{ outcome: string; failure?: string }>(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify({ key, recipient: data.recipient }),
        },
      )
      setKey(crypto.randomUUID())
      if (result.outcome === "SIMULATED")
        setMessage("Invoice captured locally.")
      else setFailure(result.failure || "Local capture failed.")
      setPage(1)
      retry()
    } catch (reason) {
      setFailure(errorMessage(reason, "Could not capture the invoice."))
    } finally {
      setPending(false)
    }
  }
  return (
    <section aria-label="Invoice delivery" className="grid gap-2 text-sm">
      <h3 className="font-semibold">Invoice delivery</h3>
      {error && (
        <div>
          <Alert>{error}</Alert>
          <Button size="sm" variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {loading && <p role="status">Loading delivery history…</p>}
      {data && (
        <>
          <p>Recipient {data.recipient}</p>
          {canManage && data.enabled && (
            <div>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || loading}
                onClick={send}
              >
                {pending ? "Capturing…" : "Send invoice (local simulation)"}
              </Button>
            </div>
          )}
          {message && <p role="status">{message}</p>}
          {failure && <Alert>{failure}</Alert>}
          {data.rows.length ? (
            <ul aria-label="Delivery history" className="grid gap-2">
              {data.rows.map((attempt) => (
                <li key={attempt.id} className="border-b border-border pb-2">
                  <div>
                    {attempt.kind === "REMINDER" ? "Reminder" : "Invoice"} ·{" "}
                    {attempt.outcome === "SIMULATED"
                      ? "Captured locally"
                      : "Failed"}
                  </div>
                  <div>
                    {attempt.recipient} ·{" "}
                    {new Date(attempt.createdAt).toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                    })}
                  </div>
                  {attempt.failure && <p>{attempt.failure}</p>}
                </li>
              ))}
            </ul>
          ) : (
            !loading && <p>No delivery attempts yet.</p>
          )}
          {data.total > data.pageSize && (
            <TablePaginationFooter
              {...pageRange(page, data.pageSize, data.total)}
              page={page}
              total={data.total}
              totalPages={Math.ceil(data.total / data.pageSize)}
              onPageChange={setPage}
              label="Delivery history pages"
              disabled={loading}
            />
          )}
        </>
      )}
    </section>
  )
}
