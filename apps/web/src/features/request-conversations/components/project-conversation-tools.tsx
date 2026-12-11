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
  onSubmitted,
}: {
  history: InternalConversationHistory
  isClient: boolean
  onSubmitted: () => void
}) {
  const [tool, setTool] = useState<"attach" | "share" | "meeting" | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  if (!history.project || !history.canSend || history.archived) return null
  const { id, workspaceId } = history.project
  const deliverables = history.deliverables ?? []
  const approved = deliverables.filter(
    (item) => item.deliveryStatus === "APPROVED",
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
          deliverables={deliverables}
          onClose={() => setTool(null)}
          onSubmitted={onSubmitted}
        />
      )}
      {tool === "share" && history.canShareDeliverables && (
        <ShareDeliverableDialog
          approved={approved}
          onClose={() => setTool(null)}
          onShare={async (deliverableId) => {
            await sendProjectDeliverableToClient(workspaceId, id, deliverableId)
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
  approved,
  onClose,
  onShare,
}: {
  approved: { id: string; title: string }[]
  onClose: () => void
  onShare: (id: string) => Promise<void>
}) {
  const [selectedId, setSelectedId] = useState(
    approved.length === 1 ? approved[0].id : "",
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const inFlight = useRef(false)
  const target = approved.find((item) => item.id === selectedId)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (inFlight.current || !target) return
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      await onShare(target.id)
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
          Send an approved deliverable to the client in this chat.
        </DialogDescription>
        {approved.length > 0 ? (
          <Form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <Select
              value={target?.id ?? ""}
              onValueChange={setSelectedId}
              disabled={busy}
            >
              <SelectTrigger
                aria-label="Approved deliverable"
                className="w-full"
              >
                <SelectValue placeholder="Choose an approved deliverable" />
              </SelectTrigger>
              <SelectContent>
                {approved.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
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
            There are no approved deliverables ready to share.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
