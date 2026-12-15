import { apiRequest } from "@/features/auth/api/auth-api"
import type { InternalRole } from "@/features/auth/model/roles"
import type { ProjectDeliverable } from "@/features/project-workspace/api/project-workspace-api"
import type { RequestMessage } from "./request-conversations-api"
import type { ProjectConversationDetails } from "../model/project-conversation"
import { withUnreadCount } from "../model/unread-messages"
import { messageActionsApi } from "./message-actions-api"

export type InternalParticipant = {
  id: string
  fullName: string | null
  email: string
  role: InternalRole
  position: string | null
  isActive: boolean
  accountDeletedAt: string | null
  imageUrl?: string | null
  department: { id: string; name: string } | null
}

type InternalConversationGroup = {
  kind: "DEPARTMENT_TEAM" | "PROJECT_STAFF"
  name: string
  archived: boolean
}

export type InternalConversationSummary = {
  id: string
  updatedAt: string
  participant: InternalParticipant | null
  group?: InternalConversationGroup
  lastMessage: RequestMessage | null
  unreadCount: number
}

export type InternalConversationList = {
  conversations: InternalConversationSummary[]
  nextCursor: string | null
  unreadCount: number
}

export type InternalConversationHistory = {
  group?: InternalConversationGroup
  conversation: Pick<
    InternalParticipant,
    "fullName" | "imageUrl" | "position" | "department"
  >
  participants?: {
    id: string
    fullName: string | null
    imageUrl?: string | null
  }[]
  project?: ProjectConversationDetails
  canAttachFiles?: boolean
  canSubmitDeliverables?: boolean
  canShareDeliverables?: boolean
  canPayBalance?: boolean
  canRemindAboutBalance?: boolean
  canManageMeetings?: boolean
  deliverables?: (Pick<
    ProjectDeliverable,
    | "id"
    | "title"
    | "description"
    | "expectedFileType"
    | "deliveryStatus"
    | "clientReview"
    | "canSendToClient"
    | "workflowFileId"
  > & { fileName?: string | null })[]
  archived?: boolean
  canSend: boolean
  messages: RequestMessage[]
  nextCursor: string | null
}

const path = (id: string) =>
  `/api/internal-conversations/${encodeURIComponent(id)}`

export const internalMessageActions = messageActionsApi(path)

export function listInternalContacts(signal?: AbortSignal) {
  return apiRequest<InternalParticipant[]>(
    "/api/internal-conversations/contacts",
    {
      signal,
    },
  )
}

export function listInternalConversations(
  before?: string,
  signal?: AbortSignal,
  archived = false,
) {
  const params = new URLSearchParams()
  if (before) params.set("before", before)
  if (archived) params.set("view", "archived")
  const query = params.size ? `?${params}` : ""
  return withUnreadCount(
    "internal",
    () =>
      apiRequest<InternalConversationList>(
        `/api/internal-conversations${query}`,
        { signal },
      ),
    signal,
  )
}

export function createInternalConversation(recipientId: string) {
  return apiRequest<
    InternalConversationHistory & {
      id: string
      conversation: InternalParticipant
    }
  >("/api/internal-conversations", {
    method: "POST",
    body: JSON.stringify({ recipientId }),
  })
}

export function getInternalConversation(
  id: string,
  before?: string,
  signal?: AbortSignal,
) {
  const query = before ? `?before=${encodeURIComponent(before)}` : ""
  return apiRequest<InternalConversationHistory>(`${path(id)}${query}`, {
    signal,
  })
}

export function markInternalConversationRead(id: string, messageId: string) {
  return withUnreadCount("internal", () =>
    apiRequest<{
      ok: true
      unreadCount: number
      conversationUnreadCount: number
    }>(`${path(id)}/read`, {
      method: "PATCH",
      body: JSON.stringify({ messageId }),
    }),
  )
}

export async function sendInternalMessage(
  id: string,
  body: string,
  clientMessageId: string,
  replyToId?: string,
) {
  const result = await apiRequest<{ message: RequestMessage }>(
    `${path(id)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ body, clientMessageId, replyToId }),
    },
  )
  return result.message
}
