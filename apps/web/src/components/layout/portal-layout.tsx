"use client"

import { useEffect, useLayoutEffect, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { sileo } from "@/lib/toast"
import { AnimatePresence } from "motion/react"
import { signOut } from "@/features/auth/api/auth-api"
import {
  PortalAccountError,
  PortalAccountLoading,
} from "@/features/auth/components/portal-account-state"
import { useAccount } from "@/features/auth/hooks/use-account"
import { loginPathForRole } from "@/features/auth/model/auth-portal"
import { AccountContext } from "@/features/auth/providers/account-context"
import { forgetAccountSubmissions } from "@/features/billing/model/expense-submission"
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
    // "light" may just be the default, but "dark" was saved by this person.
    if (!initialized && appearance === "light" && !readCachedAppearance())
      return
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
  const { account, hasLoadError } = useAccount()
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
    if (denied && findRoutePolicy(pathname))
      sileo.error({
        title: "You don't have access to this page",
        description:
          account?.role === "ADMIN"
            ? "Contact a Superadmin if you need access."
            : "It isn't available for your account.",
      })
    if (legacyInternalDashboard || denied)
      router.replace(account?.role === "USER" ? "/dashboard" : "/module")
  }, [legacyInternalDashboard, denied, account?.role, pathname, router])

  async function handleSignOut() {
    const loginPath = loginPathForRole(account?.role ?? "USER")
    const ended = await signOut()
    if (account) void forgetAccountSubmissions(account.id)
    router.replace(loginPath)
    if (ended)
      sileo.success({
        title: "Signed out",
        description: "See you next time.",
      })
    else
      sileo.error({
        title: "Signed out in this tab only",
        description:
          "We couldn't reach the server to end your session there. When you're back online, sign in and use “Sign out all other sessions” in Settings.",
      })
  }

  function renderPortal() {
    if (hasLoadError) return <PortalAccountError />
    if (!account) return null
    // A page being redirected away from shows nothing, but the providers and
    // Atlas stay mounted so an open chat or waiting card isn't lost.
    const applicationShell =
      denied || legacyInternalDashboard ? null : (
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

  return (
    <>
      {renderPortal()}
      <AnimatePresence>
        {!account && !hasLoadError && (
          <PortalAccountLoading key="account-loader" />
        )}
      </AnimatePresence>
    </>
  )
}
