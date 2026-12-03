"use client"

import { useEffect, useRef, useState } from "react"
import { apiRequest, apiStreamRequest } from "@/features/auth/api/auth-api"
import { readConversationEvents } from "../model/conversation-events"

export function useTypingIndicator(
  kind: "request" | "internal" | "project",
  id: string,
  enabled: boolean,
  onMessagesChanged?: () => void,
) {
  const [typing, setTyping] = useState(false)
  const lastSent = useRef(0)
  const base = `/api/${kind}-conversations/${encodeURIComponent(id)}`

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let expiry: ReturnType<typeof setTimeout>
    let retry: ReturnType<typeof setTimeout>
    let attempts = 0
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
          if (event === "connected") attempts = 0
          if (event === "messages-changed") onMessagesChanged?.()
          if (event === "access-revoked") controller.abort()
          if (event === "typing") {
            setTyping(true)
            clearTimeout(expiry)
            expiry = setTimeout(() => setTyping(false), 5000)
          }
        })
      } catch {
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
  }, [base, enabled, onMessagesChanged])

  function updateTyping(value: string) {
    if (!enabled || !value.trim() || Date.now() - lastSent.current < 2000)
      return
    lastSent.current = Date.now()
    void apiRequest<void>(`${base}/typing`, { method: "POST" }).catch(() => {})
  }

  return { typing: enabled && typing, updateTyping }
}

export function TypingBubble() {
  return (
    <div
      role="status"
      aria-label="Someone is typing"
      className="mt-4 w-fit rounded-2xl rounded-bl-md bg-[#dfe4eb] px-4 py-2 text-sm text-[#52627a]"
    >
      <span aria-hidden="true">•••</span>
    </div>
  )
}
