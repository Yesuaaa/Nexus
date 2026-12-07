import type { Account } from "@/features/auth/model/types"
import { attendanceNavigation } from "@/features/attendance/model/navigation"

export type NavigationBreadcrumb = {
  label: string
  href?: string
}

function overviewBreadcrumbs(
  overviewHref: string,
  label?: string,
): NavigationBreadcrumb[] {
  return label
    ? [{ label: "Overview", href: overviewHref }, { label }]
    : [{ label: "Overview" }]
}

const payrollLabels: Record<string, string> = {
  runs: "Payroll Runs",
  compensation: "Compensation",
  approvals: "Approvals",
  disbursements: "Disbursements",
  reconciliation: "Reconciliation",
  payslips: "Payslips & History",
  reports: "Reports",
  settings: "Settings",
}

const superadminPageLabels: Record<string, string> = {
  "/staff-workload": "Workload",
  "/module/service-operations/workload": "Workload",
  "/module/service-operations/logs": "Service Logs",
  "/module/project-management/logs": "Project Logs",
  "/module/people-hr/logs": "People & HR Logs",
  "/module/attendance-monitoring/logs": "Workforce Logs",
}

/** Display the navigation hierarchy instead of implementation URL folders. */
export function getNavigationBreadcrumbs(
  pathname: string,
  role: Account["role"],
): NavigationBreadcrumb[] | undefined {
  if (role === "ADMIN" || role === "SUPERADMIN") {
    const expenseTab = pathname.match(
      /^\/billing-finance\/reports\/expenses\/(overview|records)$/,
    )?.[1]
    if (expenseTab) {
      return [
        { label: "Billing & Finance" },
        { label: "Reports" },
        { label: "Expenses" },
        { label: expenseTab === "overview" ? "Overview" : "Records" },
      ]
    }
    for (const group of attendanceNavigation) {
      const link = group.links.find((item) => item.href === pathname)
      if (link) {
        const overviewHref = group.links[0].href
        return overviewBreadcrumbs(
          overviewHref,
          link.href === overviewHref ? undefined : link.label,
        )
      }
    }
    if (pathname === "/attendance/audit") return [{ label: "Audit" }]
    if (pathname === "/module/payroll") {
      return overviewBreadcrumbs("/module/payroll")
    }
    const payrollTab = pathname.match(/^\/module\/payroll\/([^/]+)$/)?.[1]
    if (payrollTab && payrollLabels[payrollTab]) {
      return overviewBreadcrumbs("/module/payroll", payrollLabels[payrollTab])
    }
  }

  if (role === "SUPERADMIN") {
    const pageLabel = superadminPageLabels[pathname]
    if (pageLabel) return [{ label: pageLabel }]

    for (const base of ["/project-management", "/project-workspace"]) {
      if (pathname === `${base}/overview`) {
        return overviewBreadcrumbs(`${base}/overview`)
      }
      if (pathname === base) {
        return overviewBreadcrumbs(`${base}/overview`, "Project Workspace")
      }
    }
  }
}
