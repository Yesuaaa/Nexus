import { Role, type Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isRecordId } from "../../shared/validation.js"
import {
  adminAccessPages,
  adminPageActions,
  adminPageKeysForLegacy,
  isAdminPageGrant,
} from "../auth/admin-access-catalog.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import {
  adminAccessProfileIds,
  adminAccessRolePermissionsSelect,
  permissionsFor,
} from "../auth/auth.permissions.js"
import { writeAccountManagementChange } from "./account-management-history.js"

const accessSelect = {
  role: true,
  adminPageAccess: true,
  adminAccessProfiles: true,
  adminAccessRoles: adminAccessRolePermissionsSelect,
  employee: { select: { employeeId: true } },
} as const satisfies Prisma.UserSelect

function currentAccess(
  account: Prisma.UserGetPayload<{ select: typeof accessSelect }>,
) {
  return Array.isArray(account.adminPageAccess)
    ? account.adminPageAccess.filter(isAdminPageGrant).sort()
    : adminPageKeysForLegacy(permissionsFor(account))
}

function requireAccessEditor(auth: AuthContext, id: string) {
  if (auth.user.role !== Role.SUPERADMIN || auth.user.id === id)
    fail(403, "Superadmin access is required")
  if (!isRecordId(id)) fail(400, "Invalid account ID")
}

function parseAccess(input: unknown) {
  if (
    !Array.isArray(input) ||
    !input.every(isAdminPageGrant) ||
    input.length !== new Set(input).size
  )
    fail(400, "Choose valid page permissions")
  return input.slice().sort()
}

export async function readAdminAccessCatalog() {
  const roles = await getPrisma()!.adminAccessRole.findMany({
    where: { id: { in: adminAccessProfileIds } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, permissions: true },
  })
  return {
    pages: adminAccessPages.map(({ id, group, label, grants }) => ({
      id,
      group,
      label,
      actions: adminPageActions.filter((action) => grants[action]),
    })),
    presets: roles.map(({ id, name, permissions }) => ({
      id,
      label: name,
      access: adminPageKeysForLegacy(permissions),
    })),
  }
}

export async function readAdminAccess(auth: AuthContext, id: string) {
  requireAccessEditor(auth, id)
  const [account, catalog] = await Promise.all([
    getPrisma()!.user.findFirst({
      where: { id, role: Role.ADMIN, accountDeletedAt: null },
      select: accessSelect,
    }),
    readAdminAccessCatalog(),
  ])
  if (!account) fail(404, "Admin account not found")
  return {
    ...catalog,
    access: currentAccess(account),
    employeeId: account.employee?.employeeId ?? null,
  }
}

export function validateAdminAccess(input: unknown) {
  const access = parseAccess(input)
  const selected = new Set(access)
  for (const key of access) {
    const [page, action] = key.split(":")
    if (action !== "read" && !selected.has(page + ":read"))
      fail(400, "Select Read for each page before granting other actions")
  }
  return access
}

export async function updateAdminAccess(
  auth: AuthContext,
  id: string,
  input: { access?: unknown; previousAccess?: unknown },
) {
  requireAccessEditor(auth, id)
  const access = validateAdminAccess(input.access)
  const expected = parseAccess(input.previousAccess)
  const operation = createManagementOperation(auth)
  return getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "User", id)
    const account = await tx.user.findFirst({
      where: { id, role: Role.ADMIN, accountDeletedAt: null },
      select: accessSelect,
    })
    if (!account) fail(404, "Admin account not found")
    const before = currentAccess(account)
    if (before.join() !== expected.join())
      fail(
        409,
        "Admin access changed. Reload the current permissions and try again.",
      )
    if (before.join() !== access.join()) {
      await tx.user.update({ where: { id }, data: { adminPageAccess: access } })
      await writeAccountManagementChange(tx, operation, {
        subjectAccountId: id,
        action: "ACCESS_CHANGED",
        origin: "ACCOUNT_MANAGEMENT",
        changedFields: ["adminPageAccess"],
        changes: { adminPageAccess: { before, after: access } },
      })
    }
    return { access }
  })
}
