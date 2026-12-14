"use client"

import { useEffect, useState } from "react"
import type { Account } from "@/features/auth/model/types"
import {
  canUseInquiryChat,
  listInquiries,
  type InquirySummary,
} from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  listConversations,
  type ConversationSummary,
} from "../api/request-conversations-api"
import {
  listInternalConversations,
  type InternalConversationSummary,
} from "../api/internal-conversations-api"
import {
  listProjectConversations,
  type ProjectConversationSummary,
} from "../api/project-conversations-api"
import { recentChats } from "../model/recent-chats"
import type { MessagesView } from "../model/messages-view"
import {
  unreadMessagesEvent,
  type UnreadMessagesUpdate,
} from "../model/unread-messages"
import { useDashboardConversations } from "./use-dashboard-conversations"

export function useRecentChats(
  account: Account,
  inboxKind: MessagesView | null,
  open: boolean,
) {
  const internal = account.role !== "USER"
  const projects = account.role === "USER" || account.role === "STAFF"
  const inquiries = canUseInquiryChat(account)
  const dashboard = useDashboardConversations()
  const dashboardOwnsLists = dashboard !== null
  const [counts, setCounts] = useState({
    requests: 0,
    internal: 0,
    projects: 0,
  })
  const [lists, setLists] = useState<{
    requests?: ConversationSummary[]
    internal?: InternalConversationSummary[]
    projects?: ProjectConversationSummary[]
    inquiries?: InquirySummary[]
    failed: boolean
  } | null>(null)

  useEffect(() => {
    function update(event: Event) {
      const { kind, count } = (event as CustomEvent<UnreadMessagesUpdate>)
        .detail
      setCounts((previous) => ({ ...previous, [kind]: count }))
    }
    window.addEventListener(unreadMessagesEvent, update)
    return () => window.removeEventListener(unreadMessagesEvent, update)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let loading = false
    async function refresh() {
      if (loading || signal.aborted) return
      loading = true
      const [serviceList, internalList, projectList, inquiryList] =
        await Promise.allSettled([
          !dashboardOwnsLists && (open || inboxKind !== "service")
            ? listConversations(undefined, signal)
            : undefined,
          internal && (open || inboxKind !== "internal")
            ? listInternalConversations(undefined, signal)
            : undefined,
          projects && !dashboardOwnsLists && (open || inboxKind !== "project")
            ? listProjectConversations("active", undefined, signal)
            : undefined,
          open && inquiries ? listInquiries("", signal) : undefined,
        ] as const)
      loading = false
      if (!open || signal.aborted) return
      setLists({
        requests:
          serviceList.status === "fulfilled"
            ? serviceList.value?.conversations
            : undefined,
        internal:
          internalList.status === "fulfilled"
            ? internalList.value?.conversations
            : undefined,
        projects:
          projectList.status === "fulfilled"
            ? projectList.value?.conversations
            : undefined,
        inquiries:
          inquiryList.status === "fulfilled"
            ? inquiryList.value?.conversations
            : undefined,
        failed: [serviceList, internalList, projectList, inquiryList].some(
          (result) => result.status === "rejected",
        ),
      })
    }
    // The dashboard and open inbox already poll their own lists for badge counts.
    if (dashboardOwnsLists && !open) return
    void refresh()
    const stop = watchVisibleRefresh(() => void refresh(), {
      intervalMs: 30_000,
    })
    return () => {
      controller.abort()
      stop()
    }
  }, [internal, projects, inquiries, inboxKind, dashboardOwnsLists, open])

  return {
    chats: open
      ? recentChats(
          {
            requests: dashboard ? dashboard.data?.requests : lists?.requests,
            projects: projects
              ? dashboard
                ? dashboard.data?.projects
                : lists?.projects
              : undefined,
            internal: internal ? lists?.internal : undefined,
            inquiries: inquiries ? lists?.inquiries : undefined,
          },
          account.role === "USER",
        )
      : [],
    unreadByCategory: {
      service: counts.requests,
      internal: internal ? counts.internal : 0,
      project: projects ? counts.projects : 0,
    },
    loading: lists === null || Boolean(dashboard?.loading),
    error: Boolean(lists?.failed || dashboard?.error),
  }
}
