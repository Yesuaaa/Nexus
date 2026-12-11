"use client"

import Link from "next/link"
import { MessageSquare, UsersRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { WorkspaceSelectionCard } from "@/features/workspaces/components/module-card"
import { ConversationSurface } from "@/features/request-conversations/components/conversation-ui"
import { InternalConversation } from "@/features/request-conversations/components/internal-conversation"
import { projectConversationTransport } from "@/features/request-conversations/api/project-conversations-api"
import type { ProjectWorkspaceWorkstream } from "../api/project-workspace-api"

export function WorkspaceMessages({
  workspaceId,
  workstreams,
  workstreamId,
  chat,
}: {
  workspaceId: string
  workstreams: ProjectWorkspaceWorkstream[]
  workstreamId: string | null
  chat: string | null
}) {
  const stream =
    workstreams.find(({ id }) => id === workstreamId) ?? workstreams[0]
  if (!stream) return <EmptyState title="No project conversations available" />

  const workspaceHref = `/project-workspace/${encodeURIComponent(workspaceId)}`
  const messagesHref = (id: string) =>
    `${workspaceHref}?tab=messages&workstream=${encodeURIComponent(id)}`
  const isTeam = (stream.staff?.length ?? 1) > 1
  const choice =
    isTeam && (chat === "client" || (chat === "staff" && stream.staffChatId))
      ? chat
      : null
  const staffOnly = choice === "staff" && stream.staffChatId

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      {workstreams.length > 1 && (
        <nav
          aria-label="Project conversations"
          className="flex shrink-0 flex-wrap gap-2"
        >
          {workstreams.map(({ id, name }) => (
            <Button
              key={id}
              asChild
              variant={id === stream.id ? "brand" : "outline"}
            >
              <Link
                href={messagesHref(id)}
                aria-current={id === stream.id || undefined}
                scroll={false}
              >
                {name}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {isTeam && !choice ? (
        <ConversationSurface
          label="Project chat options"
          className="m-0 max-[767px]:m-0"
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-wrap content-center justify-center gap-5 p-4">
              <WorkspaceSelectionCard
                borderless
                title="Staff-only project chat"
                icon={UsersRound}
                background="#EEE5FF"
                accent="#6945A0"
                href={`${messagesHref(stream.id)}&chat=staff`}
                unavailable={
                  stream.staffChatId ? undefined : "Staff chat unavailable"
                }
                label={
                  stream.staffChatId
                    ? "Staff-only project chat"
                    : "Staff-only project chat unavailable"
                }
              />
              <WorkspaceSelectionCard
                borderless
                title="Client-staff chat"
                icon={MessageSquare}
                background="#E1EDFF"
                accent="#315C9B"
                href={`${messagesHref(stream.id)}&chat=client`}
              />
            </div>
          </div>
        </ConversationSurface>
      ) : (
        <InternalConversation
          conversationId={staffOnly || stream.id}
          kind={staffOnly ? "internal" : "project"}
          transport={staffOnly ? undefined : projectConversationTransport}
          listHref={
            isTeam ? messagesHref(stream.id) : `${workspaceHref}?tab=overview`
          }
          backLabel={
            isTeam ? "Back to chat options" : "Back to project overview"
          }
          showBack={isTeam}
        />
      )}
    </div>
  )
}
