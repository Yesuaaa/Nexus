"use client"
import { useState } from "react"
import { PdfPreviewDialog } from "@/components/ui/pdf-preview-dialog"
import { useAuthenticatedPdfPreview } from "@/features/auth/api/use-authenticated-pdf-preview"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { downloadAuthenticatedFile } from "@/features/auth/api/auth-api"

export function InvoicePdfDownload({
  path,
  number,
  open,
  onOpenChange,
}: {
  path: string
  number: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [localOpen, setLocalOpen] = useState(false)
  const previewOpen = open ?? localOpen
  const setPreviewOpen = onOpenChange ?? setLocalOpen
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
          onClick={(event) => {
            event.currentTarget.focus()
            setPreviewOpen(true)
          }}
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
        <PdfPreviewDialog
          title="Invoice PDF preview"
          description={number}
          documentTitle={`Invoice PDF for ${number}`}
          preview={preview}
          onClose={() => setPreviewOpen(false)}
          onDownload={() => void download()}
          downloading={pending}
          downloadError={
            error ? "Could not download the invoice. Try again." : undefined
          }
        />
      )}
      {error && <Alert>Could not download the invoice. Try again.</Alert>}
    </div>
  )
}
