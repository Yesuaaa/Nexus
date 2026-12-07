"use client"

import type { ReactNode } from "react"
import { Topbar } from "@/components/layout/topbar"
import { WorkflowNotificationProvider } from "@/features/workflow-notifications/components/workflow-notification-provider"

export function WorkspaceSelectorShell({
  children,
  onSignOut,
}: {
  children: ReactNode
  onSignOut: () => void
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--portal-canvas)] p-[15px] text-sm text-foreground max-[767px]:p-3">
      <WorkflowNotificationProvider>
        <Topbar minimal onSignOut={onSignOut} />
      </WorkflowNotificationProvider>
      {children}
    </div>
  )
}
