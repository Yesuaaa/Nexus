"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import {
  CalendarDays,
  FolderOpen,
  Paperclip,
  ReceiptText,
  Send,
} from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Form } from "@/components/ui/form"
import { FormInput } from "@/components/ui/form-input"
import { attachmentAccept } from "@/features/request-workflow/components/attachment-preview"
import { createAndShareProjectDeliverable } from "@/features/project-workspace/api/project-workspace-api"
import { DeliverableFields } from "@/features/project-workspace/components/deliverable-fields"
import { ProjectDeliverableSubmissionDialog } from "@/features/project-workspace/components/project-deliverable-submission-dialog"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import type { InternalConversationHistory } from "../api/internal-conversations-api"
import {
  scheduleProjectMeeting,
  sendProjectBalanceReminder,
} from "../api/project-conversations-api"
import { ScheduleConversationMeeting } from "./conversation-meetings"
import { ProjectAttachmentDialog } from "./project-attachment"
import {
  ProjectBalanceCheckout,
  useProjectBalancePayment,
} from "./project-balance-payment"
import {
  ConversationToolsContent,
  ConversationToolsIcon,
} from "./conversation-tools-motion"

const menuItemClass =
  "min-h-9 cursor-pointer gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium focus:bg-[var(--portal-elevated,#f1f4fa)] focus:text-[color:var(--portal-selected-text,#203f8c)]"

export function ProjectConversationTools({
  history,
  isClient,
  internalConversationId,
  onSubmitted,
}: {
  history: InternalConversationHistory
  isClient: boolean
  internalConversationId?: string
  onSubmitted: () => void
}) {
  const [tool, setTool] = useState<
    "attach" | "submit" | "share" | "meeting" | "balance" | null
  >(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sendingBalance, setSendingBalance] = useState(false)
  const [balanceError, setBalanceError] = useState("")
  const balancePending = useRef(false)
  const reminderId = useRef<string | null>(null)
  const checkout = useProjectBalancePayment(history.project?.id)
  if (
    !history.project ||
    (!history.canSend && !history.canPayBalance) ||
    history.archived
  )
    return null
  const { id, workspaceId } = history.project
  const deliverables = history.deliverables ?? []
  async function sendBalance() {
    if (balancePending.current) return
    balancePending.current = true
    setSendingBalance(true)
    setBalanceError("")
    try {
      reminderId.current ??= crypto.randomUUID()
      await sendProjectBalanceReminder(id, reminderId.current)
      reminderId.current = null
      setTool(null)
      onSubmitted()
    } catch (error) {
      setBalanceError(
        errorMessage(error, "Couldn't send the payment reminder."),
      )
    } finally {
      balancePending.current = false
      setSendingBalance(false)
    }
  }
  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            aria-label="Open project tools"
            variant="brand"
            className="size-10 shrink-0 rounded-full p-0"
          >
            <ConversationToolsIcon open={menuOpen} />
          </Button>
        </DropdownMenuTrigger>
        <ConversationToolsContent open={menuOpen}>
          <DropdownMenuLabel className="px-2.5 py-2 text-[10px] text-[color:var(--portal-secondary-text,#52627a)]">
            Conversation tools
          </DropdownMenuLabel>
          <DropdownMenuItem asChild className={menuItemClass}>
            <Link
              href={
                isClient
                  ? `/projects/${id}`
                  : `/project-workspace/${workspaceId}`
              }
            >
              <FolderOpen aria-hidden="true" />
              Open project
            </Link>
          </DropdownMenuItem>
          {history.canAttachFiles && (
            <DropdownMenuItem
              onSelect={() => setTool("attach")}
              className={menuItemClass}
            >
              <Paperclip aria-hidden="true" />
              Attach file
            </DropdownMenuItem>
          )}
          {internalConversationId && history.canSubmitDeliverables && (
            <DropdownMenuItem
              onSelect={() => setTool("submit")}
              className={menuItemClass}
            >
              <Paperclip aria-hidden="true" />
              Submit deliverable file
            </DropdownMenuItem>
          )}
          {history.canShareDeliverables && (
            <DropdownMenuItem
              onSelect={() => setTool("share")}
              className={menuItemClass}
            >
              <Send aria-hidden="true" />
              Share deliverable
            </DropdownMenuItem>
          )}
          {history.canManageMeetings && (
            <DropdownMenuItem
              onSelect={() => setTool("meeting")}
              className={menuItemClass}
            >
              <CalendarDays aria-hidden="true" />
              Schedule consultation/meeting
            </DropdownMenuItem>
          )}
          {history.canPayBalance && (
            <DropdownMenuItem
              onSelect={() => void checkout.open()}
              className={menuItemClass}
            >
              <ReceiptText aria-hidden="true" />
              Pay remaining balance
            </DropdownMenuItem>
          )}
          {history.canRemindAboutBalance && (
            <DropdownMenuItem
              onSelect={() => {
                setBalanceError("")
                setTool("balance")
              }}
              className={menuItemClass}
            >
              <ReceiptText aria-hidden="true" />
              Send payment reminder
            </DropdownMenuItem>
          )}
        </ConversationToolsContent>
      </DropdownMenu>
      {tool === "attach" && history.canAttachFiles && (
        <ProjectAttachmentDialog
          projectId={id}
          onClose={() => setTool(null)}
          onSent={onSubmitted}
        />
      )}
      {tool === "balance" && (
        <ConfirmationDialog
          title="Send a payment reminder?"
          description="Remind the client they can pay the outstanding project balance in this conversation."
          confirmLabel="Send reminder"
          pendingLabel="Sending…"
          pending={sendingBalance}
          destructive={false}
          error={balanceError}
          onClose={() => setTool(null)}
          onConfirm={() => void sendBalance()}
        />
      )}
      {checkout.payment && (
        <ProjectBalanceCheckout
          payment={checkout.payment}
          onClose={checkout.close}
          onPaymentChanged={onSubmitted}
        />
      )}
      {tool === "submit" &&
        internalConversationId &&
        history.canSubmitDeliverables && (
          <ProjectDeliverableSubmissionDialog
            workspaceId={workspaceId}
            projectId={id}
            internalConversationId={internalConversationId}
            deliverables={deliverables}
            onClose={() => setTool(null)}
            onSubmitted={onSubmitted}
          />
        )}
      {tool === "share" && history.canShareDeliverables && (
        <ShareDeliverableDialog
          onClose={() => setTool(null)}
          onShare={async (draft) => {
            await createAndShareProjectDeliverable(workspaceId, id, {
              ...draft,
              internalConversationId,
            })
            onSubmitted()
          }}
        />
      )}
      {tool === "meeting" && history.canManageMeetings && (
        <ScheduleConversationMeeting
          project
          conversationId={id}
          bookings={[]}
          saveMeeting={scheduleProjectMeeting}
          onClose={() => setTool(null)}
          onSaved={onSubmitted}
        />
      )}
    </>
  )
}

