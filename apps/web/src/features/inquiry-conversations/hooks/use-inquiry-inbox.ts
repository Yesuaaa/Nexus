"use client"

import { useEffect, useState } from "react"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { apiStreamRequest } from "@/features/auth/api/auth-api"
import { readConversationEvents } from "@/features/request-conversations/model/conversation-events"
import { getInquiryUnread } from "../api/inquiry-conversations-api"

export const inquiryInboxChanged = "nexus:inquiry-inbox-changed"

export function useInquiryInbox(enabled: boolean, accountId: string) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    let counting = false
    let queued = false
    let attempts = 0
    let retry: ReturnType<typeof setTimeout>
    async function refreshCount() {
      if (counting) {
        queued = true
        return
      }
      counting = true
      try {
        const result = await getInquiryUnread(signal)
        if (!signal.aborted) setCount(result.unreadCount)
      } catch {
        // Keep the last count until refresh succeeds.
      } finally {
        counting = false
        if (queued && !signal.aborted) {
          queued = false
          void refreshCount()
        }
      }
    }
    async function connect() {
      try {
        const response = await apiStreamRequest(
          "/api/inquiry-conversations/events",
          {
            signal,
            headers: { Accept: "text/event-stream" },
          },
        )
        if (
          response.body &&
          response.headers.get("content-type")?.includes("text/event-stream")
        )
          await readConversationEvents(response.body, (event) => {
            if (signal.aborted) return
            if (event === "connected") attempts = 0
            if (event === "access-revoked") setCount(0)
            if (event === "messages-changed" || event === "access-revoked")
              window.dispatchEvent(new Event(inquiryInboxChanged))
          })
      } catch {
        // Visible polling continues during a connection outage.
      }
      if (!signal.aborted)
        retry = setTimeout(
          () => void connect(),
          Math.min(1000 * 2 ** attempts++, 15_000),
        )
    }
    window.addEventListener(inquiryInboxChanged, refreshCount)
    const stop = watchVisibleRefresh(refreshCount, { intervalMs: 15_000 })
    void refreshCount()
    void connect()
    return () => {
      controller.abort()
      clearTimeout(retry)
      stop()
      window.removeEventListener(inquiryInboxChanged, refreshCount)
    }
  }, [enabled, accountId])
  return enabled ? count : 0
}
