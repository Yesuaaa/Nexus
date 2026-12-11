"use client"

import { useLayoutEffect, useRef, type Ref } from "react"
import { AccountMenu } from "@/features/auth/components/account-menu"
import { Breadcrumbs } from "./breadcrumbs"
import { MenuIcon } from "./icons"
import { iconButtonClass } from "./styles"
import { WorkflowNotifications } from "@/features/workflow-notifications/components/workflow-notifications"
import { AppearanceToggle } from "@/features/settings/components/appearance-toggle"
import { usePreferences } from "@/features/settings/providers/preferences-provider"

export function Topbar({
  drawerOpen,
  menuButtonRef,
  onOpenMenu,
  onSignOut,
  showNavigationMenu = true,
  minimal = false,
}: {
  drawerOpen?: boolean
  menuButtonRef?: Ref<HTMLButtonElement>
  onOpenMenu?: () => void
  onSignOut: () => void
  showNavigationMenu?: boolean
  minimal?: boolean
}) {
  const controlsRef = useRef<HTMLDivElement>(null)
  const { appearance } = usePreferences()
  const headerRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const header = headerRef.current
    const container = header?.parentElement
    if (!header || !container) return
    const updateHeight = () =>
      container.style.setProperty(
        "--portal-topbar-height",
        `${header.getBoundingClientRect().height}px`,
      )
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(header)
    return () => {
      observer.disconnect()
      container.style.removeProperty("--portal-topbar-height")
    }
  }, [])

  return (
    <header
      ref={headerRef}
      data-portal-topbar
      className="flex h-[60px] min-w-0 shrink-0 items-center rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-background px-4 text-[13px] max-[767px]:h-[58px] max-[767px]:gap-[9px] max-[767px]:px-[10px] max-[560px]:h-auto max-[560px]:min-h-[58px] max-[560px]:flex-wrap max-[560px]:py-2"
    >
      {minimal ? (
        <img
          src={
            appearance === "dark"
              ? "/auth/converyn-logo-w-text-white.svg"
              : "/auth/converyn-logo-w-text.svg"
          }
          alt="Converyn"
          className="h-[56px] w-[112px] flex-none object-contain"
        />
      ) : (
        <>
          {showNavigationMenu && (
            <button
              ref={menuButtonRef}
              type="button"
              className={`${iconButtonClass} hidden max-[767px]:grid`}
              aria-label="Open navigation menu"
              aria-controls="app-sidebar"
              aria-expanded={drawerOpen}
              onClick={onOpenMenu}
            >
              <MenuIcon className="size-[18px]" strokeWidth={1.75} />
            </button>
          )}
          <Breadcrumbs />
        </>
      )}
      <div
        ref={controlsRef}
        className="ml-auto flex min-w-0 shrink-0 items-center gap-2 pl-2"
        {...(minimal
          ? { role: "group", "aria-label": "Account controls" }
          : {})}
      >
        <AppearanceToggle />
        <WorkflowNotifications alignTo={controlsRef} />
        <AccountMenu onSignOut={onSignOut} />
      </div>
    </header>
  )
}
