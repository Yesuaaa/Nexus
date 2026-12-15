"use client"

import Link from "next/link"
import { useState } from "react"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { BankFormatSelect } from "./payroll-bank-format-select"
import { BankResponseImport } from "./payroll-bank-response-import"

export function PayrollBankFilePreparation({
  batchId,
  manage,
}: {
  batchId: string
  manage: boolean
}) {
  const path = bankBatchesPath(batchId)
  const batches = useAsyncResource(
    (signal) => apiRequest<PreparedBankBatch[]>(path, { signal }),
    [path],
  )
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
    <section className="grid gap-4" aria-label="Bank payment files">
      {batches.loading && !batches.data && (
        <p role="status">Loading prepared transfers…</p>
      )}
      {(batches.error || downloadError) && (
        <Alert role="alert">{batches.error || downloadError}</Alert>
      )}
      {!batches.loading && !batches.error && !batches.data?.length && (
        <p className="text-sm">
          This disbursement has no prepared bank transfer batches.
        </p>
      )}
      {batches.data?.map((batch) => (
        <div key={batch.id} className="grid gap-3 border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">
                Prepared {formatDateTime(batch.preparedAt, "Asia/Manila")}
              </h3>
              <p className="text-sm">
                {batch._count.instructions} instructions · {batch.id}
              </p>
            </div>
            {manage && (
              <Button onClick={() => setPrepared(batch)}>
                Prepare Payment File
              </Button>
            )}
          </div>
          <h4 className="text-sm font-medium">Export history</h4>
          {!batch.exports.length && <p className="text-sm">No exports yet.</p>}
          {batch.exports.map((file) => (
            <div key={file.id} className="grid gap-1 border-t py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="break-all font-medium">{file.fileName}</p>
                {manage && (
                  <Button
                    variant="outline"
                    disabled={Boolean(downloading)}
                    onClick={() => void download(batch.id, file)}
                  >
                    {downloading === file.id ? "Downloading…" : "Download CSV"}
                  </Button>
                )}
              </div>
              <p>
                {file.version.institution} · {file.version.name} · v
                {file.version.version}
              </p>
              <p>
                {file.instructionCount} instructions · {file.currency}{" "}
                {file.total} · {file.size.toLocaleString()} bytes
              </p>
              <p>
                {formatDateTime(file.createdAt, "Asia/Manila")} · Prepared by{" "}
                {file.createdBy}
              </p>
              <p className="break-all">Export reference {file.id}</p>
              <p className="break-all">SHA-256 {file.checksum}</p>
              <div>
                <BankResponseImport
                  path={`${path}/${batch.id}/exports/${file.id}/responses`}
                  profileId={file.version.profileId}
                  manage={manage}
                />
              </div>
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
    </section>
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Prepare Payment File</DialogTitle>
          <DialogDescription>
            {genericBankFormat} · Prepared{" "}
            {formatDateTime(batch.preparedAt, "Asia/Manila")}
          </DialogDescription>
        </DialogHeader>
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
          <div className="grid gap-3">
            <h3 className="font-medium">
              {review.institution} · {review.name} · v{review.version}
            </h3>
            <p className="text-sm">
              {review.count} instructions · {review.currency} {review.total}
            </p>
            <p className="text-sm">
              {review.valid
                ? "Preview checks passed. Full account validation runs during generation."
                : "Resolve invalid instructions before generating a file."}
            </p>
            <div className="overflow-x-auto">
              <Table density="directory" className="w-full text-left text-sm">
                <TableHeader tinted>
                  <TableRow>
                    {review.columns.map((column, index) => (
                      <TableHead
                        key={index}
                        scope="col"
                        className="border-b p-2"
                      >
                        {column}
                      </TableHead>
                    ))}
                    <TableHead scope="col" className="border-b p-2">
                      Validation
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {review.results.map((row) => (
                    <TableRow key={row.id}>
                      {row.cells.map((cell, index) => (
                        <TableCell key={index} className="border-b p-2">
                          {cell}
                        </TableCell>
                      ))}
                      <TableCell className="border-b p-2">
                        {row.issues.join("; ") || "Preview checks passed"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {review.exports > 0 && (
              <label className="text-sm">
                <input
                  type="checkbox"
                  checked={confirmReexport}
                  onChange={(event) => setConfirmReexport(event.target.checked)}
                />{" "}
                This batch has already been exported. I want a separate export.
              </label>
            )}
            <div>
              <Button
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
              </Button>
            </div>
          </div>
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
      </DialogContent>
    </Dialog>
  )
}
