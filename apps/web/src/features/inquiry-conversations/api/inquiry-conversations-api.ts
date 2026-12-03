import { apiRequest, apiStreamRequest } from "@/features/auth/api/auth-api"
import type { RequestMessage } from "@/features/request-conversations/api/request-conversations-api"
import { messageActionsApi } from "@/features/request-conversations/api/message-actions-api"

const base = "/api/inquiry-conversations"

export const inquiryChatHref = "/messages?mode=inquiry"

export type InquirySelection = { serviceId: string } | { id: string }

export function inquiryHref(selection?: InquirySelection) {
  if (!selection) return inquiryChatHref
  return "serviceId" in selection
    ? `${inquiryChatHref}&service=${encodeURIComponent(selection.serviceId)}`
    : `${inquiryChatHref}&inquiry=${encodeURIComponent(selection.id)}`
}

export function canUseInquiryChat(account: { role: string; headOf?: unknown }) {
  return (
    account.role === "USER" ||
    (account.role === "STAFF" && Boolean(account.headOf))
  )
}

type InquiryService = { id: string; name: string }
type InquiryDetails = {
  service: InquiryService & { isActive: boolean }
  client: { id: string; fullName: string | null }
  canSend: boolean
  hasResponders: boolean
}

export type InquirySummary = InquiryDetails & {
  id: string
  unreadCount: number
  lastMessage: { body: string | null; createdAt: string } | null
}

type InquiryList = {
  conversations: InquirySummary[]
  nextCursor: string | null
  unreadCount: number
}

export type InquiryHistory = InquiryDetails & {
  id: string | null
  messages: RequestMessage[]
  nextCursor: string | null
}

function threadPath(selection: InquirySelection) {
  return "serviceId" in selection
    ? `${base}/services/${encodeURIComponent(selection.serviceId)}`
    : `${base}/${encodeURIComponent(selection.id)}`
}

export const inquiryMessageActions = messageActionsApi((id) =>
  threadPath({ id }),
)

export function listInquiryServices(signal: AbortSignal) {
  return apiRequest<InquiryService[]>(`${base}/services`, { signal })
}

export function listInquiries(
  search: string,
  signal: AbortSignal,
  before?: string,
) {
  const params = new URLSearchParams({ q: search })
  if (before) params.set("before", before)
  return apiRequest<InquiryList>(`${base}?${params}`, { signal })
}

export function getInquiryUnread(signal: AbortSignal) {
  return apiRequest<{ unreadCount: number }>(`${base}/unread`, { signal })
}

export async function getInquiryHistory(
  selection: InquirySelection,
  before?: string,
  signal?: AbortSignal,
): Promise<InquiryHistory> {
  const query = before ? `?before=${encodeURIComponent(before)}` : ""
  return apiRequest<InquiryHistory>(`${threadPath(selection)}${query}`, {
    signal,
  })
}

export async function sendInquiryMessage(
  selection: InquirySelection,
  body: string,
  clientMessageId: string,
  replyToId?: string,
) {
  return apiRequest<{ id: string; message: RequestMessage }>(
    `${threadPath(selection)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ body, clientMessageId, replyToId }),
    },
  )
}

export function markInquiryRead(id: string, messageId: string) {
  return apiRequest<{ unreadCount: number; conversationUnreadCount: number }>(
    `${threadPath({ id })}/read`,
    {
      method: "PATCH",
      body: JSON.stringify({ messageId }),
    },
  )
}

export function openInquiryEvents(id: string, signal: AbortSignal) {
  return apiStreamRequest(`${threadPath({ id })}/events`, {
    signal,
    headers: { Accept: "text/event-stream" },
  })
}

export function sendInquiryTyping(id: string) {
  return apiRequest<void>(`${threadPath({ id })}/typing`, { method: "POST" })
}
