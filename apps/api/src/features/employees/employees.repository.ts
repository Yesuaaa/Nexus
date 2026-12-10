import {
  Prisma,
  Role,
  EmployeeStatus,
  type EmploymentType,
} from "../../generated/prisma/client.js"
import { readTransaction } from "../../lib/database-read.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import {
  insensitive,
  PAGE_SIZE,
  pageWindow,
  paginate,
} from "../../shared/query/pagination.js"
import {
  departmentSummarySelect,
  teamSummarySelect,
} from "../../shared/query/selects.js"
import { profileImagePublicUrl } from "../services/service-image-storage.js"
import { approvedLeaveDayWhere } from "../leave/leave.repository.js"

export const employeeInclude = {
  department: { select: departmentSummarySelect },
  team: { select: teamSummarySelect },
  user: {
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      accountDeletedAt: true,
    },
  },
} satisfies Prisma.EmployeeInclude

const directoryEmployeeInclude = (leaveDay: Prisma.LeaveRequestDayWhereInput) =>
  ({
    department: { select: { id: true, name: true, code: true } },
    team: { select: { id: true, name: true } },
    leaveRequestDays: { where: leaveDay, take: 1, select: { id: true } },
  }) satisfies Prisma.EmployeeInclude

const directoryAccountSelect = (leaveDay: Prisma.LeaveRequestDayWhereInput) =>
  ({
    id: true,
    profileImagePath: true,
    fullName: true,
    email: true,
    contactNumber: true,
    isActive: true,
    role: true,
    accountDeletedAt: true,
    createdAt: true,
    updatedAt: true,
    employee: { include: directoryEmployeeInclude(leaveDay) },
  }) satisfies Prisma.UserSelect

function directoryEmployee(
  account: Prisma.UserGetPayload<{
    select: ReturnType<typeof directoryAccountSelect>
  }>,
) {
  const hr = account.employee
  return {
    id: hr?.id ?? `account:${account.id}`,
    accountId: account.id,
    hasEmployeeRecord: Boolean(hr),
    employeeId: hr?.employeeId ?? "",
    fullName: account.fullName?.trim() || account.email,
    imageUrl: profileImagePublicUrl(
      account.profileImagePath,
      hr?.profileImageUrl,
    ),
    email: account.email,
    contactNumber: account.contactNumber,
    position: hr?.position ?? null,
    employmentType: hr?.employmentType ?? null,
    status:
      !account.isActive || account.accountDeletedAt
        ? EmployeeStatus.INACTIVE
        : hr?.leaveRequestDays.length
          ? EmployeeStatus.ON_LEAVE
          : EmployeeStatus.ACTIVE,
    startDate: hr?.startDate ?? null,
    departmentId: hr?.departmentId ?? null,
    teamId: hr?.teamId ?? null,
    department: hr?.department ?? null,
    team: hr?.team ?? null,
    accountRole: account.role,
    accountDeletedAt: account.accountDeletedAt,
    hasAccount: !account.accountDeletedAt,
    accountIsActive: account.isActive,
    createdAt: hr?.createdAt ?? account.createdAt,
    updatedAt: hr?.updatedAt ?? account.updatedAt,
  }
}

/**
 * An HR record without a login, such as one whose account was permanently
 * deleted. It stays in the directory so HR can still open, edit or give it a
 * new login; its own status is shown because there is no account to follow.
 */
function directoryEmployeeWithoutAccount(
  hr: Prisma.EmployeeGetPayload<{
    include: ReturnType<typeof directoryEmployeeInclude>
  }>,
) {
  return {
    id: hr.id,
    accountId: null,
    hasEmployeeRecord: true,
    employeeId: hr.employeeId,
    fullName: hr.fullName,
    imageUrl: profileImagePublicUrl(null, hr.profileImageUrl),
    email: hr.email,
    contactNumber: hr.contactNumber,
    position: hr.position,
    employmentType: hr.employmentType,
    status:
      hr.status === EmployeeStatus.INACTIVE
        ? EmployeeStatus.INACTIVE
        : hr.leaveRequestDays.length
          ? EmployeeStatus.ON_LEAVE
          : EmployeeStatus.ACTIVE,
    startDate: hr.startDate,
    departmentId: hr.departmentId,
    teamId: hr.teamId,
    department: hr.department,
    team: hr.team,
    accountRole: null,
    accountDeletedAt: null,
    hasAccount: false,
    accountIsActive: null,
    createdAt: hr.createdAt,
    updatedAt: hr.updatedAt,
  }
}

export async function directoryLogin(tx: Prisma.TransactionClient, id: string) {
  const user = await tx.user.findFirst({
    where: id.startsWith("account:")
      ? { id: id.slice(8) }
      : { employee: { is: { id } } },
    select: { id: true, role: true, isActive: true, accountDeletedAt: true },
  })
  return user ? { user } : null
}

