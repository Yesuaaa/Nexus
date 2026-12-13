"use client"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { useId, useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Form } from "@/components/ui/form"
import {
  AttachmentPreview,
  attachmentAccept,
} from "@/features/request-workflow/components/attachment-preview"
import { sileo } from "@/lib/toast"
import {
  uploadProjectDeliverable,
  type ProjectDeliverable,
} from "../api/project-workspace-api"
import { awaitsSubmission, isExpectedFile } from "../model/project-editing"
import { errorMessage } from "@/lib/error-message"

export function ProjectDeliverableSubmissionDialog({
  workspaceId,
  projectId,
  internalConversationId,
  deliverables,
  onClose,
  onSubmitted,
}: {
  workspaceId: string
  projectId: string
  internalConversationId?: string
  deliverables: Pick<
    ProjectDeliverable,
    | "id"
    | "title"
    | "description"
    | "expectedFileType"
    | "deliveryStatus"
    | "clientReview"
  >[]
  onClose: () => void
  onSubmitted: () => void
}) {
  const id = useId()
  const eligible = deliverables.filter(awaitsSubmission)
  const [target, setTarget] = useState(
    eligible.length === 1 ? eligible[0].id : "",
  )
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const pendingId = useRef<string | null>(null)
  const inFlight = useRef(false)
  const selected = eligible.find((item) => item.id === target)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (inFlight.current || !selected || !file) return
    inFlight.current = true
    setBusy(true)
    setError("")
    pendingId.current ??= crypto.randomUUID()
    try {
      await uploadProjectDeliverable(workspaceId, projectId, target, file, {
        uploadId: pendingId.current,
        note: note.trim(),
        internalConversationId,
      })
      sileo.success({ title: "Deliverable attached" })
      onSubmitted()
      onClose()
    } catch (reason) {
      const message = errorMessage(
        reason,
        "Couldn't submit this deliverable. Try again.",
      )
      setError(message)
      sileo.error({ title: "Submission failed", description: message })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !inFlight.current) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        overlayClassName="bg-[var(--portal-backdrop,rgb(20_33_61_/_35%))]"
        className="max-h-[85dvh] w-[calc(100%-32px)] max-w-lg overflow-y-auto rounded-2xl border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-foreground,#182235)]"
      >
        <DialogTitle className="pr-5 text-base">Submit deliverable</DialogTitle>
        <DialogDescription className="text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
          Attach a file to an existing workspace deliverable. It stays private
          to project staff until the sole assignee or assigned Team Lead sends
          it.
        </DialogDescription>
        {!eligible.length ? (
          <EmptyState
            size="xs"
            description="No deliverables are available for a new attachment."
          />
        ) : (
          <Form onSubmit={(event) => void submit(event)} className="space-y-4">
            <div className="space-y-2">
              <label id={`${id}-target-label`} className="text-xs font-medium">
                Deliverable
              </label>
              <Select
                value={target}
                disabled={busy}
                onValueChange={(value) => {
                  setTarget(value)
                  pendingId.current = null
                }}
              >
                <SelectTrigger
                  aria-labelledby={`${id}-target-label`}
                  className="text-xs"
                >
                  <SelectValue placeholder="Choose a deliverable" />
                </SelectTrigger>
                <SelectContent>
                  {eligible.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selected && (
                <p className="text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
                  {selected.description}
                  {selected.expectedFileType
                    ? ` · Expected: ${selected.expectedFileType}`
                    : ""}
                </p>
              )}
              {selected?.clientReview?.note && (
                <p className="text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  <span className="font-medium">
                    The client asked for a revision:
                  </span>{" "}
                  {selected.clientReview.note}
                </p>
              )}
            </div>
            <label className="grid gap-2 text-xs font-medium">
              Deliverable file
              <FormInput
                type="file"
                accept={attachmentAccept}
                disabled={busy}
                className="h-auto min-h-11 cursor-pointer bg-[var(--portal-control-surface,var(--background))] text-xs text-[color:var(--portal-foreground,#182235)] file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-[var(--portal-selected,#eaf0fa)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[color:var(--portal-selected-text,#24437e)] disabled:file:cursor-not-allowed"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null)
                  pendingId.current = null
                }}
              />
            </label>
            {file && (
              <AttachmentPreview
                file={file}
                disabled={busy}
                onRemove={() => {
                  setFile(null)
                  pendingId.current = null
                }}
              />
            )}
            {file &&
              selected &&
              !isExpectedFile(selected.expectedFileType, file.name) && (
                <p
                  role="status"
                  className="m-0 text-xs leading-5 text-[color:var(--portal-warning,#805316)]"
                >
                  This deliverable expects: {selected.expectedFileType}. Check
                  the file before you submit it.
                </p>
              )}
            <label className="grid gap-2 text-xs font-medium">
              Submission note (optional)
              <FormTextarea
                value={note}
                maxLength={2000}
                rows={3}
                disabled={busy}
                onChange={(event) => {
                  setNote(event.target.value)
                  pendingId.current = null
                }}
              />
            </label>
            <p className="text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
              PDF, Word, PNG, JPEG or plain text · Up to 5 MB
            </p>
            {error && <Alert variant="text">{error}</Alert>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="brand"
                disabled={busy || !selected || !file}
                className="text-xs"
              >
                {busy ? "Attaching…" : "Attach file"}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
