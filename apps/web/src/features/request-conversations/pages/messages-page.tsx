"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { readWorkspaceMessageContext } from "../model/workspace-messages"
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  FolderKanban,
  List,
  LoaderCircle,
  MessageSquare,
} from "lucide-react"
import { sileo } from "@/lib/toast"
import {
  contentClass,
  focusRing,
  iconButtonClass,
} from "@/components/layout/styles"
import { PanelIcon } from "@/components/layout/icons"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { cn } from "@/lib/utils"
import {
  listConversations,
  type ConversationList,
  type RequestMessage,
} from "../api/request-conversations-api"
import { Avatar } from "@/components/ui/avatar"
import { conversationRowTones } from "@/components/ui/button-variants"
import {
  ConversationListItem,
  ProjectConversationListItem,
} from "../components/conversation-list-item"
import { useProjectConversations } from "../hooks/use-project-conversations"
import { projectConversationTransport } from "../api/project-conversations-api"
import {
  createInternalConversation,
  listInternalContacts,
  listInternalConversations,
  type InternalConversationList,
} from "../api/internal-conversations-api"
import {
  orderConversations,
  messagePreview,
} from "../model/conversation-groups"
import { matchesConversationSearch } from "../model/conversation-search"
import { ConversationSearch } from "../components/conversation-search"
import { ConversationListSkeleton } from "../components/conversation-list-skeleton"
import { errorMessage } from "@/lib/error-message"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { useWorkspaceModuleId } from "@/features/workspaces/providers/workspace-provider"
import { getWorkspaceModules } from "@/features/dashboard/model/workspace-modules"
import { getMessagesView, messagesViewHref } from "../model/messages-view"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { ModuleTransition } from "@/components/layout/module-transition"
import { canInspectBusinessConversations } from "@/features/auth/model/permissions"
import {
  canUseInquiryChat,
  type InquirySelection,
} from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import { InquiryChatPage } from "@/features/inquiry-conversations/pages/inquiry-chat-page"
import {
  conversationRailClass,
  useConversationRail,
} from "../hooks/use-conversation-rail"

const RequestConversation = dynamic(
  () =>
    import("../components/request-conversation").then(
      (module) => module.RequestConversation,
    ),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading conversation…
      </p>
    ),
  },
)
const InternalConversation = dynamic(
  () =>
    import("../components/internal-conversation").then(
      (module) => module.InternalConversation,
    ),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading conversation…
      </p>
    ),
  },
)

type MessagesPageProps = {
  requestId: string | null
  internalId: string | null
  projectId?: string | null
  view?: "active" | "archived"
  mode: "requests" | "internal"
  serviceOnly?: boolean
  projectOnly?: boolean
  inquirySelection?: InquirySelection | null
}
export function MessagesPage(props: MessagesPageProps) {
  const account = usePortalAccount()
  const moduleId = useWorkspaceModuleId()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const workspace = readWorkspaceMessageContext(
    pathname,
    searchParams,
    account.role,
  )
  if (workspace) {
    return (
      <main
        aria-label="Project messages"
        className="mt-2 flex h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] min-w-0 flex-col overflow-hidden max-[767px]:mt-1.5 max-[767px]:h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]"
      >
        <InternalConversation
          conversationId={workspace.projectId}
          kind="project"
          transport={projectConversationTransport}
          listHref={workspace.workspaceHref}
          backLabel="Back to project"
        />
      </main>
    )
  }
  const inboxView = getMessagesView(account, moduleId, {
    internal: props.mode === "internal" || !!props.internalId,
    project: !!props.projectId || (!!props.projectOnly && !props.requestId),
    service: !!props.requestId || !!props.serviceOnly,
  })
  const mode = inboxView === "internal" ? "internal" : "requests"
  const serviceOnly = inboxView === "service"
  const projectOnly = inboxView === "project"
  if (props.inquirySelection !== undefined && canUseInquiryChat(account)) {
    return (
      <InquiryChatPage key={account.id} selection={props.inquirySelection} />
    )
  }
  return (
    <ConversationInbox
      key={mode === "internal" ? `internal:${props.view}` : mode}
      {...props}
      mode={mode}
      serviceOnly={serviceOnly}
      projectOnly={projectOnly}
    />
  )
}