export const employeesRepository = {
  getPrisma() {
    return getPrisma()!
  },
  async listAccounts(
    filters: {
      search: string
      departmentId: string
      employmentType: string
      status: string
      page: number
      pageSize?: number
      archived?: boolean
    },
    today = manilaCalendarDay(),
  ) {
    const leaveDay = approvedLeaveDayWhere(today)
    const onLeaveToday = { leaveRequestDays: { some: leaveDay } }
    const onLeave = { employee: { is: onLeaveToday } }
    const hr: Prisma.EmployeeWhereInput = {
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.employmentType
        ? { employmentType: filters.employmentType as EmploymentType }
        : {}),
    }
    const status: Prisma.UserWhereInput =
      filters.status === EmployeeStatus.INACTIVE
        ? filters.archived
          ? {}
          : { isActive: false }
        : filters.status === EmployeeStatus.ON_LEAVE
          ? {
              isActive: true,
              accountDeletedAt: null,
              ...onLeave,
            }
          : filters.status === EmployeeStatus.ACTIVE
            ? {
                isActive: true,
                accountDeletedAt: null,
                NOT: onLeave,
              }
            : {}
    const where: Prisma.UserWhereInput = {
      role: { in: [Role.ADMIN, Role.STAFF] },
      accountDeletedAt: filters.archived ? { not: null } : null,
      ...(Object.keys(hr).length ? { employee: { is: hr } } : {}),
      AND: [status],
      ...insensitive<Prisma.UserWhereInput>(filters.search, [
        "fullName",
        "email",
        "contactNumber",
        (text) => ({ employee: { is: { employeeId: text } } }),
      ]),
    }
    const withoutAccount: Prisma.EmployeeWhereInput = {
      ...hr,
      userId: null,
      ...(filters.status === EmployeeStatus.INACTIVE
        ? { status: EmployeeStatus.INACTIVE }
        : filters.status
          ? {
              status: { not: EmployeeStatus.INACTIVE },
              ...(filters.status === EmployeeStatus.ON_LEAVE
                ? onLeaveToday
                : { NOT: onLeaveToday }),
            }
          : {}),
      ...insensitive<Prisma.EmployeeWhereInput>(filters.search, [
        "fullName",
        "email",
        "contactNumber",
        "employeeId",
      ]),
    }
    const pageSize = filters.pageSize ?? PAGE_SIZE
    return readTransaction(async (tx) => {
      const { rows, ...accounts } = await paginate(
        filters.page,
        {
          rows: (db, window) =>
            db.user.findMany({
              where,
              select: directoryAccountSelect(leaveDay),
              orderBy: [{ fullName: "asc" }, { email: "asc" }, { id: "asc" }],
              ...window,
            }),
          count: (db) => db.user.count({ where }),
        },
        { tx, pageSize },
      )
      const employees = rows.map(directoryEmployee)
      if (filters.archived) return { employees, ...accounts }
      // Records without an account follow the accounts, so one page can hold
      // the last accounts and the first of these.
      const { skip, take } = pageWindow(filters.page, pageSize)
      const unlinked = await tx.employee.findMany({
        where: withoutAccount,
        include: directoryEmployeeInclude(leaveDay),
        orderBy: [{ fullName: "asc" }, { id: "asc" }],
        skip: Math.max(0, skip - accounts.total),
        take: take - rows.length,
      })
      return {
        employees: [
          ...employees,
          ...unlinked.map(directoryEmployeeWithoutAccount),
        ],
        ...accounts,
        total:
          accounts.total + (await tx.employee.count({ where: withoutAccount })),
      }
    })
  },
  /** Only the names needed to place someone: no members, leads or contacts. */
  async listTeamOptions(departmentId: string) {
    return getPrisma()!.team.findMany({
      where: { departmentId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    })
  },
  async findById(id: string, today = manilaCalendarDay()) {
    const prisma = getPrisma()!
    const leaveDay = approvedLeaveDayWhere(today)
    const account = await prisma.user.findFirst({
      where: {
        ...(id.startsWith("account:")
          ? { id: id.slice(8) }
          : { employee: { is: { id } } }),
        role: { in: [Role.ADMIN, Role.STAFF] },
        accountDeletedAt: null,
      },
      select: directoryAccountSelect(leaveDay),
    })
    if (account) return directoryEmployee(account)
    const employee = await prisma.employee.findFirst({
      where: { id, userId: null },
      include: directoryEmployeeInclude(leaveDay),
    })
    return employee ? directoryEmployeeWithoutAccount(employee) : null
  },
}
