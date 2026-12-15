import type { Account } from "../../auth/model/types.ts"
import { canAccessBilling } from "../../auth/model/permissions.ts"
import {
  billingWorkspacePages,
  canAccessRoute,
  payrollWorkspacePages,
} from "../../workspaces/model/route-policy.ts"
import {
  canAccessAdministrativeModules,
  getAdministrativeModuleEntries,
  moduleRegistry,
  type WorkspaceModuleId,
} from "../../workspaces/model/module-registry.ts"

export type WorkspaceModule = {
  id: WorkspaceModuleId
  title: string
  description: string
  href: string | null
  placeholder?: boolean
}

export function getWorkspaceModules(account: Account): WorkspaceModule[] {
  if (account.role === "USER" || !account.isActive || account.accountDeletedAt)
    return []

  const modules: WorkspaceModule[] = getAdministrativeModuleEntries(
    account,
    moduleRegistry,
  )
  function add(id: WorkspaceModuleId, href: string) {
    const module = moduleRegistry[id]
    if (module.implemented)
      modules.push({
        id,
        title: module.title,
        description: module.description,
        href,
      })
  }

  // Ordinary-role entry priorities and operational route checks remain unchanged.
  if (!canAccessAdministrativeModules(account)) {
    if (canAccessRoute(account, "/services"))
      add("service-operations", "/services")
    else if (canAccessRoute(account, "/request-inbox/overview"))
      add("service-operations", "/request-inbox/overview")
    else if (canAccessRoute(account, "/clients"))
      add("service-operations", "/clients")
    else if (canAccessRoute(account, "/service-inquiries"))
      add("service-operations", "/service-inquiries")

    if (canAccessRoute(account, "/project-workspace"))
      add("project-management", "/project-workspace")
    else if (canAccessRoute(account, "/projects"))
      add("project-management", "/projects")

    if (canAccessRoute(account, "/employees")) add("people-hr", "/employees")
    else if (canAccessRoute(account, "/departments"))
      add("people-hr", "/departments")
    else {
      const payroll = payrollWorkspacePages.find((href) =>
        canAccessRoute(account, href),
      )
      if (payroll) add("people-hr", payroll)
    }

    if (canAccessRoute(account, "/attendance/check-ins"))
      add(
        "attendance-monitoring",
        canAccessRoute(account, "/attendance/time-logs/overview")
          ? "/attendance/overview"
          : "/attendance/check-ins",
      )
    else if (canAccessRoute(account, "/my-payroll"))
      add(
        moduleRegistry["my-payroll"].workspaceParent as WorkspaceModuleId,
        "/my-payroll",
      )
    if (canAccessRoute(account, "/accounts")) add("administration", "/accounts")
    if (canAccessBilling(account)) {
      const billing = Object.keys(billingWorkspacePages).find((href) =>
        canAccessRoute(account, href),
      )
      if (billing) add("billing-finance", billing)
    }
  }

  if (modules.length > 0)
    for (const id of Object.keys(moduleRegistry) as WorkspaceModuleId[]) {
      const module = moduleRegistry[id]
      if (!module.implemented)
        modules.push({
          id,
          title: module.title,
          description: module.description,
          href: null,
          placeholder: true,
        })
    }
  const administration = modules.find(({ id }) => id === "administration")
  return administration
    ? [...modules.filter(({ id }) => id !== "administration"), administration]
    : modules
}
