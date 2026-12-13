import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { prepareDocumentUpload } from "@/lib/file-base64"
import type { InternalConversationHistory } from "./internal-conversations-api"
import type {
  ConversationMeeting,
  MeetingAction,
  MeetingInvitation,
  RequestMessage,
} from "./request-conversations-api"
import { withUnreadCount } from "../model/unread-messages"
import { messageActionsApi } from "./message-actions-api"

export type ProjectConversationSummary = {
  id: string
  name: string
  archived: boolean
  isGroup: boolean
  participants: { id: string; fullName: string | null }[]
  updatedAt: string
  lastMessage: RequestMessage | null
  lastTeamMessage?: RequestMessage | null
  unreadCount: number
}
export type ProjectConversationList = {
  conversations: ProjectConversationSummary[]
  nextCursor: string | null
  unreadCount: number
}
const path = (id: string) =>
  `/api/project-conversations/${encodeURIComponent(id)}`

export function listProjectConversations(
  view: "active" | "archived" = "active",
  before?: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ view })
  if (before) query.set("before", before)
  return withUnreadCount(
    "projects",
    () =>
      apiRequest<ProjectConversationList>(
        `/api/project-conversations?${query}`,
        { signal },
      ),
    signal,
  )
}
export function getProjectConversation(
  id: string,
  before?: string,
  signal?: AbortSignal,
) {
  const query = before ? `?before=${encodeURIComponent(before)}` : ""
  return apiRequest<InternalConversationHistory>(`${path(id)}${query}`, {
    signal,
  })
}
export function markProjectConversationRead(id: string, messageId: string) {
  return withUnreadCount("projects", () =>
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
export async function sendProjectMessage(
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

export function scheduleProjectMeeting(
  id: string,
  { startsAt, endsAt, location, notes, clientActionId }: MeetingInvitation,
) {
  return apiRequest<{ meeting: ConversationMeeting }>(`${path(id)}/meetings`, {
    method: "POST",
    body: JSON.stringify({ startsAt, endsAt, location, notes, clientActionId }),
  })
}

export type ProjectBalanceInvoice = {
  id: string
  invoiceNumber: string
  amount: string
  currency: string
}

export function prepareProjectBalancePayment(id: string) {
  return apiRequest<{ invoices: ProjectBalanceInvoice[] }>(
    `${path(id)}/balance-payment`,
    { method: "POST" },
  )
}

export function sendProjectBalanceReminder(
  id: string,
  clientMessageId: string,
) {
  return apiRequest<{ message: RequestMessage }>(
    `${path(id)}/balance-reminder`,
    { method: "POST", body: JSON.stringify({ clientMessageId }) },
  )
}

export async function sendProjectAttachment(
  id: string,
  file: File,
  uploadId: string,
) {
  const attachment = await prepareDocumentUpload(file)
  return apiRequest<{ message: RequestMessage }>(`${path(id)}/attachments`, {
    method: "POST",
    body: JSON.stringify({ uploadId, ...attachment }),
  })
}

export function downloadProjectAttachment(
  id: string,
  messageId: string,
  fileName: string,
) {
  return downloadAuthenticatedFile(
    `${path(id)}/messages/${encodeURIComponent(messageId)}/attachment`,
    fileName,
  )
}

export function updateProjectMeeting(
  id: string,
  meetingId: string,
  expectedVersion: number,
  action: MeetingAction,
) {
  return apiRequest<{ meeting: ConversationMeeting }>(
    `${path(id)}/meetings/${encodeURIComponent(meetingId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ ...action, expectedVersion }),
    },
  )
}

export const projectConversationTransport = {
  ...messageActionsApi(path),
  getHistory: getProjectConversation,
  markRead: markProjectConversationRead,
  sendMessage: sendProjectMessage,
}
