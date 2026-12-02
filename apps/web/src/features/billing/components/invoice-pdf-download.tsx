"use client"
import { useState } from "react"
import { Modal, ModalHeader, ModalBody } from "@/components/ui/modal"
import { useAuthenticatedPdfPreview } from "@/features/auth/api/use-authenticated-pdf-preview"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { downloadAuthenticatedFile } from "@/features/auth/api/auth-api"

export function InvoicePdfDownload({
  path,
  number,
}: {
  path: string
  number: string
}) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const preview = useAuthenticatedPdfPreview(previewOpen ? path : "")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  async function download() {
    setPending(true)
    setError(false)
    try {
      await downloadAuthenticatedFile(path, number + ".pdf")
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setPreviewOpen(true)}
        >
          Preview PDF
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => void download()}
        >
          {pending ? "Downloading…" : "Download PDF"}
        </Button>
      </div>
      {previewOpen && (
        <Modal
          elevated
          size="xl"
          onClose={() => setPreviewOpen(false)}
          className="flex max-h-[94dvh] flex-col"
        >
          <ModalHeader title="Invoice PDF preview" description={number} />
          <ModalBody className="min-h-0 overflow-y-auto">
            {preview.previewLoading ? (
              <p role="status">Loading invoice preview…</p>
            ) : preview.previewError ? (
              <Alert>{preview.previewError}</Alert>
            ) : (
              preview.previewUrl && (
                <iframe
                  title={`Invoice PDF for ${number}`}
                  src={preview.previewUrl}
                  className="block h-[72dvh] w-full border-0"
                />
              )
            )}
          </ModalBody>
        </Modal>
      )}
      {error && <Alert>Could not download the invoice. Try again.</Alert>}
    </div>
  )
}
