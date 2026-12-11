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
import { serverNow } from "@/lib/server-clock"
import { mergeMessages } from "../model/conversation-events"
import { mayHaveChanged } from "../model/message-window"
import {
  discardConversationDraft,
  readConversationDraft,
  readReloadPending,
  saveReloadPending,
  settleConversationDraft,
  updateConversationDraft,
} from "../model/conversation-drafts"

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

function topWithin(log: Element, message: Element) {
  return message.getBoundingClientRect().top - log.getBoundingClientRect().top
}

/**
 * Message thread state shared by request, internal and project chats:
 * history, the composer draft and reply target, "load earlier messages"
 * (cursor pagination), sending with a retry-safe idempotency key, and marking
 * the latest message read. The caller owns loading/refreshing the latest page
 * (polling or live events) through `setHistory`, `setError` and `revision`.
 */
export function useConversationThread<H extends ConversationThreadHistory>({
  loadOlderPage,
  send,
  draftKey,
  keepPendingOnReload = false,
  readConversationId,
  markRead,
  onConversationRead,
  onSent,
  onAccessLost,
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
  /**
   * Keeps unsent text while other chats are open. Starts with the account ID
   * and stays the same for as long as the thread is mounted.
   */
  draftKey: string
  /** Also keeps a send with an unknown outcome through a page reload. */
  keepPendingOnReload?: boolean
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
}) {
  const [history, setHistory] = useState<H | null>(null)
  const historyRef = useRef(history)
  useLayoutEffect(() => {
    historyRef.current = history
  }, [history])
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const [saved] = useState(() => {
    if (keepPendingOnReload && !readConversationDraft(draftKey)) {
      const pending = readReloadPending(draftKey)
      if (pending)
        updateConversationDraft(draftKey, {
          body: pending.body,
          replyToId: pending.replyToId,
          pending,
        })
    }
    return readConversationDraft(draftKey)
  })
  const [draft, setDraftText] = useState(saved?.body ?? "")
  const [replyTargetId, setReplyTarget] = useState(saved?.replyToId)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")
  const [failedMessage, setFailedMessage] = useState<{
    body: string
    replyToId?: string
  } | null>(null)
  const [olderLoading, setOlderLoading] = useState(false)
  const olderRequest = useRef<AbortController | null>(null)
  // Server time of the last refresh that covered the earlier messages.
  const olderCheckedAt = useRef(0)
  const olderAnchor = useRef<{ message: Element; top: number } | null>(null)
  const sendingRef = useRef(false)
  const logRef = useRef<HTMLDivElement>(null)
  const followLatestRef = useRef(true)
  const lastMarkedReadMessage = useRef<string | null>(null)
  const markingRead = useRef(false)

  function setDraft(body: string) {
    updateConversationDraft(draftKey, { body })
    setDraftText(body)
  }

  function setReplyTargetId(id: string | undefined) {
    updateConversationDraft(draftKey, { replyToId: id })
    setReplyTarget(id)
  }

  const clearComposer = useCallback(() => {
    setDraftText("")
    setReplyTarget(undefined)
  }, [])

  /** For lost access: the text must not come back with this conversation. */
  const discardDraft = useCallback(() => {
    discardConversationDraft(draftKey)
    clearComposer()
  }, [clearComposer, draftKey])

  useEffect(() => () => olderRequest.current?.abort(), [])

  // Keeps the reader's place when earlier messages are added above it.
  useLayoutEffect(() => {
    const anchor = olderAnchor.current
    const log = logRef.current
    olderAnchor.current = null
    if (anchor?.message.isConnected && log)
      log.scrollTop += topWithin(log, anchor.message) - anchor.top
  }, [history])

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
    if (!history || sending) return
    const timer = window.setTimeout(() => {
      const attempted = readConversationDraft(draftKey)?.pending
      const delivered =
        attempted &&
        history.messages.find(
          (message) => message.clientMessageId === attempted.id,
        )
      if (!delivered) return
      settleConversationDraft(draftKey, attempted, true)
      setSendError("")
      setFailedMessage(null)
      if (
        draft.trim() === attempted.body &&
        replyTargetId === attempted.replyToId
      ) {
        clearComposer()
        onSent?.(delivered, history)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [history, sending, draft, draftKey, replyTargetId, onSent, clearComposer])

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
      const older =
        oldestIncoming && cachedIds.has(oldestIncoming.id)
          ? (cached?.messages ?? []).filter((message) => !ids.has(message.id))
          : []
      const now = serverNow()
      const refreshed = [...incoming]
      const staleIds: string[] = []
      for (const message of older)
        if (
          message.meeting?.status === "SCHEDULED" ||
          mayHaveChanged(message, olderCheckedAt.current, now)
        )
          staleIds.push(message.id)
        else refreshed.push(message)
      for (let start = 0; start < staleIds.length; start += 50) {
        refreshed.push(
          ...(await refreshMessages(staleIds.slice(start, start + 50), signal)),
        )
      }
      if (signal.aborted) return
      olderCheckedAt.current = now
      const byId = new Map(refreshed.map((message) => [message.id, message]))
      const version = (message: RequestMessage) =>
        message.deletedAt ?? message.editedAt ?? message.createdAt
      setHistory((previous) => {
        if (!previous && cached) return null
        const retained =
          previous?.messages.filter((message) => {
            const current = byId.get(message.id)
            return current
              ? message.meeting && current.meeting
                ? message.meeting.version > current.meeting.version
                : version(message) > version(current)
              : !cachedIds.has(message.id)
          }) ?? []
        const messages = mergeMessages(refreshed, retained)
        const hasOlder = older.length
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
    discardDraft()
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
      const log = logRef.current
      const first = log?.querySelector("[data-conversation-message-id]")
      if (log && first)
        olderAnchor.current = { message: first, top: topWithin(log, first) }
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
    const replyToId = replyTargetId
    const unfinished = readConversationDraft(draftKey)?.pending
    const attempt =
      unfinished?.body === body && unfinished.replyToId === replyToId
        ? unfinished
        : { body, id: crypto.randomUUID(), replyToId }
    sendingRef.current = true
    setSending(true)
    setSendError("")
    updateConversationDraft(draftKey, {
      body: draft,
      replyToId,
      pending: attempt,
    })
    if (keepPendingOnReload) saveReloadPending(draftKey, attempt)
    try {
      const message = await send(body, attempt.id, thread, replyToId)
      followLatestRef.current = true
      setHistory((previous) =>
        previous
          ? {
              ...previous,
              messages: mergeMessages([message], previous.messages),
            }
          : previous,
      )
      settleConversationDraft(draftKey, attempt, true)
      clearComposer()
      onSent?.(message, thread)
      setFailedMessage(null)
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        reason.status >= 400 &&
        reason.status < 500
      )
        settleConversationDraft(draftKey, attempt, false)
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
    discardDraft,
    replyTargetId,
    setReplyTargetId,
    sending,
    sendError,
    canRetryPending: Boolean(
      sendError &&
      failedMessage &&
      failedMessage.body === draft.trim() &&
      failedMessage.replyToId === replyTargetId,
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
