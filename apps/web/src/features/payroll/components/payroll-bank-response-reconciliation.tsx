"use client"

import { useId, useRef, useState } from "react"
import { Paperclip } from "lucide-react"
import { RequiredMark } from "@/components/ui/required-mark"
import { AttachmentPreview } from "@/features/request-workflow/components/attachment-preview"
import { prepareDocumentUpload } from "@/lib/file-base64"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { Pill } from "@/components/ui/pill"
import {
  DetailList,
  DetailItem,
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  SidePanelSection,
  SidePanelFooter,
} from "@/components/ui/side-panel"
import { AccordionSection } from "@/components/ui/simple-accordion"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { recordVerifiedPayrollSettlement } from "../api/payroll-runs-api"
import { postBankFile } from "../api/payroll-bank-files-api"
import { formatPayrollMoney } from "../model/money"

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
  settlement: (Settlement & { evidenceFile?: { name: string } | null }) | null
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
      bankBatch: { batchId: string }
      version: { institution: string }
    }
  }
}

const human = (value: string) => value.toLowerCase().replaceAll("_", " ")

function canConfirmResponse(row: ResponseRow, manage: boolean) {
  return (
    manage &&
    Boolean(row.instruction) &&
    ["EXACT_MATCH", "MANUALLY_MATCHED"].includes(row.effectiveMatch) &&
    !row.settlement &&
    !row.reviews.some(({ decision }) => decision === "REJECTED") &&
    (["SUCCESS", "PARTIAL_SUCCESS"].includes(row.classification) ||
      Boolean(row.priorSettlementId))
  )
}

