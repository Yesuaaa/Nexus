"use client"

import { Paperclip } from "lucide-react"
import { AttachmentPreview } from "@/features/request-workflow/components/attachment-preview"
import { useId, useRef, useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Form } from "@/components/ui/form"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  bankFormatsPath,
  genericBankFormat,
  postBankFile,
} from "../api/payroll-bank-files-api"
import { BankFormatSelect } from "./payroll-bank-format-select"

const headers = [
  ["bankReference", "Bank transaction reference"],
  ["instructionReference", "Payment instruction reference"],
  ["batchReference", "Batch reference"],
  ["account", "Account or destination"],
  ["amount", "Amount"],
  ["currency", "Currency"],
  ["transactionDate", "Transaction date"],
  ["processingDate", "Processing date"],
  ["resultCode", "Result code"],
  ["description", "Result description"],
  ["status", "Status"],
  ["reason", "Return or rejection reason"],
  ["originalPaymentReference", "Original verified payment reference"],
]
type Configuration = {
  columns: Record<string, string>
  statuses: Record<string, string>
  delimiter: string
  dateFormat: string
  amountFormat: string
}
type ResponseVersion = {
  id: string
  version: number
  configuration: Configuration
  createdAt: string
  createdBy: string
}
type Summary = {
  total: number
  matched: number
  invalid: number
  duplicates: number
  unmatched: number
  statuses: Record<string, number>
}
type Import = {
  id: string
  fileName: string
  checksum: string
  size: number
  createdAt: string
  summary: Summary
  format: { version: number }
}
type Preview = {
  checksum: string
  summary: Summary
  alreadyImported: boolean
  rows: {
    rowNumber: number
    bankReference: string | null
    amount: string | null
    currency: string | null
    match: string
    classification: string
    issue: string | null
  }[]
}

const formatUrl = (id: string) => `${bankFormatsPath}/${id}/response-formats`
const initial: Configuration = {
  columns: {
    bankReference: "transaction_reference",
    instructionReference: "instruction_reference",
    amount: "amount",
    currency: "currency",
    transactionDate: "transaction_date",
    status: "status",
  },
  statuses: {},
  delimiter: ",",
  dateFormat: "YYYY-MM-DD",
  amountFormat: "DECIMAL_2",
}
const statusText = (config: Configuration) =>
  Object.entries(config.statuses)
    .map(([code, status]) => `${code}=${status}`)
    .join("\n")

