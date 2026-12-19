"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { FormInput } from "@/components/ui/form-input"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
} from "@/components/ui/side-panel"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { AccordionSection } from "@/components/ui/simple-accordion"
import { Pill } from "@/components/ui/pill"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyState } from "@/components/ui/empty-state"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { formatDateTime } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  bankBatchesPath,
  bankFormatsPath,
  genericBankFormat,
  postBankFile,
  type BankFile,
  type BankFileReview,
  type BankFormat,
  type PreparedBankBatch,
} from "../api/payroll-bank-files-api"
import { formatPayrollMoney } from "../model/money"
import { BankFormatSelect } from "./payroll-bank-format-select"
import { BankResponseImport } from "./payroll-bank-response-import"

type BankCandidate = {
  payoutItemId: string
  employeeName: string
  available: string
  destinations: { id: string; channel: string; masked: string }[]
}

type BankPayoutSelection = {
  destinationId: string
  expectedAvailable: string
  amount: string
}

const maxBankBatchItems = 100
const paymentAmountPattern = /^\d{1,12}(?:\.\d{1,2})?$/

function defaultBankPayout(candidate: BankCandidate): BankPayoutSelection {
  return {
    destinationId:
      candidate.destinations.length === 1
        ? (candidate.destinations[0]?.id ?? "")
        : "",
    expectedAvailable: candidate.available,
    amount: candidate.available,
  }
}

