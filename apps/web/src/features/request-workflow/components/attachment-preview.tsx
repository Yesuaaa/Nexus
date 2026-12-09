"use client"

import { useEffect, useState } from "react"
import { Eye, FileText, Image as ImageIcon, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PdfPreviewDialog } from "@/components/ui/pdf-preview-dialog"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

export const attachmentAccept = ".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx"

export function AttachmentPreview({
  file,
  onRemove,
  disabled = false,
  compact = false,
}: {
  file: File
  onRemove: () => void
  disabled?: boolean
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(
    null,
  )
  const url = preview?.file === file ? preview.url : ""
  useEffect(() => {
    if (file.size > 5 * 1024 * 1024 || !/\.(png|jpe?g|pdf)$/i.test(file.name))
      return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string")
        setPreview({ file, url: reader.result })
    }
    reader.readAsDataURL(file)
    return () => {
      reader.onload = null
      if (reader.readyState === FileReader.LOADING) reader.abort()
    }
  }, [file])
  if (compact) {
    const extension = file.name.split(".").at(-1)?.toUpperCase() || "FILE"
    const pdf = extension === "PDF"
    return (
      <>
        <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] p-2.5">
          <span
            className={
              pdf
                ? "grid size-9 shrink-0 place-items-center rounded-md border border-[color:var(--portal-danger-border,#ffd4d4)] bg-[var(--portal-danger-hover,#fff1f1)] text-[10px] font-semibold text-[color:var(--portal-danger,#dc3545)]"
                : "grid size-9 shrink-0 place-items-center rounded-md border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-selected-text,#203f8c)]"
            }
            aria-hidden="true"
          >
            {pdf ? (
              "PDF"
            ) : /^(PNG|JPG|JPEG)$/.test(extension) ? (
              <ImageIcon size={17} />
            ) : (
              <FileText size={17} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="m-0 truncate text-xs font-medium text-[color:var(--portal-foreground,#182235)]"
              title={file.name}
            >
              {file.name}
            </p>
            <p className="m-0 text-[10px] font-normal text-[color:var(--portal-secondary-text,#52627a)]">
              {extension} · {(file.size / 1024).toFixed(1)} KB
            </p>
          </div>
          {url && (
            <Button
              type="button"
              variant="ghost"
              className="size-8 shrink-0 p-0 text-[color:var(--portal-muted-foreground,#8791a2)]"
              aria-label={`Preview ${file.name}`}
              onClick={() => setOpen(true)}
            >
              <Eye size={15} aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            className="size-8 shrink-0 p-0 text-[color:var(--portal-muted-foreground,#8791a2)]"
            aria-label={`Remove ${file.name}`}
            disabled={disabled}
            onClick={onRemove}
          >
            <X size={15} aria-hidden="true" />
          </Button>
        </div>
        {pdf ? (
          open && (
            <PdfPreviewDialog
              title={file.name}
              description="PDF attachment"
              documentTitle={`Preview of ${file.name}`}
              preview={{
                previewUrl: url,
                previewLoading: false,
                previewError: "",
              }}
              sandbox=""
              closeOnOutsideClick
              onClose={() => setOpen(false)}
            />
          )
        ) : (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent
              className="z-[180] max-h-[85dvh] w-[calc(100%-32px)] max-w-3xl overflow-y-auto rounded-xl"
              overlayClassName="z-[170] bg-[var(--portal-backdrop,rgb(20_33_61_/_35%))]"
              aria-describedby={undefined}
            >
              <DialogTitle className="pr-8 text-sm break-all">
                {file.name}
              </DialogTitle>
              <img
                src={url}
                alt={`Preview of ${file.name}`}
                className="max-h-[65dvh] w-full rounded-lg object-contain"
              />
            </DialogContent>
          </Dialog>
        )}
      </>
    )
  }
  return (
    <div className="space-y-2 rounded-xl border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,#f6f8fc)] p-3">
      <div className="flex items-center gap-3">
        <FileText size={18} className="shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="m-0 break-all text-xs font-medium">{file.name}</p>
          <p className="m-0 text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
            {file.name.split(".").at(-1)?.toUpperCase()} ·{" "}
            {(file.size / 1024).toFixed(1)} KB
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="size-11 shrink-0 p-0"
          aria-label={`Remove ${file.name}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <X size={16} />
        </Button>
      </div>
      {url && /\.(png|jpe?g)$/i.test(file.name) && (
        <img
          src={url}
          alt={`Preview of ${file.name}`}
          className="max-h-56 w-full rounded-lg object-contain"
        />
      )}
      {url && /\.pdf$/i.test(file.name) && (
        <iframe
          src={url}
          title={`Preview of ${file.name}`}
          className="h-56 w-full rounded-lg border-0"
          sandbox=""
        />
      )}
    </div>
  )
}