function ShareDeliverableDialog({
  onClose,
  onShare,
}: {
  onClose: () => void
  onShare: (draft: {
    title: string
    description: string
    file: File | null
    uploadId: string
  }) => Promise<void>
}) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const inFlight = useRef(false)
  const uploadId = useRef<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (inFlight.current || !title.trim()) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      uploadId.current ??= crypto.randomUUID()
      await onShare({
        title: title.trim(),
        description: description.trim(),
        file,
        uploadId: uploadId.current,
      })
      sileo.success({ title: "Deliverable shared with client" })
      onClose()
    } catch (reason) {
      setError(
        errorMessage(reason, "Couldn't share this deliverable. Try again."),
      )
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
      <DialogContent showCloseButton={!busy} className="max-w-lg">
        <DialogTitle className="text-base">Share deliverable</DialogTitle>
        <DialogDescription>
          Create a deliverable and send it to the client.
        </DialogDescription>
        <Form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <DeliverableFields
            title={title}
            description={description}
            disabled={busy}
            required
            onTitleChange={(value) => {
              setTitle(value)
              uploadId.current = null
            }}
            onDescriptionChange={(value) => {
              setDescription(value)
              uploadId.current = null
            }}
          />
          <label className="grid gap-2 text-xs font-medium">
            File (optional)
            <FormInput
              type="file"
              accept={attachmentAccept}
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                uploadId.current = null
              }}
            />
          </label>
          {error && <Alert variant="text">{error}</Alert>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="brand"
              disabled={busy || !title.trim()}
            >
              {busy ? "Sharing…" : "Share with client"}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
