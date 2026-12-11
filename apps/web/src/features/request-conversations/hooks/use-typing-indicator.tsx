"use client"

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { apiRequest, apiStreamRequest } from "@/features/auth/api/auth-api"
import { readConversationEvents } from "../model/conversation-events"
import { isLostConversationAccess } from "./use-conversation-thread"

export function useTypingIndicator(
  kind: "request" | "internal" | "project",
  id: string,
  canSend: boolean,
  /** Omit when the chat already holds a live stream and calls `showTyping`. */
  stream?: {
    watchHistory: boolean
    onMessagesChanged: () => void
    onAccessRevoked: () => void
  },
) {
  const [typing, setTyping] = useState(false)
  const lastSent = useRef(0)
  const expiry = useRef<ReturnType<typeof setTimeout>>(undefined)
  const base = `/api/${kind}-conversations/${encodeURIComponent(id)}`
  const enabled = Boolean(stream && (canSend || stream.watchHistory))
  const onMessagesChanged = useEffectEvent(() => stream?.onMessagesChanged())
  const onAccessRevoked = useEffectEvent(() => stream?.onAccessRevoked())
  const showTyping = useCallback(() => {
    setTyping(true)
    clearTimeout(expiry.current)
    expiry.current = setTimeout(() => setTyping(false), 5000)
  }, [])

  useEffect(() => () => clearTimeout(expiry.current), [])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let retry: ReturnType<typeof setTimeout>
    let attempts = 0
    function revoke() {
      controller.abort()
      clearTimeout(expiry.current)
      setTyping(false)
      onAccessRevoked()
    }
    async function connect() {
      try {
        const response = await apiStreamRequest(`${base}/events`, {
          signal: controller.signal,
          headers: { Accept: "text/event-stream" },
        })
        if (
          !response.body ||
          !response.headers.get("content-type")?.includes("text/event-stream")
        )
          throw new Error("Stream unavailable")
        await readConversationEvents(response.body, (event) => {
          if (controller.signal.aborted) return
          if (event === "connected") attempts = 0
          if (event === "messages-changed") onMessagesChanged()
          if (event === "access-revoked") revoke()
          if (event === "typing") showTyping()
        })
      } catch (error) {
        if (!controller.signal.aborted && isLostConversationAccess(error))
          revoke()
        // Typing is optional when the live connection is unavailable.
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
    }
  }, [base, enabled, showTyping])

  function updateTyping(value: string) {
    if (!canSend || !value.trim() || Date.now() - lastSent.current < 2000)
      return
    lastSent.current = Date.now()
    void apiRequest<void>(`${base}/typing`, { method: "POST" }).catch(() => {})
  }

  return { typing: canSend && typing, showTyping, updateTyping }
}

export function TypingBubble() {
  return (
    <div
      role="status"
      aria-label="Someone is typing"
      className="mt-4 w-fit rounded-2xl rounded-bl-md bg-[var(--portal-elevated,#dfe4eb)] px-4 py-2 text-sm text-[color:var(--portal-secondary-text,#52627a)]"
    >
      <span aria-hidden="true">•••</span>
    </div>
  )
}
