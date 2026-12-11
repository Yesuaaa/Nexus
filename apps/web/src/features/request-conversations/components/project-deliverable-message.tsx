import Link from "next/link"
import { useRef, useState } from "react"
import { FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { sendProjectDeliverableToClient } from "@/features/project-workspace/api/project-workspace-api"
import { errorMessage } from "@/lib/error-message"
import {
  deliverableStatusLabel,
  deliverableStatusTone,
} from "@/features/project-workspace/components/deliverable-status"
import { Pill } from "@/components/ui/pill"
import { focusRing } from "@/components/layout/styles"
import type { RequestMessage } from "../api/request-conversations-api"
import type { ProjectConversationDetails } from "../model/project-conversation"

export function ProjectDeliverableMessage({
  message,
  project,
  isClient,
  shareSubmission,
}: {
  message: RequestMessage
  project: ProjectConversationDetails
  isClient: boolean
  shareSubmission?: { conversationId: string; onShared: () => void }
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const pending = useRef(false)
  const card = message.deliverable
  if (!card) return null

  async function share() {
    if (!card || !shareSubmission || pending.current) return
    pending.current = true
    setBusy(true)
    setError("")
    try {
      await sendProjectDeliverableToClient(
        project.workspaceId,
        project.id,
        card.id,
        card.fileId,
        shareSubmission.conversationId,
      )
      setConfirm(false)
      shareSubmission.onShared()
    } catch (reason) {
      setError(errorMessage(reason, "Couldn't share this deliverable."))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <div className="w-[min(65vw,340px)] max-w-full space-y-3 rounded-xl border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,#f6f8fc)] p-3 text-[color:var(--portal-foreground,#182235)]">
      <div className="flex items-start gap-2">
        <FileText
          size={18}
          className="shrink-0 text-[color:var(--portal-selected-text,#294a9b)]"
          aria-hidden="true"
        />
        <span className="text-xs font-semibold [overflow-wrap:anywhere]">
          {card.title}
        </span>
      </div>
      <Pill
        tone={
          card.kind === "submission"
            ? "neutral"
            : deliverableStatusTone("SENT_TO_CLIENT")
        }
      >
        {card.kind === "submission"
          ? "Attachment"
          : deliverableStatusLabel("SENT_TO_CLIENT")}
      </Pill>
      {card.fileName && (
        <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)] [overflow-wrap:anywhere]">
          {card.fileName}
        </p>
      )}
      {message.body && (
        <p className="m-0 text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {message.body}
        </p>
      )}
      {card.kind === "submission" && (
        <p className="m-0 text-[10px] text-[color:var(--portal-secondary-text,#52627a)]">
          Visible to staff only
        </p>
      )}
      <Link
        href={
          isClient
            ? `/projects/${encodeURIComponent(project.id)}/deliverables/${encodeURIComponent(card.id)}`
            : `/project-workspace/${encodeURIComponent(project.workspaceId)}?tab=deliverables`
        }
        className={`inline-block rounded-md text-xs font-medium text-[color:var(--portal-selected-text,#294a9b)] ${focusRing}`}
      >
        View deliverable
      </Link>
      {shareSubmission && (
        <Button
          variant="outline"
          size="sm"
          className="ml-2"
          onClick={() => {
            setError("")
            setConfirm(true)
          }}
        >
          Share with client
        </Button>
      )}
      {confirm && (
        <ConfirmationDialog
          title="Share this deliverable?"
          subject={card.title}
          description="The client will be able to view this deliverable and its attached file."
          confirmLabel="Share with client"
          pendingLabel="Sharing…"
          pending={busy}
          destructive={false}
          error={error}
          onClose={() => setConfirm(false)}
          onConfirm={() => void share()}
        />
      )}
    </div>
  )
}
