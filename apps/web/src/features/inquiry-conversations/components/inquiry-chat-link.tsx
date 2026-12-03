"use client"

import Link from "next/link"
import { MessageCircleMore } from "lucide-react"
import { useEffect, useId, useState } from "react"
import { focusRing } from "@/components/layout/styles"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { cn } from "@/lib/utils"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  getInquiryUnread,
  inquiryChatHref,
} from "../api/inquiry-conversations-api"

export function InquiryChatLink({ collapsed }: { collapsed: boolean }) {
  const [count, setCount] = useState(0)
  const countId = useId()

  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    async function refresh() {
      if (loading) return
      loading = true
      try {
        const { unreadCount } = await getInquiryUnread(controller.signal)
        if (!controller.signal.aborted) setCount(unreadCount)
      } catch {
        // Keep the last count while the inbox is temporarily unavailable.
      } finally {
        loading = false
      }
    }
    void refresh()
    const stop = watchVisibleRefresh(() => void refresh(), {
      intervalMs: 30_000,
    })
    return () => {
      controller.abort()
      stop()
    }
  }, [])

  return (
    <Link
      href={inquiryChatHref}
      scroll={false}
      aria-label="Inquiry Chat"
      aria-describedby={count > 0 ? countId : undefined}
      className={cn(
        "relative mx-5 mb-3 flex min-h-9 items-center gap-2 rounded-lg border border-[#e1e4ea] px-3 py-2 text-xs font-medium text-[#294a9b] hover:bg-[#e9eef5]",
        focusRing,
        collapsed &&
          "mx-2 justify-center max-[767px]:mx-5 max-[767px]:justify-start",
      )}
    >
      <MessageCircleMore size={16} aria-hidden="true" />
      <span className={cn(collapsed && "hidden max-[767px]:inline")}>
        Inquiry Chat
      </span>
      {count > 0 && (
        <>
          <span id={countId} className="sr-only">
            {count} unread inquiry {count === 1 ? "message" : "messages"}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "ml-auto min-w-4 rounded-full bg-[#203f8c] px-1 text-center text-[10px] text-white",
              collapsed &&
                "min-[768px]:absolute min-[768px]:top-0.5 min-[768px]:right-0.5",
            )}
          >
            {count > 99 ? "99+" : count}
          </span>
        </>
      )}
      {collapsed && <HoverTooltip side="right">Inquiry Chat</HoverTooltip>}
    </Link>
  )
}
