"use client"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { AccordionSection } from "@/components/ui/simple-accordion"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { recordVerifiedPayrollSettlement } from "../api/payroll-runs-api"
import { postBankFile } from "../api/payroll-bank-files-api"

type Settlement = {
  id: string
  amount: string
  reference: string
  reversesId: string | null
}
type ResponseRow = {
  id: string
  rowNumber: number
  bankReference: string | null
  amount: string | null
  currency: string | null
  transactionDate: string | null
  classification: string
  match: string
  effectiveMatch: string
  resultCode: string | null
  issue: string | null
  priorSettlementId: string | null
  settlement: Settlement | null
  reviews: {
    id: string
    decision: string
    reason: string
    evidence: string
    createdAt: string
    createdBy: string
    correctedInstructionId: string | null
  }[]
  instruction: {
    id: string
    amount: string
    approvedAmount: string
    releasedAmount: string
    reserved: string | null
    payoutItem: {
      payrollItemId: string
      payrollItem: { employeeNameSnapshot: string }
    }
    settlements: Settlement[]
  } | null
  import: {
    id: string
    fileName: string
    checksum: string
    format: { version: number }
    export: {
      id: string
      bankBatchId: string
      version: { institution: string }
    }
  }
}

const human = (value: string) => value.toLowerCase().replaceAll("_", " ")

type BankResponseReconciliationProps = {
  runId: string
  exceptions: boolean
  manage: boolean
  onChange: () => void
  itemId?: string
}

export function PayrollBankResponseReconciliation(
  props: BankResponseReconciliationProps,
) {
  const [open, setOpen] = useState(false)
  return (
    <AccordionSection
      title={
        props.exceptions ? "Bank response exceptions" : "Bank response evidence"
      }
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      {open && <BankResponseList {...props} />}
    </AccordionSection>
  )
}

