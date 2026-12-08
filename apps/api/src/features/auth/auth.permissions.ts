import { Prisma, Role } from "../../generated/prisma/client.js"
import adminAccessProfiles from "./admin-access-profiles.json" with { type: "json" }
import {
  adminPageKeysForPermission,
  adminPagePermissionCodes,
  type AdminPageAction,
} from "./admin-access-catalog.js"

export const Permission = {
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

export type Permission = (typeof Permission)[keyof typeof Permission]
export type AdminAccessProfile = keyof typeof adminAccessProfiles
export const adminAccessProfileIds = Object.keys(
  adminAccessProfiles,
) as AdminAccessProfile[]
export const adminAccessRolePermissionsSelect = {
  select: { permissions: true },
} as const
export type AdminRolePermissions = { permissions: readonly string[] }
type PermissionActor = {
  role: Role
  adminPageAccess?: unknown
  adminAccessProfiles?: unknown
  adminAccessRoles?: readonly AdminRolePermissions[]
}

export function isAdminAccessProfile(
  value: unknown,
): value is AdminAccessProfile {
  return typeof value === "string" && Object.hasOwn(adminAccessProfiles, value)
}

export function assignedAdminAccessProfiles(
  value: unknown,
): AdminAccessProfile[] {
  // Null supports records and role-only callers from before profile assignment.
  if (value == null) return adminAccessProfileIds.slice()
  return adminAccessProfileIds.filter(
    (profile) => Array.isArray(value) && value.includes(profile),
  )
}

const commonPermissions = [
  Permission.DASHBOARD_READ,
  Permission.PROFILE_READ,
  Permission.PROFILE_CHANGE_PASSWORD,
] as const

const staffPermissions = [
  ...commonPermissions,
  Permission.DEPARTMENTS_READ,
] as const

const departmentManagementPermissions = [
  ...staffPermissions,
  Permission.DEPARTMENTS_DETAILS,
  Permission.DEPARTMENTS_CREATE,
  Permission.DEPARTMENTS_MANAGE,
  Permission.DEPARTMENTS_DELETE,
] as const

const hrPermissions = [
  ...departmentManagementPermissions,
  Permission.EMPLOYEES_READ,
  Permission.EMPLOYEES_CREATE,
  Permission.EMPLOYEES_MANAGE,
] as const

const workforcePermissions = [
  Permission.WORKFORCE_READ,
  Permission.WORKFORCE_MANAGE,
] as const

const clientServicesPermissions = [
  Permission.SERVICES_READ,
  Permission.SERVICES_CREATE,
  Permission.SERVICES_MANAGE,
  Permission.SERVICE_INQUIRIES_READ,
  Permission.SERVICE_INQUIRIES_MANAGE,
  Permission.CLIENTS_READ,
  Permission.CLIENTS_CREATE,
] as const

const financeReadPermissions = [
  Permission.PAYROLL_READ,
  Permission.BILLING_READ,
] as const
const profilePermissions: Record<AdminAccessProfile, readonly Permission[]> = {
  HR: hrPermissions,
  WORKFORCE: workforcePermissions,
  CLIENT_SERVICES: clientServicesPermissions,
  PAYROLL: [
    ...financeReadPermissions,
    Permission.PAYROLL_MANAGE,
    Permission.BILLING_MANAGE,
  ],
}

const basePermissions = new Set<Permission>(staffPermissions)
const delegablePermissions = new Set(
  adminAccessProfileIds
    .flatMap((profile) => profilePermissions[profile])
    .filter((permission) => !basePermissions.has(permission)),
)

export function isDelegableAdminPermission(
  value: unknown,
): value is Permission {
  return (
    typeof value === "string" && delegablePermissions.has(value as Permission)
  )
}

export function adminPermissionScope(
  permission: Permission,
  pageKeys = adminPageKeysForPermission(permission),
): Prisma.UserWhereInput {
  const legacyProfiles = adminAccessProfileIds.filter((id) =>
    profilePermissions[id].includes(permission),
  )
  return {
    role: Role.ADMIN,
    OR: [
      ...pageKeys.map((key) => ({
        adminPageAccess: { array_contains: [key] },
      })),
      {
        adminPageAccess: { equals: Prisma.DbNull },
        OR: [
          { adminAccessRoles: { some: { permissions: { has: permission } } } },
          ...(legacyProfiles.length
            ? [
                {
                  adminAccessRoles: { none: {} },
                  OR: [
                    ...legacyProfiles.map((profile) => ({
                      adminAccessProfiles: { array_contains: [profile] },
                    })),
                    { adminAccessProfiles: { equals: Prisma.DbNull } },
                  ],
                },
              ]
            : []),
        ],
      },
    ],
  }
}

export const financialApproverScope: Prisma.UserWhereInput = {
  OR: [
    { role: Role.SUPERADMIN },
    adminPermissionScope(Permission.BILLING_MANAGE, ["billing-invoices:edit"]),
  ],
}

export const workforceReviewerScope: Prisma.UserWhereInput = {
  OR: [
    { role: Role.SUPERADMIN },
    adminPermissionScope(Permission.WORKFORCE_MANAGE, [
      "workforce-requests:edit",
    ]),
  ],
}

export const leaveReviewerScope: Prisma.UserWhereInput = {
  OR: [
    { role: Role.SUPERADMIN },
    adminPermissionScope(Permission.WORKFORCE_MANAGE, ["leave:edit"]),
  ],
}

export function allowsAdminPage(
  actor: PermissionActor,
  page: string,
  action: AdminPageAction,
  legacy = true,
) {
  if (actor.role !== Role.ADMIN) return true
  return Array.isArray(actor.adminPageAccess)
    ? actor.adminPageAccess.includes(`${page}:${action}`)
    : legacy
}

const accountManagementPermissions = [
  Permission.ACCOUNTS_READ,
  Permission.ACCOUNTS_RESET_PASSWORD,
  Permission.ACCOUNTS_CREATE_BASIC,
  Permission.ACCOUNTS_CREATE_PRIVILEGED,
  Permission.ACCOUNTS_ASSIGN_BASIC,
  Permission.ACCOUNTS_ASSIGN_PRIVILEGED,
  Permission.ACCOUNTS_STATUS_BASIC,
  Permission.ACCOUNTS_STATUS_PRIVILEGED,
] as const

// Administrative authority only; these grants never imply operational membership.
const globalAdministrativePermissions = [
  Permission.MODULES_ACCESS_ALL,
  Permission.ORGANIZATION_READ_ALL,
  Permission.ADMINISTRATION_MANAGE_ALL,
  Permission.BUSINESS_CONVERSATIONS_INSPECT,
] as const

const rolePermissions: Record<Role, readonly Permission[]> = {
  [Role.USER]: commonPermissions,
  [Role.STAFF]: staffPermissions,
  [Role.ADMIN]: staffPermissions,
  [Role.SUPERADMIN]: [
    ...hrPermissions,
    ...workforcePermissions,
    ...clientServicesPermissions,
    ...financeReadPermissions,
    ...accountManagementPermissions,
    ...globalAdministrativePermissions,
  ],
}

export function permissionsFor(actor: Role | PermissionActor): Permission[] {
  const role = typeof actor === "string" ? actor : actor.role
  if (role !== Role.ADMIN) return [...rolePermissions[role]]
  if (typeof actor !== "string" && Array.isArray(actor.adminPageAccess))
    return [
      ...new Set([
        ...staffPermissions,
        ...adminPagePermissionCodes(actor.adminPageAccess),
      ]),
    ]
  const assignments =
    typeof actor === "string" ? undefined : actor.adminAccessProfiles
  const accessRoles =
    typeof actor === "string" ? undefined : actor.adminAccessRoles
  const grants = accessRoles?.length
    ? accessRoles.flatMap(({ permissions }) =>
        permissions.filter(isDelegableAdminPermission),
      )
    : assignedAdminAccessProfiles(assignments).flatMap(
        (profile) => profilePermissions[profile],
      )
  return [...new Set([...staffPermissions, ...grants])]
}

export function hasPermission(
  actor: Role | PermissionActor,
  permission: Permission,
): boolean {
  return permissionsFor(actor).includes(permission)
}
