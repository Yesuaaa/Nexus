"use client"

import { Alert } from "./alert"
import { Button } from "./button"
import { EmptyState } from "./empty-state"
import { Modal, ModalBody, ModalFooter, ModalHeader } from "./modal"
import { Skeleton } from "./skeleton"

export function PdfPreviewDialog({
  title,
  description,
  documentTitle,
  preview,
  onClose,
  onDownload,
  downloading,
  downloadError,
  sandbox,
  closeOnOutsideClick,
}: {
  title: string
  description: string
  documentTitle: string
  preview: { previewLoading: boolean; previewError: string; previewUrl: string }
  onClose: () => void
  onDownload?: () => void
  downloading?: boolean
  downloadError?: string
  sandbox?: string
  closeOnOutsideClick?: boolean
}) {
  return (
    <Modal
      elevated
      size="xl"
      onClose={onClose}
      closeOnOutsideClick={closeOnOutsideClick}
      className="flex max-h-[94dvh] flex-col overflow-hidden"
    >
      <ModalHeader
        title={title}
        description={
          <span className="[overflow-wrap:anywhere]">{description}</span>
        }
      />
      <ModalBody className="min-h-0 overflow-y-auto">
        {preview.previewLoading ? (
          <div role="status" aria-busy="true">
            <p>Loading PDF preview…</p>
            <Skeleton className="mt-3 h-32 w-full" />
          </div>
        ) : preview.previewError ? (
          <Alert>{preview.previewError}</Alert>
        ) : preview.previewUrl ? (
          <iframe
            title={documentTitle}
            src={preview.previewUrl}
            sandbox={sandbox}
            className="block h-[65dvh] min-h-48 w-full border-0"
          />
        ) : (
          <EmptyState title="PDF preview unavailable" size="sm" />
        )}
        {downloadError && <Alert>{downloadError}</Alert>}
      </ModalBody>
      {onDownload && (
        <ModalFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDownload}
            disabled={downloading}
          >
            {downloading ? "Downloading…" : "Download PDF"}
          </Button>
        </ModalFooter>
      )}
    </Modal>
  )
}
