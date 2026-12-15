"use client"
import { WorkflowNotificationProvider } from "@/features/workflow-notifications/components/workflow-notification-provider"
import { DashboardConversationsProvider } from "@/features/request-conversations/hooks/use-dashboard-conversations"
import { canUseInquiryChat } from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import { useInquiryInbox } from "@/features/inquiry-conversations/hooks/use-inquiry-inbox"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { readWorkspaceMessageContext } from "@/features/request-conversations/model/workspace-messages"
import { cn } from "@/lib/utils"
import type { Account } from "@/features/auth/model/types"
import { canAccessMessages } from "@/features/auth/model/permissions"
import { Sidebar } from "./sidebar"
import { Topbar } from "./topbar"
import { ModuleTransition } from "./module-transition"

const tabletQuery = "(min-width: 768px) and (max-width: 1100px)"
const phoneQuery = "(max-width: 767px)"
const sidebarCollapsedStorageKey = "nexus.layout.sidebar-collapsed"

function readSidebarCollapsedPreference(): boolean | null {
  if (typeof window === "undefined") return null

  try {
    const stored = window.sessionStorage.getItem(sidebarCollapsedStorageKey)
    if (stored === "true") return true
    if (stored === "false") return false
  } catch {
    // Fall back to the responsive default when storage is unavailable.
  }

  return null
}

export function AppLayout({
  account,
  onSignOut,
  children,
}: {
  account: Account
  onSignOut: () => void
  children: ReactNode
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const inquiryUnreadCount = useInquiryInbox(
    canUseInquiryChat(account),
    account.id,
  )
  const showWorkspaceNavigation =
    pathname !== "/messages" ||
    Boolean(readWorkspaceMessageContext(pathname, searchParams, account.role))
  const [collapsed, setCollapsed] = useState(
    () =>
      readSidebarCollapsedPreference() ??
      (typeof window !== "undefined" && window.matchMedia(tabletQuery).matches),
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const drawerShown = drawerOpen && showWorkspaceNavigation

  useEffect(() => {
    const query = window.matchMedia(tabletQuery)
    const syncBreakpoint = () => {
      if (readSidebarCollapsedPreference() === null) setCollapsed(query.matches)
    }
    query.addEventListener("change", syncBreakpoint)
    return () => query.removeEventListener("change", syncBreakpoint)
  }, [])

  useEffect(() => {
    if (!drawerShown) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerOpen(false)
    }
    // The drawer exists on phones only. Turning the phone sideways must not
    // leave the page inert behind a drawer that is no longer there.
    const query = window.matchMedia(phoneQuery)
    const closeOnWiderScreen = () => setDrawerOpen(false)
    const menuButton = menuButtonRef.current
    window.addEventListener("keydown", closeOnEscape)
    query.addEventListener("change", closeOnWiderScreen)
    return () => {
      window.removeEventListener("keydown", closeOnEscape)
      query.removeEventListener("change", closeOnWiderScreen)
      menuButton?.focus()
    }
  }, [drawerShown])

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current
      try {
        window.sessionStorage.setItem(sidebarCollapsedStorageKey, String(next))
      } catch {
        // Keep the control functional when storage is unavailable.
      }
      return next
    })
  }

  return (
    <div
      className={cn(
        "relative h-dvh overflow-hidden bg-[var(--portal-canvas)] text-sm text-foreground [--chat-sidebar-width:clamp(240px,20vw,360px)] has-[[data-conversation-rail=collapsed]]:[--chat-sidebar-width:76px]",
        collapsed
          ? "[--workspace-sidebar-width:64px]"
          : "[--workspace-sidebar-width:232px]",
      )}
      data-variant="management"
      data-role={account.role}
      data-collapsed={collapsed}
      data-drawer-open={drawerOpen}
    >
      {drawerShown && (
        <button
          type="button"
          className="fixed inset-0 z-20 hidden w-full cursor-pointer border-0 bg-[var(--portal-backdrop,rgb(15_28_53_/_48%))] max-[767px]:block"
          aria-label="Close navigation menu"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      {showWorkspaceNavigation && (
        <Sidebar
          inquiryUnreadCount={inquiryUnreadCount}
          account={account}
          collapsed={collapsed}
          drawerOpen={drawerOpen}
          onToggleCollapse={toggleSidebar}
          onCloseDrawer={() => setDrawerOpen(false)}
        />
      )}
      <div
        inert={drawerShown}
        className={cn(
          "h-dvh min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain p-2 transition-[margin-left] duration-[240ms] max-[767px]:m-0 max-[767px]:p-1.5 motion-reduce:transition-none",
          // Sidebar inset (8px) + its width; the p-2 above is the 8px gap.
          !showWorkspaceNavigation
            ? "ml-[calc(var(--chat-sidebar-width)+8px)]"
            : collapsed
              ? "ml-[72px]"
              : "ml-[240px]",
          // Room for the fixed Atlas button, so it never covers the last row
          // of a page. Messages fills the screen and makes its own room.
          (account.role === "ADMIN" || account.role === "SUPERADMIN") &&
            pathname !== "/messages" &&
            "pb-20 max-[767px]:pb-20",
        )}
      >
        <WorkflowNotificationProvider key={account.id}>
          <DashboardConversationsProvider
            accountId={account.id}
            canUseClientChat={
              account.role === "USER" && canAccessMessages(account)
            }
          >
            <Topbar
              drawerOpen={drawerOpen}
              menuButtonRef={menuButtonRef}
              onOpenMenu={() => setDrawerOpen(true)}
              onSignOut={onSignOut}
              inquiryUnreadCount={inquiryUnreadCount}
              showNavigationMenu={showWorkspaceNavigation}
            />
            <ModuleTransition key={pathname}>{children}</ModuleTransition>
          </DashboardConversationsProvider>
        </WorkflowNotificationProvider>
      </div>
    </div>
  )
}