function BankBatchEditor({
  path,
  close,
  onPrepared,
}: {
  path: string
  close: () => void
  onPrepared: () => void
}) {
  const candidates = useAsyncResource(
    (signal) =>
      apiRequest<BankCandidate[]>(
        path.replace(/bank-batches$/, "bank-batch-candidates"),
        { signal },
      ),
    [path],
  )
  const [selected, setSelected] = useState<Record<string, BankPayoutSelection>>(
    {},
  )
  const [reviewing, setReviewing] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const rows = candidates.data ?? []
  const items = Object.entries(selected).map(([payoutItemId, payout]) => ({
    payoutItemId,
    ...payout,
  }))
  const candidatesById = new Map(rows.map((row) => [row.payoutItemId, row]))
  const candidatesChanged = items.some(
    ({ payoutItemId, destinationId, expectedAvailable }) => {
      const current = candidatesById.get(payoutItemId)
      return (
        current?.available !== expectedAvailable ||
        (Boolean(destinationId) &&
          !current?.destinations.some(({ id }) => id === destinationId))
      )
    },
  )
  const canReview =
    items.length > 0 &&
    items.length <= maxBankBatchItems &&
    !candidatesChanged &&
    !candidates.loading &&
    !candidates.error
  const validAmounts = items.every(
    ({ amount, expectedAvailable }) =>
      paymentAmountPattern.test(amount) &&
      Number(amount) > 0 &&
      Number(amount) <= Number(expectedAvailable),
  )
  const canPrepare =
    canReview && validAmounts && items.every((item) => item.destinationId)
  const totalCents = validAmounts
    ? items.reduce((total, { amount }) => {
        const [whole, fractional = ""] = amount.split(".")
        return total + BigInt(whole) * 100n + BigInt(fractional.padEnd(2, "0"))
      }, 0n)
    : null
  const total =
    totalCents === null
      ? null
      : formatPayrollMoney(
          `${totalCents / 100n}.${String(totalCents % 100n).padStart(2, "0")}`,
        )

  useEffect(() => {
    stepHeading.current?.focus()
  }, [reviewing])

  function changeSelection(next: Record<string, BankPayoutSelection>) {
    setSelected(next)
    setRequestId(crypto.randomUUID())
    setError("")
  }

  async function prepare() {
    if (!canPrepare || busy) return
    setBusy(true)
    setError("")
    try {
      await postBankFile(path, { requestId, items })
      onPrepared()
    } catch (failure) {
      setError(
        errorMessage(failure, "Could not prepare the bank transfer batch."),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <SidePanel
      open
      readable
      layout="responsive"
      busy={busy}
      dismissible={false}
      onOpenChange={(open) => !open && close()}
    >
      <SidePanelHeader
        title="Prepare bank transfer batch"
        description={
          reviewing
            ? "Confirm the destination and amount for each employee."
            : "Choose who to include in this bank file."
        }
        closeDisabled={busy}
      />
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          if (reviewing) void prepare()
          else if (canReview) setReviewing(true)
        }}
      >
        <SidePanelBody>
          <h3 ref={stepHeading} tabIndex={-1} className="font-medium">
            <span className="text-muted-foreground">
              Step {reviewing ? 2 : 1} of 2 ·{" "}
            </span>
            {reviewing ? "Review payouts" : "Select employees"}
          </h3>
          {(error || candidates.error) && (
            <Alert role="alert">{error || candidates.error}</Alert>
          )}
          {candidatesChanged && (
            <Alert role="alert">
              A balance or destination changed. Clear the affected selections
              and choose those payouts again.
            </Alert>
          )}
          {candidates.loading ? (
            <p role="status">Loading eligible payouts.</p>
          ) : candidates.data && rows.length === 0 ? (
            <p>
              No payouts have both an available balance and an approved bank
              destination.
            </p>
          ) : reviewing ? (
            <ul
              aria-label="Payouts to review"
              className="divide-y divide-border rounded-md border border-border"
            >
              {rows
                .filter(({ payoutItemId }) => Boolean(selected[payoutItemId]))
                .map((candidate) => {
                  const {
                    payoutItemId,
                    employeeName,
                    available,
                    destinations,
                  } = candidate
                  const payout = selected[payoutItemId]
                  return (
                    <li key={payoutItemId} className="grid gap-3 px-3 py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                        <span className="font-medium">{employeeName}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatPayrollMoney(available)} available
                        </span>
                      </div>
                      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,10rem)]">
                        <BankFormatSelect
                          label="Approved bank destination"
                          value={payout.destinationId}
                          disabled={busy}
                          options={destinations.map((destination) => [
                            destination.id,
                            destination.channel + " " + destination.masked,
                          ])}
                          onChange={(destinationId) =>
                            changeSelection({
                              ...selected,
                              [payoutItemId]: { ...payout, destinationId },
                            })
                          }
                        />
                        <label className="grid gap-1 text-sm">
                          Amount (PHP)
                          <FormInput
                            aria-label={`Amount (PHP) for ${employeeName}`}
                            type="number"
                            min="0.01"
                            max={payout.expectedAvailable}
                            step="0.01"
                            required
                            disabled={busy}
                            value={payout.amount}
                            onChange={(event) =>
                              changeSelection({
                                ...selected,
                                [payoutItemId]: {
                                  ...payout,
                                  amount: event.target.value,
                                },
                              })
                            }
                          />
                        </label>
                      </div>
                    </li>
                  )
                })}
            </ul>
          ) : (
            candidates.data && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p
                    className="text-sm text-muted-foreground"
                    aria-live="polite"
                  >
                    {items.length} selected
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {rows.length <= maxBankBatchItems && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11"
                        disabled={items.length === rows.length}
                        onClick={() =>
                          changeSelection(
                            Object.fromEntries(
                              rows.map((candidate) => [
                                candidate.payoutItemId,
                                selected[candidate.payoutItemId] ??
                                  defaultBankPayout(candidate),
                              ]),
                            ),
                          )
                        }
                      >
                        Select all
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11"
                      disabled={items.length === 0}
                      onClick={() => changeSelection({})}
                    >
                      Clear selection
                    </Button>
                  </div>
                </div>
                <ul
                  aria-label="Eligible employee payouts"
                  className="divide-y divide-border overflow-hidden rounded-md border border-border"
                >
                  {rows.map((candidate) => {
                    const { payoutItemId, employeeName, available } = candidate
                    const payout = selected[payoutItemId]
                    return (
                      <li key={payoutItemId}>
                        <label
                          data-selected={Boolean(payout)}
                          className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40 data-[selected=true]:bg-muted/60"
                        >
                          <Checkbox
                            aria-label={`Select ${employeeName}`}
                            checked={Boolean(payout)}
                            disabled={
                              !payout && items.length >= maxBankBatchItems
                            }
                            onChange={(event) => {
                              const next = { ...selected }
                              if (event.target.checked)
                                next[payoutItemId] =
                                  defaultBankPayout(candidate)
                              else delete next[payoutItemId]
                              changeSelection(next)
                            }}
                          />
                          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <span className="font-medium">{employeeName}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {formatPayrollMoney(available)}
                            </span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
                {rows.length > maxBankBatchItems && (
                  <p className="text-sm text-muted-foreground">
                    Select up to {maxBankBatchItems} employees per file.
                  </p>
                )}
              </>
            )
          )}
        </SidePanelBody>
        <SidePanelFooter>
          {reviewing && total && (
            <p
              className="mr-auto text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {items.length} selected · {total}
            </p>
          )}
          <SidePanelButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={reviewing ? () => setReviewing(false) : close}
          >
            {reviewing ? "Back" : "Cancel"}
          </SidePanelButton>
          <SidePanelButton
            type="submit"
            disabled={busy || (reviewing ? !canPrepare : !canReview)}
          >
            {reviewing
              ? busy
                ? "Preparing."
                : "Prepare batch"
              : "Review payouts"}
          </SidePanelButton>
        </SidePanelFooter>
      </form>
    </SidePanel>
  )
}

function ExportDetailValue({ value }: { value: string }) {
  return (
    <span
      tabIndex={0}
      className="block truncate rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
    >
      {value}
      <HoverTooltip
        interactive
        className="max-w-[min(24rem,85vw)] break-all whitespace-normal"
      >
        {value}
      </HoverTooltip>
    </span>
  )
}

export function PayrollBankFilePreparation({
  batchId,
  manage,
  validated,
}: {
  batchId: string
  manage: boolean
  validated: boolean
}) {
  const path = bankBatchesPath(batchId)
  const batches = useAsyncResource(
    (signal) => apiRequest<PreparedBankBatch[]>(path, { signal }),
    [path],
  )
  const [preparing, setPreparing] = useState(false)
  const [prepared, setPrepared] = useState<PreparedBankBatch | null>(null)
  const [downloadError, setDownloadError] = useState("")
  const [downloading, setDownloading] = useState("")
  async function download(bankBatchId: string, file: BankFile) {
    setDownloading(file.id)
    setDownloadError("")
    try {
      await downloadAuthenticatedFile(
        `${path}/${bankBatchId}/exports/${file.id}/download`,
        file.fileName,
      )
    } catch (reason) {
      setDownloadError(
        errorMessage(reason, "The file could not be downloaded."),
      )
    } finally {
      setDownloading("")
    }
  }
  return (
    <SidePanelSection
      title="Bank files"
      action={
        manage &&
        validated && (
          <Button size="sm" onClick={() => setPreparing(true)}>
            Prepare bank transfer batch
          </Button>
        )
      }
    >
      {preparing && (
        <BankBatchEditor
          path={path}
          close={() => setPreparing(false)}
          onPrepared={() => {
            setPreparing(false)
            batches.retry()
          }}
        />
      )}
      {batches.loading && !batches.data && (
        <EmptyState
          size="sm"
          role="status"
          title="Loading prepared transfers…"
        />
      )}
      {(batches.error || downloadError) && (
        <Alert role="alert">{batches.error || downloadError}</Alert>
      )}
      {!batches.loading && !batches.error && !batches.data?.length && (
        <EmptyState size="sm" title="No prepared bank transfer batches" />
      )}
      {batches.data?.map((batch) => (
        <div
          key={batch.id}
          className="grid gap-4 rounded-lg border border-border p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="m-0 text-sm font-semibold">
                Prepared {formatDateTime(batch.preparedAt, "Asia/Manila")}
              </h3>
              <p className="m-0 break-all text-xs text-muted-foreground">
                {batch._count.instructions}{" "}
                {batch._count.instructions === 1
                  ? "instruction"
                  : "instructions"}
              </p>
            </div>
            {manage && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPrepared(batch)}
              >
                Prepare Payment File
              </Button>
            )}
          </div>
          <h4 className="m-0 text-sm font-semibold">Export history</h4>
          {!batch.exports.length && (
            <p className="m-0 text-xs text-muted-foreground">No exports yet.</p>
          )}
          {batch.exports.map((file) => (
            <div
              key={file.id}
              className="grid gap-3 border-t border-border pt-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="m-0 font-medium">{file.version.name}</p>
                    {file.fileName.startsWith("TEST-ONLY_") && (
                      <Pill tone="warning">Test only</Pill>
                    )}
                  </div>
                  <p className="m-0 text-xs text-muted-foreground">
                    {formatDateTime(file.createdAt, "Asia/Manila")} ·{" "}
                    {new Intl.NumberFormat("en-PH", {
                      style: "currency",
                      currency: file.currency,
                    }).format(Number(file.total))}
                  </p>
                </div>
                {manage && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={Boolean(downloading)}
                    onClick={() => void download(batch.id, file)}
                  >
                    {downloading === file.id ? "Downloading…" : "Download CSV"}
                  </Button>
                )}
              </div>

              <div>
                <BankResponseImport
                  path={`${path}/${batch.id}/exports/${file.id}/responses`}
                  file={file}
                  manage={manage}
                />
              </div>
              <AccordionSection title="Export details">
                <DetailList className="[&_dt]:shrink-0">
                  <DetailItem label="Filename">
                    <ExportDetailValue value={file.fileName} />
                  </DetailItem>
                  <DetailItem label="Batch reference">
                    <ExportDetailValue value={batch.id} />
                  </DetailItem>
                  <DetailItem label="Format">
                    {file.version.institution} · {file.version.name} · v
                    {file.version.version}
                  </DetailItem>
                  <DetailItem label="Total">
                    {file.currency} {file.total}
                  </DetailItem>
                  <DetailItem label="File size">
                    {file.size.toLocaleString()} bytes
                  </DetailItem>
                  <DetailItem label="Instructions">
                    {file.instructionCount}
                  </DetailItem>
                  <DetailItem label="Prepared">
                    {formatDateTime(file.createdAt, "Asia/Manila")} by{" "}
                    {file.createdBy}
                  </DetailItem>
                  <DetailItem label="Export reference">
                    <ExportDetailValue value={file.id} />
                  </DetailItem>
                  <DetailItem label="SHA-256">
                    <ExportDetailValue value={file.checksum} />
                  </DetailItem>
                </DetailList>
              </AccordionSection>
            </div>
          ))}
        </div>
      ))}
      {prepared && (
        <PreparationDialog
          batch={prepared}
          path={`${path}/${prepared.id}/exports`}
          close={() => setPrepared(null)}
          onExport={batches.retry}
        />
      )}
    </SidePanelSection>
  )
}

