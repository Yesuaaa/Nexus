"use client"

import Link from "next/link"
import { ArrowLeft, MessageSquare } from "lucide-react"
import { useCallback, useDeferredValue, useEffect, useState } from "react"
import { PanelIcon } from "@/components/layout/icons"
import { contentClass, iconButtonClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { ConversationRow } from "@/features/request-conversations/components/conversation-list-item"
import { ConversationListSkeleton } from "@/features/request-conversations/components/conversation-list-skeleton"
import { ConversationSearch } from "@/features/request-conversations/components/conversation-search"
import {
  conversationRailClass,
  useConversationRail,
} from "@/features/request-conversations/hooks/use-conversation-rail"
import { useWorkspaceModuleId } from "@/features/workspaces/providers/workspace-provider"
import {
  getMessagesView,
  messagesViewHref,
} from "@/features/request-conversations/model/messages-view"
import { matchesConversationSearch } from "@/features/request-conversations/model/conversation-search"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { cn } from "@/lib/utils"
import {
  inquiryHref,
  listInquiries,
  listInquiryServices,
  type InquirySelection,
  type InquirySummary,
} from "../api/inquiry-conversations-api"
import { InquiryThread } from "../components/inquiry-thread"

type Inbox = Awaited<ReturnType<typeof listInquiries>>
type Services = Awaited<ReturnType<typeof listInquiryServices>>

export function InquiryChatPage({
  selection,
}: {
  selection: InquirySelection | null
}) {
  const account = usePortalAccount()
  const moduleId = useWorkspaceModuleId()
  const isClient = account.role === "USER"
  const [collapsed, setCollapsed] = useConversationRail()
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim())
  const [inbox, setInbox] = useState<{ query: string; data: Inbox } | null>(
    null,
  )
  const [services, setServices] = useState<Services>([])
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const [depth, setDepth] = useState({ query: "", pages: 1 })
  const pages = depth.query === query ? depth.pages : 1
  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  const back = messagesViewHref(getMessagesView(account, moduleId))

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    async function load() {
      if (loading) return
      loading = true
      try {
        const [first, catalog] = await Promise.all([
          listInquiries(query, controller.signal),
          isClient
            ? listInquiryServices(controller.signal)
            : Promise.resolve([]),
        ])
        const rows = new Map(first.conversations.map((row) => [row.id, row]))
        let nextCursor = first.nextCursor
        for (let page = 1; page < pages && nextCursor; page++) {
          const next = await listInquiries(query, controller.signal, nextCursor)
          for (const row of next.conversations) rows.set(row.id, row)
          nextCursor = next.nextCursor
        }
        if (!controller.signal.aborted) {
          setInbox({
            query,
            data: { ...first, conversations: [...rows.values()], nextCursor },
          })
          setServices(catalog)
          setError("")
        }
      } catch {
        if (!controller.signal.aborted) {
          setInbox(null)
          setError("Couldn't load inquiries.")
        }
      } finally {
        loading = false
      }
    }
    void load()
    const stop = watchVisibleRefresh(() => void load(), { intervalMs: 15_000 })
    return () => {
      controller.abort()
      stop()
    }
  }, [isClient, pages, query, revision])

  const list = inbox?.query === query ? inbox.data : null
  const rows = list?.conversations ?? []
  const existing = new Set(rows.map((row) => row.service.id))
  const browse = services.filter(
    (service) =>
      !existing.has(service.id) &&
      matchesConversationSearch(query, [service.name]),
  )
  const selectionKey =
    selection && ("serviceId" in selection ? selection.serviceId : selection.id)
  const selectedService =
    selection && "serviceId" in selection ? selection.serviceId : null

  function threadRow(row: InquirySummary) {
    const name = isClient ? row.service.name : row.client.fullName || "Client"
    const subtitle = isClient
      ? row.service.isActive
        ? "Service inquiry"
        : "Inactive service"
      : row.service.name
    return (
      <ConversationRow
        key={row.id}
        id={row.id}
        href={inquiryHref(
          isClient ? { serviceId: row.service.id } : { id: row.id },
        )}
        name={name}
        subtitle={subtitle}
        label={`${name}, ${subtitle}${row.unreadCount ? `, ${row.unreadCount} unread` : ""}`}
        preview={row.lastMessage?.body ?? ""}
        updatedAt={row.lastMessage?.createdAt}
        unreadCount={row.unreadCount}
        selected={row.id === selectionKey || row.service.id === selectedService}
        railCollapsed={collapsed}
      />
    )
  }

  return (
    <>
      <nav
        aria-label="Inquiry conversations"
        data-conversation-rail={collapsed ? "collapsed" : "expanded"}
        className={cn(conversationRailClass, selection && "max-[767px]:hidden")}
      >
        <header
          className={cn(
            "flex h-[68px] shrink-0 items-center gap-2 px-3",
            collapsed &&
              "h-auto flex-col-reverse gap-1 py-2 max-[767px]:h-[68px] max-[767px]:flex-row max-[767px]:gap-2 max-[767px]:py-0",
          )}
        >
          <Link
            href={back}
            aria-label="Back to Messages"
            className={iconButtonClass}
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            <HoverTooltip side="right">Back to Messages</HoverTooltip>
          </Link>
          <h1
            className={cn(
              "mr-auto min-w-0 truncate text-sm font-semibold",
              collapsed && "hidden max-[767px]:block",
            )}
          >
            Inquiry Chat
          </h1>
          <button
            type="button"
            aria-label={
              collapsed ? "Expand conversations" : "Collapse conversations"
            }
            aria-expanded={!collapsed}
            aria-controls="inquiry-list"
            className={cn(iconButtonClass, "shrink-0 max-[767px]:hidden")}
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelIcon />
            {collapsed && (
              <HoverTooltip side="right">Expand conversations</HoverTooltip>
            )}
          </button>
        </header>
        <ConversationSearch
          value={search}
          onChange={setSearch}
          collapsed={collapsed}
          onExpand={() => setCollapsed(false)}
          label={isClient ? "Search services" : "Search inquiries"}
        />
        <div
          id="inquiry-list"
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pb-3",
            collapsed && "px-2 max-[767px]:px-5",
          )}
        >
          {error ? (
            <div className="space-y-2 px-2 py-4 text-center text-xs text-muted-foreground">
              <p role="status">{error}</p>
              <Button variant="outline" size="sm" onClick={refresh}>
                Retry
              </Button>
            </div>
          ) : !list ? (
            <ConversationListSkeleton railCollapsed={collapsed} />
          ) : (
            <>
              {rows.map(threadRow)}
              {list.nextCursor && (
                <Button
                  variant="outline"
                  size="sm"
                  className="my-2 w-full"
                  onClick={() => setDepth({ query, pages: pages + 1 })}
                >
                  {collapsed ? "More" : "Load more chats"}
                </Button>
              )}
              {isClient && browse.length > 0 && (
                <section aria-label="Browse services">
                  <h2
                    className={cn(
                      "px-3 py-2 text-xs font-medium text-muted-foreground",
                      collapsed && "sr-only max-[767px]:not-sr-only",
                    )}
                  >
                    Browse services
                  </h2>
                  {browse.map((service) => (
                    <ConversationRow
                      key={service.id}
                      id={service.id}
                      href={inquiryHref({ serviceId: service.id })}
                      name={service.name}
                      subtitle="Service"
                      label={`Ask about ${service.name}`}
                      preview=""
                      unreadCount={0}
                      selected={selectedService === service.id}
                      railCollapsed={collapsed}
                    />
                  ))}
                </section>
              )}
              {!rows.length && !browse.length && (
                <p
                  role="status"
                  className="px-2 py-6 text-center text-xs text-muted-foreground"
                >
                  {query
                    ? "No matches."
                    : isClient
                      ? "No services are currently available."
                      : "No client inquiries yet."}
                </p>
              )}
            </>
          )}
        </div>
      </nav>
      <main
        aria-label="Inquiry Chat"
        className={cn(
          contentClass,
          "flex h-[calc(100dvh-84px)] min-w-0 flex-col overflow-hidden max-[767px]:h-[calc(100dvh-76px)]",
          !selection && "max-[767px]:hidden",
        )}
      >
        {selection ? (
          <InquiryThread
            key={selectionKey}
            selection={selection}
            onChanged={refresh}
          />
        ) : (
          <div className="grid flex-1 place-content-center px-6 text-center text-[#52627a]">
            <MessageSquare
              size={36}
              aria-hidden="true"
              className="mx-auto mb-3"
            />
            <h2 className="text-base font-semibold text-foreground">
              {isClient ? "Select a service" : "Select an inquiry"}
            </h2>
            <p className="text-xs leading-6">
              {isClient
                ? "Choose a service to ask its team a question."
                : "Reply to a client about a service assigned to your department."}
            </p>
          </div>
        )}
      </main>
    </>
  )
}
