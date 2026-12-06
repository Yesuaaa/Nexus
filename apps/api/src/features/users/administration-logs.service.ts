import {
  AccountManagementAction,
  AccountManagementOrigin,
  type Prisma,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import {
  insensitive,
  paginate,
  parsePage,
} from "../../shared/query/pagination.js"
import { isRecordId } from "../../shared/validation.js"
import profileDetails from "../auth/admin-access-profiles.json" with { type: "json" }
import { isAdminAccessProfile } from "../auth/auth.permissions.js"
import { adminPageGrantLabel } from "../auth/admin-access-catalog.js"

const actionLabels = {
  CREATED: "Account created",
  PROFILE_UPDATED: "Account profile updated",
  ROLE_CHANGED: "Account role changed",
  STATUS_CHANGED: "Account status changed",
  PASSWORD_RESET: "Password reset",
  ARCHIVED: "Account archived",
  RESTORED: "Account restored",
  DELETED: "Account deleted",
  ACCESS_CHANGED: "Admin access changed",
  ACCESS_ROLE_CREATED: "Admin access role created",
  ACCESS_ROLE_UPDATED: "Admin access role updated",
} satisfies Record<AccountManagementAction, string>

const fieldLabels: Record<string, string> = {
  fullName: "Full name",
  email: "Email",
  contactNumber: "Contact number",
  role: "Role",
  isActive: "Active",
  accountDeletedAt: "Archived at",
  adminAccessProfiles: "Access profiles",
  adminAccessRoles: "Access roles",
  adminPageAccess: "Page permissions",
  accessRoleName: "Role name",
  accessRolePermissions: "Role permissions",
}

function logValue(key: string, value: Prisma.JsonValue | undefined) {
  if (Array.isArray(value)) {
    const labels =
      key === "adminAccessProfiles"
        ? value
            .filter(isAdminAccessProfile)
            .map((profile) => profileDetails[profile].label)
        : value
            .filter((entry): entry is string => typeof entry === "string")
            .map((entry) =>
              key === "adminPageAccess" ? adminPageGrantLabel(entry) : entry,
            )
    return labels.length ? labels.join(", ") : "None"
  }
  return typeof value === "string" || typeof value === "boolean" ? value : null
}

export async function listAdministrationLogs(query: Record<string, unknown>) {
  const filters: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    if (
      ![
        "page",
        "search",
        "event",
        "source",
        "from",
        "to",
        "actorId",
        "subjectId",
      ].includes(key) ||
      typeof value !== "string" ||
      value.length > 80 ||
      value.includes("\0")
    )
      fail(400, "Invalid administration log filters")
    filters[key] = value
  }
  const page = parsePage(filters.page)
  const asOf = new Date()
  const from = filters.from
    ? new Date(filters.from)
    : new Date(asOf.getTime() - 30 * 86400000)
  const to = filters.to ? new Date(filters.to) : asOf
  const action = Object.values(AccountManagementAction).find(
    (value) => value === filters.event,
  )
  const origin = Object.values(AccountManagementOrigin).find(
    (value) => value === filters.source,
  )
  if (
    page === null ||
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from > to ||
    (filters.event && !action) ||
    (filters.source && !origin) ||
    (filters.actorId && !isRecordId(filters.actorId)) ||
    (filters.subjectId && !isRecordId(filters.subjectId))
  )
    fail(400, "Invalid administration log filters")

  const prisma = getPrisma()!
  const search = filters.search?.trim() ?? ""
  const logPage = await prisma.$transaction(
    async (tx) => {
      const accounts = search
        ? await tx.user.findMany({
            where: insensitive<Prisma.UserWhereInput>(search, [
              "id",
              "fullName",
            ]),
            select: { id: true },
          })
        : []
      const accountIds = accounts.map(({ id }) => id)
      const roleMatches = search
        ? await tx.adminAccessRole.findMany({
            where: insensitive<Prisma.AdminAccessRoleWhereInput>(search, [
              "name",
              "id",
            ]),
            select: { id: true },
          })
        : []
      const matchingActions = Object.values(AccountManagementAction).filter(
        (event) =>
          actionLabels[event].toLowerCase().includes(search.toLowerCase()),
      )
      const where: Prisma.AccountManagementChangeWhereInput = {
        createdAt: { gte: from, lte: to < asOf ? to : asOf },
        action,
        origin,
        actorAccountId: filters.actorId,
        subjectAccountId: filters.subjectId,
        ...(search && {
          OR: [
            ...insensitive<Prisma.AccountManagementChangeWhereInput>(search, [
              "actorAccountId",
              "subjectAccountId",
            ]).OR!,
            { actorAccountId: { in: accountIds } },
            { subjectAccountId: { in: accountIds } },
            { subjectAccessRoleId: { in: roleMatches.map(({ id }) => id) } },
            { action: { in: matchingActions } },
          ],
        }),
      }
      const { rows, ...result } = await paginate(
        page,
        {
          rows: (db, window) =>
            db.accountManagementChange.findMany({
              where,
              ...window,
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            }),
          count: (db) => db.accountManagementChange.count({ where }),
        },
        { tx },
      )
      const people = await tx.user.findMany({
        where: {
          id: {
            in: [
              ...new Set(
                rows
                  .flatMap(({ actorAccountId, subjectAccountId }) => [
                    actorAccountId,
                    subjectAccountId,
                  ])
                  .filter((id): id is string => id !== null),
              ),
            ],
          },
        },
        select: { id: true, fullName: true },
      })
      const names = new Map(people.map(({ id, fullName }) => [id, fullName]))
      const roles = await tx.adminAccessRole.findMany({
        where: {
          id: {
            in: rows.flatMap(({ subjectAccessRoleId }) =>
              subjectAccessRoleId ? [subjectAccessRoleId] : [],
            ),
          },
        },
        select: { id: true, name: true },
      })
      const roleNames = new Map(roles.map(({ id, name }) => [id, name]))
      return {
        ...result,
        events: rows.map((row) => {
          const actorName = names.get(row.actorAccountId)
          const target = row.subjectAccessRoleId
            ? {
                type: "Admin access role",
                id: row.subjectAccessRoleId,
                label: roleNames.get(row.subjectAccessRoleId) ?? null,
              }
            : {
                type: "Account",
                id: row.subjectAccountId,
                label: row.subjectAccountId
                  ? (names.get(row.subjectAccountId) ?? null)
                  : null,
              }
          const data =
            row.changes &&
            typeof row.changes === "object" &&
            !Array.isArray(row.changes)
              ? row.changes
              : {}
          const changes = row.changedFields.map((key) => {
            const field = fieldLabels[key] ?? key
            const transition = data[key]
            return transition &&
              typeof transition === "object" &&
              !Array.isArray(transition)
              ? {
                  field,
                  before: logValue(key, transition.before),
                  after: logValue(key, transition.after),
                }
              : { field }
          })
          return {
            id: row.id,
            event: row.action,
            action: actionLabels[row.action],
            message: actionLabels[row.action],
            source: row.origin,
            outcome: "SUCCESS",
            actorId: row.actorAccountId,
            actorRole: row.actorRoleAtTime,
            actor: {
              id: row.actorAccountId,
              name: actorName ?? "Unavailable",
              role: row.actorRoleAtTime,
              attribution: actorName ? "CURRENT" : "UNAVAILABLE",
            },
            target,
            changes: [],
            effects: [
              {
                id: row.id,
                action: actionLabels[row.action],
                target,
                changes,
                notes: [],
              },
            ],
            createdAt: row.createdAt,
            operationId: row.operationId,
            subjectId: target.id,
            endpoint: null,
            requestId: null,
            correlationId: null,
            status: null,
            failureCode: null,
            failureReason: null,
          }
        }),
      }
    },
    { isolationLevel: "RepeatableRead" },
  )
  return { ...logPage, asOf, retentionDays: null }
}
