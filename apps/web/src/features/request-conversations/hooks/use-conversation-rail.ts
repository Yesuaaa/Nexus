"use client"

import { useState } from "react"

const storageKey = "nexus.messages.conversation-rail-collapsed"

export function useConversationRail() {
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false
    try {
      return window.sessionStorage.getItem(storageKey) === "true"
    } catch {
      return false
    }
  })

  function setRailCollapsed(next: boolean) {
    setCollapsed(next)
    try {
      window.sessionStorage.setItem(storageKey, String(next))
    } catch {
      // Keep the control functional when storage is unavailable.
    }
  }

  return [collapsed, setRailCollapsed] as const
}

export const conversationRailClass =
  "fixed inset-y-2 left-2 z-30 flex min-h-0 w-(--chat-sidebar-width) flex-col overflow-hidden rounded-[14px] border border-[color:var(--portal-border,#dedede)] bg-background transition-[width] duration-[240ms] max-[767px]:static max-[767px]:mt-1.5 max-[767px]:h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)] max-[767px]:w-auto motion-reduce:transition-none"
