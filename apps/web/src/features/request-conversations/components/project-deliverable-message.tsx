import Link from "next/link"
import { FileText } from "lucide-react"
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
}: {
  message: RequestMessage
  project: ProjectConversationDetails
  isClient: boolean
}) {
  const card = message.deliverable
  if (!card) return null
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
      <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)] [overflow-wrap:anywhere]">
        {card.fileName}
      </p>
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
    </div>
  )
}
