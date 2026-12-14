import {
  inquiryHref,
  type InquirySummary,
} from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import type {
  ConversationSummary,
  RequestMessage,
} from "../api/request-conversations-api"
import type { InternalConversationSummary } from "../api/internal-conversations-api"
import type { ProjectConversationSummary } from "../api/project-conversations-api"
import { messagePreview, orderConversations } from "./conversation-groups"
import { clientProjectChatHref, type MessagesView } from "./messages-view"

type RecentChat = {
  id: string
  category: MessagesView
  updatedAt: string
  href: string
  name: string
  imageUrl?: string | null
  preview: string
  unread: boolean
}

function latestMessagePreview(message: RequestMessage | null) {
  if (!message || message.deletedAt || message.body)
    return messagePreview(message)
  if (message.attachment) return message.attachment.name
  if (message.deliverable)
    return message.deliverable.fileName || message.deliverable.title
  if (message.meeting) return "Meeting invitation"
  return messagePreview(message)
}

export function recentChats(
  {
    requests = [],
    projects = [],
    internal = [],
    inquiries = [],
  }: {
    requests?: ConversationSummary[]
    projects?: ProjectConversationSummary[]
    internal?: InternalConversationSummary[]
    inquiries?: InquirySummary[]
  },
  isClient: boolean,
) {
  const chats: RecentChat[] = [
    ...requests.map((row) => {
      const participant = isClient ? row.acceptedDepartment?.head : row.client
      return {
        id: row.id,
        category: "service" as const,
        updatedAt: row.lastMessage?.createdAt || row.updatedAt || "",
        href: `/messages?request=${encodeURIComponent(row.id)}`,
        name:
          participant?.fullName?.trim() ||
          (isClient ? row.acceptedDepartment?.name : row.title) ||
          row.service.name,
        imageUrl: participant?.imageUrl,
        preview: latestMessagePreview(row.lastMessage),
        unread: Boolean(row.unreadCount),
      }
    }),
    ...projects.map((row) => ({
      id: row.id,
      category: "project" as const,
      updatedAt: row.lastMessage?.createdAt || row.updatedAt || "",
      href: clientProjectChatHref(row.id),
      name: row.name,
      preview: latestMessagePreview(row.lastMessage),
      unread: Boolean(row.unreadCount),
    })),
    ...internal.map((row) => ({
      id: row.id,
      category: "internal" as const,
      updatedAt: row.lastMessage?.createdAt || row.updatedAt,
      href: `/messages?mode=internal&internal=${encodeURIComponent(row.id)}`,
      name:
        row.group?.name ||
        row.participant?.fullName?.trim() ||
        row.participant?.email ||
        "Internal conversation",
      imageUrl: row.participant?.imageUrl,
      preview: latestMessagePreview(row.lastMessage),
      unread: Boolean(row.unreadCount),
    })),
    ...inquiries.map((row) => ({
      id: row.id,
      category: "service" as const,
      updatedAt: row.lastMessage?.createdAt ?? "",
      href: inquiryHref(
        isClient ? { serviceId: row.service.id } : { id: row.id },
      ),
      name: isClient
        ? row.service.name
        : row.client.fullName || row.service.name,
      preview: row.lastMessage?.body || "Service inquiry",
      unread: Boolean(row.unreadCount),
    })),
  ]
  return orderConversations(chats)
}