function BankResponseList({
  runId,
  exceptions,
  manage,
  onChange,
  itemId,
}: BankResponseReconciliationProps) {
  const [page, setPage] = useState(1)
  const [row, select] = useState<ResponseRow | null>(null)
  const path = `/api/payroll/runs/${encodeURIComponent(runId)}/reconciliation/bank-responses`
  const rows = useAsyncResource(
    (signal) =>
      apiRequest<{ rows: ResponseRow[]; total: number }>(
        `${path}?exceptions=${exceptions}&page=${page}${itemId ? `&itemId=${encodeURIComponent(itemId)}` : ""}`,
        { signal },
      ),
    [runId, itemId, exceptions, page],
  )
  return (
    <section className="grid min-w-0 gap-2" aria-label="Bank response evidence">
      <p className="text-sm text-muted-foreground">
        Reported by the bank. Verified payments appear in the settlement ledger
        after Finance review.
      </p>
      {rows.error && <Alert role="alert">{rows.error}</Alert>}
      {rows.loading && !rows.data && (
        <p role="status">Loading bank responses</p>
      )}
      {!rows.loading && !rows.error && !rows.data?.rows.length && (
        <p className="text-sm">No bank responses in this view.</p>
      )}
      {Boolean(rows.data?.rows.length) && (
        <Table density="directory" className="min-w-[650px]">
          <TableHeader tinted>
            <TableRow>
              {[
                "Employee",
                "Bank reference",
                "Bank result",
                "Reported amount",
                "Finance",
              ].map((label) => (
                <TableHead key={label} scope="col">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.data?.rows.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>
                  {entry.instruction?.payoutItem.payrollItem
                    .employeeNameSnapshot || "Unassigned"}
                </TableCell>
                <TableCell>{entry.bankReference ?? "—"}</TableCell>
                <TableCell className="capitalize">
                  {human(entry.classification)} · {human(entry.effectiveMatch)}
                </TableCell>
                <TableCell>
                  {entry.amount ? `${entry.currency} ${entry.amount}` : "—"}
                </TableCell>
                <TableCell>
                  <p>
                    {entry.settlement
                      ? `Verified ${entry.settlement.amount}`
                      : entry.reviews.some(
                            (review) => review.decision === "REJECTED",
                          )
                        ? "Evidence rejected"
                        : "Awaiting review"}
                  </p>
                  <Button variant="outline" onClick={() => select(entry)}>
                    View evidence
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {(page > 1 || (rows.data?.total ?? 0) > 25) && (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={page === 1 || rows.loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">Page {page}</span>
          <Button
            variant="outline"
            disabled={page * 25 >= (rows.data?.total ?? 0) || rows.loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
      {row && (
        <ResponseDetails
          row={row}
          path={path}
          runId={runId}
          manage={manage}
          close={() => select(null)}
          changed={() => {
            select(null)
            rows.retry()
            onChange()
          }}
        />
      )}
    </section>
  )
}

function ResponseDetails({
  row,
  path,
  runId,
  manage,
  close,
  changed,
}: {
  row: ResponseRow
  path: string
  runId: string
  manage: boolean
  close: () => void
  changed: () => void
}) {
  const [action, setAction] = useState<
    | "ACKNOWLEDGED"
    | "REJECTED"
    | "CORRECT_MATCH"
    | "CLOSED_NO_TRANSFER"
    | "CONFIRM"
    | null
  >(null)
  const [correctedInstructionId, setCorrectedInstructionId] = useState("")
  const [reason, setReason] = useState("")
  const [evidence, setEvidence] = useState("")
  const [amount, setAmount] = useState("")
  const [reference, setReference] = useState(
    row.classification === "RETURNED" ? "" : (row.bankReference ?? ""),
  )
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const instruction = row.instruction
  const canConfirm =
    manage &&
    instruction &&
    ["EXACT_MATCH", "MANUALLY_MATCHED"].includes(row.effectiveMatch) &&
    !row.settlement &&
    !row.reviews.some(({ decision }) => decision === "REJECTED") &&
    (["SUCCESS", "PARTIAL_SUCCESS"].includes(row.classification) ||
      Boolean(row.priorSettlementId))
  async function save() {
    setBusy(true)
    setError("")
    try {
      if (action === "CONFIRM" && instruction) {
        await recordVerifiedPayrollSettlement(runId, {
          itemId: instruction.payoutItem.payrollItemId,
          bankResponseRowId: row.id,
          method: "BANK_TRANSFER",
          currency: "PHP",
          amount,
          reference,
          paymentDate: row.transactionDate?.slice(0, 10) ?? "",
          reason,
          evidence,
          confirmedLive: confirmed,
          ...(row.priorSettlementId
            ? { reversesId: row.priorSettlementId }
            : { bankInstructionId: instruction.id }),
        })
      } else {
        await postBankFile(`${path}/${row.id}/review`, {
          decision: action,
          reason,
          evidence,
          correctedInstructionId,
        })
      }
      changed()
    } catch (failure) {
      setError(
        errorMessage(failure, "The Finance review could not be recorded."),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bank response evidence</DialogTitle>
          <DialogDescription>
            {row.import.export.version.institution} · {row.import.fileName} ·
            Row {row.rowNumber}
          </DialogDescription>
        </DialogHeader>
        {error && <Alert role="alert">{error}</Alert>}
        <dl className="grid gap-2 break-words text-sm sm:grid-cols-2">
          <div>
            <dt>Bank reference</dt>
            <dd>{row.bankReference ?? "—"}</dd>
          </div>
          <div>
            <dt>Bank result</dt>
            <dd>
              {row.resultCode ?? "—"} · {human(row.classification)}
            </dd>
          </div>
          <div>
            <dt>Matching</dt>
            <dd>
              {human(row.match)}
              {row.issue && ` · ${row.issue}`}
            </dd>
          </div>
          {row.effectiveMatch !== row.match && (
            <div>
              <dt>Reviewed match</dt>
              <dd>
                {human(row.effectiveMatch)} · {instruction?.id}
              </dd>
            </div>
          )}
          <div>
            <dt>Reported amount and date</dt>
            <dd>
              {row.currency} {row.amount} · {row.transactionDate?.slice(0, 10)}
            </dd>
          </div>
          <div>
            <dt>Bank batch</dt>
            <dd className="break-all">{row.import.export.bankBatchId}</dd>
          </div>
          <div>
            <dt>Export</dt>
            <dd className="break-all">{row.import.export.id}</dd>
          </div>
          <div>
            <dt>Import and response version</dt>
            <dd className="break-all">
              {row.import.id} · v{row.import.format.version}
            </dd>
          </div>
          {instruction && (
            <>
              <div>
                <dt>Approved payroll</dt>
                <dd>PHP {instruction.approvedAmount}</dd>
              </div>
              <div>
                <dt>Original instruction</dt>
                <dd>PHP {instruction.amount}</dd>
              </div>
              <div>
                <dt>Active allocation</dt>
                <dd>
                  {instruction.reserved === null
                    ? "Review required"
                    : `PHP ${instruction.reserved}`}
                </dd>
              </div>
              <div>
                <dt>Verified settlements and reversals</dt>
                <dd>
                  {instruction.settlements
                    .map(
                      (entry) =>
                        `${entry.reversesId ? "Reversal " : ""}PHP ${entry.amount}`,
                    )
                    .join(", ") || "—"}
                </dd>
              </div>
            </>
          )}
        </dl>
        {manage && (
          <div>
            <Button
              variant="outline"
              onClick={() => {
                setError("")
                void downloadAuthenticatedFile(
                  `${path}/${row.id}/download`,
                  row.import.fileName,
                ).catch((failure: unknown) =>
                  setError(
                    errorMessage(failure, "The evidence download failed."),
                  ),
                )
              }}
            >
              Download original evidence
            </Button>
          </div>
        )}
        {row.reviews.map((review) => (
          <p key={review.id} className="border-t pt-2 text-sm">
            {human(review.decision)} · {review.createdAt.slice(0, 10)} ·{" "}
            {review.createdBy} · {review.reason} · {review.evidence}
            {review.correctedInstructionId &&
              ` · ${review.correctedInstructionId}`}
          </p>
        ))}
        {manage && !action && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAction("ACKNOWLEDGED")}>
              Record investigation
            </Button>
            {!row.settlement && (
              <Button variant="outline" onClick={() => setAction("REJECTED")}>
                Reject evidence
              </Button>
            )}
            {row.match === "EXACT_MATCH" &&
              ["FAILED", "REJECTED"].includes(row.classification) &&
              !row.reviews.some(({ decision }) =>
                ["REJECTED", "CLOSED_NO_TRANSFER"].includes(decision),
              ) && (
                <Button
                  variant="outline"
                  onClick={() => setAction("CLOSED_NO_TRANSFER")}
                >
                  Verify no transfer
                </Button>
              )}
            {row.effectiveMatch === "UNMATCHED" &&
              row.classification === "SUCCESS" &&
              !row.reviews.some(({ decision }) => decision === "REJECTED") && (
                <Button
                  variant="outline"
                  onClick={() => setAction("CORRECT_MATCH")}
                >
                  Record verified match
                </Button>
              )}
            {canConfirm && (
              <Button onClick={() => setAction("CONFIRM")}>
                {row.priorSettlementId
                  ? "Review linked reversal"
                  : "Review settlement"}
              </Button>
            )}
          </div>
        )}
        {action && (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <fieldset disabled={busy} className="grid gap-3">
              {action === "CONFIRM" && (
                <>
                  <label className="grid gap-1 text-sm">
                    Actual verified PHP amount
                    <FormInput
                      required
                      inputMode="decimal"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    External reference
                    <FormInput
                      required
                      value={reference}
                      maxLength={160}
                      onChange={(event) => setReference(event.target.value)}
                    />
                  </label>
                  <label className="text-sm">
                    <input
                      required
                      type="checkbox"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />{" "}
                    I independently verified the actual payment evidence.
                  </label>
                </>
              )}
              {action === "CORRECT_MATCH" && (
                <label className="grid gap-1 text-sm">
                  Verified instruction reference from the original export
                  <FormInput
                    required
                    maxLength={160}
                    value={correctedInstructionId}
                    onChange={(event) =>
                      setCorrectedInstructionId(event.target.value)
                    }
                  />
                </label>
              )}
              <label className="grid gap-1 text-sm">
                Reason
                <FormTextarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Supporting evidence reference
                <FormInput
                  required
                  minLength={3}
                  maxLength={500}
                  value={evidence}
                  onChange={(event) => setEvidence(event.target.value)}
                />
              </label>
            </fieldset>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setAction(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {action === "CONFIRM"
                  ? row.priorSettlementId
                    ? "Confirm linked reversal"
                    : "Confirm verified settlement"
                  : "Save decision"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
