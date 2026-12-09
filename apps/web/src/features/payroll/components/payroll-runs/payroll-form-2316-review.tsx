"use client"

import { useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"

const steps = [
  ["PREPARED", "Record preparation"],
  ["REVIEWED", "Record independent review"],
  ["ISSUED", "Record issuance"],
  ["DELIVERED", "Record employee delivery"],
] as const

type FormHistory = {
  taxYear: number
  terminationTax: {
    annualTaxable: string | null
    annualTaxDue: string | null
    withholding: string
  }
  events: { stage: string; documentReference: string; evidence: string }[]
}

export function PayrollForm2316Review({
  runId,
  employeeId,
  canManage,
}: {
  runId: string
  employeeId: string
  canManage: boolean
}) {
  const path = `/api/payroll/runs/${encodeURIComponent(runId)}/form-2316/${encodeURIComponent(employeeId)}`
  const [updated, setUpdated] = useState<FormHistory>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const history = useAsyncResource(
    (signal) => apiRequest<FormHistory>(path, { signal }),
    [path],
  )
  const data = updated ?? history.data
  const next = data ? steps[data.events.length] : undefined

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!next || pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      setUpdated(
        await apiRequest<FormHistory>(path, {
          method: "POST",
          body: JSON.stringify({
            ...Object.fromEntries(fields),
            stage: next[0],
          }),
        }),
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not record Form 2316 evidence.",
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <SidePanelSection title="Termination Form 2316">
      {history.loading && !data && (
        <p role="status">Loading Form 2316 history…</p>
      )}
      {(error || history.error) && <Alert>{error || history.error}</Alert>}
      {data && (
        <DetailList>
          <DetailItem label="Tax year">{data.taxYear}</DetailItem>
          <DetailItem label="Annual taxable compensation (PHP)">
            {data.terminationTax.annualTaxable ?? "Unavailable"}
          </DetailItem>
          <DetailItem label="Annual tax due (PHP)">
            {data.terminationTax.annualTaxDue ?? "Unavailable"}
          </DetailItem>
          {data.events.map((entry) => (
            <DetailItem key={entry.stage} label={entry.stage}>
              {entry.documentReference} · {entry.evidence}
            </DetailItem>
          ))}
        </DetailList>
      )}
      {canManage && next && (
        <Form key={next[0]} onSubmit={submit} className="grid gap-2">
          <label>
            Official document reference
            <FormInput
              name="documentReference"
              required
              maxLength={250}
              defaultValue={data?.events[0]?.documentReference}
              readOnly={!!data?.events.length}
            />
          </label>
          {next[0] === "DELIVERED" && (
            <>
              <label>
                Actual last compensation payment date
                <FormInput name="lastPaymentDate" type="date" required />
              </label>
              <label>
                Actual employee receipt date
                <FormInput name="deliveredDate" type="date" required />
              </label>
            </>
          )}
          <label>
            {next[0] === "DELIVERED"
              ? "Employee receipt evidence"
              : "Supporting evidence"}
            <FormTextarea name="evidence" required maxLength={1500} />
          </label>
          <Button type="submit" disabled={pending}>
            {next[1]}
          </Button>
        </Form>
      )}
    </SidePanelSection>
  )
}
