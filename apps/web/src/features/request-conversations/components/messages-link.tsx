"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { MessageSquare } from "lucide-react"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { iconButtonClass } from "@/components/layout/styles"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { useWorkspaceModuleId } from "@/features/workspaces/providers/workspace-provider"
import {
  getMessagesView,
  messagesViewHref,
  type MessagesView,
} from "../model/messages-view"
import { listConversations } from "../api/request-conversations-api"
import { listInternalConversations } from "../api/internal-conversations-api"
import { listProjectConversations } from "../api/project-conversations-api"
import { useDashboardConversations } from "../hooks/use-dashboard-conversations"
import {
  unreadMessagesEvent,
  type UnreadMessagesUpdate,
} from "../model/unread-messages"

function AccountMessagesLink({
  internal,
  projects,
  view,
  inboxKind,
}: {
  internal: boolean
  projects: boolean
  view: MessagesView
  /** The open inbox already refreshes its active list and publishes its count. */
  inboxKind: MessagesView | null
}) {
  const pathname = usePathname()
  const dashboardOwnsLists = useDashboardConversations() !== null
  const [counts, setCounts] = useState({
    requests: 0,
    internal: 0,
    projects: 0,
  })

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    function update(event: Event) {
      const { kind, count } = (event as CustomEvent<UnreadMessagesUpdate>)
        .detail
      if (kind === "internal" && !internal) return
      if (kind === "projects" && !projects) return
      setCounts((previous) => ({ ...previous, [kind]: count }))
    }
    async function refresh() {
      if (loading || controller.signal.aborted) return
      loading = true
      // Keep the last known count when one source is temporarily unavailable.
      await Promise.allSettled([
        ...(!dashboardOwnsLists && inboxKind !== "service"
          ? [listConversations(undefined, controller.signal)]
          : []),
        ...(internal && inboxKind !== "internal"
          ? [listInternalConversations(undefined, controller.signal)]
          : []),
        ...(projects && !dashboardOwnsLists && inboxKind !== "project"
          ? [listProjectConversations("active", undefined, controller.signal)]
          : []),
      ])
      loading = false
    }
    window.addEventListener(unreadMessagesEvent, update)
    if (!dashboardOwnsLists) void refresh()
    const stopRefresh = dashboardOwnsLists
      ? undefined
      : watchVisibleRefresh(() => void refresh(), {
          intervalMs: 30_000,
        })
    return () => {
      controller.abort()
      stopRefresh?.()
      window.removeEventListener(unreadMessagesEvent, update)
    }
  }, [internal, projects, inboxKind, dashboardOwnsLists])

  const unreadCount =
    counts.requests +
    (internal ? counts.internal : 0) +
    (projects ? counts.projects : 0)
  return (
    <Link
      href={
        !internal && view === "service" ? "/messages" : messagesViewHref(view)
      }
      aria-label={`Messages${unreadCount ? `, ${unreadCount} unread` : ""}`}
      aria-current={pathname === "/messages" ? "page" : undefined}
      className={`${iconButtonClass} group relative ${pathname === "/messages" ? "bg-[var(--portal-elevated,#e9eef5)] text-[color:var(--portal-selected-text,#203a78)]" : ""}`}
    >
      <MessageSquare size={18} strokeWidth={1.75} aria-hidden="true" />
      <HoverTooltip side="bottom">Chats</HoverTooltip>
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0 grid min-w-4 place-items-center rounded-full bg-[var(--portal-brand,#203f8c)] px-1 text-[9px] text-white"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  )
}

export function MessagesLink() {
  const account = usePortalAccount()
  const moduleId = useWorkspaceModuleId()
  const pathname = usePathname()
  const params = useSearchParams()
  const view = getMessagesView(
    account,
    moduleId,
    pathname === "/messages"
      ? {
          internal: params.get("mode") === "internal" || params.has("internal"),
          project:
            params.get("mode") === "projects" ||
            params.has("project") ||
            (params.get("scope") === "project" && !params.has("request")),
          service: params.has("request") || params.get("scope") === "service",
        }
      : {},
  )
  return (
    <AccountMessagesLink
      key={account.id}
      internal={account.role !== "USER"}
      projects={account.role === "USER" || account.role === "STAFF"}
      view={view}
      inboxKind={
        pathname === "/messages" && params.get("mode") !== "inquiry"
          ? view
          : null
      }
    />
  )
}