function ConversationInbox({
  requestId,
  internalId,
  projectId = null,
  view = "active",
  mode,
  serviceOnly = false,
  projectOnly = false,
}: MessagesPageProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const account = usePortalAccount()
  const isClient = account.role === "USER"
  const moduleId = useWorkspaceModuleId()
  const [result, setResult] = useState<ConversationList | null>(null)
  const [internalResult, setInternalResult] =
    useState<InternalConversationList | null>(null)
  const [internalContacts, setInternalContacts] = useState<
    Awaited<ReturnType<typeof listInternalContacts>>
  >([])
  const [error, setError] = useState("")
  const [internalError, setInternalError] = useState("")
  const [search, setSearch] = useState("")
  useEffect(() => {
    if (error && !isClient)
      sileo.error({ title: "Couldn't load conversations", description: error })
  }, [error, isClient])
  useEffect(() => {
    if (internalError)
      sileo.error({
        title: "Couldn't load internal chats",
        description: internalError,
      })
  }, [internalError])
  const [loadingMore, setLoadingMore] = useState(false)
  const [internalLoading, setInternalLoading] = useState(mode === "internal")
  const [internalLoadingMore, setInternalLoadingMore] = useState(false)
  const [creatingInternal, setCreatingInternal] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedView, setLoadedView] = useState(view)
  const loadedPages = useRef(1)
  const loadedInternalPages = useRef(1)
  const listVersion = useRef(0)
  const internalListVersion = useRef(0)
  const listSignal = useRef<AbortSignal | null>(null)
  const [conversationRailCollapsed, setConversationRail] = useConversationRail()
  const canUseInternalChat = !isClient
  const canUseProjectChat =
    !serviceOnly && (isClient || account.role === "STAFF")
  const serviceHref = isClient ? "/messages" : messagesViewHref("service")
  const projectHref = messagesViewHref("project")
  const listHref =
    mode === "internal"
      ? messagesViewHref("internal")
      : projectOnly
        ? projectHref
        : serviceHref
  const visibleListHref =
    view === "archived"
      ? `${listHref}${listHref.includes("?") ? "&" : "?"}view=archived`
      : listHref
  const projectChats = useProjectConversations(
    mode === "requests" && canUseProjectChat,
    view,
  )
  const canCollapseConversations = isClient || account.role === "STAFF"
  const railCollapsed = canCollapseConversations && conversationRailCollapsed

  const updatePreview = useCallback((id: string, message: RequestMessage) => {
    setResult((previous) => {
      const row = previous?.conversations.find((item) => item.id === id)
      if (!previous || !row) return previous
      if (row.lastMessage?.id === message.id)
        return {
          ...previous,
          conversations: previous.conversations.map((item) =>
            item.id === id ? { ...item, lastMessage: message } : item,
          ),
        }
      if (row.lastMessage && message.createdAt < row.lastMessage.createdAt)
        return previous
      return {
        ...previous,
        conversations: orderConversations([
          {
            ...row,
            lastMessage: message,
            updatedAt:
              message.createdAt > row.updatedAt
                ? message.createdAt
                : row.updatedAt,
          },
          ...previous.conversations.filter((item) => item.id !== id),
        ]),
      }
    })
  }, [])

  const updateInternalPreview = useCallback(
    (id: string, message: RequestMessage) => {
      setInternalResult((previous) => {
        if (!previous) return previous
        const row = previous.conversations.find((item) => item.id === id)
        if (!row) return previous
        return {
          ...previous,
          conversations: [...previous.conversations]
            .map((item) =>
              item.id === id
                ? {
                    ...item,
                    updatedAt:
                      message.createdAt > item.updatedAt
                        ? message.createdAt
                        : item.updatedAt,
                    lastMessage: message,
                  }
                : item,
            )
            .sort(
              (left, right) =>
                right.updatedAt.localeCompare(left.updatedAt) ||
                right.id.localeCompare(left.id),
            ),
        }
      })
    },
    [],
  )

  const refreshConversations = useCallback(
    async (signal?: AbortSignal) => {
      const version = ++listVersion.current
      try {
        const value = await listConversations(undefined, signal, view)
        let nextCursor = value.nextCursor
        for (let page = 1; page < loadedPages.current && nextCursor; page++) {
          const next = await listConversations(nextCursor, signal, view)
          value.conversations.push(...next.conversations)
          nextCursor = next.nextCursor
        }
        value.nextCursor = nextCursor
        value.conversations = [
          ...new Map(value.conversations.map((row) => [row.id, row])).values(),
        ]
        if (signal?.aborted || version !== listVersion.current) return
        setResult((previous) => {
          if (!previous) return value
          return {
            ...value,
            conversations: orderConversations([
              ...value.conversations.map((row) => {
                const old = previous.conversations.find(
                  (item) => item.id === row.id,
                )
                return old && old.updatedAt > row.updatedAt
                  ? {
                      ...row,
                      updatedAt: old.updatedAt,
                      lastMessage: old.lastMessage,
                    }
                  : row
              }),
            ]),
            unreadCount:
              value.unreadCount ??
              (value.conversations.length === 0
                ? 0
                : (previous.unreadCount ?? 0)),
          }
        })
        setError("")
      } catch (reason: unknown) {
        if (signal?.aborted || version !== listVersion.current) return
        setError(errorMessage(reason, "Couldn't load conversations."))
      } finally {
        if (!signal?.aborted && version === listVersion.current) {
          setLoadedView(view)
          setLoading(false)
        }
      }
    },
    [view],
  )

  const syncConversationView = useCallback(
    (status: "ACTIVE" | "ARCHIVED") => {
      const archived = status === "ARCHIVED"
      if (archived === (view === "archived")) return
      const query = new URLSearchParams(searchParams)
      if (archived) query.set("view", "archived")
      else query.delete("view")
      router.replace(`${pathname}?${query}${window.location.hash}`, {
        scroll: false,
      })
    },
    [pathname, router, searchParams, view],
  )

  const refreshInternalConversations = useCallback(
    async (signal?: AbortSignal) => {
      if (!canUseInternalChat) return
      const version = ++internalListVersion.current
      const archived = view === "archived"
      try {
        const [next, contacts] = await Promise.all([
          listInternalConversations(undefined, signal, archived),
          archived ? [] : listInternalContacts(signal),
        ])
        for (
          let page = 1;
          page < loadedInternalPages.current && next.nextCursor;
          page++
        ) {
          const more = await listInternalConversations(
            next.nextCursor,
            signal,
            archived,
          )
          next.conversations.push(...more.conversations)
          next.nextCursor = more.nextCursor
        }
        next.conversations = [
          ...new Map(next.conversations.map((row) => [row.id, row])).values(),
        ]
        if (signal?.aborted || version !== internalListVersion.current) return
        setInternalResult(next)
        setInternalContacts(contacts)
        setInternalError("")
      } catch (reason: unknown) {
        if (signal?.aborted || version !== internalListVersion.current) return
        setInternalError(
          errorMessage(reason, "Couldn't load internal conversations."),
        )
      } finally {
        if (!signal?.aborted && version === internalListVersion.current)
          setInternalLoading(false)
      }
    },
    [canUseInternalChat, view],
  )

  useEffect(() => {
    const controller = new AbortController()
    listSignal.current = controller.signal
    loadedPages.current = 1
    const refreshVisible = () => {
      if (document.visibilityState !== "visible" || controller.signal.aborted)
        return
      if (mode === "internal")
        void refreshInternalConversations(controller.signal)
      else if (!projectOnly) void refreshConversations(controller.signal)
    }
    const initialRefresh = window.setTimeout(refreshVisible, 0)
    const stopRefresh = watchVisibleRefresh(refreshVisible, {
      intervalMs: 30_000,
    })
    return () => {
      clearTimeout(initialRefresh)
      controller.abort()
      stopRefresh()
    }
  }, [mode, projectOnly, refreshConversations, refreshInternalConversations])

  const updateUnreadCounts = useCallback(
    (id: string, unreadCount: number, conversationUnreadCount: number) => {
      setResult((previous) =>
        previous
          ? {
              ...previous,
              unreadCount,
              conversations: previous.conversations.map((conversation) =>
                conversation.id === id
                  ? { ...conversation, unreadCount: conversationUnreadCount }
                  : conversation,
              ),
            }
          : previous,
      )
    },
    [],
  )

  const updateInternalUnreadCounts = useCallback(
    (id: string, unreadCount: number, conversationUnreadCount: number) => {
      setInternalResult((previous) =>
        previous
          ? {
              ...previous,
              unreadCount,
              conversations: previous.conversations.map((conversation) =>
                conversation.id === id
                  ? { ...conversation, unreadCount: conversationUnreadCount }
                  : conversation,
              ),
            }
          : previous,
      )
    },
    [],
  )

  async function loadMore() {
    if (!result?.nextCursor || loadingMore || loadedView !== view) return
    const signal = listSignal.current
    if (!signal || signal.aborted) return
    const version = ++listVersion.current
    setLoadingMore(true)
    try {
      const next = await listConversations(result.nextCursor, signal, view)
      if (signal.aborted || version !== listVersion.current) return
      loadedPages.current++
      setResult((previous) =>
        previous
          ? {
              conversations: [
                ...previous.conversations,
                ...next.conversations.filter(
                  (row) =>
                    !previous.conversations.some((old) => old.id === row.id),
                ),
              ],
              nextCursor: next.nextCursor,
              unreadCount: next.unreadCount ?? previous.unreadCount ?? 0,
            }
          : previous,
      )
      setError("")
    } catch (reason) {
      if (!signal.aborted && version === listVersion.current)
        setError(errorMessage(reason, "Couldn't load more conversations."))
    } finally {
      setLoadingMore(false)
    }
  }

  async function loadMoreInternal() {
    if (!internalResult?.nextCursor || internalLoadingMore) return
    const signal = listSignal.current
    if (!signal || signal.aborted) return
    const version = ++internalListVersion.current
    setInternalLoadingMore(true)
    try {
      const next = await listInternalConversations(
        internalResult.nextCursor,
        signal,
        view === "archived",
      )
      if (signal.aborted || version !== internalListVersion.current) return
      loadedInternalPages.current++
      setInternalResult((previous) =>
        previous
          ? {
              conversations: [
                ...previous.conversations,
                ...next.conversations.filter(
                  (row) =>
                    !previous.conversations.some((old) => old.id === row.id),
                ),
              ],
              nextCursor: next.nextCursor,
              unreadCount: next.unreadCount,
            }
          : previous,
      )
      setInternalError("")
    } catch (reason) {
      if (!signal.aborted && version === internalListVersion.current)
        setInternalError(
          errorMessage(reason, "Couldn't load more internal conversations."),
        )
    } finally {
      setInternalLoadingMore(false)
    }
  }

  async function openInternalChat(recipientId: string) {
    if (creatingInternal) return
    setCreatingInternal(recipientId)
    setInternalError("")
    try {
      const conversation = await createInternalConversation(recipientId)
      setInternalResult((previous) => {
        if (
          !previous ||
          previous.conversations.some((row) => row.id === conversation.id)
        )
          return previous
        return {
          ...previous,
          conversations: [
            {
              id: conversation.id,
              updatedAt: new Date().toISOString(),
              participant: conversation.conversation,
              lastMessage: null,
              unreadCount: 0,
            },
            ...previous.conversations,
          ],
        }
      })
      router.push(
        `/messages?mode=internal&internal=${encodeURIComponent(conversation.id)}`,
        { scroll: false },
      )
    } catch (reason) {
      setInternalError(
        errorMessage(reason, "Couldn't open that internal conversation."),
      )
    } finally {
      setCreatingInternal(null)
    }
  }

  const selected = result?.conversations.find(
    (row) =>
      row.id === requestId ||
      row.bookings?.some((booking) => booking.id === requestId),
  )
  const selectedInternal = internalResult?.conversations.find(
    (row) => row.id === internalId,
  )
  const hasSelection =
    mode === "internal" ? Boolean(internalId) : Boolean(requestId || projectId)
  const unreadCount =
    mode === "internal"
      ? (internalResult?.unreadCount ?? 0)
      : (result?.unreadCount ?? 0) + (projectChats.result?.unreadCount ?? 0)
  const sharedConversations = orderConversations([
    ...(projectOnly ? [] : (result?.conversations ?? []))
      .filter(
        (conversation) =>
          (conversation.status === "ARCHIVED") === (view === "archived"),
      )
      .map((conversation) => ({
        kind: "request" as const,
        id: conversation.id,
        updatedAt: conversation.updatedAt,
        conversation,
      })),
    ...(serviceOnly ? [] : (projectChats.result?.conversations ?? [])).map(
      (conversation) => ({
        kind: "project" as const,
        id: conversation.id,
        updatedAt: conversation.updatedAt,
        conversation,
      }),
    ),
  ])
  const conversationsLoading =
    (!projectOnly && (loading || loadedView !== view)) || projectChats.loading
  const visibleConversations = sharedConversations.filter((entry) => {
    const conversation = entry.conversation
    return entry.kind === "request"
      ? matchesConversationSearch(search, [
          entry.conversation.client.fullName,
          entry.conversation.acceptedDepartment?.name,
          entry.conversation.acceptedDepartment?.head?.fullName,
          entry.conversation.title,
          entry.conversation.referenceNumber,
          entry.conversation.service.name,
          ...(entry.conversation.bookings ?? []).flatMap((booking) => [
            booking.title,
            booking.referenceNumber,
            booking.serviceName,
          ]),
          messagePreview(conversation.lastMessage),
        ])
      : matchesConversationSearch(search, [
          entry.conversation.name,
          ...entry.conversation.participants.map((person) => person.fullName),
          messagePreview(conversation.lastMessage),
        ])
  })
  const visibleInternalConversations = (
    internalResult?.conversations ?? []
  ).filter((conversation) =>
    matchesConversationSearch(search, [
      conversation.group?.name,
      conversation.participant?.fullName,
      conversation.participant?.email,
      conversation.participant?.position,
      conversation.participant?.department?.name,
      messagePreview(conversation.lastMessage),
    ]),
  )
  const visibleContacts = internalContacts.filter(
    (contact) =>
      !internalResult?.conversations.some(
        (conversation) => conversation.participant?.id === contact.id,
      ) &&
      matchesConversationSearch(search, [
        contact.fullName,
        contact.email,
        contact.position,
        contact.department?.name,
      ]),
  )
  const searching = !!search.trim()
  const searchEmpty =
    searching &&
    (mode === "internal"
      ? internalResult !== null &&
        !visibleInternalConversations.length &&
        !visibleContacts.length
      : !conversationsLoading &&
        !error &&
        !projectChats.error &&
        !visibleConversations.length)
  const hasMore =
    mode === "internal"
      ? internalResult?.nextCursor
      : (loadedView === view && result?.nextCursor) ||
        projectChats.result?.nextCursor
  const moreConversationsLoading = loadingMore || projectChats.loadingMore
  const nextView = view === "active" ? "archived" : "active"
  const backLabel = "Back to dashboard"
  const backHref = isClient
    ? "/dashboard"
    : (getWorkspaceModules(account).find((module) => module.id === moduleId)
        ?.href ?? "/module")
  return (
    <>
      <nav
        aria-label="Conversations"
        data-conversation-rail={railCollapsed ? "collapsed" : "expanded"}
        className={cn(
          conversationRailClass,
          hasSelection && "max-[767px]:hidden",
        )}
      >
        <header
          className={cn(
            "flex h-[68px] shrink-0 items-center gap-2 px-3",
            railCollapsed &&
              "h-auto flex-col-reverse gap-1 py-2 max-[767px]:h-[68px] max-[767px]:flex-row max-[767px]:gap-2 max-[767px]:py-0",
          )}
        >
          <Link
            href={backHref}
            aria-label={backLabel}
            className={iconButtonClass}
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            <HoverTooltip side="right">{backLabel}</HoverTooltip>
          </Link>
          <h1
            className={cn(
              "mr-auto min-w-0 truncate text-sm font-semibold",
              railCollapsed && "hidden max-[767px]:block",
            )}
          >
            {isClient
              ? "Messages"
              : serviceOnly
                ? "Service Messages"
                : projectOnly
                  ? "Project Messages"
                  : "Messages"}
          </h1>
          {mode === "requests" && Boolean(unreadCount) && (
            <span
              role="status"
              aria-live="polite"
              aria-atomic="true"
              aria-label={`${unreadCount} unread messages`}
              className={cn(
                "grid max-w-10 min-w-5 place-items-center overflow-hidden rounded-full bg-[var(--portal-brand,#294a9b)] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white transition-[max-width,min-width,opacity,transform,padding] duration-[160ms] ease-out motion-reduce:transition-none",
                railCollapsed && "hidden max-[767px]:grid",
              )}
            >
              {unreadCount! > 99 ? "99+" : unreadCount}
            </span>
          )}
          {canCollapseConversations && (
            <button
              type="button"
              aria-label={
                railCollapsed
                  ? "Expand conversations"
                  : "Collapse conversations"
              }
              aria-expanded={!railCollapsed}
              aria-controls="conversation-list"
              className={cn(iconButtonClass, "shrink-0 max-[767px]:hidden")}
              onClick={() => setConversationRail(!conversationRailCollapsed)}
            >
              <PanelIcon />
              {railCollapsed && (
                <HoverTooltip side="right">Expand conversations</HoverTooltip>
              )}
            </button>
          )}
        </header>
        {isClient && (
          <ManagementViewToggle
            ariaLabel="Chat type"
            active={projectOnly ? "project" : "service"}
            views={[
              { value: "service", label: "Service chats", icon: MessageSquare },
              { value: "project", label: "Project chats", icon: FolderKanban },
            ]}
            compact={railCollapsed}
            className={cn(
              "mx-5 mb-3",
              railCollapsed &&
                "mx-2 flex-col max-[767px]:mx-5 max-[767px]:flex-row",
            )}
            onChange={(scope) => {
              const href = scope === "project" ? projectHref : serviceHref
              router.push(
                view === "archived"
                  ? `${href}${href.includes("?") ? "&" : "?"}view=archived`
                  : href,
                { scroll: false },
              )
            }}
          />
        )}
        {canInspectBusinessConversations(account) && (
          <Link
            href="/messages/oversight"
            className={`mx-5 mb-3 rounded-lg border border-[color:var(--portal-border,#e1e4ea)] px-3 py-2 text-xs font-medium text-[color:var(--portal-selected-text,#294a9b)] ${focusRing}`}
          >
            Business conversation oversight
          </Link>
        )}
        <ConversationSearch
          value={search}
          onChange={setSearch}
          collapsed={railCollapsed}
          onExpand={() => setConversationRail(false)}
          trailingAction={
            mode === "internal" || isClient || account.role === "STAFF" ? (
              <Button
                type="button"
                variant="outline"
                aria-label={
                  nextView === "archived"
                    ? "Archived conversations"
                    : "Active conversations"
                }
                onClick={() =>
                  router.push(
                    `${listHref}${listHref.includes("?") ? "&" : "?"}view=${nextView}`,
                    { scroll: false },
                  )
                }
                className={cn(
                  "size-11 shrink-0 cursor-pointer border-transparent p-0",
                  railCollapsed && "self-center",
                )}
              >
                {nextView === "archived" ? (
                  <Archive size={16} aria-hidden="true" />
                ) : (
                  <List size={16} aria-hidden="true" />
                )}
                {railCollapsed && (
                  <HoverTooltip side="right">
                    {nextView === "archived"
                      ? "Archived conversations"
                      : "Active conversations"}
                  </HoverTooltip>
                )}
              </Button>
            ) : undefined
          }
        />
        <div
          id="conversation-list"
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pb-3",
            railCollapsed && "px-2 max-[767px]:px-5",
          )}
        >
          {searchEmpty && isClient ? (
            <DataTableEmptyState
              title="No conversations found."
              className={cn(
                "min-h-0",
                railCollapsed && "hidden max-[767px]:grid",
              )}
            />
          ) : (
            searchEmpty && (
              <p
                role="status"
                className={cn(
                  "px-3 py-6 text-center text-xs text-muted-foreground",
                  railCollapsed && "hidden max-[767px]:block",
                )}
              >
                No conversations found.
              </p>
            )
          )}
          {searching && hasMore && (
            <p
              className={cn(
                "px-3 pb-3 text-xs leading-5 text-muted-foreground",
                railCollapsed && "hidden max-[767px]:block",
              )}
            >
              Search covers loaded conversations. Load more to search older
              conversations.
            </p>
          )}
          {mode === "requests" && conversationsLoading && (
            <ConversationListSkeleton railCollapsed={railCollapsed} />
          )}
          {mode === "internal" && internalLoading && !internalResult && (
            <ConversationListSkeleton internal railCollapsed={railCollapsed} />
          )}
          {mode === "requests" &&
            !conversationsLoading &&
            !error &&
            !projectChats.error &&
            !searching &&
            !sharedConversations.length &&
            (isClient ? (
              <DataTableEmptyState
                headingLevel={2}
                title={
                  view === "archived"
                    ? "No archived conversations"
                    : "No conversations yet"
                }
                description={
                  view === "archived"
                    ? projectOnly
                      ? "Completed project chats will appear here."
                      : "Archived service chats will appear here."
                    : projectOnly
                      ? "Your project chats will appear here when your projects start."
                      : "Your service chats will appear here when your bookings are accepted."
                }
                className={cn(railCollapsed && "hidden max-[767px]:grid")}
              />
            ) : (
              <div
                className={cn(
                  "py-10 text-center text-[color:var(--portal-secondary-text,#52627a)]",
                  railCollapsed ? "px-1" : "px-5",
                  "max-[767px]:px-5",
                )}
              >
                <MessageSquare
                  size={railCollapsed ? 22 : 28}
                  aria-hidden="true"
                  className="mx-auto mb-3"
                />
                <h2
                  className={cn(
                    "text-sm font-semibold text-foreground",
                    railCollapsed && "hidden max-[767px]:block",
                  )}
                >
                  {view === "archived"
                    ? "No archived conversations"
                    : "No conversations yet"}
                </h2>
                <p
                  className={cn(
                    "text-xs leading-6",
                    railCollapsed && "hidden max-[767px]:block",
                  )}
                >
                  {view === "archived"
                    ? projectOnly
                      ? "Completed project chats will appear here."
                      : "Archived service chats will appear here."
                    : isClient
                      ? projectOnly
                        ? "Your project chats will appear here when your projects start."
                        : "Your service chats will appear here when your bookings are accepted."
                      : serviceOnly
                        ? "Client conversations appear here when a service request is accepted by your department. Bookings with the same client share one conversation."
                        : projectOnly
                          ? "Conversations appear here when your assigned projects start."
                          : "Conversations appear here when a service request is accepted or an assigned project starts."}
                </p>
              </div>
            ))}
          {mode === "requests" &&
            visibleConversations.map((entry) =>
              entry.kind === "request" ? (
                <ConversationListItem
                  key={`request:${entry.id}`}
                  conversation={entry.conversation}
                  isClient={isClient}
                  requestId={projectId ? null : requestId}
                  railCollapsed={railCollapsed}
                  listHref={listHref}
                  view={view}
                />
              ) : (
                <ProjectConversationListItem
                  key={`project:${entry.id}`}
                  conversation={entry.conversation}
                  accountId={account.id}
                  isClient={isClient}
                  projectId={projectId}
                  view={view}
                  railCollapsed={railCollapsed}
                  listHref={listHref}
                />
              ),
            )}
          {mode === "requests" && isClient && error && !projectOnly && (
            <DataTableErrorState
              message={error}
              onRetry={() =>
                void refreshConversations(listSignal.current ?? undefined)
              }
              className={cn(
                "min-h-0 px-2 [overflow-wrap:anywhere]",
                railCollapsed && "px-0",
              )}
            />
          )}
          {mode === "requests" &&
            projectChats.error &&
            (isClient ? (
              <DataTableErrorState
                message={projectChats.error}
                onRetry={projectChats.retry}
                className={cn(
                  "min-h-0 px-2 [overflow-wrap:anywhere]",
                  railCollapsed && "px-0",
                )}
              />
            ) : (
              <Alert variant="text" className="p-3">
                {projectChats.error}
              </Alert>
            ))}
          {mode === "requests" &&
            !conversationsLoading &&
            (result?.nextCursor || projectChats.result?.nextCursor) && (
              <Button
                variant="outline"
                aria-label={
                  railCollapsed
                    ? moreConversationsLoading
                      ? "Loading more conversations"
                      : "Load more conversations"
                    : undefined
                }
                className={cn(
                  "m-4 text-xs",
                  railCollapsed && "mx-auto flex size-11 items-center p-0",
                )}
                disabled={moreConversationsLoading}
                onClick={() => {
                  if (!projectOnly) void loadMore()
                  void projectChats.loadMore()
                }}
              >
                {railCollapsed ? (
                  moreConversationsLoading ? (
                    <LoaderCircle
                      size={16}
                      aria-hidden="true"
                      className="animate-spin motion-reduce:animate-none"
                    />
                  ) : (
                    <>
                      <ChevronDown size={16} aria-hidden="true" />
                      <span className="sr-only">Load more conversations</span>
                    </>
                  )
                ) : moreConversationsLoading ? (
                  "Loading…"
                ) : (
                  "Load more conversations"
                )}
              </Button>
            )}
          {mode === "internal" && internalResult && (
            <>
              <div
                className={cn(
                  "px-2 pb-2",
                  railCollapsed && "px-0 max-[767px]:px-2",
                )}
              >
                <p
                  className={cn(
                    "px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-[color:var(--portal-muted-foreground,#8791a2)] uppercase",
                    railCollapsed && "hidden max-[767px]:block",
                  )}
                >
                  {view === "archived"
                    ? "Archived internal chats"
                    : "Internal chats"}
                </p>
                {view === "archived" &&
                  !searching &&
                  !visibleInternalConversations.length && (
                    <p className="px-3 py-4 text-xs text-muted-foreground">
                      No archived internal chats.
                    </p>
                  )}
                {visibleInternalConversations.map((conversation) => {
                  const selected = internalId === conversation.id
                  const { participant, group } = conversation
                  const name =
                    group?.name ||
                    participant?.fullName?.trim() ||
                    participant?.email ||
                    "Internal conversation"
                  const description = group
                    ? [
                        group.kind === "DEPARTMENT_TEAM"
                          ? "Department team"
                          : "Project staff",
                        group.archived ? "Archived" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : participant?.position ||
                      participant?.department?.name ||
                      "Staff and admin chat"
                  return (
                    <Link
                      key={conversation.id}
                      href={`${visibleListHref}&internal=${encodeURIComponent(conversation.id)}`}
                      scroll={false}
                      aria-current={selected ? "page" : undefined}
                      aria-label={`${name}${conversation.unreadCount ? `, ${conversation.unreadCount} unread messages` : ""}`}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-3 no-underline transition-colors",
                        focusRing,
                        selected
                          ? conversationRowTones.selected
                          : conversationRowTones.idle,
                        railCollapsed &&
                          "relative mx-auto h-14 w-full max-w-14 justify-center gap-0 px-0 max-[767px]:h-auto max-[767px]:w-full max-[767px]:justify-start max-[767px]:gap-3 max-[767px]:px-3",
                      )}
                    >
                      <Avatar
                        name={name}
                        imageUrl={participant?.imageUrl}
                        className="size-9 shrink-0"
                      />
                      {railCollapsed && (
                        <HoverTooltip side="right">{name}</HoverTooltip>
                      )}
                      {railCollapsed && Boolean(conversation.unreadCount) && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-[var(--portal-brand,#203f8c)] text-[10px] leading-none text-white max-[767px]:hidden"
                        >
                          {conversation.unreadCount > 99
                            ? "99+"
                            : conversation.unreadCount}
                        </span>
                      )}
                      <span
                        className={cn(
                          "min-w-0 flex-1",
                          railCollapsed && "hidden max-[767px]:block",
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                            {name}
                          </span>
                          {Boolean(conversation.unreadCount) && (
                            <span
                              className={cn(
                                "grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-[10px] leading-none",
                                selected
                                  ? "bg-[var(--portal-elevated,white)] text-[color:var(--portal-selected-text,#203f8c)]"
                                  : "bg-[var(--portal-brand,#203f8c)] text-white",
                              )}
                            >
                              {conversation.unreadCount > 99
                                ? "99+"
                                : conversation.unreadCount}
                            </span>
                          )}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[11px]",
                            selected
                              ? "text-white/70"
                              : "text-[color:var(--portal-muted-foreground,#8791a2)]",
                          )}
                        >
                          {description}
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
              {view === "active" && (
                <div
                  className={cn(
                    "border-t border-[color:var(--portal-border,#efefee)] px-2 pt-2",
                    railCollapsed && "px-0 max-[767px]:px-2",
                  )}
                >
                  <p
                    className={cn(
                      "px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-[color:var(--portal-muted-foreground,#8791a2)] uppercase",
                      railCollapsed && "hidden max-[767px]:block",
                    )}
                  >
                    Start a chat
                  </p>
                  {visibleContacts.map((contact) => {
                    const name = contact.fullName?.trim() || contact.email
                    const description =
                      creatingInternal === contact.id
                        ? "Opening chat…"
                        : contact.position ||
                          contact.department?.name ||
                          "Staff and admin"
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        aria-label={`${name} ${description}`}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-[var(--portal-hover,#e9eef5)]",
                          focusRing,
                          railCollapsed &&
                            "mx-auto h-14 w-full max-w-14 justify-center gap-0 px-0 max-[767px]:h-auto max-[767px]:w-full max-[767px]:justify-start max-[767px]:gap-3 max-[767px]:px-3",
                        )}
                        disabled={creatingInternal === contact.id}
                        onClick={() => void openInternalChat(contact.id)}
                      >
                        <Avatar
                          name={name}
                          imageUrl={contact.imageUrl}
                          className="size-9 shrink-0"
                        />
                        {railCollapsed && (
                          <HoverTooltip side="right">{name}</HoverTooltip>
                        )}
                        <span
                          className={cn(
                            "min-w-0 flex-1",
                            railCollapsed && "hidden max-[767px]:block",
                          )}
                        >
                          <span className="block truncate text-xs font-semibold text-[color:var(--portal-foreground,#182235)]">
                            {name}
                          </span>
                          <span className="block truncate text-[11px] text-[color:var(--portal-muted-foreground,#8791a2)]">
                            {description}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
              {internalResult?.nextCursor && (
                <Button
                  variant="outline"
                  aria-label={
                    internalLoadingMore
                      ? "Loading more chats"
                      : "Load more chats"
                  }
                  className={cn(
                    "m-4 text-xs",
                    railCollapsed &&
                      "mx-auto flex size-11 items-center p-0 max-[767px]:m-4 max-[767px]:h-9 max-[767px]:w-auto max-[767px]:px-4",
                  )}
                  disabled={internalLoadingMore}
                  onClick={() => void loadMoreInternal()}
                >
                  {railCollapsed && (
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="max-[767px]:hidden"
                    />
                  )}
                  <span
                    className={cn(
                      railCollapsed && "sr-only max-[767px]:not-sr-only",
                    )}
                  >
                    {internalLoadingMore ? "Loading…" : "Load more chats"}
                  </span>
                </Button>
              )}
            </>
          )}
        </div>
      </nav>
      <main
        aria-label="Messages"
        className={cn(
          (mode === "requests" && (projectId || requestId)) ||
            (mode === "internal" && internalId)
            ? "mt-2 max-[767px]:mt-1.5"
            : contentClass,
          "flex h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] min-w-0 flex-col overflow-hidden max-[767px]:h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]",
          !hasSelection && "max-[767px]:hidden",
        )}
      >
        <ModuleTransition
          key={`${mode}:${projectId ?? requestId ?? internalId ?? "empty"}`}
        >
          {mode === "requests" && projectId ? (
            <InternalConversation
              conversationId={projectId}
              kind="project"
              transport={projectConversationTransport}
              onLatestMessage={projectChats.onMessage}
              onConversationRead={projectChats.onRead}
              listHref={visibleListHref}
            />
          ) : mode === "requests" && requestId ? (
            <RequestConversation
              requestId={requestId}
              clientName={selected?.client.fullName || undefined}
              requestTitle={selected?.title}
              onConversationStatus={syncConversationView}
              onLatestMessage={updatePreview}
              onConversationRead={updateUnreadCounts}
              listHref={visibleListHref}
            />
          ) : mode === "internal" && internalId ? (
            <InternalConversation
              conversationId={internalId}
              participantName={
                selectedInternal?.group?.name ||
                selectedInternal?.participant?.fullName ||
                undefined
              }
              onLatestMessage={updateInternalPreview}
              onConversationRead={updateInternalUnreadCounts}
              listHref={visibleListHref}
            />
          ) : isClient ? (
            <DataTableEmptyState
              headingLevel={2}
              title="Select a conversation"
              description="Choose a conversation to discuss your bookings or projects."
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
                Select a conversation
              </h2>
              <p className="text-xs leading-6">
                {mode === "internal"
                  ? "Choose a staff member or administrator to start a private chat."
                  : isClient
                    ? "Choose a conversation to discuss your bookings or projects."
                    : serviceOnly
                      ? "Choose a client conversation to discuss their service bookings."
                      : projectOnly
                        ? "Choose an assigned project to message its client and project participants."
                        : "Choose a client or project team conversation."}
              </p>
            </div>
          )}
        </ModuleTransition>
      </main>
    </>
  )
}
