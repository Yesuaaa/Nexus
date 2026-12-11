import type { Account } from "./types"

export const Permissions = {
  DASHBOARD_READ: "dashboard:read",
  PROFILE_READ: "profile:read",
  PROFILE_CHANGE_PASSWORD: "profile:change-password",
  ACCOUNTS_READ: "accounts:read",
  ACCOUNTS_RESET_PASSWORD: "accounts:reset-password",
  ACCOUNTS_CREATE_BASIC: "accounts:create-basic",
  ACCOUNTS_CREATE_PRIVILEGED: "accounts:create-privileged",
  ACCOUNTS_ASSIGN_BASIC: "accounts:assign-basic",
  ACCOUNTS_ASSIGN_PRIVILEGED: "accounts:assign-privileged",
  ACCOUNTS_STATUS_BASIC: "accounts:status-basic",
  ACCOUNTS_STATUS_PRIVILEGED: "accounts:status-privileged",
  DEPARTMENTS_READ: "departments:read",
  DEPARTMENTS_DETAILS: "departments:details",
  DEPARTMENTS_CREATE: "departments:create",
  DEPARTMENTS_MANAGE: "departments:manage",
  DEPARTMENTS_DELETE: "departments:delete",
  EMPLOYEES_READ: "employees:read",
  EMPLOYEES_CREATE: "employees:create",
  EMPLOYEES_MANAGE: "employees:manage",
  WORKFORCE_READ: "workforce:read",
  WORKFORCE_MANAGE: "workforce:manage",
  BILLING_READ: "billing:read",
  BILLING_MANAGE: "billing:manage",
  PAYROLL_READ: "payroll:read",
  PAYROLL_MANAGE: "payroll:manage",
  SERVICES_READ: "services:read",
  SERVICES_CREATE: "services:create",
  SERVICES_MANAGE: "services:manage",
  SERVICE_INQUIRIES_READ: "service-inquiries:read",
  SERVICE_INQUIRIES_MANAGE: "service-inquiries:manage",
  CLIENTS_READ: "clients:read",
  CLIENTS_CREATE: "clients:create",
  MODULES_ACCESS_ALL: "modules:access-all",
  ORGANIZATION_READ_ALL: "organization:read-all",
  ADMINISTRATION_MANAGE_ALL: "administration:manage-all",
  BUSINESS_CONVERSATIONS_INSPECT: "conversations:inspect-business",
} as const

export type Permission = (typeof Permissions)[keyof typeof Permissions]

type Role = Account["role"]

function isPrivileged(role: Role): boolean {
  return role === "ADMIN" || role === "SUPERADMIN"
}

export function hasPermission(
  account: Account,
  permission: Permission,
): boolean {
  return account.permissions?.includes(permission) ?? false
}

export function canUseAdminPage(
  account: Account,
  page: string,
  action: "read" | "create" | "edit" | "delete",
  legacy = true,
): boolean {
  if (account.role !== "ADMIN") return true
  return account.adminPageAccess
    ? account.adminPageAccess.includes(`${page}:${action}`)
    : legacy
}

export function canAccessAccountManagement(account: Account): boolean {
  return (
    account.role === "SUPERADMIN" &&
    hasPermission(account, Permissions.ACCOUNTS_READ)
  )
}

export function canAccessDepartmentManagement(account: Account): boolean {
  return (
    isPrivileged(account.role) &&
    hasPermission(account, Permissions.DEPARTMENTS_DETAILS)
  )
}

export function canAccessEmployeeManagement(account: Account): boolean {
  return (
    isPrivileged(account.role) &&
    hasPermission(account, Permissions.EMPLOYEES_READ)
  )
}

export function canAccessMyPayroll(account: Account): boolean {
  return Boolean(
    account.isActive &&
    !account.accountDeletedAt &&
    (account.role === "STAFF" || account.role === "ADMIN"),
  )
}

export function canAccessPayroll(account: Account): boolean {
  return (
    Boolean(account.isActive) &&
    !account.accountDeletedAt &&
    (account.role === "ADMIN" || account.role === "SUPERADMIN") &&
    hasPermission(account, Permissions.PAYROLL_READ)
  )
}

export function canAccessBilling(account: Account): boolean {
  return Boolean(
    account.isActive &&
    !account.accountDeletedAt &&
    hasPermission(account, Permissions.BILLING_READ),
  )
}

export function canManageBilling(account: Account): boolean {
  return (
    canAccessBilling(account) &&
    hasPermission(account, Permissions.BILLING_MANAGE)
  )
}

