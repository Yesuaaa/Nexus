"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { Modal, ModalBody, ModalHeader } from "@/components/ui/modal"
import { PdfPreviewDialog } from "@/components/ui/pdf-preview-dialog"
import {
  apiRequest,
  apiStreamRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { useAuthenticatedPdfPreview } from "@/features/auth/api/use-authenticated-pdf-preview"
import { useAsyncResource } from "@/lib/use-async-resource"

type Evidence = { name: string; mimeType: string }

export function PaymentEvidence({
  metadataPath,
  directFile,
  directPath,
  acknowledgmentPath,
}: {
  metadataPath?: string
  directFile?: Evidence | null
  directPath?: string
  acknowledgmentPath?: string
}) {
  const result = useAsyncResource(
    (signal) =>
      apiRequest<{
        file: Evidence | null
        sandbox: boolean
        quotation: { id: string; version: number } | null
      }>(metadataPath!, {
        signal,
      }),
    [metadataPath],
    {
      enabled: Boolean(metadataPath),
      fallbackError: "Could not load payment evidence.",
    },
  )
  const file = metadataPath ? result.data?.file : directFile
  const path = metadataPath ? `${metadataPath}/file` : directPath
  const [open, setOpen] = useState(false)
  const [ackOpen, setAckOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [error, setError] = useState("")
  const [downloading, setDownloading] = useState(false)
  const pdf = file?.mimeType === "application/pdf"
  const preview = useAuthenticatedPdfPreview(open && pdf ? (path ?? "") : "")
  const ackPath = metadataPath
    ? `${metadataPath}/acknowledgment`
    : acknowledgmentPath
  const ackPreview = useAuthenticatedPdfPreview(ackOpen ? (ackPath ?? "") : "")
  useEffect(() => {
    if (!open || pdf || !path) return
    let active = true
    let objectUrl = ""
    const controller = new AbortController()
    void apiStreamRequest(path, { signal: controller.signal })
      .then((response) => response.blob())
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (active) setError("Could not open payment evidence.")
      })
    return () => {
      active = false
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [open, path, pdf])
  async function download() {
    if (!file || !path) return
    setDownloading(true)
    setError("")
    try {
      await downloadAuthenticatedFile(path, file.name)
    } catch {
      setError("Could not download payment evidence.")
    } finally {
      setDownloading(false)
    }
  }
  async function downloadAcknowledgment() {
    if (!ackPath) return
    setDownloading(true)
    setError("")
    try {
      await downloadAuthenticatedFile(ackPath, "payment-acknowledgment.pdf")
    } catch {
      setError("Could not download the payment acknowledgment.")
    } finally {
      setDownloading(false)
    }
  }
  if (metadataPath && result.loading)
    return <p role="status">Loading payment evidence…</p>
  if (metadataPath && result.error) return <Alert>{result.error}</Alert>
  const canPreview = Boolean(
    file &&
    (pdf || ["image/png", "image/jpeg", "text/plain"].includes(file.mimeType)),
  )
  return (
    <div className="grid gap-2">
      {file && (
        <p className="m-0 text-xs">
          {result.data?.sandbox ? "Test payment receipt" : "Payment evidence"}:{" "}
          {file.name}
        </p>
      )}
      {result.data?.quotation && (
        <p className="m-0 text-xs">
          Quotation version {result.data.quotation.version}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {canPreview && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setError("")
              setUrl("")
              setOpen(true)
            }}
          >
            View payment evidence
          </Button>
        )}
        {file && path && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloading}
            onClick={() => void download()}
          >
            {downloading ? "Downloading…" : "Download payment evidence"}
          </Button>
        )}
        {ackPath && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAckOpen(true)}
          >
            View payment acknowledgment
          </Button>
        )}
        {ackPath && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloading}
            onClick={() => void downloadAcknowledgment()}
          >
            Download payment acknowledgment
          </Button>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {open && pdf && file && (
        <PdfPreviewDialog
          title="Payment evidence"
          description={file.name}
          documentTitle={`Payment evidence ${file.name}`}
          preview={preview}
          onClose={() => setOpen(false)}
          onDownload={() => void download()}
          downloading={downloading}
          sandbox=""
        />
      )}
      {open && !pdf && file && (
        <Modal elevated size="xl" onClose={() => setOpen(false)}>
          <ModalHeader title="Payment evidence" description={file.name} />
          <ModalBody>
            {url ? (
              <iframe
                title={`Payment evidence ${file.name}`}
                src={url}
                sandbox=""
                className="block h-[65dvh] w-full border-0"
              />
            ) : error ? (
              <Alert>{error}</Alert>
            ) : (
              <p role="status">Loading payment evidence…</p>
            )}
          </ModalBody>
        </Modal>
      )}
      {ackOpen && (
        <PdfPreviewDialog
          title="Payment acknowledgment"
          description="System-generated payment acknowledgment"
          documentTitle="Payment acknowledgment"
          preview={ackPreview}
          onClose={() => setAckOpen(false)}
          onDownload={() => void downloadAcknowledgment()}
          downloading={downloading}
          sandbox=""
        />
      )}
    </div>
  )
}
