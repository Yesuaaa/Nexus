"use client"

import { useRef, useState, type FormEvent } from "react"
import { Download } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { Form } from "@/components/ui/form"
import { FormInput } from "@/components/ui/form-input"
import { attachmentAccept } from "@/features/request-workflow/components/attachment-preview"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import {
  downloadProjectAttachment,
  sendProjectAttachment,
} from "../api/project-conversations-api"

export function ProjectAttachmentDialog({
  projectId,
  onClose,
  onSent,
}: {
  projectId: string
  onClose: () => void
  onSent: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const pendingId = useRef<string | null>(null)
  const sending = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (!file || sending.current) return
    sending.current = true
    setBusy(true)
    setError("")
    try {
      pendingId.current ??= crypto.randomUUID()
      await sendProjectAttachment(projectId, file, pendingId.current)
      onSent()
      onClose()
    } catch (reason) {
      setError(errorMessage(reason, "Couldn't send this file. Try again."))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !sending.current) onClose()
      }}
    >
      <DialogContent showCloseButton={!busy} className="max-w-lg">
        <DialogTitle>Attach file</DialogTitle>
        <DialogDescription>
          Both participants can see this file in the project chat.
        </DialogDescription>
        <Form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="grid gap-2 text-xs font-medium">
            File
            <FormInput
              type="file"
              accept={attachmentAccept}
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                pendingId.current = null
              }}
            />
          </label>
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
            <Button type="submit" variant="brand" disabled={busy || !file}>
              {busy ? "Sending…" : "Send file"}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

export function ProjectAttachmentMessage({
  projectId,
  messageId,
  name,
}: {
  projectId: string
  messageId: string
  name: string
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      className="h-auto max-w-[min(64vw,360px)] whitespace-normal break-all"
      aria-label={`Download ${name}`}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await downloadProjectAttachment(projectId, messageId, name)
        } catch (reason) {
          sileo.error({
            title: "Couldn't download file",
            description: errorMessage(reason, "Try again."),
          })
        } finally {
          setBusy(false)
        }
      }}
    >
      <Download aria-hidden="true" className="shrink-0" />
      {name}
    </Button>
  )
}