function responseAmount(row: ResponseRow) {
  if (!row.amount) return "—"
  return row.currency === "PHP"
    ? formatPayrollMoney(row.amount)
    : [row.currency, row.amount].filter(Boolean).join(" ")
}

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
  if (!props.exceptions) return <BankResponseList {...props} />
  return (
    <AccordionSection
      title="Bank response exceptions"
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
  const [selection, select] = useState<{
    row: ResponseRow
    review: boolean
  } | null>(null)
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
      {!exceptions && (
        <h3 className="text-sm font-semibold">Bank response evidence</h3>
      )}
      {rows.error && <Alert role="alert">{rows.error}</Alert>}
      {rows.loading && !rows.data && (
        <p role="status" className="text-xs text-muted-foreground">
          Loading bank responses
        </p>
      )}
      {!rows.loading && !rows.error && !rows.data?.rows.length && (
        <p className="text-xs text-muted-foreground">
          No bank responses recorded.
        </p>
      )}
      {Boolean(rows.data?.rows.length) && (
        <ul className="m-0 grid list-none gap-2 p-0">
          {rows.data?.rows.map((entry) => {
            const review = !exceptions && canConfirmResponse(entry, manage)
            const rejected = entry.reviews.some(
              ({ decision }) => decision === "REJECTED",
            )
            const status = entry.settlement
              ? "Verified"
              : rejected
                ? "Evidence rejected"
                : entry.reviews.some(
                      ({ decision }) => decision === "CLOSED_NO_TRANSFER",
                    )
                  ? "No transfer verified"
                  : "Awaiting review"
            return (
              <li
                key={entry.id}
                className="grid min-w-0 gap-3 rounded-lg border border-border p-4"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <div className="min-w-0">
                    {exceptions && (
                      <p className="text-sm font-medium">
                        {entry.instruction?.payoutItem.payrollItem
                          .employeeNameSnapshot ?? "Unassigned"}
                      </p>
                    )}
                    <p className="text-sm font-semibold tabular-nums">
                      {responseAmount(entry)}
                    </p>
                    <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {entry.bankReference ?? "No bank reference"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-1.5">
                    <Pill
                      tone={
                        entry.classification === "SUCCESS"
                          ? "success"
                          : "neutral"
                      }
                    >
                      <span className="capitalize">
                        {human(entry.classification)}
                      </span>
                    </Pill>
                    <Pill tone={entry.settlement ? "success" : "neutral"}>
                      {status}
                    </Pill>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground first-letter:uppercase">
                    {human(entry.effectiveMatch)}
                    {entry.settlement &&
                      " · " + formatPayrollMoney(entry.settlement.amount)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => select({ row: entry, review: false })}
                    >
                      View evidence
                    </Button>
                    {review && (
                      <Button
                        size="sm"
                        onClick={() => select({ row: entry, review: true })}
                      >
                        {entry.priorSettlementId
                          ? "Review linked reversal"
                          : "Review settlement"}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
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
      {selection && (
        <ResponseDetails
          row={selection.row}
          review={selection.review}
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
  review,
  path,
  runId,
  manage,
  close,
  changed,
}: {
  row: ResponseRow
  review: boolean
  path: string
  runId: string
  manage: boolean
  close: () => void
  changed: () => void
}) {
  const formId = useId()
  const evidenceInput = useRef<HTMLInputElement>(null)
  const [action, setAction] = useState<
    | "ACKNOWLEDGED"
    | "REJECTED"
    | "CORRECT_MATCH"
    | "CLOSED_NO_TRANSFER"
    | "RELEASE_RESERVATION"
    | "CONFIRM"
    | null
  >(review ? "CONFIRM" : null)
  const [correctedInstructionId, setCorrectedInstructionId] = useState("")
  const [reason, setReason] = useState("")
  const [evidence, setEvidence] = useState("")
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const [useEvidenceReference, setUseEvidenceReference] = useState(false)
  const [amount, setAmount] = useState("")
  const [reference, setReference] = useState(
    row.classification === "RETURNED" ? "" : (row.bankReference ?? ""),
  )
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const instruction = row.instruction
  const canRelease =
    manage &&
    Number(instruction?.reserved) > 0 &&
    row.reviews.some(({ decision }) => decision === "CLOSED_NO_TRANSFER") &&
    !row.reviews.some(({ decision }) => decision === "REJECTED")
  const canConfirm = canConfirmResponse(row, manage)
  const attachingEvidence = action === "CONFIRM" && !useEvidenceReference
  const savedEvidence = row.settlement?.evidenceFile
  const settlementId = row.settlement?.id
  async function save() {
    if (attachingEvidence && !evidenceFile) return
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
          ...(attachingEvidence && evidenceFile
            ? {
                evidenceFile: {
                  ...(await prepareDocumentUpload(evidenceFile)),
                  uploadId: crypto.randomUUID(),
                },
              }
            : { evidence: evidence.trim() }),
          confirmedLive: confirmed,
          ...(row.priorSettlementId
            ? { reversesId: row.priorSettlementId }
            : { bankInstructionId: instruction.id }),
        })
      } else if (action === "RELEASE_RESERVATION" && instruction) {
        await postBankFile(
          `/api/payroll/disbursements/${row.import.export.bankBatch.batchId}/bank-instructions/${instruction.id}/release`,
          {
            reason: "NO_PAYMENT_VERIFIED",
            evidenceId: row.import.id,
            expectedReserved: instruction.reserved,
            confirmedNoOutstandingTransfer: confirmed,
          },
        )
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
    <SidePanel
      open
      busy={busy}
      dismissible={!action}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <SidePanelHeader
        title={
          review
            ? row.priorSettlementId
              ? "Review linked reversal"
              : "Review settlement"
            : "Bank response evidence"
        }
        description={
          row.import.export.version.institution + " · Row " + row.rowNumber
        }
        closeDisabled={busy}
      />
      <SidePanelBody className="grid content-start gap-5">
        {error && <Alert role="alert">{error}</Alert>}
        <SidePanelSection title="Bank response">
          <DetailList layout="summary">
            <DetailItem label="Reported amount" emphasis>
              {responseAmount(row)}
            </DetailItem>
            <DetailItem label="Bank result">
              <Pill
                tone={row.classification === "SUCCESS" ? "success" : "neutral"}
              >
                <span className="capitalize">{human(row.classification)}</span>
              </Pill>
            </DetailItem>
            <DetailItem label="Bank reference">{row.bankReference}</DetailItem>
            <DetailItem label="Transaction date">
              {row.transactionDate?.slice(0, 10)}
            </DetailItem>
            <DetailItem label="Match">
              <span className="capitalize">{human(row.effectiveMatch)}</span>
            </DetailItem>
            {instruction && (
              <DetailItem label="Active allocation">
                {instruction.reserved === null
                  ? "Review required"
                  : formatPayrollMoney(instruction.reserved)}
              </DetailItem>
            )}
          </DetailList>
          {row.issue && (
            <p className="text-xs text-muted-foreground">{row.issue}</p>
          )}
        </SidePanelSection>
        {manage && settlementId && savedEvidence && (
          <SidePanelSection title="Supporting evidence">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-w-full"
              onClick={() => {
                setError("")
                const evidencePath =
                  "/api/payroll/runs/" +
                  encodeURIComponent(runId) +
                  "/reconciliation/verified-settlements/" +
                  encodeURIComponent(settlementId) +
                  "/evidence"
                void downloadAuthenticatedFile(
                  evidencePath,
                  savedEvidence.name,
                ).catch((failure: unknown) =>
                  setError(
                    errorMessage(
                      failure,
                      "The supporting evidence download failed.",
                    ),
                  ),
                )
              }}
            >
              <Paperclip aria-hidden="true" />
              <span className="truncate">Download {savedEvidence.name}</span>
            </Button>
          </SidePanelSection>
        )}
        <AccordionSection title="Evidence details">
          <DetailList>
            <DetailItem label="Source file">{row.import.fileName}</DetailItem>
            <DetailItem label="Result code">{row.resultCode}</DetailItem>
            {row.effectiveMatch !== row.match && (
              <>
                <DetailItem label="Original match">
                  {human(row.match)}
                </DetailItem>
                <DetailItem label="Reviewed instruction">
                  {instruction?.id}
                </DetailItem>
              </>
            )}
            <DetailItem label="Bank batch">
              {row.import.export.bankBatchId}
            </DetailItem>
            <DetailItem label="Export">{row.import.export.id}</DetailItem>
            <DetailItem label="Import and response version">
              {row.import.id} · v{row.import.format.version}
            </DetailItem>
            {instruction && (
              <>
                <DetailItem label="Approved payroll">
                  {formatPayrollMoney(instruction.approvedAmount)}
                </DetailItem>
                <DetailItem label="Original instruction">
                  {formatPayrollMoney(instruction.amount)}
                </DetailItem>
                <DetailItem label="Verified settlements and reversals">
                  {instruction.settlements
                    .map(
                      (entry) =>
                        (entry.reversesId ? "Reversal " : "") +
                        formatPayrollMoney(entry.amount),
                    )
                    .join(", ") || "—"}
                </DetailItem>
              </>
            )}
          </DetailList>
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
        </AccordionSection>
        {manage && !action && (
          <AccordionSection title="Other review actions">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => setAction("ACKNOWLEDGED")}
              >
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
              {canRelease && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setConfirmed(false)
                    setAction("RELEASE_RESERVATION")
                  }}
                >
                  Release reservation
                </Button>
              )}
              {row.effectiveMatch === "UNMATCHED" &&
                row.classification === "SUCCESS" &&
                !row.reviews.some(
                  ({ decision }) => decision === "REJECTED",
                ) && (
                  <Button
                    variant="outline"
                    onClick={() => setAction("CORRECT_MATCH")}
                  >
                    Record verified match
                  </Button>
                )}
            </div>
          </AccordionSection>
        )}
        {action && (
          <form
            id={formId}
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <fieldset disabled={busy} className="grid gap-3">
              {action === "RELEASE_RESERVATION" ? (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  <span>
                    I confirmed there is no outstanding bank transfer for this
                    reservation.
                  </span>
                </label>
              ) : (
                <>
                  {action === "CONFIRM" && (
                    <>
                      <label className="grid gap-1 text-sm">
                        <span>
                          Actual verified PHP amount <RequiredMark />
                        </span>
                        <FormInput
                          required
                          inputMode="decimal"
                          value={amount}
                          onChange={(event) => setAmount(event.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-sm">
                        <span>
                          External reference <RequiredMark />
                        </span>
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
                          onChange={(event) =>
                            setConfirmed(event.target.checked)
                          }
                        />{" "}
                        <span>
                          I independently verified the actual payment evidence.{" "}
                          <RequiredMark />
                        </span>
                      </label>
                    </>
                  )}
                  {action === "CORRECT_MATCH" && (
                    <label className="grid gap-1 text-sm">
                      <span>
                        Verified instruction reference from the original export{" "}
                        <RequiredMark />
                      </span>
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
                    <span>
                      Reason <RequiredMark />
                    </span>
                    <FormTextarea
                      required
                      minLength={3}
                      maxLength={500}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  {attachingEvidence ? (
                    <div className="grid gap-2">
                      <p className="text-sm">
                        Supporting evidence <RequiredMark />
                      </p>
                      <input
                        ref={evidenceInput}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        aria-label="Supporting evidence file"
                        aria-describedby={formId + "-evidence-hint"}
                        className="sr-only"
                        tabIndex={-1}
                        onChange={(event) => {
                          const input = event.currentTarget
                          const file = input.files?.[0]
                          input.value = ""
                          if (!file) return
                          if (
                            !file.size ||
                            file.size > 5 * 1024 * 1024 ||
                            !/\.(pdf|png|jpe?g)$/i.test(file.name)
                          ) {
                            setError(
                              "Choose a nonempty PDF, PNG, or JPEG up to 5 MB.",
                            )
                            return
                          }
                          setError("")
                          setEvidenceFile(file)
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => evidenceInput.current?.click()}
                        >
                          <Paperclip aria-hidden="true" />
                          {evidenceFile ? "Replace file" : "Attach file"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setError("")
                            setUseEvidenceReference(true)
                          }}
                        >
                          Use a reference instead
                        </Button>
                      </div>
                      {evidenceFile && (
                        <AttachmentPreview
                          file={evidenceFile}
                          onRemove={() => setEvidenceFile(null)}
                          disabled={busy}
                          compact
                        />
                      )}
                      <p
                        id={formId + "-evidence-hint"}
                        className="text-xs text-muted-foreground"
                      >
                        Attach a receipt or bank statement. PDF, PNG, or JPEG up
                        to 5 MB.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-2">
                      <label className="grid gap-1 text-sm">
                        <span>
                          Supporting evidence reference <RequiredMark />
                        </span>
                        <FormInput
                          required
                          minLength={3}
                          maxLength={500}
                          value={evidence}
                          onChange={(event) => setEvidence(event.target.value)}
                        />
                      </label>
                      {action === "CONFIRM" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="justify-self-start"
                          onClick={() => {
                            setError("")
                            setUseEvidenceReference(false)
                          }}
                        >
                          Attach a file instead
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </fieldset>
          </form>
        )}
      </SidePanelBody>
      <SidePanelFooter>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => (action && !review ? setAction(null) : close())}
        >
          {action ? "Cancel" : "Done"}
        </Button>
        {action ? (
          <Button
            type="submit"
            form={formId}
            disabled={
              busy ||
              (attachingEvidence && !evidenceFile) ||
              (action === "RELEASE_RESERVATION" && !confirmed)
            }
          >
            {action === "CONFIRM"
              ? row.priorSettlementId
                ? "Confirm linked reversal"
                : "Confirm verified settlement"
              : action === "RELEASE_RESERVATION"
                ? "Release reservation"
                : "Save decision"}
          </Button>
        ) : (
          canConfirm && (
            <Button onClick={() => setAction("CONFIRM")}>
              {row.priorSettlementId
                ? "Review linked reversal"
                : "Review settlement"}
            </Button>
          )
        )}
      </SidePanelFooter>
    </SidePanel>
  )
}
