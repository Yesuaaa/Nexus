"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { CalendarDays, FolderOpen, Paperclip, Send } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { sendProjectDeliverableToClient } from "@/features/project-workspace/api/project-workspace-api"
import { ProjectDeliverableSubmissionDialog } from "@/features/project-workspace/components/project-deliverable-submission-dialog"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import type { InternalConversationHistory } from "../api/internal-conversations-api"
import { scheduleProjectMeeting } from "../api/project-conversations-api"
import { ScheduleConversationMeeting } from "./conversation-meetings"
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
  const [tool, setTool] = useState<"attach" | "share" | "meeting" | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  if (!history.project || !history.canSend || history.archived) return null
  const { id, workspaceId } = history.project
  const deliverables = history.deliverables ?? []
  const shareable = deliverables.flatMap(
    ({ id, title, canSendToClient, workflowFileId, fileName }) =>
      canSendToClient && workflowFileId
        ? [
            {
              id,
              label: fileName ? `${title} · ${fileName}` : title,
              workflowFileId,
            },
          ]
        : [],
  )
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
          {history.canSubmitDeliverables && (
            <DropdownMenuItem
              onSelect={() => setTool("attach")}
              className={menuItemClass}
            >
              <Paperclip aria-hidden="true" />
              Attach file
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
        </ConversationToolsContent>
      </DropdownMenu>
      {tool === "attach" && history.canSubmitDeliverables && (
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
          shareable={shareable}
          onClose={() => setTool(null)}
          onShare={async (deliverableId, workflowFileId) => {
            await sendProjectDeliverableToClient(
              workspaceId,
              id,
              deliverableId,
              workflowFileId,
              internalConversationId,
            )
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
  shareable,
  onClose,
  onShare,
}: {
  shareable: { id: string; label: string; workflowFileId: string }[]
  onClose: () => void
  onShare: (id: string, workflowFileId: string) => Promise<void>
}) {
  const [selectedFileId, setSelectedFileId] = useState(
    shareable.length === 1 ? shareable[0].workflowFileId : "",
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const inFlight = useRef(false)
  const target = shareable.find(
    (item) => item.workflowFileId === selectedFileId,
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (inFlight.current || !target) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      await onShare(target.id, target.workflowFileId)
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
          Share a staff attachment with the client as a deliverable.
        </DialogDescription>
        {shareable.length > 0 ? (
          <Form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <Select
              value={target?.workflowFileId ?? ""}
              onValueChange={setSelectedFileId}
              disabled={busy}
            >
              <SelectTrigger
                aria-label="Deliverable to share"
                className="w-full"
              >
                <SelectValue placeholder="Choose a deliverable" />
              </SelectTrigger>
              <SelectContent>
                {shareable.map((item) => (
                  <SelectItem
                    key={item.workflowFileId}
                    value={item.workflowFileId}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
              <Button type="submit" variant="brand" disabled={busy || !target}>
                {busy ? "Sharing…" : "Share with client"}
              </Button>
            </DialogFooter>
          </Form>
        ) : (
          <p className="text-xs text-muted-foreground">
            There are no deliverables ready to share.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
