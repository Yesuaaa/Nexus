"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import {
  ConversationBubble,
  ConversationComposer,
  ConversationHeader,
  ConversationMessage,
  ConversationSurface,
} from "@/features/request-conversations/components/conversation-ui"
import {
  isLostConversationAccess,
  useConversationThread,
} from "@/features/request-conversations/hooks/use-conversation-thread"
import {
  mergeMessages,
  readConversationEvents,
} from "@/features/request-conversations/model/conversation-events"
import { errorMessage } from "@/lib/error-message"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  getInquiryHistory,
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
  const { formatDate, formatTime } = useDatePreferences()
  const [accessLost, setAccessLost] = useState(false)
  const [someoneTyping, setSomeoneTyping] = useState(false)
  const lastTypingSent = useRef(0)
  const typingExpiry = useRef<ReturnType<typeof setTimeout> | null>(null)
  const thread = useConversationThread<InquiryHistory>({
    loadOlderPage: (cursor) => getInquiryHistory(selection, cursor),
    send: async (body, key) =>
      (await sendInquiryMessage(selection, body, key)).message,
    readConversationId: (history) => history.id,
    markRead: markInquiryRead,
    onConversationRead: onChanged,
    onSent: () => {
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
  } = thread
  const serviceId = "serviceId" in selection ? selection.serviceId : null
  const selectedId = "id" in selection ? selection.id : null
  const streamId = history?.id

  useEffect(() => {
    if (accessLost) return
    const controller = new AbortController()
    let loading = false
    async function refresh() {
      if (loading) return
      loading = true
      try {
        const result = await getInquiryHistory(
          serviceId ? { serviceId } : { id: selectedId! },
          undefined,
          controller.signal,
        )
        if (controller.signal.aborted) return
        setHistory((previous) => {
          const oldest = previous?.messages[0]
          const overlaps =
            previous?.id === result.id &&
            previous.messages.some(
              (message) => message.id === result.messages[0]?.id,
            )
          return oldest && overlaps && oldest.id !== result.messages[0]?.id
            ? {
                ...result,
                messages: mergeMessages(previous.messages, result.messages),
                nextCursor: previous.nextCursor,
              }
            : result
        })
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
      }
    }
    void refresh()
    const stop = watchVisibleRefresh(() => void refresh(), {
      intervalMs: 15_000,
    })
    return () => {
      controller.abort()
      stop()
    }
  }, [
    accessLost,
    onChanged,
    revision,
    selectedId,
    serviceId,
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
          if (event === "messages-changed") reload()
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
      : history?.service.name || "Inquiry Chat"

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
            {!history.messages.length && (
              <p className="my-3 text-center text-xs text-muted-foreground">
                Send a message to ask about this service.
              </p>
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
                  >
                    <div
                      tabIndex={0}
                      className="group relative w-fit outline-none"
                    >
                      <ConversationBubble own={own} body={message.body} />
                      <HoverTooltip side="bottom">
                        <time dateTime={message.createdAt}>
                          {formatTime(message.createdAt)}
                        </time>
                      </HoverTooltip>
                    </div>
                  </ConversationMessage>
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
              className="shrink-0 border-t border-[#efefee] px-5 py-3 max-[767px]:px-3"
              onSubmit={(event) => void thread.submit(event)}
            >
              <ConversationComposer
                label={`Message ${name}`}
                draft={thread.draft}
                onDraftChange={updateDraft}
                sending={thread.sending}
                canSend={history.canSend}
                sendError={thread.sendError}
                hint={
                  isClient && !history.hasResponders
                    ? "Awaiting an available department head"
                    : undefined
                }
              />
            </Form>
          ) : (
            <p className="m-0 shrink-0 border-t border-[#efefee] px-5 py-4 text-xs text-muted-foreground">
              {history.service.isActive
                ? "The client account is unavailable."
                : "This service is inactive. Inquiry history is read-only."}
            </p>
          )}
        </>
      )}
    </ConversationSurface>
  )
}
