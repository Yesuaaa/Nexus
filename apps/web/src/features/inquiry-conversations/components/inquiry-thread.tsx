"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import {
  ConversationComposer,
  ConversationHeader,
  ConversationMessage,
  ConversationSurface,
} from "@/features/request-conversations/components/conversation-ui"
import {
  isLostConversationAccess,
  useConversationThread,
} from "@/features/request-conversations/hooks/use-conversation-thread"
import { readConversationEvents } from "@/features/request-conversations/model/conversation-events"
import { useMessageActions } from "@/features/request-conversations/hooks/use-message-actions"
import { errorMessage } from "@/lib/error-message"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  getInquiryHistory,
  inquiryMessageActions,
  inquiryChatHref,
  markInquiryRead,
  openInquiryEvents,
  sendInquiryMessage,
  sendInquiryTyping,
  type InquiryHistory,
  type InquirySelection,
} from "../api/inquiry-conversations-api"

export function InquiryThread({
  selection,
  onChanged,
}: {
  selection: InquirySelection
  onChanged: () => void
}) {
  const account = usePortalAccount()
  const { formatDate } = useDatePreferences()
  const [accessLost, setAccessLost] = useState(false)
  const [someoneTyping, setSomeoneTyping] = useState(false)
  const lastTypingSent = useRef(0)
  const typingExpiry = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refreshRef = useRef<() => void>(() => {})
  const [replyTargetId, setReplyTargetId] = useState<string>()
  const thread = useConversationThread<InquiryHistory>({
    loadOlderPage: (cursor, signal) =>
      getInquiryHistory(selection, cursor, signal),
    replyToId: replyTargetId,
    pendingStorageKey: `nexus.inquiry.pending:${account.id}:${"serviceId" in selection ? selection.serviceId : selection.id}`,
    restoreReply: setReplyTargetId,
    send: async (body, key, _thread, replyToId) =>
      (await sendInquiryMessage(selection, body, key, replyToId)).message,
    readConversationId: (history) => history.id,
    markRead: markInquiryRead,
    onConversationRead: onChanged,
    onSent: () => {
      setReplyTargetId(undefined)
      reload()
      onChanged()
    },
    onAccessLost: () => {
      setAccessLost(true)
      onChanged()
    },
  })
  const {
    history,
    setHistory,
    error,
    setError,
    revision,
    reload,
    logRef,
    followLatestRef,
    refreshLoadedHistory,
  } = thread
  const serviceId = "serviceId" in selection ? selection.serviceId : null
  const selectedId = "id" in selection ? selection.id : null
  const streamId = history?.id
  const messageActions = useMessageActions({
    ...thread,
    accountId: account.id,
    canSend: Boolean(streamId && history?.canSend),
    replyTargetId,
    setReplyTargetId,
    changeMessage: (id, body) =>
      inquiryMessageActions.changeMessage(streamId!, id, body),
    onChanged: (message) => {
      thread.updateMessage(message)
      onChanged()
    },
  })

  useEffect(() => {
    if (accessLost) return
    const controller = new AbortController()
    let loading = false
    let queued = false
    async function refresh() {
      if (loading) {
        queued = true
        return
      }
      loading = true
      try {
        const result = await getInquiryHistory(
          serviceId ? { serviceId } : { id: selectedId! },
          undefined,
          controller.signal,
        )
        if (controller.signal.aborted) return
        await refreshLoadedHistory(result, controller.signal, (ids, signal) =>
          result.id
            ? inquiryMessageActions.refreshMessages(result.id, ids, signal)
            : Promise.resolve([]),
        )
        if (controller.signal.aborted) return
        setError("")
      } catch (reason) {
        if (controller.signal.aborted) return
        if (isLostConversationAccess(reason)) {
          setAccessLost(true)
          setHistory(null)
          onChanged()
        }
        setError(errorMessage(reason, "Couldn't load this inquiry."))
      } finally {
        loading = false
        if (queued && !controller.signal.aborted) {
          queued = false
          void refresh()
        }
      }
    }
    refreshRef.current = () => void refresh()
    void refresh()
    const stop = watchVisibleRefresh(() => void refresh())
    return () => {
      controller.abort()
      refreshRef.current = () => {}
      stop()
    }
  }, [
    accessLost,
    onChanged,
    revision,
    selectedId,
    serviceId,
    refreshLoadedHistory,
    setError,
    setHistory,
  ])

  useEffect(() => {
    if (!streamId || accessLost) return
    const controller = new AbortController()
    let attempts = 0
    let retry: ReturnType<typeof setTimeout>
    function revoke() {
      controller.abort()
      setAccessLost(true)
      setHistory(null)
      onChanged()
    }
    async function connect() {
      try {
        const response = await openInquiryEvents(streamId!, controller.signal)
        if (
          !response.body ||
          !response.headers.get("content-type")?.includes("text/event-stream")
        )
          throw new Error("Live messaging could not connect.")
        await readConversationEvents(response.body, (event) => {
          if (controller.signal.aborted) return
          if (event === "connected") attempts = 0
          if (event === "messages-changed") refreshRef.current()
          if (event === "typing") {
            setSomeoneTyping(true)
            if (typingExpiry.current) clearTimeout(typingExpiry.current)
            typingExpiry.current = setTimeout(
              () => setSomeoneTyping(false),
              5000,
            )
          }
          if (event === "access-revoked") revoke()
        })
      } catch (reason) {
        if (!controller.signal.aborted && isLostConversationAccess(reason))
          revoke()
      }
      if (!controller.signal.aborted)
        retry = setTimeout(
          () => void connect(),
          Math.min(1000 * 2 ** attempts++, 15_000),
        )
    }
    void connect()
    return () => {
      controller.abort()
      clearTimeout(retry)
      if (typingExpiry.current) clearTimeout(typingExpiry.current)
    }
  }, [accessLost, onChanged, reload, setHistory, streamId])

  useEffect(() => {
    if (followLatestRef.current && logRef.current)
      logRef.current.scrollTop = logRef.current.scrollHeight
  }, [history?.messages, followLatestRef, logRef])

  const isClient = account.role === "USER"
  const name =
    history && !isClient
      ? history.client.fullName || "Client"
      : history?.service.name || "Inquiry"

  function updateDraft(value: string) {
    thread.setDraft(value)
    if (
      !value.trim() ||
      !streamId ||
      Date.now() - lastTypingSent.current < 2000
    )
      return
    lastTypingSent.current = Date.now()
    void sendInquiryTyping(streamId).catch(() => {})
  }

  return (
    <ConversationSurface
      label="Inquiry conversation"
      className="m-0 rounded-none border-0 shadow-none max-[767px]:m-0"
    >
      <ConversationHeader
        name={name}
        subtitle={
          history && !isClient ? history.service.name : "Service inquiry"
        }
        listHref={inquiryChatHref}
        backLabel="All inquiries"
      />
      {accessLost ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          This inquiry is no longer available.
        </p>
      ) : !history && error && isClient ? (
        <DataTableErrorState message={error} onRetry={reload} />
      ) : !history ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {error ? (
            <Button variant="outline" onClick={reload}>
              Retry loading messages
            </Button>
          ) : (
            "Loading messages…"
          )}
        </p>
      ) : (
        <>
          {history.nextCursor && (
            <Button
              variant="outline"
              className="mx-4 mt-3 text-xs"
              onClick={() => void thread.loadOlder()}
              disabled={thread.olderLoading}
            >
              {thread.olderLoading ? "Loading…" : "Load earlier messages"}
            </Button>
          )}
          <div
            ref={logRef}
            role="log"
            aria-label="Inquiry messages"
            aria-live="polite"
            aria-relevant="additions"
            tabIndex={0}
            onScroll={thread.onLogScroll}
            className="min-h-0 flex-1 overflow-y-auto px-7 py-5 focus-visible:outline-none max-[767px]:px-4"
          >
            {!history.messages.length && isClient ? (
              <DataTableEmptyState
                title="Send a message to ask about this service."
                announce={false}
              />
            ) : (
              !history.messages.length && (
                <p className="my-3 text-center text-xs text-muted-foreground">
                  Send a message to ask about this service.
                </p>
              )
            )}
            {history.messages.map((message, index, messages) => {
              const day = formatDate(message.createdAt)
              const previous = messages[index - 1]
              const next = messages[index + 1]
              const newDay = !previous || formatDate(previous.createdAt) !== day
              const own = message.sender.id === account.id
              return (
                <div key={message.id}>
                  {newDay && (
                    <p className="mt-0 mb-5 text-center text-[11px] text-muted-foreground">
                      {day}
                    </p>
                  )}
                  <ConversationMessage
                    messageId={message.id}
                    own={own}
                    name={message.sender.fullName || "Participant"}
                    grouped={
                      !newDay && previous?.sender.id === message.sender.id
                    }
                    groupedWithNext={Boolean(
                      next &&
                      next.sender.id === message.sender.id &&
                      formatDate(next.createdAt) === day,
                    )}
                    showSender
                    {...messageActions.forMessage(
                      message,
                      message.sender.fullName || "Participant",
                    )}
                  />
                </div>
              )
            })}
            {someoneTyping && (
              <div
                role="status"
                aria-label="Someone is typing"
                className="mt-4 w-fit rounded-2xl rounded-bl-md bg-[#dfe4eb] px-4 py-2 text-sm text-[#52627a]"
              >
                <span aria-hidden="true">•••</span>
              </div>
            )}
          </div>
          {history.canSend ? (
            <Form
              aria-label="Send an inquiry message"
              className="shrink-0 border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-3 max-[767px]:px-3"
              onSubmit={(event) => {
                if (messageActions.replyUnavailable && !thread.canRetryPending)
                  event.preventDefault()
                else void thread.submit(event)
              }}
            >
              {messageActions.composerPreview}
              <ConversationComposer
                inputRef={messageActions.messageInputRef}
                label={`Message ${name}`}
                draft={thread.draft}
                onDraftChange={updateDraft}
                sending={thread.sending}
                canSend={history.canSend}
                sendDisabled={
                  messageActions.replyUnavailable && !thread.canRetryPending
                }
                sendError={thread.sendError}
                hint={
                  isClient && !history.hasResponders
                    ? "Awaiting an available department head"
                    : undefined
                }
              />
            </Form>
          ) : (
            <p className="m-0 shrink-0 border-t border-[color:var(--portal-border,#cbd5e1)] px-5 py-4 text-xs text-muted-foreground">
              {history.service.isActive
                ? "The client account is unavailable."
                : "This service is inactive. Inquiry history is read-only."}
            </p>
          )}
        </>
      )}
      {messageActions.confirmation}
    </ConversationSurface>
  )
}
