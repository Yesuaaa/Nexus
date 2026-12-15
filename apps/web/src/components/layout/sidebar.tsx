"use client"

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { readWorkspaceMessageContext } from "@/features/request-conversations/model/workspace-messages"
import {
  Banknote,
  CalendarDays,
  Clock3,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Contact,
  FolderKanban,
  Gauge,
  History,
  Images,
  Inbox,
  Landmark,
  ListChecks,
  MessageCircleMore,
  MessageSquareText,
  MessageSquare,
  MessagesSquare,
  MoveLeft,
  Settings,
  UsersRound,
  WalletCards,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuArrow,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { usePreferences } from "@/features/settings/providers/preferences-provider"
import type { Account } from "@/features/auth/model/types"
import { inquiryChatHref } from "@/features/inquiry-conversations/api/inquiry-conversations-api"
import {
  canAccessRequestInbox,
  canAccessProjectWorkspace,
  canCreateProjectWorkspace,
} from "@/features/auth/model/permissions"
import {
  findRoutePolicy,
  getNavigationLabel,
  getNavigationPolicies,
  isNavigationActive,
  workspaceModuleLabels,
  canAccessRoute,
  type RoutePolicy,
  type RoutePolicyId,
} from "@/features/workspaces/model/route-policy"
import { attendanceNavigation } from "@/features/attendance/model/navigation"
import { staffPayrollNavigation } from "@/features/payroll/model/staff-payroll-navigation"
import { useWorkspaceModuleId } from "@/features/workspaces/providers/workspace-provider"
import {
  ClientProjectSidebarLinks,
  ProjectWorkspaceSidebarLinks,
  StaffProjectSidebarLinks,
} from "@/features/projects/components/client-project-sidebar-links"
import { Pill } from "@/components/ui/pill"

import { focusRing, iconButtonClass } from "./styles"
import {
  SidebarLink,
  SidebarRowIcon as RowIcon,
  SidebarTooltip as CollapsedTooltip,
  sidebarActiveRowClass as activeRowClass,
  sidebarCollapsedRowClass as collapsedRowClass,
  sidebarRowClass as rowClass,
  type SidebarIcon as NavIcon,
} from "./sidebar-link"
import {
  AccountsIcon,
  CloseIcon,
  DashboardIcon,
  DepartmentIcon,
  PanelIcon,
  ServiceIcon,
} from "./icons"

const accessLabels: Record<Account["role"], string> = {
  USER: "CLIENT ACCESS",
  STAFF: "STAFF ACCESS",
  ADMIN: "ADMIN ACCESS",
  SUPERADMIN: "SUPERADMIN ACCESS",
}

const navigationIcons: Partial<Record<RoutePolicyId, NavIcon>> = {
  dashboard: DashboardIcon,
  accounts: AccountsIcon,
  "project-showcase": Images,
  clients: Contact,
  departments: DepartmentIcon,
  services: ServiceIcon,
  "service-inquiries": Inbox,
  "service-requests": ClipboardList,
  "module-service-operations": ClipboardList,
  calendar: CalendarDays,
  projects: FolderKanban,
  "project-workspace": FolderKanban,
  "request-inbox": Inbox,
  help: CircleHelp,
  employees: UsersRound,
  "staff-workload": Gauge,
  "staff-my-payroll": WalletCards,
  "administrative-workload": Gauge,
  "service-operation-logs": History,
  "project-management-logs": History,
  "people-hr-logs": History,
  "workforce-compliance-logs": History,
  "administration-logs": History,
  "attendance-audit": History,
}

function SidebarNavigationLink({
  policy,
  account,
  pathname,
  collapsed,
  onNavigate,
  labelOverride,
}: {
  policy: RoutePolicy
  account: Account
  pathname: string
  collapsed: boolean
  onNavigate: () => void
  labelOverride?: string
}) {
  const navigation = policy.navigation
  if (!navigation) return null
  const label = labelOverride ?? getNavigationLabel(policy, account)
  const active = isNavigationActive(policy, pathname)
  const href =
    typeof navigation.href === "function"
      ? navigation.href(account)
      : navigation.href
  const currentPolicy = findRoutePolicy(pathname)
  const transitionTypes =
    policy.moduleId === "service-operations" &&
    currentPolicy?.moduleId === "service-operations" &&
    href !== pathname
      ? [href.endsWith("/overview") ? "nav-back" : "nav-forward"]
      : undefined

  return (
    <SidebarLink
      href={href}
      transitionTypes={transitionTypes}
      label={label}
      icon={navigationIcons[policy.id]}
      active={active}
      collapsed={collapsed}
      onNavigate={onNavigate}
    />
  )
}

/** A module with an Overview (cards & stats) and its main data table. */
type NavGroup = {
  kind: "group"
  overviewHref?: string
  label: string
  icon?: NavIcon
  visible: (account: Account) => boolean
  subgroups?: NavGroup[]
  subgroupFirst?: boolean
  links: {
    href: string
    label: string
    ariaLabel?: string
    navigationHref?: string
    match?: (pathname: string) => boolean
    disabled?: boolean
  }[]
}

function isGroupLinkActive(link: NavGroup["links"][number], pathname: string) {
  return link.match?.(pathname) ?? link.href === pathname
}

function groupLinks(group: NavGroup): NavGroup["links"] {
  const nested = group.subgroups?.flatMap(groupLinks) ?? []
  return group.subgroupFirst
    ? [...nested, ...group.links]
    : [...group.links, ...nested]
}

/**
 * "Departments" → Overview (/departments/overview) and Management
 * (/departments). Short visible labels keep the compact sidebar untruncated;
 * the links' accessible names spell out the module ("Department Management").
 */
function moduleGroup(
  label: string,
  singular: string,
  icon: NavIcon,
  base: string,
  visible: (account: Account) => boolean,
): NavGroup {
  return {
    kind: "group",
    label,
    icon,
    visible,
    links: [
      {
        href: `${base}/overview`,
        label: "Overview",
        ariaLabel: `${singular} overview`,
      },
      {
        href: base,
        label: "Management",
        ariaLabel: `${singular} Management`,
      },
    ],
  }
}

function payrollModuleGroup(visible: (account: Account) => boolean): NavGroup {
  return {
    kind: "group",
    label: "Payroll",
    icon: WalletCards,
    visible,
    links: [
      {
        href: "/module/payroll",
        label: "Overview",
        ariaLabel: "Payroll overview",
      },
      { href: "/module/payroll/runs", label: "Payroll Runs" },
      {
        href: "/module/payroll/compensation",
        label: "Compensation",
      },
      {
        href: "/module/payroll/approvals",
        label: "Approvals",
      },
      {
        href: "/module/payroll/payslips",
        label: "Payslips & History",
      },
      { href: "/module/payroll/reports", label: "Reports" },
    ],
    subgroups: [
      {
        kind: "group",
        label: "Disbursements",
        icon: Landmark,
        visible,
        links: [
          {
            href: "/module/payroll/disbursements/overview",
            label: "Overview",
            ariaLabel: "Disbursements overview",
          },
          {
            href: "/module/payroll/disbursements/batches",
            label: "Batches",
            ariaLabel: "Disbursement Batches",
          },
          {
            href: "/module/payroll/disbursements/destinations",
            label: "Payout Destinations",
            ariaLabel: "Disbursement Payout Destinations",
          },
          {
            href: "/module/payroll/disbursements/bank-formats",
            label: "Bank Formats",
          },
        ],
      },
      {
        kind: "group",
        label: "Reconciliation",
        icon: ListChecks,
        visible,
        links: [
          {
            href: "/module/payroll/reconciliation/overview",
            label: "Overview",
            ariaLabel: "Reconciliation overview",
          },
          {
            href: "/module/payroll/reconciliation/employees",
            label: "Employees",
            ariaLabel: "Reconciliation Employees",
          },
          {
            href: "/module/payroll/reconciliation/exceptions",
            label: "Exceptions",
            ariaLabel: "Reconciliation Exceptions",
          },
        ],
      },
      {
        kind: "group",
        label: "Settings",
        icon: Settings,
        visible,
        links: [
          {
            href: "/module/payroll/settings/schedule",
            label: "Schedule",
            ariaLabel: "Payroll settings Schedule",
          },
          {
            href: "/module/payroll/settings/overtime-premium",
            label: "Overtime and pay differentials",
          },
          {
            href: "/module/payroll/settings/payslips",
            label: "Payslips",
            ariaLabel: "Payroll settings Payslips",
          },
          {
            href: "/module/payroll/settings/disbursements",
            label: "Disbursements",
            ariaLabel: "Payroll settings Disbursements",
          },
          {
            href: "/module/payroll/settings/readiness",
            label: "Readiness",
            ariaLabel: "Payroll settings Readiness",
          },
          {
            href: "/module/payroll/settings/audit-history",
            label: "Audit History",
            ariaLabel: "Payroll settings Audit History",
          },
        ],
      },
    ],
  }
}

const administrativeRequestsPath = "/module/service-operations"

function requestGroup(account: Account): NavGroup {
  const departmentHead = canAccessRequestInbox(account)
  const links: NavGroup["links"] = []
  if (canAccessRoute(account, administrativeRequestsPath)) {
    links.push({
      href: administrativeRequestsPath,
      label: "Overview",
      ariaLabel: "Request overview",
    })
  }
  if (canAccessRoute(account, "/request-inbox/overview")) {
    links.push({
      href: "/request-inbox/overview",
      label: "Overview",
      ariaLabel: "Request overview",
    })
  }
  if (canAccessRoute(account, "/request-inbox")) {
    links.push({
      href: "/request-inbox",
      label: "Request",
      ariaLabel: "Request Inbox",
    })
  }
  return {
    kind: "group",
    label: departmentHead ? "Service" : "Request",
    icon: departmentHead ? ServiceIcon : Inbox,
    visible: () => links.length > 0,
    links,
  }
}

type RowProps = {
  pathname: string
  collapsed: boolean
  onNavigate: () => void
}

/**
 * Within a module, Overview → Management slides forward and back again
 * (see ModuleTransition); jumps between modules switch without a slide.
 */
function groupTransition(
  group: NavGroup,
  href: string,
  pathname: string,
): string[] | undefined {
  const inGroup = groupLinks(group).some((link) =>
    isGroupLinkActive(link, pathname),
  )
  const currentPolicy = findRoutePolicy(pathname)
  const isServiceOperationsGroup =
    (group.label === "Services" || group.label === "Request") &&
    currentPolicy?.moduleId === "service-operations"
  if ((!inGroup && !isServiceOperationsGroup) || href === pathname)
    return undefined
  return [href.endsWith("/overview") ? "nav-back" : "nav-forward"]
}

/** Expandable group: a toggle row and its indented sub-links. */
function GroupDisclosure({
  group,
  pathname,
  open,
  onToggle,
  onNavigate,
}: Omit<RowProps, "collapsed"> & {
  group: NavGroup
  open: boolean
  onToggle: () => void
}) {
  const panelId = useId()
  const [nested, setNested] = useState<{
    pathname: string
    group: string | null
  } | null>(null)
  const groupActive = groupLinks(group).some((link) =>
    isGroupLinkActive(link, pathname),
  )
  const subgroups = group.subgroups?.map((subgroup) => {
    const open =
      nested?.pathname === pathname
        ? nested.group === subgroup.label
        : groupLinks(subgroup).some((link) => isGroupLinkActive(link, pathname))
    return (
      <GroupDisclosure
        key={subgroup.label}
        group={subgroup}
        pathname={pathname}
        open={open}
        onToggle={() =>
          setNested({ pathname, group: open ? null : subgroup.label })
        }
        onNavigate={onNavigate}
      />
    )
  })
  return (
    <div className="min-w-0">
      {group.overviewHref ? (
        <div className="flex min-w-0 items-center rounded-lg transition-colors duration-150 hover:bg-[var(--portal-sidebar-hover,#eef3f7)] motion-reduce:transition-none">
          <Link
            href={group.overviewHref}
            onClick={onNavigate}
            transitionTypes={groupTransition(
              group,
              group.overviewHref,
              pathname,
            )}
            className={cn(
              rowClass,
              focusRing,
              "min-w-0 flex-1 hover:bg-transparent",
              groupActive && "text-[color:var(--portal-selected-text,#203f8c)]",
            )}
          >
            {group.icon && <RowIcon icon={group.icon} active={groupActive} />}
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
          </Link>
          <button
            type="button"
            aria-label={`${open ? "Collapse" : "Expand"} ${group.label} menu`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={onToggle}
            className={cn(
              "flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg",
              focusRing,
            )}
          >
            <ChevronDown
              className={cn(
                "size-3.5 text-[color:var(--portal-muted-foreground,#9aa4b5)]",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn(
            rowClass,
            focusRing,
            groupActive &&
              "text-[color:var(--portal-selected-text,#203f8c)] hover:text-[color:var(--portal-selected-text,#203f8c)]",
          )}
        >
          {group.icon && <RowIcon icon={group.icon} active={groupActive} />}
          <span className="min-w-0 flex-1 truncate">{group.label}</span>
          <ChevronDown
            className={cn(
              "size-3.5 flex-none text-[color:var(--portal-muted-foreground,#9aa4b5)] transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      )}
      <div
        id={panelId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mt-0.5 mb-1 ml-[19px] grid gap-0.5 border-l border-[color:var(--portal-border,#e6e9ee)] pl-2">
            {group.subgroupFirst && subgroups}
            {group.links.map((link) => {
              const active = isGroupLinkActive(link, pathname)
              const className = cn(
                rowClass,
                "h-8 px-2.5 text-[12.5px]",
                active && activeRowClass,
              )
              if (link.disabled)
                return (
                  <span
                    key={link.href}
                    className={cn(
                      className,
                      "cursor-default text-[color:var(--portal-muted-foreground,#8a94a6)] hover:bg-transparent hover:text-[color:var(--portal-muted-foreground,#8a94a6)]",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {link.label}
                    </span>
                    <Pill tone="neutral">Coming soon</Pill>
                  </span>
                )
              return (
                <Link
                  key={link.href}
                  href={link.navigationHref ?? link.href}
                  transitionTypes={groupTransition(group, link.href, pathname)}
                  aria-label={link.ariaLabel}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(className, focusRing)}
                >
                  <span className="min-w-0 truncate">{link.label}</span>
                </Link>
              )
            })}
            {!group.subgroupFirst && subgroups}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Collapsed desktop sidebar: the group icon opens its links to the right. */
function GroupFlyout({
  group,
  pathname,
  onNavigate,
}: Omit<RowProps, "collapsed"> & { group: NavGroup }) {
  const [open, setOpen] = useState(false)
  const groupActive = groupLinks(group).some((link) =>
    isGroupLinkActive(link, pathname),
  )
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={group.label}
          className={cn(
            rowClass,
            "group relative",
            focusRing,
            collapsedRowClass,
            groupActive && activeRowClass,
          )}
        >
          {group.icon && <RowIcon icon={group.icon} active={groupActive} />}
          {!open && <CollapsedTooltip>{group.label}</CollapsedTooltip>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={12}
        className="min-w-[184px] overflow-visible rounded-lg border-[color:var(--portal-border,#e3e7ed)] p-1"
      >
        <DropdownMenuArrow
          width={12}
          height={6}
          className="-translate-y-px fill-[var(--portal-elevated,var(--background))]"
        />
        <div className="max-h-[calc(var(--radix-dropdown-menu-content-available-height)-0.5rem)] overflow-y-auto [&>[role=menuitem]~[role=menuitem]]:mt-1">
          <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px] font-semibold text-[color:var(--portal-muted-foreground,#8a94a6)]">
            {group.label}
          </DropdownMenuLabel>
          {groupLinks(group).map((link) => {
            const active = isGroupLinkActive(link, pathname)
            if (link.disabled)
              return (
                <DropdownMenuItem
                  key={link.href}
                  disabled
                  className="rounded-md px-2 py-1.5 text-[13px] text-[color:var(--portal-muted-foreground,#6f7b8e)]"
                >
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate">
                      {group.subgroups
                        ? (link.ariaLabel ?? link.label)
                        : link.label}
                    </span>
                    <Pill tone="neutral">Coming soon</Pill>
                  </span>
                </DropdownMenuItem>
              )
            return (
              <DropdownMenuItem
                key={link.href}
                asChild
                className={cn(
                  "cursor-pointer rounded-md px-2 py-1.5 text-[13px] text-[color:var(--portal-secondary-text,#3b4658)] focus:bg-[var(--portal-sidebar-hover,#eef3f7)] focus:text-[color:var(--portal-foreground,#182235)]",
                  active &&
                    cn(
                      activeRowClass,
                      "focus:bg-[var(--portal-skeleton,#e8eef2)] focus:text-[color:var(--portal-selected-text,#203f8c)]",
                    ),
                )}
              >
                <Link
                  href={link.navigationHref ?? link.href}
                  transitionTypes={groupTransition(group, link.href, pathname)}
                  aria-label={link.ariaLabel}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                >
                  {group.subgroups
                    ? (link.ariaLabel ?? link.label)
                    : link.label}
                </Link>
              </DropdownMenuItem>
            )
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Sidebar({
  inquiryUnreadCount,
  account,
  collapsed,
  drawerOpen,
  onToggleCollapse,
  onCloseDrawer,
}: {
  inquiryUnreadCount: number
  account: Account
  collapsed: boolean
  drawerOpen: boolean
  onToggleCollapse: () => void
  onCloseDrawer: () => void
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { appearance } = usePreferences()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (drawerOpen) closeButtonRef.current?.focus()
  }, [drawerOpen])
  const showRequestsUnderService =
    account.role === "SUPERADMIN" &&
    canAccessRoute(account, "/services") &&
    canAccessRoute(account, administrativeRequestsPath)
  // Groups follow the current page until the user toggles one. Once toggled,
  // the accordion keeps only the selected group open until navigation changes.
  const [openGroupState, setOpenGroupState] = useState<{
    pathname: string
    group: string | null
  } | null>(null)
  const openGroup =
    openGroupState?.pathname === pathname ? openGroupState.group : undefined
  function renderGroup(group: NavGroup) {
    const open =
      openGroup === undefined
        ? groupLinks(group).some((link) => isGroupLinkActive(link, pathname))
        : openGroup === group.label
    const disclosure = (
      <GroupDisclosure
        group={group}
        pathname={pathname}
        open={open}
        onToggle={() =>
          setOpenGroupState({
            pathname,
            group: open ? null : group.label,
          })
        }
        onNavigate={onCloseDrawer}
      />
    )
    if (!collapsed)
      return (
        <div key={group.label} className="min-w-0">
          {disclosure}
        </div>
      )
    // Collapsed applies to desktop only; the phone drawer always shows labels.
    return (
      <div key={group.label} className="grid min-w-0">
        <div className="grid max-[767px]:hidden">
          <GroupFlyout
            group={group}
            pathname={pathname}
            onNavigate={onCloseDrawer}
          />
        </div>
        <div className="hidden max-[767px]:block">{disclosure}</div>
      </div>
    )
  }

  function renderPolicy(policy: RoutePolicy) {
    if (
      policy.id === "staff-workload" ||
      policy.id === "administrative-workload"
    ) {
      return renderGroup(
        moduleGroup(
          "Staff Workload",
          "Staff Workload",
          Gauge,
          policy.match.path,
          policy.canAccess,
        ),
      )
    }
    if (policy.id === "accounts")
      return renderGroup({
        kind: "group",
        label: "Account Management",
        icon: AccountsIcon,
        visible: policy.canAccess,
        links: [
          { href: "/accounts/clients", label: "Client Management" },
          { href: "/accounts/employees", label: "Employee Management" },
        ],
      })
    if (policy.id === "module-billing-pages") {
      const root = "/billing-finance"
      const link = (href: string, label: string) => ({
        href: `${root}/${href}`,
        label,
      })
      const reportRecords = (overviewPath: string) => {
        const records = link(overviewPath + "/records", "Records")
        if (pathname !== root + "/" + overviewPath || !searchParams.size)
          return records
        return {
          ...records,
          navigationHref: records.href + "?" + searchParams.toString(),
        }
      }
      const groups: NavGroup[] = [
        {
          kind: "group",
          label: "Billing & Finance",
          icon: ClipboardList,
          visible: policy.canAccess,
          links: [link("overview", "Overview")],
          subgroups: [
            {
              kind: "group",
              label: "Management",
              visible: policy.canAccess,
              links: [
                link("management/invoices", "Invoices"),
                link("management/payments", "Payments"),
                link("management/vendor-bills", "Vendor Bills"),
                link("management/recurring-billing", "Recurring Billing"),
              ],
            },
          ],
        },
        {
          kind: "group",
          label: "Reports",
          icon: Gauge,
          visible: policy.canAccess,
          subgroupFirst: true,
          subgroups: [
            {
              kind: "group",
              label: "Expenses",
              visible: policy.canAccess,
              links: [
                {
                  ...link("reports/expenses/overview", "Overview"),
                  ariaLabel: "Expense Overview",
                },
                {
                  ...link("reports/expenses/records", "Records"),
                  ariaLabel: "Expense Records",
                },
              ],
            },
            {
              kind: "group",
              label: "Revenue",
              visible: policy.canAccess,
              links: [
                {
                  ...link("reports/revenue", "Overview"),
                  ariaLabel: "Revenue Overview",
                },
                {
                  ...reportRecords("reports/revenue"),
                  ariaLabel: "Revenue Records",
                },
                link(
                  "reports/revenue/project-financial-performance",
                  "Projects",
                ),
              ],
            },
            ...(["Collections", "Receivables", "Payroll"] as const).map(
              (label): NavGroup => {
                const path = "reports/" + label.toLowerCase()
                return {
                  kind: "group",
                  label,
                  visible: policy.canAccess,
                  links: [
                    {
                      ...link(path, "Overview"),
                      ariaLabel: label + " Overview",
                    },
                    {
                      ...reportRecords(path),
                      ariaLabel: label + " Records",
                    },
                  ],
                }
              },
            ),
          ],
          links: [link("reports/cash-planning", "Cash Planning")],
        },
      ]
      return (
        <div key={policy.id}>
          {groups
            .map((group) => ({
              ...group,
              links: group.links.filter((item) =>
                canAccessRoute(account, item.href),
              ),
              subgroups: group.subgroups
                ?.map((subgroup) => ({
                  ...subgroup,
                  links: subgroup.links.filter((item) =>
                    canAccessRoute(account, item.href),
                  ),
                }))
                .filter((subgroup) => subgroup.links.length),
            }))
            .filter((group) => groupLinks(group).length)
            .map(renderGroup)}
          {canAccessRoute(account, root + "/settings") && (
            <SidebarLink
              href={root + "/settings"}
              label="Settings"
              icon={Settings}
              active={pathname === root + "/settings"}
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
            />
          )}
        </div>
      )
    }
    if (policy.id === "module-payroll") {
      const group = payrollModuleGroup(policy.canAccess)
      const selectedRun = pathname.startsWith("/module/payroll/reconciliation")
        ? searchParams.get("run")
        : null
      if (selectedRun) {
        const reconciliationQuery = new URLSearchParams({ run: selectedRun })
        const revision = searchParams.get("revision")
        if (revision) reconciliationQuery.set("revision", revision)
        const reconciliation = group.subgroups?.find(
          (item) => item.label === "Reconciliation",
        )
        if (reconciliation)
          reconciliation.links = reconciliation.links.map((link) => ({
            ...link,
            navigationHref: `${link.href}?${reconciliationQuery}`,
          }))
      }
      group.links = group.links.filter((link) =>
        canAccessRoute(account, link.href),
      )
      group.subgroups = group.subgroups
        ?.map((subgroup) => ({
          ...subgroup,
          links: subgroup.links.filter((link) =>
            canAccessRoute(account, link.href),
          ),
        }))
        .filter((subgroup) => subgroup.links.length)
      const compensation = group.links.find(
        (link) => link.href === "/module/payroll/compensation",
      )
      const reports = group.links.find(
        (link) => link.href === "/module/payroll/reports",
      )
      group.links = group.links.filter(
        (link) => link !== compensation && link !== reports,
      )
      const otherGroups = group.subgroups ?? []
      group.subgroups = undefined
      const payrollGroups: NavGroup[] = [
        group,
        ...(compensation
          ? [
              {
                kind: "group" as const,
                label: "Compensation",
                icon: Banknote,
                visible: policy.canAccess,
                links: [
                  {
                    href: "/module/payroll/compensation/overview",
                    label: "Overview",
                    ariaLabel: "Compensation overview",
                  },
                  { ...compensation, label: "Employee Compensation" },
                ].filter((link) => canAccessRoute(account, link.href)),
              },
            ]
          : []),
      ].filter((item) => groupLinks(item).length)
      const financeGroups = otherGroups.filter(
        (item) => item.label !== "Settings" && groupLinks(item).length,
      )
      const settings = otherGroups.find((item) => item.label === "Settings")
      return (
        <div key={policy.id}>
          {payrollGroups.length > 0 && (
            <>
              <p className={sectionLabelClass}>Payroll</p>
              {payrollGroups.map(renderGroup)}
            </>
          )}
          {(financeGroups.length > 0 || reports) && (
            <p className={sectionLabelClass}>Payouts</p>
          )}
          {financeGroups.map(renderGroup)}
          {reports && (
            <SidebarLink
              href={reports.href}
              label="Reports"
              icon={ClipboardList}
              active={isGroupLinkActive(reports, pathname)}
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
            />
          )}
          {settings && (
            <>
              <p className={sectionLabelClass}>System</p>
              {renderGroup(settings)}
            </>
          )}
        </div>
      )
    }

    if (policy.id === "staff-my-payroll") {
      return renderGroup({
        kind: "group",
        label: "My Payroll",
        icon: WalletCards,
        visible: policy.canAccess,
        links: Object.values(staffPayrollNavigation).filter((link) =>
          canAccessRoute(account, link.href),
        ),
      })
    }

    const attendanceGroup = attendanceNavigation.find(
      (group) => group.id === policy.id,
    )
    if (attendanceGroup) {
      const links = attendanceGroup.links.filter((link) =>
        canAccessRoute(account, link.href),
      )
      if (!links.length) return null
      return renderGroup({
        kind: "group",
        label: attendanceGroup.label,
        icon:
          attendanceGroup.id === "attendance"
            ? Clock3
            : attendanceGroup.id === "attendance-requests"
              ? Inbox
              : ClipboardList,
        visible: policy.canAccess,
        links,
      })
    }
    if (policy.id === "admin-project-management" && policy.canAccess(account)) {
      const group = moduleGroup(
        "Project Workspace",
        "Project Workspace",
        FolderKanban,
        "/project-management",
        policy.canAccess,
      )
      group.links[1].match = (path) =>
        path !== "/project-management/overview" &&
        isNavigationActive(policy, path)
      return renderGroup(group)
    }
    if (
      policy.id === "project-workspace" &&
      canCreateProjectWorkspace(account)
    ) {
      const group = moduleGroup(
        "Project Workspace",
        "Project Workspace",
        FolderKanban,
        "/project-workspace",
        canCreateProjectWorkspace,
      )
      group.links[1].match = (path) =>
        path !== group.links[0].href && isNavigationActive(policy, path)
      return renderGroup(group)
    }
    if (
      policy.id === "module-service-operations" ||
      policy.id === "request-inbox"
    ) {
      if (showRequestsUnderService && policy.id === "module-service-operations")
        return null

      const group = requestGroup(account)
      const hasAdministrativeOverview = group.links.some(
        (link) => link.href === administrativeRequestsPath,
      )
      // If a role can access both links, the overview policy renders the
      // group once and the inbox policy is intentionally suppressed.
      if (
        policy.id === "module-service-operations" ||
        (policy.id === "request-inbox" && !hasAdministrativeOverview)
      )
        return renderGroup(group)
      return null
    }
    const props = {
      policy,
      account,
      pathname,
      collapsed,
      onNavigate: onCloseDrawer,
    }
    if (
      account.role !== "USER" &&
      (policy.id === "departments" ||
        policy.id === "employees" ||
        policy.id === "services")
    ) {
      const names = {
        departments: ["Departments", "Department", DepartmentIcon],
        employees: ["Employees", "Employee", UsersRound],
        services: ["Service", "Service", ServiceIcon],
      } as const
      const [label, singular, icon] = names[policy.id]
      const group = moduleGroup(
        label,
        singular,
        icon,
        `/${policy.id}`,
        policy.canAccess,
      )
      if (policy.id === "employees") group.links[1].label = "Management"
      if (policy.id === "services") group.overviewHref = "/services/overview"
      if (policy.id === "services" && showRequestsUnderService) {
        group.links.push({
          href: administrativeRequestsPath,
          label: "Request",
          ariaLabel: "Request overview",
        })
      }
      return renderGroup(group)
    }
    return <SidebarNavigationLink key={policy.id} {...props} />
  }
  const mainNavigation = getNavigationPolicies(account, "main")
  const isClient = account.role === "USER"
  const workspaceMessages = readWorkspaceMessageContext(
    pathname,
    searchParams,
    account.role,
  )
  const clientProjectSegment = isClient
    ? pathname.match(/^\/projects\/([^/]+)(?:\/deliverables\/[^/]+)?$/)?.[1]
    : undefined
  const clientProjectId = clientProjectSegment
    ? decodeURIComponent(clientProjectSegment)
    : null
  const staffWorkspaceMatch =
    account.role === "STAFF" &&
    pathname !== "/project-workspace/overview" &&
    pathname !== "/project-workspace/new"
      ? pathname.match(/^\/project-workspace\/([^/]+)$/)
      : null
  const staffProjectId = staffWorkspaceMatch?.[1]
    ? decodeURIComponent(staffWorkspaceMatch[1])
    : account.role === "STAFF"
      ? (workspaceMessages?.workspaceId ?? null)
      : null
  const administrativeProjectId =
    account.role === "SUPERADMIN" && pathname === "/module/project-management"
      ? searchParams.get("project")
      : null
  const projectBackQuery = new URLSearchParams(searchParams.toString())
  projectBackQuery.delete("tab")
  if (workspaceMessages) {
    projectBackQuery.delete("project")
    projectBackQuery.delete("workspace")
  }
  const projectBackHref = staffProjectId
    ? `/project-workspace${projectBackQuery.size ? `?${projectBackQuery}` : ""}`
    : administrativeProjectId
      ? "/module/project-management"
      : clientProjectId
        ? "/projects"
        : null
  const activeModuleId = useWorkspaceModuleId()
  const dashboardPolicy = mainNavigation.find(
    (policy) => policy.id === "dashboard",
  )
  const workspaceNavigation = activeModuleId
    ? mainNavigation.filter((policy) => policy.moduleId === activeModuleId)
    : []
  const systemToolNavigation = activeModuleId
    ? getNavigationPolicies(account, "system-tool").filter(
        (policy) => policy.moduleId === activeModuleId,
      )
    : []
  const sharedNavigation = mainNavigation.filter(
    (policy) =>
      policy.id !== "dashboard" &&
      (isClient ? !clientProjectId : policy.moduleId === null),
  )
  const clientSections = [
    {
      label: "Services",
      policies: sharedNavigation.filter((policy) =>
        ["services", "service-requests"].includes(policy.id),
      ),
    },
    {
      label: "Projects & Schedule",
      policies: sharedNavigation.filter((policy) =>
        ["projects", "calendar"].includes(policy.id),
      ),
    },
  ]
  const footerNavigation = getNavigationPolicies(account, "footer").filter(
    (policy) =>
      isClient ||
      policy.moduleId === null ||
      policy.moduleId === activeModuleId,
  )
  const projectMessagesActive =
    pathname === "/messages" &&
    searchParams.get("scope") === "project" &&
    searchParams.get("mode") !== "internal" &&
    !searchParams.has("request")
  const serviceMessagesActive =
    pathname === "/messages" &&
    searchParams.get("scope") === "service" &&
    searchParams.get("mode") !== "internal" &&
    !searchParams.has("project")
  const internalMessagesActive =
    pathname === "/messages" && searchParams.get("mode") === "internal"
  const inquiryMessagesActive =
    pathname === "/messages" && searchParams.get("mode") === "inquiry"
  const sectionLabelClass = cn(
    "px-2.5 pt-3 pb-1 text-[10px] leading-4 font-semibold tracking-[0.12em] text-[color:var(--portal-muted-foreground,#8a94a6)] uppercase",
    collapsed &&
      "h-0 overflow-hidden p-0 opacity-0 max-[767px]:h-auto max-[767px]:overflow-visible max-[767px]:px-2.5 max-[767px]:pt-3 max-[767px]:pb-1 max-[767px]:opacity-100",
  )

  return (
    <aside
      id="app-sidebar"
      className={cn(
        "fixed top-2 bottom-2 left-2 z-30 h-[calc(100dvh-16px)] min-w-0 rounded-[14px] border border-[color:var(--portal-border,#dedede)] bg-background transition-[width,transform] duration-[240ms] max-[767px]:invisible max-[767px]:top-0 max-[767px]:bottom-0 max-[767px]:left-0 max-[767px]:h-dvh max-[767px]:w-[min(260px,calc(100vw-48px))] max-[767px]:-translate-x-[105%] max-[767px]:rounded-l-none max-[767px]:rounded-r-[14px] motion-reduce:transition-none",
        collapsed ? "w-[64px]" : "w-[232px]",

        drawerOpen && "max-[767px]:visible max-[767px]:translate-x-0",
      )}
      aria-label="Primary navigation"
      data-drawer-open={drawerOpen}
    >
      <div className="flex h-full min-h-0 flex-col">
        {/* Header spans the topbar's band (70px minus this aside's 1px top
            border); the menu's pt-2 mirrors the 8px gap above the main panel,
            so the first link lines up with the panel's top edge. */}
        <div
          className={cn(
            "flex h-[69px] flex-none items-center gap-2 pr-3 pl-3",
            collapsed &&
              "justify-center px-0 max-[767px]:justify-start max-[767px]:pr-3 max-[767px]:pl-3",
          )}
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap",
              collapsed && "flex-none",
            )}
            aria-label="EXP Digital Solutions"
          >
            <img
              className={cn(
                "block h-[56px] w-[112px] flex-none translate-x-[7px] origin-left scale-50 object-contain",
                collapsed && "hidden max-[767px]:block",
              )}
              src={
                appearance === "dark"
                  ? "/auth/exp-logo-white.svg"
                  : "/auth/exp-logo.svg"
              }
              alt="EXP"
            />
            <button
              type="button"
              className={cn(
                iconButtonClass,
                "group relative size-8 max-[767px]:hidden",
              )}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              onClick={onToggleCollapse}
            >
              <PanelIcon className="size-[18px]" />
              {collapsed && <CollapsedTooltip>Expand sidebar</CollapsedTooltip>}
            </button>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className={cn(iconButtonClass, "hidden size-8 max-[767px]:grid")}
            aria-label="Close navigation menu"
            onClick={onCloseDrawer}
          >
            <CloseIcon className="size-[18px]" />
          </button>
        </div>

        <nav
          className="grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-x-hidden overflow-y-auto px-3 pt-2 pb-3 [&_:is(a,button):focus-visible]:-outline-offset-2"
          aria-label="Main menu"
        >
          <p
            data-portal-access-label
            className={cn(sectionLabelClass, "-mt-2 pt-0 max-[767px]:pt-0")}
          >
            {accessLabels[account.role]}
          </p>
          {projectBackHref ? (
            <SidebarLink
              href={projectBackHref}
              label="Back to projects"
              icon={MoveLeft}
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
            />
          ) : (
            dashboardPolicy && (
              <SidebarNavigationLink
                policy={dashboardPolicy}
                account={account}
                pathname={pathname}
                collapsed={collapsed}
                onNavigate={onCloseDrawer}
                labelOverride={isClient ? undefined : "Switch Workspace"}
              />
            )
          )}

          {(clientProjectId || activeModuleId) && (
            <p className={sectionLabelClass}>
              {clientProjectId
                ? "Project Workspace"
                : activeModuleId && workspaceModuleLabels[activeModuleId]}
            </p>
          )}
          {clientProjectId ? (
            <ClientProjectSidebarLinks
              projectId={clientProjectId}
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
              showBackLink={false}
            />
          ) : staffProjectId ? (
            <StaffProjectSidebarLinks
              projectId={staffProjectId}
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
              showBackLink={false}
            />
          ) : administrativeProjectId ? (
            <ProjectWorkspaceSidebarLinks
              projectBaseHref={pathname}
              backHref="/module/project-management"
              collapsed={collapsed}
              onNavigate={onCloseDrawer}
              showBackLink={false}
            />
          ) : (
            workspaceNavigation.map(renderPolicy)
          )}
          {!projectBackHref &&
            activeModuleId === "project-management" &&
            canAccessProjectWorkspace(account) && (
              <SidebarLink
                href="/messages?scope=project"
                label="Project Messages"
                icon={MessagesSquare}
                active={projectMessagesActive}
                collapsed={collapsed}
                onNavigate={onCloseDrawer}
              />
            )}
          {activeModuleId === "service-operations" &&
            canAccessRequestInbox(account) && (
              <>
                <SidebarLink
                  href="/messages?scope=service"
                  label="Service Messages"
                  icon={MessageSquareText}
                  active={serviceMessagesActive}
                  collapsed={collapsed}
                  onNavigate={onCloseDrawer}
                />
                <SidebarLink
                  href={inquiryChatHref}
                  unreadCount={inquiryUnreadCount}
                  label="Inquiry"
                  icon={MessageCircleMore}
                  active={inquiryMessagesActive}
                  collapsed={collapsed}
                  onNavigate={onCloseDrawer}
                />
              </>
            )}

          {systemToolNavigation.length > 0 && (
            <div
              role="group"
              aria-labelledby="sidebar-system-tool"
              className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5"
            >
              <p id="sidebar-system-tool" className={sectionLabelClass}>
                System Tool
              </p>
              {systemToolNavigation.map(renderPolicy)}
            </div>
          )}

          {isClient && (
            <>
              {clientSections.map(
                (section) =>
                  section.policies.length > 0 && (
                    <div
                      key={section.label}
                      role="group"
                      aria-label={section.label}
                      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5"
                    >
                      <p aria-hidden="true" className={sectionLabelClass}>
                        {section.label}
                      </p>
                      {section.policies.map((policy) => (
                        <SidebarNavigationLink
                          key={policy.id}
                          policy={policy}
                          account={account}
                          pathname={pathname}
                          collapsed={collapsed}
                          onNavigate={onCloseDrawer}
                        />
                      ))}
                    </div>
                  ),
              )}
              {sharedNavigation.some((policy) => policy.id === "services") && (
                <div
                  role="group"
                  aria-label="Messages"
                  className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5"
                >
                  <p aria-hidden="true" className={sectionLabelClass}>
                    Messages
                  </p>
                  <SidebarLink
                    href="/messages"
                    label="Chats"
                    icon={MessageSquare}
                    active={pathname === "/messages" && !inquiryMessagesActive}
                    collapsed={collapsed}
                    onNavigate={onCloseDrawer}
                  />
                  <SidebarLink
                    href={inquiryChatHref}
                    unreadCount={inquiryUnreadCount}
                    label="Inquiry"
                    icon={MessageCircleMore}
                    active={inquiryMessagesActive}
                    collapsed={collapsed}
                    onNavigate={onCloseDrawer}
                  />
                </div>
              )}
            </>
          )}
          {!isClient && sharedNavigation.length > 0 && (
            <>
              {activeModuleId && <p className={sectionLabelClass}>Shared</p>}
              {sharedNavigation.map((policy) => (
                <div key={policy.id} className="contents">
                  <SidebarNavigationLink
                    policy={policy}
                    account={account}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onCloseDrawer}
                  />
                </div>
              ))}
              <SidebarLink
                href="/messages?mode=internal"
                label="Internal Messages"
                icon={UsersRound}
                active={internalMessagesActive}
                collapsed={collapsed}
                onNavigate={onCloseDrawer}
              />
            </>
          )}
        </nav>

        {footerNavigation.length > 0 && (
          <div className="mt-auto grid gap-0.5 border-t border-[color:var(--portal-border,#eef0f3)] p-3">
            {footerNavigation.map((policy) => (
              <SidebarNavigationLink
                key={policy.id}
                policy={policy}
                account={account}
                pathname={pathname}
                collapsed={collapsed}
                onNavigate={onCloseDrawer}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
