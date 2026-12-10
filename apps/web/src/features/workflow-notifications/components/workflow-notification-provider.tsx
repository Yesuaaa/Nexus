"use client"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { usePreferences } from "@/features/settings/providers/preferences-provider"
import { apiRequest } from "@/features/auth/api/auth-api"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
export type WorkflowNotification = {
  id: string
  requestId: string | null
  summary: string
  type: string
  entityId: string | null
  source?: string
  senderName?: string | null
  senderImageUrl?: string | null
  senderIsPerson?: boolean
  subject?: string | null
  createdAt: string
  readAt: string | null
}
type Notifications = {
  notifications: WorkflowNotification[]
  unreadCount: number
  nextCursor: string | null
}
type NotificationFilter = "all" | "unread"

async function fetchNotificationPage(
  filter: NotificationFilter,
  cursor?: string,
  signal?: AbortSignal,
): Promise<Notifications> {
  const params = new URLSearchParams()
  if (filter === "unread") params.set("unread", "true")
  if (cursor) params.set("cursor", cursor)
  const query = params.toString()
  const value = await apiRequest<Notifications>(
    `/api/request-workflows/notifications${query ? `?${query}` : ""}`,
    { signal },
  )
  if (
    !Array.isArray(value?.notifications) ||
    !Number.isSafeInteger(value.unreadCount) ||
    value.unreadCount < 0
  )
    throw new Error("Unexpected notification data")

  const ids = new Set<string>()
  const notifications = value.notifications.filter((item) => {
    if (
      !item ||
      typeof item.id !== "string" ||
      typeof item.type !== "string" ||
      typeof item.summary !== "string" ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt)) ||
      ids.has(item.id)
    )
      return false
    ids.add(item.id)
    return true
  })
  return {
    notifications,
    unreadCount: value.unreadCount,
    nextCursor:
      typeof value.nextCursor === "string" && value.nextCursor !== cursor
        ? value.nextCursor || null
        : null,
  }
}

function appendNotificationPage(current: Notifications, page: Notifications) {
  const ids = new Set(current.notifications.map(({ id }) => id))
  return {
    ...page,
    notifications: [
      ...current.notifications,
      ...page.notifications.filter(({ id }) => !ids.has(id)),
    ],
  }
}

const Inbox = createContext<{
  result: Notifications | null
  unreadCount: number
  filter: NotificationFilter
  setFilter: (filter: NotificationFilter) => void
  error: boolean
  load: () => Promise<void>
  loadPrevious: () => Promise<boolean>
  loadingPrevious: boolean
  resetHistory: () => void
} | null>(null)
export function useWorkflowInbox() {
  const inbox = useContext(Inbox)
  if (!inbox) throw new Error("Workflow notification provider is required")
  return inbox
}
export function WorkflowNotificationProvider({
  children,
}: {
  children: ReactNode
}) {
  const { preferences } = usePreferences()
  const [filter, updateFilter] = useState<NotificationFilter>("all")
  const [snapshot, setSnapshot] = useState<{
    filter: NotificationFilter
    result: Notifications | null
    firstPage?: Notifications
  } | null>(null)
  const [loadingPrevious, setLoadingPrevious] = useState(false)
  const activeFilter = useRef<NotificationFilter>("all")
  const pageCount = useRef(1)
  const previousRequest = useRef<AbortController | null>(null)
  const revision = useRef(0)

  const resetHistory = useCallback(() => {
    if (pageCount.current === 1 && !previousRequest.current) return
    pageCount.current = 1
    previousRequest.current?.abort()
    revision.current++
    setSnapshot((current) =>
      current?.firstPage
        ? {
            ...current,
            result: {
              ...current.firstPage,
              unreadCount:
                current.result?.unreadCount ?? current.firstPage.unreadCount,
            },
          }
        : current,
    )
  }, [])
  const setFilter = useCallback(
    (next: NotificationFilter) => {
      if (activeFilter.current === next) return
      resetHistory()
      activeFilter.current = next
      revision.current++
      updateFilter(next)
    },
    [resetHistory],
  )
  const load = useCallback(async (signal?: AbortSignal) => {
    previousRequest.current?.abort()
    const filter = activeFilter.current
    const request = ++revision.current
    const targetPages = pageCount.current
    try {
      const firstPage = await fetchNotificationPage(filter, undefined, signal)
      let result = firstPage
      let pages = 1
      // Refresh the whole visible window so older notices follow current access and read state.
      while (pages < targetPages && result.nextCursor) {
        if (signal?.aborted || request !== revision.current) return
        const page = await fetchNotificationPage(
          filter,
          result.nextCursor,
          signal,
        )
        result = appendNotificationPage(result, page)
        pages++
      }
      if (!signal?.aborted && request === revision.current) {
        pageCount.current = pages
        setSnapshot({ filter, result, firstPage })
      }
    } catch {
      if (!signal?.aborted && request === revision.current) {
        // A failed background refresh keeps the list and badge already shown.
        setSnapshot((current) =>
          current?.filter === filter && current.result
            ? current
            : { filter, result: null },
        )
      }
    }
  }, [])

  const loadPrevious = useCallback(async () => {
    const filter = activeFilter.current
    const current = snapshot?.filter === filter ? snapshot.result : null
    if (!current?.nextCursor || previousRequest.current) return true

    const controller = new AbortController()
    previousRequest.current = controller
    const request = ++revision.current
    setLoadingPrevious(true)
    try {
      const page = await fetchNotificationPage(
        filter,
        current.nextCursor,
        controller.signal,
      )
      if (!controller.signal.aborted && request === revision.current) {
        pageCount.current++
        setSnapshot({
          filter,
          result: appendNotificationPage(current, page),
          firstPage: snapshot?.firstPage ?? current,
        })
      }
      return true
    } catch {
      return controller.signal.aborted || request !== revision.current
    } finally {
      previousRequest.current = null
      setLoadingPrevious(false)
    }
  }, [snapshot])

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    const refresh = () => {
      if (loading || previousRequest.current) return
      loading = true
      void load(controller.signal).finally(() => {
        loading = false
      })
    }
    void Promise.resolve().then(refresh)
    const stopRefresh = watchVisibleRefresh(refresh, { intervalMs: 30_000 })
    return () => {
      controller.abort()
      previousRequest.current?.abort()
      stopRefresh()
    }
  }, [filter, load, preferences.workflowNotifications])
  const current = snapshot?.filter === filter ? snapshot : null
  return (
    <Inbox.Provider
      value={{
        result: current?.result ?? null,
        unreadCount: snapshot?.result?.unreadCount ?? 0,
        filter,
        setFilter,
        error: current?.result === null,
        load,
        loadPrevious,
        loadingPrevious,
        resetHistory,
      }}
    >
      {children}
    </Inbox.Provider>
  )
}
