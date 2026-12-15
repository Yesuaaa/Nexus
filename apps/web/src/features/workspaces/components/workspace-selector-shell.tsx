"use client"

import type { ReactNode } from "react"
import { Topbar } from "@/components/layout/topbar"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canUseInquiryChat } from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import { useInquiryInbox } from "@/features/inquiry-conversations/hooks/use-inquiry-inbox"
import { WorkflowNotificationProvider } from "@/features/workflow-notifications/components/workflow-notification-provider"

export function WorkspaceSelectorShell({
  children,
  onSignOut,
}: {
  children: ReactNode
  onSignOut: () => void
}) {
  const account = usePortalAccount()
  const inquiryUnreadCount = useInquiryInbox(
    canUseInquiryChat(account),
    account.id,
  )
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--portal-canvas)] p-[15px] text-sm text-foreground max-[767px]:p-3">
      <WorkflowNotificationProvider>
        <Topbar
          minimal
          onSignOut={onSignOut}
          inquiryUnreadCount={inquiryUnreadCount}
        />
      </WorkflowNotificationProvider>
      {children}
    </div>
  )
}
