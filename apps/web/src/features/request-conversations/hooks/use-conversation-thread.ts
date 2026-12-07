"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type UIEvent,
} from "react"
import { sileo } from "@/lib/toast"
import { ApiError } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import type { RequestMessage } from "../api/request-conversations-api"
import { mergeMessages } from "../model/conversation-events"

/** The fields every conversation history response shares. */
export type ConversationThreadHistory = {
  canSend: boolean
  messages: RequestMessage[]
  nextCursor: string | null
}

type ReadResult = { unreadCount: number; conversationUnreadCount: number }

/** 401/403/404: the account can no longer see this conversation. */
export function isLostConversationAccess(reason: unknown): reason is ApiError {
  return reason instanceof ApiError && [401, 403, 404].includes(reason.status)
}

/**
 * Message thread state shared by request, internal and project chats:
 * history, the composer draft, "load earlier messages" (cursor pagination),
 * sending with a retry-safe idempotency key, and marking the latest message
 * read. The caller owns loading/refreshing the latest page (polling or live
 * events) through `setHistory`, `setError` and `revision`.
 */
export function useConversationThread<H extends ConversationThreadHistory>({
  loadOlderPage,
  send,
  replyToId,
  readConversationId,
  markRead,
  onConversationRead,
  onSent,
  onAccessLost,
  pendingStorageKey,
  restoreReply,
}: {
  /** Loads the page of messages before `cursor`. */
  loadOlderPage: (cursor: string, signal?: AbortSignal) => Promise<H>
  /** Sends a message; `idempotencyKey` stays the same while retrying a draft. */
  send: (
    body: string,
    idempotencyKey: string,
    history: H,
    replyToId?: string,
  ) => Promise<RequestMessage>
  replyToId?: string
  /**
   * Conversation to mark read when a new latest message arrives, or null to
   * skip (e.g. the viewer isn't a participant). Must be pure.
   */
  readConversationId: (history: H) => string | null
  markRead: (conversationId: string, messageId: string) => Promise<ReadResult>
  onConversationRead?: (
    conversationId: string,
    unreadCount: number,
    conversationUnreadCount: number,
  ) => void
  /** Runs after a message is sent and added to the thread. */
  onSent?: (message: RequestMessage, history: H) => void
  /** Runs after a send or older-page request shows access was lost. */
  onAccessLost?: (message: string) => void
  pendingStorageKey?: string
  restoreReply?: (id: string | undefined) => void
}) {
  const [history, setHistory] = useState<H | null>(null)
  const historyRef = useRef(history)
  useLayoutEffect(() => {
    historyRef.current = history
  }, [history])
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")
  const [failedMessage, setFailedMessage] = useState<{
    body: string
    replyToId?: string
  } | null>(null)
  const [olderLoading, setOlderLoading] = useState(false)
  const pending = useRef<{
    body: string
    id: string
    replyToId?: string
  } | null>(null)
  const olderRequest = useRef<AbortController | null>(null)
  const sendingRef = useRef(false)
  const logRef = useRef<HTMLDivElement>(null)
  const followLatestRef = useRef(true)
  const lastMarkedReadMessage = useRef<string | null>(null)
  const markingRead = useRef(false)

  useEffect(() => {
    if (!pendingStorageKey) return
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(pendingStorageKey)
        if (!raw) return
        const saved: unknown = JSON.parse(raw)
        if (
          saved &&
          typeof saved === "object" &&
          "body" in saved &&
          typeof saved.body === "string" &&
          "id" in saved &&
          typeof saved.id === "string" &&
          (!("replyToId" in saved) || typeof saved.replyToId === "string")
        ) {
          const reply =
            "replyToId" in saved ? (saved.replyToId as string) : undefined
          pending.current = { body: saved.body, id: saved.id, replyToId: reply }
          setDraft(saved.body)
          restoreReply?.(reply)
        }
      } catch {
        // Storage can be unavailable in private browsing.
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [pendingStorageKey, restoreReply])

  const savePending = useCallback(() => {
    if (!pendingStorageKey) return
    try {
      if (pending.current)
        sessionStorage.setItem(
          pendingStorageKey,
          JSON.stringify(pending.current),
        )
      else sessionStorage.removeItem(pendingStorageKey)
    } catch {
      // The in-memory retry still works if storage is unavailable.
    }
  }, [pendingStorageKey])

  useEffect(() => () => olderRequest.current?.abort(), [])

  useEffect(() => {
    if (error)
      sileo.error({ title: "Couldn't load messages", description: error })
  }, [error])

  const latestMessageId = history?.messages.at(-1)?.id
  const readId = history ? readConversationId(history) : null
  const requestMarkRead = useEffectEvent(
    (conversationId: string, messageId: string) =>
      markRead(conversationId, messageId),
  )
  const reportRead = useEffectEvent(
    (conversationId: string, result: ReadResult) =>
      onConversationRead?.(
        conversationId,
        result.unreadCount,
        result.conversationUnreadCount,
      ),
  )
  useEffect(() => {
    if (!readId || !latestMessageId) return
    const conversationId = readId
    const messageId = latestMessageId
    if (lastMarkedReadMessage.current === messageId) return
    const log = logRef.current
    const message = log?.querySelector(
      `[data-conversation-message-id="${CSS.escape(messageId)}"]`,
    )
    if (!log || !message) return
    const readLog = log
    const readMessage = message

    let active = true
    let inView = false
    function stop() {
      observer.disconnect()
      stopRefresh()
    }
    async function markLatestRead() {
      if (!active) return
      if (lastMarkedReadMessage.current === messageId) {
        stop()
        return
      }
      if (
        !inView ||
        document.visibilityState !== "visible" ||
        markingRead.current
      )
        return
      const bounds = readLog.getBoundingClientRect()
      const messageBounds = readMessage.getBoundingClientRect()
      if (
        !readMessage.isConnected ||
        messageBounds.height === 0 ||
        messageBounds.top >= bounds.bottom ||
        messageBounds.bottom <= bounds.top
      )
        return

      markingRead.current = true
      try {
        const result = await requestMarkRead(conversationId, messageId)
        lastMarkedReadMessage.current = messageId
        stop()
        if (active) reportRead(conversationId, result)
      } catch (reason) {
        if (
          isLostConversationAccess(reason) ||
          (reason instanceof ApiError && reason.status === 400)
        )
          stop()
      } finally {
        markingRead.current = false
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting && entry.intersectionRatio > 0)
        if (inView) void markLatestRead()
      },
      { root: log },
    )
    const stopRefresh = watchVisibleRefresh(() => void markLatestRead())
    observer.observe(message)
    return () => {
      active = false
      stop()
    }
  }, [readId, latestMessageId])

  const reload = useCallback(() => setRevision((value) => value + 1), [])

  useEffect(() => {
    const attempted = pending.current
    if (!attempted || sending) return
    const delivered = history?.messages.find(
      (message) => message.clientMessageId === attempted.id,
    )
    if (!delivered) return
    pending.current = null
    savePending()
    setSendError("")
    setFailedMessage(null)
    if (draft.trim() === attempted.body && replyToId === attempted.replyToId) {
      setDraft("")
      if (history) onSent?.(delivered, history)
    }
  }, [history, sending, draft, replyToId, onSent, savePending])

  const refreshLoadedHistory = useCallback(
    async (
      result: H,
      signal: AbortSignal,
      refreshMessages: (
        ids: string[],
        signal: AbortSignal,
      ) => Promise<RequestMessage[]>,
    ) => {
      const cached = historyRef.current
      const incoming = result.messages
      const ids = new Set(incoming.map((message) => message.id))
      const cachedIds = new Set(cached?.messages.map((message) => message.id))
      const oldestIncoming = incoming[0]
      const olderIds =
        oldestIncoming && cachedIds.has(oldestIncoming.id)
          ? (cached?.messages ?? [])
              .filter((message) => !ids.has(message.id))
              .map((message) => message.id)
          : []
      const refreshed = [...incoming]
      for (let start = 0; start < olderIds.length; start += 50) {
        refreshed.push(
          ...(await refreshMessages(olderIds.slice(start, start + 50), signal)),
        )
      }
      if (signal.aborted) return
      const byId = new Map(refreshed.map((message) => [message.id, message]))
      const version = (message: RequestMessage) =>
        message.deletedAt ?? message.editedAt ?? message.createdAt
      setHistory((previous) => {
        if (!previous && cached) return null
        const retained =
          previous?.messages.filter((message) => {
            const current = byId.get(message.id)
            return current
              ? version(message) > version(current)
              : !cachedIds.has(message.id)
          }) ?? []
        const messages = mergeMessages(refreshed, retained)
        const hasOlder = olderIds.length
          ? Boolean(cached?.nextCursor)
          : Boolean(result.nextCursor)
        return {
          ...result,
          messages,
          nextCursor: hasOlder ? (messages[0]?.id ?? null) : null,
        }
      })
    },
    [],
  )

  function updateMessage(message: RequestMessage) {
    setHistory((previous) =>
      previous
        ? {
            ...previous,
            messages: previous.messages.map((row) =>
              row.id === message.id ? message : row,
            ),
          }
        : previous,
    )
  }

  function closeThread(reason: ApiError) {
    setHistory(null)
    onAccessLost?.(reason.message)
  }

  async function loadOlder(untilMessageId?: string) {
    if (!history?.nextCursor || olderRequest.current) return false
    const controller = new AbortController()
    olderRequest.current = controller
    setOlderLoading(true)
    try {
      let cursor: string | null = history.nextCursor
      const messages: RequestMessage[] = []
      let found = false
      do {
        const result = await loadOlderPage(cursor, controller.signal)
        if (controller.signal.aborted) return false
        messages.push(...result.messages)
        found = result.messages.some((message) => message.id === untilMessageId)
        cursor = result.nextCursor
      } while (untilMessageId && !found && cursor)
      followLatestRef.current = false
      setHistory((previous) =>
        previous
          ? {
              ...previous,
              nextCursor: cursor,
              messages: mergeMessages(messages, previous.messages),
            }
          : previous,
      )
      setError("")
      return found
    } catch (reason) {
      if (controller.signal.aborted) return false
      if (untilMessageId && !isLostConversationAccess(reason)) {
        sileo.error({
          title: "Couldn't load the original message",
          description: errorMessage(reason, "Try opening the reply again."),
        })
        return false
      }
      setError(errorMessage(reason, "Couldn't load earlier messages."))
      if (isLostConversationAccess(reason)) closeThread(reason)
      return false
    } finally {
      olderRequest.current = null
      if (!controller.signal.aborted) setOlderLoading(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !history?.canSend || sendingRef.current) return
    const thread = history
    sendingRef.current = true
    setSending(true)
    setSendError("")
    try {
      if (
        pending.current &&
        (pending.current.body !== body ||
          pending.current.replyToId !== replyToId)
      )
        pending.current = null
      pending.current ??= { body, id: crypto.randomUUID(), replyToId }
      savePending()
      const message = await send(body, pending.current.id, thread, replyToId)
      followLatestRef.current = true
      setHistory((previous) =>
        previous
          ? {
              ...previous,
              messages: mergeMessages([message], previous.messages),
            }
          : previous,
      )
      setDraft("")
      onSent?.(message, thread)
      pending.current = null
      savePending()
      setFailedMessage(null)
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        reason.status >= 400 &&
        reason.status < 500
      )
        pending.current = null
      savePending()
      setFailedMessage({ body, replyToId })
      const message = errorMessage(
        reason,
        "Couldn't send your message. Try again.",
      )
      setSendError(message)
      sileo.error({ title: "Message not sent", description: message })
      if (isLostConversationAccess(reason)) closeThread(reason)
      if (reason instanceof ApiError && reason.status === 409) reload()
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  /** Keep following new messages only while the log is scrolled to the end. */
  function onLogScroll(event: UIEvent<HTMLDivElement>) {
    const node = event.currentTarget
    followLatestRef.current =
      node.scrollHeight - node.scrollTop - node.clientHeight < 70
  }

  return {
    history,
    setHistory,
    error,
    setError,
    /** Increments on `reload`; include it in the history-loading effect. */
    revision,
    reload,
    draft,
    setDraft,
    sending,
    sendError,
    canRetryPending: Boolean(
      sendError &&
      failedMessage &&
      failedMessage.body === draft.trim() &&
      failedMessage.replyToId === replyToId,
    ),
    olderLoading,
    loadOlder,
    submit,
    logRef,
    followLatestRef,
    onLogScroll,
    refreshLoadedHistory,
    updateMessage,
  }
}