function PreparationDialog({
  batch,
  path,
  close,
  onExport,
}: {
  batch: PreparedBankBatch
  path: string
  close: () => void
  onExport: () => void
}) {
  const profiles = useAsyncResource(
    (signal) => apiRequest<BankFormat[]>(bankFormatsPath, { signal }),
    [],
  )
  const active =
    profiles.data
      ?.filter((profile) => !profile.retiredAt)
      .flatMap((profile) =>
        profile.versions.filter((version) => version.active),
      ) ?? []
  const [versionId, setVersionId] = useState("")
  const [review, setReview] = useState<BankFileReview | null>(null)
  const [exported, setExported] = useState<BankFile | null>(null)
  const [requestId, setRequestId] = useState("")
  const [confirmReexport, setConfirmReexport] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function submit(action: () => Promise<void>) {
    setBusy(true)
    setError("")
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason, "The bank file request failed."))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SidePanel
      open
      readable
      layout="responsive"
      busy={busy}
      onOpenChange={(open) => !open && close()}
    >
      <SidePanelHeader
        title="Prepare Payment File"
        description={
          genericBankFormat +
          " · Prepared " +
          formatDateTime(batch.preparedAt, "Asia/Manila")
        }
        closeDisabled={busy}
      />
      <SidePanelBody>
        {(profiles.error || error) && (
          <Alert role="alert">{profiles.error || error}</Alert>
        )}
        {profiles.loading && <p role="status">Loading bank formats…</p>}
        {!profiles.loading && !profiles.error && !active.length && (
          <p className="text-sm">
            Activate a version in{" "}
            <Link
              className="underline"
              href="/module/payroll/disbursements/bank-formats"
            >
              Bank Formats
            </Link>{" "}
            first.
          </p>
        )}
        {!exported && (
          <>
            <BankFormatSelect
              label="Active bank format"
              value={versionId}
              disabled={busy || !active.length}
              options={active.map((version) => [
                version.id,
                `${version.institution} · ${version.name} · ${version.currency} · CSV · v${version.version}`,
              ])}
              onChange={(value) => {
                setVersionId(value)
                setReview(null)
                setRequestId("")
                setConfirmReexport(false)
                setError("")
              }}
            />
            <div>
              <Button
                variant="outline"
                disabled={!versionId || busy}
                onClick={() =>
                  void submit(async () => {
                    setReview(null)
                    const result = await postBankFile<BankFileReview>(
                      path + "/preview",
                      { versionId },
                    )
                    setReview(result)
                    setRequestId(crypto.randomUUID())
                  })
                }
              >
                Validate and preview
              </Button>
            </div>
          </>
        )}
        {review && !exported && (
          <SidePanelSection title="Payment file preview">
            <DetailList>
              <DetailItem label="Format">
                {review.institution} · {review.name} · v{review.version}
              </DetailItem>
              <DetailItem label="Instructions">{review.count}</DetailItem>
              <DetailItem label="Total">
                {review.currency} {review.total}
              </DetailItem>
            </DetailList>
            <p className="text-sm">
              {review.valid
                ? "Validation passed. Account details are masked in this preview."
                : "Resolve invalid instructions before generating a file."}
            </p>
            <div className="overflow-x-auto">
              <Table density="directory" className="min-w-[480px]">
                <TableHeader tinted>
                  <TableRow>
                    {review.columns.map((column, index) => (
                      <TableHead key={index} scope="col">
                        {column}
                      </TableHead>
                    ))}
                    <TableHead scope="col">Validation</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {review.results.map((row) => (
                    <TableRow key={row.id}>
                      {row.cells.map((cell, index) => (
                        <TableCell key={index}>{cell}</TableCell>
                      ))}
                      <TableCell>
                        {row.issues.length ? (
                          row.issues.join(". ")
                        ) : (
                          <Pill tone="success">Valid</Pill>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {review.exports > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={confirmReexport}
                  onChange={(event) => setConfirmReexport(event.target.checked)}
                />{" "}
                This batch has already been exported. I want a separate export.
              </label>
            )}
          </SidePanelSection>
        )}
        {exported && (
          <div className="grid gap-2 text-sm">
            <h3 className="font-medium">CSV generated</h3>
            <p className="break-all">{exported.fileName}</p>
            <p>
              {exported.currency} {exported.total} · {exported.instructionCount}{" "}
              instructions
            </p>
            <p className="break-all">Export reference {exported.id}</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={close}>
                View export history
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  void submit(() =>
                    downloadAuthenticatedFile(
                      `${path}/${exported.id}/download`,
                      exported.fileName,
                    ),
                  )
                }
              >
                Download CSV
              </Button>
            </div>
          </div>
        )}
      </SidePanelBody>
      {!exported && (
        <SidePanelFooter>
          <SidePanelButton variant="secondary" disabled={busy} onClick={close}>
            Cancel
          </SidePanelButton>
          {review && (
            <SidePanelButton
              disabled={
                busy ||
                !review.valid ||
                (review.exports > 0 && !confirmReexport)
              }
              onClick={() =>
                void submit(async () => {
                  const file = await postBankFile<BankFile>(path, {
                    versionId,
                    requestId,
                    confirmReexport,
                  })
                  setExported(file)
                  onExport()
                })
              }
            >
              {busy ? "Working…" : "Generate CSV"}
            </SidePanelButton>
          )}
        </SidePanelFooter>
      )}
    </SidePanel>
  )
}
