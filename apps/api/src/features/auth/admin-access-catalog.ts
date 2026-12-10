import type { Permission } from "./auth.permissions.js"

export const adminPageActions = ["read", "create", "edit", "delete"] as const
export type AdminPageAction = (typeof adminPageActions)[number]

type Page = {
  id: string
  group: string
  label: string
  grants: Partial<Record<AdminPageAction, Permission>>
  explicitOnly?: readonly AdminPageAction[]
}

const payroll = (
  id: string,
  label: string,
  actions: AdminPageAction[],
): Page => ({
  id: `payroll-${id}`,
  group: "Payroll",
  label,
  grants: Object.fromEntries(
    actions.map((action) => [
      action,
      action === "read" ? "payroll:read" : "payroll:manage",
    ]),
  ),
})
const billing = (
  id: string,
  label: string,
  actions: AdminPageAction[],
): Page => ({
  id: `billing-${id}`,
  group: "Billing & Finance",
  label,
  grants: Object.fromEntries(
    actions.map((action) => [
      action,
      action === "read" ? "billing:read" : "billing:manage",
    ]),
  ),
})

export const adminAccessPages: readonly Page[] = [
  {
    id: "clients",
    group: "Service Operations",
    label: "Client Management",
    grants: {
      read: "clients:read",
      create: "clients:create",
      edit: "clients:read",
      delete: "clients:read",
    },
    explicitOnly: ["edit", "delete"],
  },
  {
    id: "services",
    group: "Service Operations",
    label: "Service Management",
    grants: {
      read: "services:read",
      create: "services:create",
      edit: "services:manage",
      delete: "services:manage",
    },
  },
  {
    id: "service-inquiries",
    group: "Service Operations",
    label: "Guest Inquiries",
    grants: {
      read: "service-inquiries:read",
      edit: "service-inquiries:manage",
    },
  },
  {
    id: "employees",
    group: "People & HR",
    label: "Employee Management",
    grants: {
      read: "employees:read",
      create: "employees:create",
      edit: "employees:manage",
      delete: "employees:manage",
    },
  },
  {
    id: "departments",
    group: "People & HR",
    label: "Department Management",
    grants: {
      read: "departments:details",
      create: "departments:create",
      edit: "departments:manage",
      delete: "departments:delete",
    },
  },
  {
    id: "workforce-logs",
    group: "Workforce Compliance",
    label: "Time Logs",
    grants: { read: "workforce:read", edit: "workforce:manage" },
  },
  {
    id: "workforce-audit",
    group: "Workforce Compliance",
    label: "Audit Trail",
    grants: { read: "workforce:read" },
  },
  {
    id: "workforce-requests",
    group: "Workforce Compliance",
    label: "Corrections & Overtime",
    grants: { read: "workforce:read", edit: "workforce:manage" },
  },
  {
    id: "leave",
    group: "Workforce Compliance",
    label: "Leave Requests",
    grants: { read: "workforce:read", edit: "workforce:manage" },
  },
  {
    id: "workforce-policies",
    group: "Workforce Compliance",
    label: "Attendance Policies",
    grants: {
      read: "workforce:manage",
      create: "workforce:manage",
      edit: "workforce:manage",
      delete: "workforce:manage",
    },
  },
  payroll("overview", "Overview", ["read"]),
  payroll("compensation", "Compensation", ["read", "edit"]),
  payroll("runs", "Payroll Runs", ["read", "create", "edit"]),
  payroll("approvals", "Approvals", ["read", "edit"]),
  payroll("disbursements", "Disbursements", ["read", "create", "edit"]),
  payroll("reconciliation", "Reconciliation", ["read", "edit"]),
  payroll("payslips", "Payslips & Concerns", ["read", "create", "edit"]),
  payroll("reports", "Reports", ["read", "create"]),
  payroll("settings", "Settings", ["read", "edit"]),
  billing("overview", "Overview", ["read"]),
  billing("invoices", "Invoices", ["read", "create", "edit"]),
  billing("payments", "Payments", ["read"]),
  {
    ...billing("vendor-bills", "Vendor Bills", ["read", "create", "edit"]),
    // The API refuses Vendor Bills to legacy Admins until granted explicitly.
    explicitOnly: ["read", "create", "edit"],
  },
  billing("recurring", "Recurring Invoices", ["read", "create", "edit"]),
  billing("expenses", "Expenses", ["read", "create", "edit", "delete"]),
  billing("reports", "Reports", ["read"]),
  billing("settings", "Settings & Payment Methods", [
    "read",
    "create",
    "edit",
    "delete",
  ]),
]

const actionEntries = adminAccessPages.flatMap((page) =>
  adminPageActions.flatMap((action) => {
    const grant = page.grants[action]
    return grant ? [{ key: `${page.id}:${action}`, page, action, grant }] : []
  }),
)
const grantByKey = new Map(actionEntries.map(({ key, grant }) => [key, grant]))

export function isAdminPageGrant(value: unknown): value is string {
  return typeof value === "string" && grantByKey.has(value)
}

export function adminPagePermissionCodes(
  access: readonly unknown[],
): Permission[] {
  const permissions = access.flatMap((key) => {
    const grant = typeof key === "string" ? grantByKey.get(key) : undefined
    return grant ? [grant] : []
  })
  if (access.includes("workforce-policies:read"))
    permissions.push("workforce:read")
  return permissions
}

export function adminPageKeysForPermission(permission: Permission): string[] {
  return actionEntries
    .filter(({ grant }) => grant === permission)
    .map(({ key }) => key)
}

export function adminPageKeysForLegacy(
  permissions: readonly string[],
): string[] {
  return actionEntries
    .filter(
      ({ page, action, grant }) =>
        !page.explicitOnly?.includes(action) &&
        permissions.includes(grant) &&
        permissions.includes(page.grants.read ?? ""),
    )
    .map(({ key }) => key)
    .sort()
}

export function adminPageGrantLabel(key: string): string {
  const entry = actionEntries.find((action) => action.key === key)
  return entry ? `${entry.page.label} (${entry.action})` : key
}
