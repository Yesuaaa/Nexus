import type { Account } from "@/features/auth/model/types"
import { attendanceNavigation } from "@/features/attendance/model/navigation"
import { staffPayrollNavigation } from "@/features/payroll/model/staff-payroll-navigation"

export type NavigationBreadcrumb = {
  label: string
  href?: string
}

function sectionBreadcrumbs(
  section: string,
  overviewHref: string,
  page: string,
): NavigationBreadcrumb[] {
  return [{ label: section, href: overviewHref }, { label: page }]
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
  "/billing-finance/overview": [
    { label: "Billing & Finance", href: "/billing-finance/overview" },
    { label: "Overview" },
  ],
  "/billing-finance/management/invoices": [
    { label: "Billing & Finance", href: "/billing-finance/overview" },
    { label: "Management", href: "/billing-finance/management" },
    { label: "Invoices" },
  ],
  "/billing-finance/management/payments": [
    { label: "Billing & Finance", href: "/billing-finance/overview" },
    { label: "Management", href: "/billing-finance/management" },
    { label: "Payments" },
  ],
  "/billing-finance/management/vendor-bills": [
    { label: "Billing & Finance", href: "/billing-finance/overview" },
    { label: "Management", href: "/billing-finance/management" },
    { label: "Vendor Bills" },
  ],
  "/billing-finance/management/recurring-billing": [
    { label: "Billing & Finance", href: "/billing-finance/overview" },
    { label: "Management", href: "/billing-finance/management" },
    { label: "Recurring Bill" },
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
    { label: "Reports" },
    { label: "Expenses", href: "/billing-finance/reports/expenses/overview" },
    { label: "Overview" },
  ],
  "/billing-finance/reports/expenses/records": [
    { label: "Reports" },
    { label: "Expenses", href: "/billing-finance/reports/expenses/overview" },
    { label: "Records" },
  ],
  "/billing-finance/reports/revenue": [
    { label: "Reports" },
    { label: "Revenue", href: "/billing-finance/reports/revenue" },
    { label: "Overview" },
  ],
  "/billing-finance/reports/revenue/records": [
    { label: "Reports" },
    { label: "Revenue", href: "/billing-finance/reports/revenue" },
    { label: "Records" },
  ],
  "/billing-finance/reports/revenue/project-financial-performance": [
    { label: "Reports" },
    { label: "Revenue", href: "/billing-finance/reports/revenue" },
    { label: "Projects" },
  ],
  ...Object.fromEntries(
    ["Collections", "Receivables", "Payroll"].flatMap((label) => {
      const path = "/billing-finance/reports/" + label.toLowerCase()
      const parents = [{ label: "Reports" }]
      return [
        [path, [...parents, { label, href: path }, { label: "Overview" }]],
        [
          path + "/records",
          [...parents, { label, href: path }, { label: "Records" }],
        ],
      ]
    }),
  ),
  "/billing-finance/reports/cash-planning": [
    { label: "Reports" },
    { label: "Cash Planning" },
  ],
  "/billing-finance/settings": [{ label: "Settings" }],
}

