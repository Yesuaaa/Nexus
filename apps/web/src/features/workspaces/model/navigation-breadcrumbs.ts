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
  "/module/service-operations/logs": "Service Logs",
  "/module/project-management/logs": "Project Logs",
  "/module/people-hr/logs": "People & HR Logs",
  "/module/attendance-monitoring/logs": "Workforce Logs",
}

const billingBreadcrumbs: Record<string, NavigationBreadcrumb[]> = {
  "/billing-finance/overview": [{ label: "Overview" }],
  "/billing-finance/management/invoices": [
    { label: "Management", href: "/billing-finance/management" },
    { label: "Invoices" },
  ],
  "/billing-finance/management/payments": [
    { label: "Management", href: "/billing-finance/management" },
    { label: "Payments" },
  ],
  "/billing-finance/management/vendor-bills": [
    { label: "Management", href: "/billing-finance/management" },
    { label: "Vendor Bills" },
  ],
  "/billing-finance/management/recurring-billing": [
    { label: "Management", href: "/billing-finance/management" },
    { label: "Recurring Billing" },
  ],
  "/billing-finance/expenses": [
    { label: "Reports", href: "/billing-finance/reports" },
    { label: "Expenses" },
  ],
  "/billing-finance/reports/expense-summary": [
    { label: "Reports", href: "/billing-finance/reports" },
    { label: "Expenses" },
  ],
  "/billing-finance/reports/expenses/overview": [
    { label: "Billing & Finance" },
    { label: "Reports" },
    { label: "Expenses" },
    { label: "Overview" },
  ],
  "/billing-finance/reports/expenses/records": [
    { label: "Billing & Finance" },
    { label: "Reports" },
    { label: "Expenses" },
    { label: "Records" },
  ],
  "/billing-finance/reports/revenue": [
    { label: "Billing & Finance" },
    { label: "Reports" },
    { label: "Revenue" },
    { label: "Overview" },
  ],
  "/billing-finance/reports/revenue/records": [
    { label: "Billing & Finance" },
    { label: "Reports" },
    { label: "Revenue", href: "/billing-finance/reports/revenue" },
    { label: "Records" },
  ],
  "/billing-finance/reports/revenue/project-financial-performance": [
    { label: "Billing & Finance" },
    { label: "Reports" },
    { label: "Revenue", href: "/billing-finance/reports/revenue" },
    { label: "Project Financial Performance" },
  ],
  ...Object.fromEntries(
    ["Collections", "Receivables", "Payroll"].flatMap((label) => {
      const path = "/billing-finance/reports/" + label.toLowerCase()
      const parents = [{ label: "Billing & Finance" }, { label: "Reports" }]
      return [
        [path, [...parents, { label }, { label: "Overview" }]],
        [
          path + "/records",
          [...parents, { label, href: path }, { label: "Records" }],
        ],
      ]
    }),
  ),
  "/billing-finance/settings": [{ label: "Settings" }],
}

/** Display the navigation hierarchy instead of implementation URL folders. */
export function getNavigationBreadcrumbs(
  pathname: string,
  role: Account["role"],
): NavigationBreadcrumb[] | undefined {
  const workload = pathname.match(
    /^(\/staff-workload|\/module\/project-management\/workload)(\/overview)?$/,
  )
  if (workload) {
    const overview = `${workload[1]}/overview`
    return [
      { label: "Staff Workload", href: overview },
      { label: workload[2] ? "Overview" : "Management" },
    ]
  }
  if (role === "STAFF") {
    const overview = "/request-inbox/overview"
    if (pathname === overview || pathname === "/request-inbox") {
      return [
        { label: "Service", href: overview },
        { label: pathname === overview ? "Overview" : "Request" },
      ]
    }
  }

  if (role === "ADMIN" || role === "SUPERADMIN") {
    if (pathname === "/departments/overview") {
      return overviewBreadcrumbs("/departments/overview")
    }
    if (pathname === "/departments") {
      return overviewBreadcrumbs(
        "/departments/overview",
        "Department Management",
      )
    }
    if (billingBreadcrumbs[pathname]) return billingBreadcrumbs[pathname]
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
