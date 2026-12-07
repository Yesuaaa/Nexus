/**
 * Account lifecycle shared by Account Management (`/api/users`), the
 * employee directory (`/api/employees/:id/account`) and client management
 * (`/api/clients`): the self/lookup/permission preamble and the status,
 * Trash, restore and permanent-delete writes.
 *
 * Each endpoint controls which transitions are allowed.
 * Writes are conditional (`guard`) so a concurrent change makes them a no-op
 * the caller reports as a conflict, and every write that ends access revokes
 * the account's sessions in the same transaction.
 */
import type {
  AccountManagementOrigin,
  Prisma,
  Role,
  User,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { isForeignKeyViolation } from "../../lib/errors.js"
import { HttpError } from "../../shared/http-error.js"
import type { ManagementOperation } from "../../shared/management-history.js"
import { notifyPendingLeaveAfterHeadChange } from "../leave/leave.repository.js"
import { notifyPendingAdjustmentsAfterHeadChange } from "../attendance/attendance.pending-notifications.js"
import { canChangeAccountStatus } from "./users.policy.js"
import { writeAccountManagementChange } from "./account-management-history.js"

import { lockRows, lockRowsReturning } from "../../shared/db/locks.js"
import {
  setAttendanceAuditContext,
  workforceLogContext,
} from "../workforce-compliance-logs/write-context.js"
type Db = Prisma.TransactionClient

/** No one may change their own role, status or Trash state (403). */
export function assertNotSelf(
  actorId: string,
  targetId: string,
  message: string,
) {
  if (actorId === targetId) throw new HttpError(403, message)
}

/**
 * Loads an account for management: 404 when missing or (unless
 * `includeTrashed`) in Trash, 403 with `denied` when `permitted` refuses it.
 * By default the actor needs status permission for the target's role.
 */
export type ManageOptions = {
  /** 403 message when `permitted` refuses the target. */
  denied?: string
  includeTrashed?: boolean
  permitted?: (target: User) => boolean
}

export async function findManageableAccount(
  actorRole: Role,
  targetId: string,
  {
    denied,
    includeTrashed = false,
    permitted = (target) => canChangeAccountStatus(actorRole, target.role),
  }: ManageOptions = {},
): Promise<User> {
  const target = await getPrisma()!.user.findUnique({
    where: { id: targetId },
  })
  if (!target || (!includeTrashed && target.accountDeletedAt))
    throw new HttpError(404, "User not found")
  if (!permitted(target))
    throw new HttpError(403, denied ?? "Insufficient permissions")
  return target
}

/** The full preamble: refuse the actor's own account, then load and authorize the target. */
export async function accountForManagement(
  actor: Pick<User, "id" | "role">,
  targetId: string,
  { self, ...options }: ManageOptions & { self: string },
) {
  assertNotSelf(actor.id, targetId, self)
  return findManageableAccount(actor.role, targetId, options)
}

export function revokeSessions(db: Db, userId: string) {
  return db.session.deleteMany({ where: { userId } })
}

/**
 * Enables or disables the login while it still matches `guard`; disabling
 * revokes its sessions. Use ReadCommitted for deactivation so the suspension
 * sees attendance committed before the Employee lock was acquired.
 */
export async function setAccountActive(
  db: Db,
  userId: string,
  isActive: boolean,
  guard: Prisma.UserWhereInput,
  operation: ManagementOperation,
  expectedEmployeeId?: string,
) {
  const headEligibilityChanged =
    guard.role === "STAFF" && guard.isActive !== isActive
  const headedDepartment = headEligibilityChanged
    ? await db.department.findUnique({
        where: { headId: userId },
        select: { id: true },
      })
    : null
  await lockRows(db, "Department", headedDepartment?.id)
  const employees = !isActive
    ? await lockRowsReturning(db, "Employee", userId, "update", "userId")
    : []
  if (
    expectedEmployeeId &&
    !employees.some(({ id }) => id === expectedEmployeeId)
  )
    return false
  const { count } = await db.user.updateMany({
    where: { ...guard, id: userId },
    data: { isActive },
  })
  if (count && !isActive) {
    // A profile can appear after an account-only lookup found nothing to lock.
    // With User locked, reject that change so a retry can lock Employee first.
    if (
      !employees.length &&
      (await db.employee.findUnique({
        where: { userId },
        select: { id: true },
      }))
    )
      throw new HttpError(409, "Employee assignment changed; refresh and retry")
    if (employees.length) {
      const actorId = operation.actorAccountId
      await setAttendanceAuditContext(
        db,
        actorId,
        "Open shift suspended at account deactivation",
        {
          ...workforceLogContext(actorId, operation.operationId),
          actorRoleAtTime: operation.actorRoleAtTime,
        },
      )
      await db.attendanceWorkSession.updateMany({
        where: {
          employeeId: { in: employees.map(({ id }) => id) },
          endedAt: null,
          suspendedAt: null,
        },
        data: { suspendedAt: new Date() },
      })
    }
    await revokeSessions(db, userId)
  }
  if (count && headEligibilityChanged) {
    const currentDepartment = await db.department.findUnique({
      where: { headId: userId },
      select: { id: true },
    })
    // A concurrent appointment can commit before the account write locks User.
    if (currentDepartment?.id !== headedDepartment?.id)
      throw new HttpError(
        409,
        "Department leadership changed; refresh and retry",
      )
    if (currentDepartment) {
      await notifyPendingLeaveAfterHeadChange(db, currentDepartment.id)
      await notifyPendingAdjustmentsAfterHeadChange(db, currentDepartment.id)
    }
  }
  return count > 0
}

export async function setAccountActiveWithHistory(
  db: Db,
  account: Pick<User, "id" | "role" | "isActive">,
  isActive: boolean,
  operation: ManagementOperation,
  origin: AccountManagementOrigin,
  employeeId?: string | null,
) {
  const updated = await setAccountActive(
    db,
    account.id,
    isActive,
    {
      role: account.role,
      isActive: account.isActive,
      accountDeletedAt: null,
      ...(employeeId === undefined
        ? {}
        : {
            employee: { is: employeeId === null ? null : { id: employeeId } },
          }),
    },
    operation,
    isActive ? undefined : (employeeId ?? undefined),
  )
  if (!updated) return false
  const changed = account.isActive !== isActive
  if (changed || !isActive) {
    await writeAccountManagementChange(db, operation, {
      origin,
      action: "STATUS_CHANGED",
      subjectAccountId: account.id,
      changedFields: changed ? ["isActive"] : [],
      changes: {
        ...(changed
          ? { isActive: { before: account.isActive, after: isActive } }
          : {}),
        sessionsRevoked: !isActive,
      },
    })
  }
  return true
}

/**
 * Moves the account to Trash (optionally disabling it in the same write)
 * while it still matches `guard` and is not already trashed; revokes its
 * sessions. Returns false when the account no longer matched.
 */
export async function moveAccountToTrash(
  db: Db,
  userId: string,
  {
    guard = {},
    deactivate = false,
  }: { guard?: Prisma.UserWhereInput; deactivate?: boolean } = {},
) {
  const { count } = await db.user.updateMany({
    where: { ...guard, id: userId, accountDeletedAt: null },
    data: {
      accountDeletedAt: new Date(),
      ...(deactivate ? { isActive: false } : {}),
    },
  })
  if (count) await revokeSessions(db, userId)
  return count > 0
}

/** Restores the inactive account from the archive entry the caller read. */
export async function restoreAccountFromTrash(
  db: Db,
  account: { id: string; role: Role; accountDeletedAt: Date },
  operation: ManagementOperation,
  origin: AccountManagementOrigin,
) {
  const { count } = await db.user.updateMany({
    where: {
      id: account.id,
      role: account.role,
      isActive: false,
      accountDeletedAt: account.accountDeletedAt,
    },
    data: { accountDeletedAt: null },
  })
  if (!count) return false
  await revokeSessions(db, account.id)
  await writeAccountManagementChange(db, operation, {
    subjectAccountId: account.id,
    action: "RESTORED",
    origin,
    changedFields: ["accountDeletedAt"],
    changes: {
      accountDeletedAt: {
        before: account.accountDeletedAt.toISOString(),
        after: null,
      },
      sessionsRevoked: true,
    },
  })
  return true
}

/**
 * Deletes the account row while it still matches `guard`. An account other
 * records still reference is a 409 with `linkedMessage` (where to keep it).
 */
export async function deleteAccountPermanently(
  db: Db,
  userId: string,
  {
    guard = {},
    linkedMessage,
  }: { guard?: Prisma.UserWhereInput; linkedMessage: string },
) {
  try {
    const { count } = await db.user.deleteMany({
      where: { ...guard, id: userId },
    })
    return count > 0
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new HttpError(409, linkedMessage)
    throw error
  }
}