/** Display the navigation hierarchy instead of implementation URL folders. */
export function getNavigationBreadcrumbs(
  pathname: string,
  role: Account["role"],
  searchParams?: Pick<URLSearchParams, "get">,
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

  const payrollPage = Object.values(staffPayrollNavigation).find(
    (page) => page.href === pathname,
  )
  if (payrollPage) {
    return [
      { label: "My Payroll", href: staffPayrollNavigation.overview.href },
      { label: payrollPage.label },
    ]
  }

  if (pathname === "/messages") {
    if (searchParams?.get("mode") === "internal")
      return [{ label: "Internal Messages" }]
    if (searchParams?.get("mode") === "inquiry") return [{ label: "Inquiry" }]
  }

  if (pathname === "/module/administration/logs")
    return [{ label: "Administration Logs" }]

  for (const base of ["/project-management", "/project-workspace"]) {
    if (pathname === `${base}/overview` || pathname === base) {
      return [
        { label: "Project Workspace", href: `${base}/overview` },
        { label: pathname === base ? "Management" : "Overview" },
      ]
    }
  }

  if (role !== "USER") {
    for (const [base, label] of [
      ["/services", "Service"],
      ["/departments", "Department"],
      ["/employees", "Employee"],
    ] as const) {
      if (pathname === base || pathname === `${base}/overview`) {
        return sectionBreadcrumbs(
          label,
          `${base}/overview`,
          pathname === base ? "Management" : "Overview",
        )
      }
    }
    if (pathname === "/module/service-operations") {
      return sectionBreadcrumbs("Service", "/services/overview", "Request")
    }
    for (const group of attendanceNavigation) {
      const link = group.links.find((item) => item.href === pathname)
      if (link) {
        return sectionBreadcrumbs(
          group.id === "attendance-requests"
            ? "Request & Approval"
            : group.label,
          group.links[0].href,
          link.id === "attendance-my" ? "Check-ins" : link.label,
        )
      }
    }
    if (pathname === "/attendance/audit") return [{ label: "Audit Trail" }]
    if (pathname === "/module/payroll") {
      return sectionBreadcrumbs("Payroll", "/module/payroll", "Overview")
    }
    if (pathname === "/module/payroll/compensation/overview") {
      return sectionBreadcrumbs(
        "Compensation",
        "/module/payroll/compensation",
        "Overview",
      )
    }
    const disbursementPage = pathname.match(
      /^\/module\/payroll\/disbursements\/(overview|batches|destinations)$/,
    )?.[1]
    if (disbursementPage) {
      return [
        { label: "Payroll", href: "/module/payroll" },
        {
          label: "Disbursements",
          href: "/module/payroll/disbursements/batches",
        },
        {
          label:
            disbursementPage === "overview"
              ? "Overview"
              : disbursementPage === "batches"
                ? "Batches"
                : "Payout Destinations",
        },
      ]
    }
    const reconciliationPage = pathname.match(
      /^\/module\/payroll\/reconciliation\/(overview|employees|exceptions)$/,
    )?.[1]
    if (reconciliationPage) {
      const query = new URLSearchParams()
      const run = searchParams?.get("run")
      const revision = searchParams?.get("revision")
      if (run) query.set("run", run)
      if (revision) query.set("revision", revision)
      return [
        { label: "Payroll", href: "/module/payroll" },
        {
          label: "Reconciliation",
          href:
            "/module/payroll/reconciliation/employees" +
            (query.size ? `?${query}` : ""),
        },
        {
          label:
            reconciliationPage === "overview"
              ? "Overview"
              : reconciliationPage === "employees"
                ? "Employees"
                : "Exceptions",
        },
      ]
    }
    const settingsPage = pathname.match(
      /^\/module\/payroll\/settings\/(schedule|overtime-premium|payslips|disbursements|readiness|audit-history)$/,
    )?.[1]
    if (settingsPage) {
      const labels: Record<string, string> = {
        schedule: "Schedule",
        "overtime-premium": "Overtime and pay differentials",
        payslips: "Payslips",
        disbursements: "Disbursements",
        readiness: "Readiness",
        "audit-history": "Audit History",
      }
      return [
        { label: "Payroll", href: "/module/payroll" },
        { label: "Settings", href: "/module/payroll/settings/schedule" },
        { label: labels[settingsPage] },
      ]
    }
    const payrollTab = pathname.match(/^\/module\/payroll\/([^/]+)$/)?.[1]
    if (payrollTab && payrollLabels[payrollTab]) {
      return sectionBreadcrumbs(
        "Payroll",
        "/module/payroll",
        payrollLabels[payrollTab],
      )
    }
  }

  if (role === "ADMIN" || role === "SUPERADMIN") {
    if (billingBreadcrumbs[pathname]) return billingBreadcrumbs[pathname]
  }

  if (role === "SUPERADMIN") {
    const pageLabel = superadminPageLabels[pathname]
    if (pageLabel) return [{ label: pageLabel }]
  }
}
