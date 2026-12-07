import {
  Prisma,
  Role,
  EmployeeStatus,
  type EmploymentType,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { insensitive, paginate } from "../../shared/query/pagination.js"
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
    employee: {
      include: {
        department: { select: { id: true, name: true, code: true } },
        team: { select: { id: true, name: true } },
        leaveRequestDays: { where: leaveDay, take: 1, select: { id: true } },
      },
    },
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
      archived?: boolean
    },
    today = manilaCalendarDay(),
  ) {
    const leaveDay = approvedLeaveDayWhere(today)
    const onLeave = {
      employee: { is: { leaveRequestDays: { some: leaveDay } } },
    }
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
    const { rows, ...page } = await paginate(filters.page, {
      rows: (db, window) =>
        db.user.findMany({
          where,
          select: directoryAccountSelect(leaveDay),
          orderBy: [{ fullName: "asc" }, { email: "asc" }, { id: "asc" }],
          ...window,
        }),
      count: (db) => db.user.count({ where }),
    })
    return { employees: rows.map(directoryEmployee), ...page }
  },
  async findById(id: string, today = manilaCalendarDay()) {
    const account = await getPrisma()!.user.findFirst({
      where: {
        ...(id.startsWith("account:")
          ? { id: id.slice(8) }
          : { employee: { is: { id } } }),
        role: { in: [Role.ADMIN, Role.STAFF] },
        accountDeletedAt: null,
      },
      select: directoryAccountSelect(approvedLeaveDayWhere(today)),
    })
    return account ? directoryEmployee(account) : null
  },
}
