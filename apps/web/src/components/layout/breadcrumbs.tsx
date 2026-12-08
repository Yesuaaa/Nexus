"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useSearchParams } from "next/navigation"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { getWorkspaceModules } from "@/features/dashboard/model/workspace-modules"
import { staffPayrollNavigation } from "@/features/payroll/model/staff-payroll-navigation"
import {
  parseWorkspaceDirectoryState,
  serializeWorkspaceDirectoryState,
} from "@/features/project-workspace/model/workspace-directory-state"
import {
  getModuleLogsLabel,
  moduleRegistry,
} from "@/features/workspaces/model/module-registry"
import {
  getNavigationBreadcrumbs,
  type NavigationBreadcrumb,
} from "@/features/workspaces/model/navigation-breadcrumbs"
import { ChevronRightIcon, HomeIcon } from "./icons"
import { focusRing } from "./styles"

type BreadcrumbLabels = Record<string, string>
type BreadcrumbLabelContextValue = {
  labels: BreadcrumbLabels
  setLabel: (key: string, label: string | null) => void
}

const BreadcrumbLabelContext = createContext<BreadcrumbLabelContextValue>({
  labels: {},
  setLabel: () => undefined,
})

export function BreadcrumbLabelProvider({ children }: { children: ReactNode }) {
  const [labels, setLabels] = useState<BreadcrumbLabels>({})
  const setLabel = useCallback((key: string, label: string | null) => {
    setLabels((current) => {
      if (label) {
        if (current[key] === label) return current
        return { ...current, [key]: label }
      }
      if (!(key in current)) return current
      const remaining = { ...current }
      delete remaining[key]
      return remaining
    })
  }, [])
  const value = useMemo(() => ({ labels, setLabel }), [labels, setLabel])

  return (
    <BreadcrumbLabelContext value={value}>{children}</BreadcrumbLabelContext>
  )
}

export function useBreadcrumbLabel(key: string, label: string | undefined) {
  const { setLabel } = useContext(BreadcrumbLabelContext)

  useEffect(() => {
    setLabel(key, label ?? null)
    return () => setLabel(key, null)
  }, [key, label, setLabel])
}

const routeLabels: Record<string, string> = {
  attendance: "Attendance",
  "my-payroll": "My Payroll",
  payslips: "Payslips",
  concerns: "Concerns",
  my: "Check-Ins",
  adjustments: "Requests & Approvals",
  records: "Records",
  dashboard: "Dashboard",
  profile: "My Profile",
  "billing-logs": "Billing Logs",
  "billing-finance": "Billing & Finance",
  settings: "Settings",
  messages: "Messages",
  projects: "Projects",
  "project-workspace": "Project Workspace",
  "project-management": "Project Workspace",
  accounts: "Account Management",
  "project-showcase": "Project Showcase",
  departments: "Department Management",
  employees: "Employee Management",
  services: "Service",
  "booked-services": "Booked Services",
  "staff-workload": "Staff Workload",
  "request-inbox": "Request Inbox",
  "service-requests": "Booked Requests",
  "service-inquiries": "Guest Inquiries",
  help: "Help & Support",
  clients: "Client Management",
}

const contextualRouteLabels: Record<string, Record<string, string>> = {
  reports: { payroll: "Payroll Report", "cash-planning": "Cash Planning" },
  "my-payroll": { payslips: staffPayrollNavigation.payslips.label },
  module: {
    "project-management": moduleRegistry["project-management"].title,
    "people-hr": moduleRegistry["people-hr"].title,
    "attendance-monitoring": moduleRegistry["attendance-monitoring"].title,
  },
  "project-management": { logs: getModuleLogsLabel("project-management") },
  "service-operations": { logs: getModuleLogsLabel("service-operations") },
  "people-hr": { logs: getModuleLogsLabel("people-hr") },
  administration: { logs: "Administration Logs" },
  "attendance-monitoring": {
    logs: getModuleLogsLabel("attendance-monitoring"),
  },
  attendance: {
    my: "Check-Ins",
    "check-ins": "Check-Ins",
    records: "Records",
    adjustments: "Requests & Approvals",
    settings: "Policy Management",
    "time-logs": "Time Logs",
    requests: "Requests & Approvals",
    policies: "Policies",
  },
}

const managementOverviewRoutes: Record<
  string,
  { href: string; title: string }
> = {
  services: { href: "/services/overview", title: "Service Management" },
  employees: { href: "/employees/overview", title: "Employee Management" },
}

function labelFor(segment: string, parentSegment?: string) {
  const decoded = decodeURIComponent(segment)
  return (
    contextualRouteLabels[parentSegment?.toLowerCase() ?? ""]?.[
      decoded.toLowerCase()
    ] ??
    routeLabels[decoded.toLowerCase()] ??
    decoded
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  )
}