/** Who a department head can assign as quotation approver or payment verifier. */
export function canReviewWorkflows(account: Account): boolean {
  return Boolean(
    account.isActive &&
    !account.accountDeletedAt &&
    (account.role === "SUPERADMIN" ||
      (account.role === "ADMIN" &&
        hasPermission(account, Permissions.BILLING_MANAGE) &&
        canUseAdminPage(account, "billing-invoices", "edit"))),
  )
}

export function canManagePayroll(account: Account): boolean {
  return (
    Boolean(account.isActive) &&
    !account.accountDeletedAt &&
    account.role === "ADMIN" &&
    hasPermission(account, Permissions.PAYROLL_MANAGE)
  )
}

export function canAccessAttendance(account: Account): boolean {
  return (
    Boolean(account.isActive) &&
    (account.role === "STAFF" ||
      account.role === "ADMIN" ||
      (account.role === "SUPERADMIN" &&
        hasPermission(account, Permissions.WORKFORCE_READ)))
  )
}

export function canManageAttendance(account: Account): boolean {
  return (
    canAccessAttendance(account) &&
    ((isPrivileged(account.role) &&
      hasPermission(account, Permissions.WORKFORCE_READ)) ||
      (account.role === "STAFF" && Boolean(account.headOf)))
  )
}

export function canAccessPersonalAttendance(account: Account): boolean {
  return (
    Boolean(account.isActive) &&
    (account.role === "STAFF" || account.role === "ADMIN")
  )
}

export function canConfigureAttendance(account: Account): boolean {
  return (
    Boolean(account.isActive) &&
    isPrivileged(account.role) &&
    hasPermission(account, Permissions.WORKFORCE_MANAGE)
  )
}

export function canAccessServiceManagement(account: Account): boolean {
  return (
    isPrivileged(account.role) &&
    hasPermission(account, Permissions.SERVICES_READ)
  )
}

export function canAccessServiceCatalog(account: Account): boolean {
  return account.role === "USER"
}

export function canAccessBookedServices(account: Account): boolean {
  return account.role === "USER"
}

export function canAccessCalendar(account: Account): boolean {
  return ["USER", "STAFF", "ADMIN", "SUPERADMIN"].includes(account.role)
}

export function canAccessRequestInbox(account: Account): boolean {
  return account.role === "STAFF" && !!account.headOf
}

export function canAccessMessages(account: Account): boolean {
  return (
    account.role === "USER" ||
    account.role === "ADMIN" ||
    account.role === "SUPERADMIN" ||
    account.role === "STAFF"
  )
}

export function canInspectBusinessConversations(account: Account): boolean {
  return (
    hasPermission(account, Permissions.ORGANIZATION_READ_ALL) &&
    hasPermission(account, Permissions.BUSINESS_CONVERSATIONS_INSPECT)
  )
}

export function canAccessProjects(account: Account): boolean {
  return account.role === "USER" || account.role === "STAFF"
}

export function canAccessProjectWorkspace(account: Account): boolean {
  return account.role === "STAFF"
}

export function canCreateProjectWorkspace(account: Account): boolean {
  return account.role === "STAFF" && Boolean(account.headOf)
}

export function canAccessClientManagement(account: Account): boolean {
  return (
    isPrivileged(account.role) &&
    hasPermission(account, Permissions.CLIENTS_READ)
  )
}

export function canCreateRole(actor: Account, role: Role): boolean {
  return hasPermission(
    actor,
    isPrivileged(role)
      ? Permissions.ACCOUNTS_CREATE_PRIVILEGED
      : Permissions.ACCOUNTS_CREATE_BASIC,
  )
}

export function canAssignRole(
  actor: Account,
  current: Role,
  next: Role,
): boolean {
  return hasPermission(
    actor,
    isPrivileged(current) || isPrivileged(next)
      ? Permissions.ACCOUNTS_ASSIGN_PRIVILEGED
      : Permissions.ACCOUNTS_ASSIGN_BASIC,
  )
}

export function canChangeAccountStatus(
  actor: Account,
  target: Account,
): boolean {
  return (
    actor.id !== target.id &&
    hasPermission(
      actor,
      isPrivileged(target.role)
        ? Permissions.ACCOUNTS_STATUS_PRIVILEGED
        : Permissions.ACCOUNTS_STATUS_BASIC,
    )
  )
}

export function canChangeAccountPassword(
  actor: Account,
  target: Account,
): boolean {
  return (
    actor.role === "SUPERADMIN" &&
    actor.id !== target.id &&
    !target.accountDeletedAt &&
    hasPermission(actor, Permissions.ACCOUNTS_RESET_PASSWORD)
  )
}
