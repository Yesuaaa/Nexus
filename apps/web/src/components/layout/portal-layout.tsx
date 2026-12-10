"use client"

import { useEffect, useLayoutEffect, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { sileo } from "@/lib/toast"
import { signOut } from "@/features/auth/api/auth-api"
import { useAccount } from "@/features/auth/hooks/use-account"
import { loginPathForRole } from "@/features/auth/model/auth-portal"
import { AccountContext } from "@/features/auth/providers/account-context"
import {
  PreferencesProvider,
  usePreferences,
} from "@/features/settings/providers/preferences-provider"
import { readCachedAppearance } from "@/features/settings/model/appearance-storage"
import {
  findRoutePolicy,
  isRouteDenied,
} from "@/features/workspaces/model/route-policy"
import { BreadcrumbLabelProvider } from "./breadcrumbs"
import { RoleLayout } from "./role-layout"
import { WorkspaceSelectorShell } from "@/features/workspaces/components/workspace-selector-shell"
import { WorkspaceProvider } from "@/features/workspaces/providers/workspace-provider"
import { AssistantLauncher } from "@/features/assistant/components/assistant-launcher"

const stateClassName =
  "portal-account-state grid min-h-dvh place-items-center bg-[var(--portal-canvas)] px-6 text-center text-[color:var(--portal-secondary-text,#5a6f95)]"

function PortalAppearance({
  children,
  internal,
}: {
  children: ReactNode
  internal: boolean
}) {
  const { appearance, initialized } = usePreferences()
  useLayoutEffect(() => {
    if (internal) document.body.dataset.internalControls = "true"
    return () => {
      delete document.body.dataset.internalControls
    }
  }, [internal])
  useLayoutEffect(() => {
    // Until settings load, only a cached appearance is applied (the layout
    // already set it before first paint); the saved one replaces it later.
    if (!initialized && !readCachedAppearance()) return
    // Body scope reaches overlays mounted by Radix and custom portals.
    document.body.dataset.portalAppearance = appearance
  }, [appearance, initialized])

  // Never gate the portal on the settings request: render with the
  // last-known/default preferences while it loads.
  return children
}

export function PortalLayout({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const { account, error } = useAccount()
  const denied = !!account && isRouteDenied(account, pathname)
  const legacyInternalDashboard =
    account?.role !== "USER" && !!account && pathname === "/dashboard"

  useLayoutEffect(() => {
    const cached = readCachedAppearance()
    if (cached) document.body.dataset.portalAppearance = cached
    delete document.documentElement.dataset.portalLoadingAppearance
    return () => {
      delete document.body.dataset.portalAppearance
    }
  }, [])

  useEffect(() => {
    if (denied && account?.role === "ADMIN" && findRoutePolicy(pathname))
      sileo.error({
        title: "You don't have access to this page",
        description: "Contact a Superadmin if you need access.",
      })
    if (legacyInternalDashboard || denied)
      router.replace(account?.role === "USER" ? "/dashboard" : "/module")
  }, [legacyInternalDashboard, denied, account?.role, pathname, router])

  async function handleSignOut() {
    const loginPath = loginPathForRole(account?.role ?? "USER")
    try {
      await signOut()
      router.replace(loginPath)
      sileo.success({
        title: "Signed out",
        description: "See you next time.",
      })
    } catch {
      sileo.error({
        title: "Couldn't sign out",
        description: "Please try again.",
      })
    }
  }

  if (error)
    return (
      <main className={stateClassName} role="alert">
        {error}
      </main>
    )
  if (!account)
    return (
      <main className={stateClassName} role="status">
        Loading your account…
      </main>
    )
  if (denied || legacyInternalDashboard) return null

  const applicationShell = (
    <RoleLayout account={account} onSignOut={() => void handleSignOut()}>
      {children}
    </RoleLayout>
  )

  return (
    <AccountContext value={account}>
      <PreferencesProvider key={account.id} accountId={account.id}>
        <PortalAppearance internal={account.role !== "USER"}>
          <BreadcrumbLabelProvider>
            {account.role === "USER" ? (
              applicationShell
            ) : (
              <WorkspaceProvider key={account.id} account={account}>
                {pathname === "/module" ? (
                  <WorkspaceSelectorShell
                    onSignOut={() => void handleSignOut()}
                  >
                    {children}
                  </WorkspaceSelectorShell>
                ) : (
                  applicationShell
                )}
                {(account.role === "ADMIN" ||
                  account.role === "SUPERADMIN") && <AssistantLauncher />}
              </WorkspaceProvider>
            )}
          </BreadcrumbLabelProvider>
        </PortalAppearance>
      </PreferencesProvider>
    </AccountContext>
  )
}