export function Breadcrumbs({ className = "" }: { className?: string }) {
  const pathname = usePathname()
  const account = usePortalAccount()
  const searchParams = useSearchParams()
  const { labels } = useContext(BreadcrumbLabelContext)
  const segments = pathname.split("/").filter(Boolean)
  const decodedSegments = segments.map(decodeURIComponent)
  const managementRoute =
    account.role !== "USER"
      ? managementOverviewRoutes[decodedSegments[0]]
      : undefined
  const isManagementPage =
    decodedSegments.length === 1 && Boolean(managementRoute)
  const isManagementOverviewPage =
    decodedSegments.length === 2 &&
    decodedSegments[1] === "overview" &&
    Boolean(managementRoute)
  const isServiceRequestOverviewPage =
    decodedSegments.length === 2 &&
    decodedSegments[0] === "module" &&
    decodedSegments[1] === "service-operations"
  const payrollWorkspace =
    decodedSegments[0] === "module" && decodedSegments[1] === "payroll"
      ? getWorkspaceModules(account).find(
          (module) => module.id === moduleRegistry.payroll.workspaceParent,
        )
      : undefined
  const isProjectManagementDepartmentProjects =
    decodedSegments.length === 4 &&
    decodedSegments[0] === "project-management" &&
    decodedSegments[1] === "departments" &&
    decodedSegments[3] === "projects"
  const isWorkspaceDetail =
    decodedSegments.length === 2 &&
    decodedSegments[0] === "project-workspace" &&
    decodedSegments[1] !== "new" &&
    decodedSegments[1] !== "overview"
  const directoryQuery = isWorkspaceDetail
    ? serializeWorkspaceDirectoryState(
        parseWorkspaceDirectoryState(
          new URLSearchParams(searchParams.toString()),
        ),
      )
    : ""

  const breadcrumbItems =
    getNavigationBreadcrumbs(pathname, account.role) ??
    segments.flatMap((segment, index): NavigationBreadcrumb[] => {
      if (isManagementOverviewPage && index === 0) return []
      const decodedSegment = decodedSegments[index]
      const projectManagementLabel =
        isProjectManagementDepartmentProjects && index === 1
          ? "Management"
          : isProjectManagementDepartmentProjects && index === 3
            ? "Project Workspaces"
            : undefined
      const label =
        (isManagementPage ? "Overview" : undefined) ??
        (index === 0 ? payrollWorkspace?.title : undefined) ??
        (isServiceRequestOverviewPage
          ? index === 0
            ? "Service"
            : "Request"
          : undefined) ??
        projectManagementLabel ??
        labels[segment] ??
        labels[decodedSegment] ??
        (index === 1 && (isWorkspaceDetail || segments[0] === "projects")
          ? "Project"
          : labelFor(segment, segments[index - 1]))
      const isDepartmentContext =
        isProjectManagementDepartmentProjects && index === 2
      const baseHref = `/${segments.slice(0, index + 1).join("/")}`
      const href =
        isManagementPage && managementRoute
          ? managementRoute.href
          : isServiceRequestOverviewPage && index === 0
            ? "/services"
            : index === 0 && payrollWorkspace?.href
              ? payrollWorkspace.href
              : isProjectManagementDepartmentProjects
                ? index === 0
                  ? "/project-management/overview"
                  : "/project-management"
                : index === 0 && directoryQuery
                  ? `${baseHref}?${directoryQuery}`
                  : baseHref
      return [{ label, href: isDepartmentContext ? undefined : href }]
    })

  return (
    <nav
      className={`min-w-0 overflow-hidden text-[13px] ${className}`}
      aria-label="Breadcrumb"
    >
      <ol className="flex min-w-0 list-none gap-[7px] p-0 whitespace-nowrap">
        <li className="flex min-w-0 items-center gap-[7px] text-[color:var(--portal-muted-foreground,#8a9ab3)]">
          <Link
            href={account.role === "USER" ? "/dashboard" : "/module"}
            className={`flex items-center gap-[5px] text-[color:var(--portal-secondary-text,#647a9c)] no-underline hover:text-[color:var(--portal-selected-text,#203a78)] ${focusRing}`}
          >
            <HomeIcon className="size-[18px]" strokeWidth={1.75} />
            <span className="max-[560px]:sr-only">Home</span>
          </Link>
        </li>
        {breadcrumbItems.map(({ label, href }, index) => {
          const isCurrent =
            index === breadcrumbItems.length - 1 && !isManagementPage
          return (
            <li
              key={`${index}-${href ?? label}`}
              // Phones show Home › current page only; middle levels would
              // otherwise squeeze into each other.
              className={`flex min-w-0 items-center gap-[7px] text-[color:var(--portal-muted-foreground,#8a9ab3)] ${isCurrent ? "" : "max-[560px]:hidden"}`}
            >
              <ChevronRightIcon
                className="size-[18px] flex-none"
                strokeWidth={1.75}
              />
              {isCurrent ? (
                <span
                  aria-current="page"
                  className="min-w-0 truncate font-semibold text-[color:var(--portal-selected-text,#253f8c)] max-[560px]:whitespace-normal max-[560px]:[overflow-wrap:anywhere]"
                >
                  {label}
                </span>
              ) : !href ? (
                <span className="block min-w-0 truncate text-[color:var(--portal-secondary-text,#647a9c)]">
                  {label}
                </span>
              ) : (
                <Link
                  href={href}
                  className={`block min-w-0 truncate text-[color:var(--portal-secondary-text,#647a9c)] no-underline hover:text-[color:var(--portal-selected-text,#203a78)] ${focusRing}`}
                >
                  {label}
                </Link>
              )}
            </li>
          )
        })}
        {isManagementPage && (
          <li className="flex min-w-0 items-center gap-[7px] text-[color:var(--portal-muted-foreground,#8a9ab3)]">
            <ChevronRightIcon
              className="size-[18px] flex-none"
              strokeWidth={1.75}
            />
            <span
              aria-current="page"
              className="min-w-0 truncate font-semibold text-[color:var(--portal-selected-text,#253f8c)] max-[560px]:whitespace-normal max-[560px]:[overflow-wrap:anywhere]"
            >
              {managementRoute?.title}
            </span>
          </li>
        )}
      </ol>
    </nav>
  )
}
