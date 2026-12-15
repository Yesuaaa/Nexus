"use client"

import { LayoutGrid } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { getWorkspaceModules } from "../../dashboard/model/workspace-modules"
import { ModuleCarousel } from "../components/module-carousel"
import { ModuleCard } from "../components/module-card"

export function ModulePage() {
  const account = usePortalAccount()
  const modules = getWorkspaceModules(account)
  if (account.role === "USER") return null

  return (
    <main
      className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-background px-[clamp(16px,2.1vw,32px)] py-6 max-[767px]:mt-1.5"
      aria-label="Workspace selector"
    >
      <PageHeader
        title="Module"
        description="Select a module to continue. Only workspaces available to your account are shown."
        className="justify-center text-center max-[560px]:items-center [&>div]:w-full [&>div>div]:justify-center [&>div>div>h1]:text-[clamp(28px,3vw,36px)] [&>div>p]:text-sm"
      />

      {modules.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No workspaces available"
          description="Your account does not currently have access to a workspace. Contact an administrator if you believe this is incorrect."
          size="lg"
          role="status"
          className="mt-6 max-w-[960px]"
        />
      ) : (
        <>
          <section
            aria-label="Available workspaces"
            className="grid w-full grid-cols-1 gap-3 py-6 min-[640px]:grid-cols-2 min-[1025px]:hidden"
          >
            {modules.map((module) => (
              <ModuleCard key={module.id} module={module} />
            ))}
          </section>
          {modules.length > 5 ? (
            <div className="-mx-[clamp(16px,2.1vw,32px)] hidden min-h-0 flex-1 min-[1025px]:flex">
              <ModuleCarousel modules={modules} />
            </div>
          ) : (
            <section
              aria-label="Available workspaces"
              className="mx-auto my-auto hidden w-full max-w-[1616px] shrink-0 py-6 min-[1025px]:block"
            >
              <div
                className="grid justify-center gap-5 px-1"
                style={{
                  gridTemplateColumns: `repeat(${modules.length}, minmax(0, 280px))`,
                }}
              >
                {modules.map((module) => (
                  <div key={module.id} className="min-w-0">
                    <ModuleCard module={module} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  )
}