export function BankResponseFormats({
  profileId,
  manage,
}: {
  profileId: string
  manage: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        Response formats
      </Button>
      {open && (
        <ResponseFormatsDialog
          profileId={profileId}
          manage={manage}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ResponseFormatsDialog({
  profileId,
  manage,
  close,
}: {
  profileId: string
  manage: boolean
  close: () => void
}) {
  const formId = useId()
  const path = formatUrl(profileId)
  const versions = useAsyncResource(
    (signal) => apiRequest<ResponseVersion[]>(path, { signal }),
    [path],
  )
  const [draft, setDraft] = useState<Configuration | null>(null)
  const [raw, setRaw] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!draft) return
    setBusy(true)
    setError("")
    try {
      const codes = new Map<string, string>()
      for (const line of raw.split(/\r?\n/).filter((line) => line.trim())) {
        const [code, status, extra] = line.split("=").map((part) => part.trim())
        if (
          !code ||
          !status ||
          extra !== undefined ||
          codes.has(code.toUpperCase())
        )
          throw new Error("Enter one unique CODE=STATUS mapping per line.")
        codes.set(code.toUpperCase(), status)
      }
      await postBankFile(path, {
        ...draft,
        columns: Object.fromEntries(
          Object.entries(draft.columns).filter(([, value]) => value.trim()),
        ),
        statuses: Object.fromEntries(codes),
      })
      setDraft(null)
      versions.retry()
    } catch (reason) {
      setError(errorMessage(reason, "The response format could not be saved."))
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
      dismissible={!draft}
      onOpenChange={(open) => !open && close()}
    >
      <SidePanelHeader
        title="Bank response formats"
        description={genericBankFormat}
        closeDisabled={busy}
      />
      <SidePanelBody>
        {(versions.error || error) && (
          <Alert role="alert">{versions.error || error}</Alert>
        )}
        {versions.loading && <p role="status">Loading response formats</p>}
        {versions.data?.map((version) => (
          <SidePanelSection
            key={version.id}
            title={"Version " + version.version}
          >
            <p>
              Created {version.createdAt.slice(0, 10)} by {version.createdBy}
            </p>
            <p>
              UTF-8 · {version.configuration.dateFormat} ·{" "}
              {version.configuration.amountFormat}
            </p>
            <DetailList>
              {Object.entries(version.configuration.columns).map(
                ([key, value]) => (
                  <DetailItem
                    key={key}
                    label={headers.find(([field]) => field === key)?.[1] ?? key}
                  >
                    {value}
                  </DetailItem>
                ),
              )}
            </DetailList>
            <p className="whitespace-pre-line">
              {statusText(version.configuration)}
            </p>
          </SidePanelSection>
        ))}
        {manage && !draft && (
          <Button
            onClick={() => {
              const source = versions.data?.[0]?.configuration ?? initial
              setDraft(source)
              setRaw(statusText(source))
              setError("")
            }}
          >
            New response format version
          </Button>
        )}
        {draft && (
          <Form
            id={formId}
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
              <BankFormatSelect
                label="Delimiter"
                value={draft.delimiter}
                options={[
                  [",", "Comma"],
                  [";", "Semicolon"],
                  ["\t", "Tab"],
                  ["|", "Pipe"],
                ]}
                onChange={(delimiter) => setDraft({ ...draft, delimiter })}
              />
              <BankFormatSelect
                label="Date format"
                value={draft.dateFormat}
                options={[
                  ["YYYY-MM-DD", "YYYY-MM-DD"],
                  ["YYYYMMDD", "YYYYMMDD"],
                  ["DD/MM/YYYY", "DD/MM/YYYY"],
                ]}
                onChange={(dateFormat) => setDraft({ ...draft, dateFormat })}
              />
              <BankFormatSelect
                label="Amount format"
                value={draft.amountFormat}
                options={[
                  ["DECIMAL_2", "Decimal"],
                  ["MINOR_UNITS", "Minor units"],
                ]}
                onChange={(amountFormat) =>
                  setDraft({ ...draft, amountFormat })
                }
              />
              {headers.map(([key, label]) => (
                <label key={key} className="grid gap-1 text-sm">
                  {label} header
                  <FormInput
                    value={draft.columns[key] ?? ""}
                    maxLength={100}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        columns: {
                          ...draft.columns,
                          [key]: event.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
              <label className="grid gap-1 text-sm sm:col-span-2">
                Status mappings
                <FormTextarea
                  required
                  value={raw}
                  onChange={(event) => setRaw(event.target.value)}
                  placeholder="CODE=SUCCESS"
                />
                <span className="text-muted-foreground">
                  One raw code per line. Statuses are SUCCESS, FAILED, PENDING,
                  REJECTED, RETURNED, and UNKNOWN.
                </span>
              </label>
            </fieldset>
          </Form>
        )}
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton
          variant="secondary"
          disabled={busy}
          onClick={
            draft
              ? () => {
                  setDraft(null)
                  setError("")
                }
              : close
          }
        >
          {draft ? "Cancel" : "Done"}
        </SidePanelButton>
        {draft && (
          <SidePanelButton type="submit" form={formId} disabled={busy}>
            {busy ? "Saving…" : "Save response format version"}
          </SidePanelButton>
        )}
      </SidePanelFooter>
    </SidePanel>
  )
}

export function BankResponseImport({
  path,
  profileId,
  manage,
}: {
  path: string
  profileId: string
  manage: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {manage ? "Import Bank Response" : "Bank responses"}
      </Button>
      {open && (
        <ImportDialog
          path={path}
          profileId={profileId}
          manage={manage}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ImportDialog({
  path,
  profileId,
  manage,
  close,
}: {
  path: string
  profileId: string
  manage: boolean
  close: () => void
}) {
  const formats = useAsyncResource(
    (signal) => apiRequest<ResponseVersion[]>(formatUrl(profileId), { signal }),
    [profileId],
    { enabled: manage },
  )
  const imports = useAsyncResource(
    (signal) => apiRequest<Import[]>(path, { signal }),
    [path],
  )
  const [version, setVersion] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  async function upload(validate: boolean) {
    if (!file || !version) return
    setBusy(true)
    setError("")
    setNotice("")
    try {
      if (
        file.size > 256 * 1024 ||
        !/^[A-Za-z0-9][A-Za-z0-9_. -]{0,120}\.csv$/i.test(file.name)
      )
        throw new Error("Select a CSV up to 256 KB with a simple filename.")
      const request: RequestInit = {
        method: "POST",
        body: file,
        headers: {
          "Content-Type": "text/csv",
          "X-Bank-Response-Filename": file.name,
          "X-Bank-Response-Format": version,
          ...(preview && { "X-Bank-Response-Checksum": preview.checksum }),
        },
      }
      if (validate)
        setPreview(await apiRequest<Preview>(path + "/preview", request))
      else {
        const response = await apiRequest<{ replay: boolean; record: Import }>(
          path,
          request,
        )
        setNotice(
          response.replay
            ? "This file was already imported."
            : `Imported ${response.record.summary.total} rows for Finance review.`,
        )
        setPreview(null)
        imports.retry()
      }
    } catch (reason) {
      setError(errorMessage(reason, "The bank response request failed."))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) close()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {manage ? "Import Bank Response" : "Bank responses"}
          </DialogTitle>
          <DialogDescription>{genericBankFormat}</DialogDescription>
        </DialogHeader>
        {(error || imports.error || formats.error) && (
          <Alert role="alert">{error || imports.error || formats.error}</Alert>
        )}
        {notice && <p role="status">{notice}</p>}
        {manage && (
          <div className="grid gap-3">
            <BankFormatSelect
              label="Response format version"
              value={version}
              disabled={busy}
              options={(formats.data ?? []).map((format) => [
                format.id,
                `Version ${format.version}`,
              ])}
              onChange={(value) => {
                setVersion(value)
                setPreview(null)
              }}
            />
            {!formats.loading && !formats.data?.length && (
              <p className="text-sm">
                Create a response format for this profile in Bank Formats.
              </p>
            )}
            <div className="grid gap-2">
              <p className="m-0 text-sm font-medium">Bank response CSV</p>
              <input
                ref={fileInput}
                type="file"
                aria-label="Bank response CSV"
                accept=".csv,text/csv"
                disabled={busy}
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const selected = event.currentTarget.files?.[0]
                  event.currentTarget.value = ""
                  if (!selected) return
                  setFile(selected)
                  setPreview(null)
                  setError("")
                  setNotice("")
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                <Paperclip size={14} aria-hidden="true" />
                {file ? "Replace CSV" : "Choose CSV"}
              </Button>
              {file && (
                <AttachmentPreview
                  file={file}
                  compact
                  disabled={busy}
                  onRemove={() => {
                    setFile(null)
                    setPreview(null)
                    setError("")
                    setNotice("")
                  }}
                />
              )}
              <p className="m-0 text-xs text-muted-foreground">
                CSV up to 256 KB.
              </p>
            </div>
            <div>
              <Button
                variant="outline"
                disabled={busy || !file || !version}
                onClick={() => void upload(true)}
              >
                Validate and preview
              </Button>
            </div>
            {preview && (
              <>
                <p className="text-sm">
                  {preview.summary.total} rows · {preview.summary.matched}{" "}
                  matched · {preview.summary.unmatched} unmatched ·{" "}
                  {preview.summary.invalid} invalid ·{" "}
                  {preview.summary.duplicates} duplicates
                </p>
                <p className="text-sm">
                  {Object.entries(preview.summary.statuses)
                    .map(
                      ([status, count]) =>
                        `${status.replaceAll("_", " ")} ${count}`,
                    )
                    .join(" · ")}
                </p>
                <ul className="max-h-48 space-y-1 overflow-auto rounded border p-2 text-sm">
                  {preview.rows.map((row) => (
                    <li key={row.rowNumber}>
                      Row {row.rowNumber} · {row.currency} {row.amount} ·{" "}
                      {row.classification} · {row.match}
                      {row.issue && ` · ${row.issue}`}
                    </li>
                  ))}
                </ul>
                <div>
                  <Button disabled={busy} onClick={() => void upload(false)}>
                    {preview.alreadyImported
                      ? "Acknowledge import replay"
                      : "Confirm import"}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        <h3 className="font-medium">Import history</h3>
        {imports.data?.map((record) => (
          <div key={record.id} className="grid gap-1 border-b pb-2 text-sm">
            <p>
              {record.fileName} · Response v{record.format.version} ·{" "}
              {record.summary.total} rows
            </p>
            <p className="break-all">Import {record.id}</p>
            <p className="break-all">SHA-256 {record.checksum}</p>
            {manage && (
              <div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setError("")
                    void downloadAuthenticatedFile(
                      `${path}/${record.id}/download`,
                      record.fileName,
                    ).catch((reason: unknown) =>
                      setError(
                        errorMessage(reason, "The evidence download failed."),
                      ),
                    )
                  }}
                >
                  Download original response
                </Button>
              </div>
            )}
          </div>
        ))}
      </DialogContent>
    </Dialog>
  )
}
