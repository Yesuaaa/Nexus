"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { apiRequest, apiStreamRequest } from "@/features/auth/api/auth-api"
import { readConversationEvents } from "../model/conversation-events"
import { isLostConversationAccess } from "./use-conversation-thread"

export function useTypingIndicator(
  kind: "request" | "internal" | "project",
  id: string,
  canSend: boolean,
  options?: {
    watchHistory: boolean
    onMessagesChanged: () => void
    onAccessRevoked: () => void
  },
) {
  const [typing, setTyping] = useState(false)
  const lastSent = useRef(0)
  const base = `/api/${kind}-conversations/${encodeURIComponent(id)}`
  const enabled = canSend || Boolean(options?.watchHistory)
  const onMessagesChanged = useEffectEvent(() => options?.onMessagesChanged())
  const onAccessRevoked = useEffectEvent(() => options?.onAccessRevoked())

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let expiry: ReturnType<typeof setTimeout>
    let retry: ReturnType<typeof setTimeout>
    let attempts = 0
    function revoke() {
      controller.abort()
      clearTimeout(expiry)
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
          if (event === "typing") {
            setTyping(true)
            clearTimeout(expiry)
            expiry = setTimeout(() => setTyping(false), 5000)
          }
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
      clearTimeout(expiry)
      clearTimeout(retry)
    }
  }, [base, enabled])

  function updateTyping(value: string) {
    if (!canSend || !value.trim() || Date.now() - lastSent.current < 2000)
      return
    lastSent.current = Date.now()
    void apiRequest<void>(`${base}/typing`, { method: "POST" }).catch(() => {})
  }

  return { typing: canSend && typing, updateTyping }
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
