"use client"

import Link from "next/link"
import { ArrowLeft, MessageSquare } from "lucide-react"
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from "react"
import { PanelIcon } from "@/components/layout/icons"
import { contentClass, iconButtonClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { getWorkspaceModules } from "@/features/dashboard/model/workspace-modules"
import { ConversationRow } from "@/features/request-conversations/components/conversation-list-item"
import { ConversationListSkeleton } from "@/features/request-conversations/components/conversation-list-skeleton"
import { ConversationSearch } from "@/features/request-conversations/components/conversation-search"
import {
  conversationRailClass,
  useConversationRail,
} from "@/features/request-conversations/hooks/use-conversation-rail"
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
import { inquiryInboxChanged } from "../hooks/use-inquiry-inbox"

type Inbox = Awaited<ReturnType<typeof listInquiries>>
type Services = Awaited<ReturnType<typeof listInquiryServices>>

export function InquiryChatPage({
  selection,
}: {
  selection: InquirySelection | null
}) {
  const account = usePortalAccount()
  const isClient = account.role === "USER"
  const [collapsed, setCollapsed] = useConversationRail()
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim())
  const [inbox, setInbox] = useState<{ query: string; data: Inbox } | null>(
    null,
  )
  const [services, setServices] = useState<Services>([])
  const [error, setError] = useState("")
  const refreshRef = useRef<() => void>(() => {})
  const [depth, setDepth] = useState({ query: "", pages: 1 })
  const pages = depth.query === query ? depth.pages : 1
  const refresh = useCallback(() => refreshRef.current(), [])
  const back = isClient
    ? "/dashboard"
    : (getWorkspaceModules(account).find(
        (module) => module.id === "service-operations",
      )?.href ?? "/module")

  useEffect(() => {
    window.addEventListener(inquiryInboxChanged, refresh)
    return () => window.removeEventListener(inquiryInboxChanged, refresh)
  }, [refresh])

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    let queued = false
    async function load() {
      if (loading) {
        queued = true
        return
      }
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
        if (queued && !controller.signal.aborted) {
          queued = false
          void load()
        }
      }
    }
    refreshRef.current = () => void load()
    void load()
    const stop = watchVisibleRefresh(() => void load(), { intervalMs: 15_000 })
    return () => {
      controller.abort()
      refreshRef.current = () => {}
      stop()
    }
  }, [isClient, pages, query])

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
            aria-label="Back to dashboard"
            className={iconButtonClass}
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            <HoverTooltip side="right">Back to dashboard</HoverTooltip>
          </Link>
          <h1
            className={cn(
              "mr-auto min-w-0 truncate text-sm font-semibold",
              collapsed && "hidden max-[767px]:block",
            )}
          >
            Inquiry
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
          {error && isClient ? (
            <DataTableErrorState
              message={error}
              onRetry={refresh}
              className="min-h-0 px-2"
            />
          ) : error ? (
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
              {!rows.length && !browse.length && isClient ? (
                <DataTableEmptyState
                  title={
                    query
                      ? "No matches."
                      : "No services are currently available."
                  }
                  className="min-h-0 px-2"
                />
              ) : (
                !rows.length &&
                !browse.length && (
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
                )
              )}
            </>
          )}
        </div>
      </nav>
      <main
        aria-label="Inquiry"
        className={cn(
          contentClass,
          "flex h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] min-w-0 flex-col overflow-hidden max-[767px]:h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]",
          !selection && "max-[767px]:hidden",
        )}
      >
        {selection ? (
          <InquiryThread
            key={selectionKey}
            selection={selection}
            onChanged={refresh}
          />
        ) : isClient ? (
          <DataTableEmptyState
            title="Select a service"
            headingLevel={2}
            description="Choose a service to ask its team a question."
            className="flex-1"
          />
        ) : (
          <div className="grid flex-1 place-content-center px-6 text-center text-[color:var(--portal-secondary-text,#52627a)]">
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
