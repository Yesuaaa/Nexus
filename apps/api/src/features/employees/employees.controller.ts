import { lockPayrollPremiumSources } from "../../shared/db/locks.js"
import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { Router } from "express"
import {
  type Prisma,
  EmployeeStatus,
  EmploymentType,
  Role,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { mapPrismaErrors } from "../../shared/http-error.js"
import {
  createManagementOperation,
  type ManagementOperation,
} from "../../shared/management-history.js"
import { writeAccountManagementChange } from "../users/account-management-history.js"
import {
  writeWorkforceManagementChange,
  type WorkforceManagementChangeInput,
} from "./workforce-management-history.js"
import {
  PASSWORD_POLICY_MESSAGE,
  isStrongPassword,
} from "../../shared/password-policy.js"
import { parseQueryString } from "../../shared/query-helpers.js"
import { PAGE_SIZE, parsePage } from "../../shared/query/pagination.js"
import {
  assertRecordUnchanged,
  parseExpectedUpdatedAt,
} from "../../shared/record-version.js"
import { requireAuth, requirePermission } from "../auth/auth.middleware.js"
import { hashPassword } from "../auth/auth.password.js"
import { Permission } from "../auth/auth.permissions.js"
import { usersRepository } from "../users/users.repository.js"
import { assertNotSelf } from "../users/account-lifecycle.js"
import { canAssignRole, canCreateRole } from "../users/users.policy.js"
import { validateAdminAccess } from "../users/admin-access.service.js"
import { employeeInclude, employeesRepository } from "./employees.repository.js"
import { validateEmployeeInput } from "./employees.schema.js"
import { createEmployeeWithAttribution } from "./employee-creation.service.js"
import {
  createEmployeeAccount,
  changeEmployeePassword,
  EmployeeError,
  getEmployeeStatusOptions,
  manageEmployeeLoginArchive,
  setEmployeeLoginStatus,
  syncEmployeeForUser,
  updateEmployee,
  withoutEmployeeAccountDetails,
} from "./employees.service.js"

async function updateLinkedAccountRole(
  tx: Prisma.TransactionClient,
  accountId: string | null,
  role: unknown,
  operation: ManagementOperation,
) {
  if (role === undefined) return
  if (role !== Role.ADMIN && role !== Role.STAFF && role !== Role.USER)
    throw new EmployeeError(400, "Invalid employee account role")
  if (!accountId || operation.actorRoleAtTime !== Role.SUPERADMIN)
    throw new EmployeeError(403, "You cannot change this account's role")
  assertNotSelf(
    operation.actorAccountId,
    accountId,
    "You cannot change your own role",
  )
  const account = await tx.user.findUnique({
    where: { id: accountId },
    select: { role: true },
  })
  if (account?.role !== Role.ADMIN && account?.role !== Role.STAFF)
    throw new EmployeeError(409, "Role changed; refresh and retry")
  if (!canAssignRole(operation.actorRoleAtTime, account.role, role))
    throw new EmployeeError(403, "You cannot change this account's role")
  await usersRepository.changeUserRoleWithSync(
    accountId,
    account.role,
    role,
    syncEmployeeForUser,
    operation,
    undefined,
    tx,
  )
}

export const employeesRouter = Router()
employeesRouter.use(requireAuth)

// GET /api/employees - Search and paginate employee records.
employeesRouter.get(
  "/",
  requirePermission(Permission.EMPLOYEES_READ),
  async (request, response) => {
    const search = parseQueryString(request.query.search)
    const departmentId = parseQueryString(request.query.departmentId)
    const employmentType = parseQueryString(request.query.employmentType)
    const status = parseQueryString(request.query.status)
    const page = parsePage(request.query.page)
    const pageSize =
      request.query.pageSize === undefined
        ? PAGE_SIZE
        : parsePage(request.query.pageSize)
    const archived = parseQueryString(request.query.archived)

    if (
      archived === null ||
      !["", "true", "false"].includes(archived) ||
      search === null ||
      departmentId === null ||
      employmentType === null ||
      status === null ||
      search.length > 100 ||
      departmentId.length > 80 ||
      page === null ||
      pageSize === null ||
      pageSize > 100 ||
      (employmentType &&
        !Object.values(EmploymentType).includes(
          employmentType as EmploymentType,
        )) ||
      (status &&
        !Object.values(EmployeeStatus).includes(status as EmployeeStatus))
    ) {
      return response.status(400).json({ error: "Invalid employee filters" })
    }

    return response.json(
      await employeesRepository.listAccounts({
        search,
        departmentId,
        employmentType,
        status,
        page,
        pageSize,
        archived: archived === "true",
      }),
    )
  },
)

// POST /api/employees - Create an employee record.
employeesRouter.post(
  "/",
  requireAdminPage("employees", "create"),
  requirePermission(Permission.EMPLOYEES_CREATE),
  async (request, response) => {
    const parsed = validateEmployeeInput(request.body, false)
    if ("error" in parsed) {
      return response.status(400).json({ error: parsed.error })
    }
    if (
      typeof request.body?.startDate === "string" &&
      request.body.startDate.slice(0, 10) <
        manilaCalendarDay().toISOString().slice(0, 10)
    )
      return response
        .status(400)
        .json({ error: "Start date must be today or later" })
    const requestedRole: unknown = request.body?.accountRole
    const accountRole = requestedRole === undefined ? Role.STAFF : requestedRole
    const auth = request.auth!
    if (accountRole !== Role.ADMIN && accountRole !== Role.STAFF) {
      return response.status(400).json({ error: "Choose Admin or Staff" })
    }
    if (
      accountRole === Role.ADMIN &&
      !canCreateRole(auth.user.role, accountRole)
    ) {
      return response
        .status(403)
        .json({ error: "You cannot create an Admin account" })
    }
    const requestedAccess: unknown = request.body?.adminPageAccess
    if (requestedAccess !== undefined && accountRole !== Role.ADMIN) {
      return response.status(400).json({
        error: "Page permissions can only be assigned to Admin accounts",
      })
    }
    const adminPageAccess =
      requestedAccess === undefined
        ? undefined
        : validateAdminAccess(requestedAccess)
    const password: unknown = request.body?.password
    if (!isStrongPassword(password)) {
      return response.status(400).json({ error: PASSWORD_POLICY_MESSAGE })
    }
    const passwordHash = await hashPassword(password)
    const operation = createManagementOperation(auth)
    const employee = await getPrisma()!.$transaction(async (tx) => {
      await lockPayrollPremiumSources(tx, "source")
      const account = await createEmployeeAccount(
        tx,
        {
          email: parsed.value.email ?? null,
          fullName: parsed.value.fullName ?? "",
          contactNumber: parsed.value.contactNumber ?? null,
          position: parsed.value.position ?? null,
          departmentId: parsed.value.departmentId ?? null,
          teamId: parsed.value.teamId ?? null,
          status: parsed.value.status,
        },
        passwordHash,
        accountRole,
        adminPageAccess,
      )
      return createEmployeeWithAttribution(
        tx,
        { ...parsed.value, userId: account.id },
        operation,
        "NEW_ACCOUNT",
      )
    })
    return response
      .status(201)
      .json({ employee: withoutEmployeeAccountDetails(employee) })
  },
)

// GET /api/employees/team-options?departmentId= - Team choices for the employee
// form. Employee editors may not have department details access.
employeesRouter.get(
  "/team-options",
  requirePermission(Permission.EMPLOYEES_READ),
  async (request, response) => {
    const departmentId = parseQueryString(request.query.departmentId)
    if (!departmentId || departmentId.length > 80)
      return response.status(400).json({ error: "Select a department" })
    return response.json({
      teams: await employeesRepository.listTeamOptions(departmentId),
    })
  },
)

// GET /api/employees/:id/status-options - Read department head handoff choices.
employeesRouter.get(
  "/:id/status-options",
  requirePermission(Permission.EMPLOYEES_MANAGE),
  async (request, response) => {
    const options = await getPrisma()!.$transaction((tx) =>
      getEmployeeStatusOptions(tx, String(request.params.id)),
    )
    return response.json(options)
  },
)

// GET /api/employees/:id - Read a single employee record.
employeesRouter.get(
  "/:id",
  requirePermission(Permission.EMPLOYEES_READ),
  async (request, response) => {
    const employee = await employeesRepository.findById(
      String(request.params.id),
    )
    if (!employee) {
      return response.status(404).json({ error: "Employee not found" })
    }
    return response.json({ employee })
  },
)

employeesRouter.post(
  "/accounts/:accountId/profile",
  requireAdminPage("employees", "create"),
  requirePermission(Permission.EMPLOYEES_CREATE),
  async (request, response) => {
    const parsed = validateEmployeeInput(request.body, false)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    if (request.body?.password !== undefined)
      return response
        .status(400)
        .json({ error: "This account already has login credentials" })
    const expectedUpdatedAt = parseExpectedUpdatedAt(request.body)
    const operation = createManagementOperation(request.auth!)
    const employee = await getPrisma()!.$transaction(
      async (tx) => {
        await lockPayrollPremiumSources(tx, "source")
        const user = await tx.user.findFirst({
          where: {
            id: String(request.params.accountId),
            role: { in: [Role.ADMIN, Role.STAFF] },
            accountDeletedAt: null,
          },
          select: {
            id: true,
            email: true,
            fullName: true,
            contactNumber: true,
            isActive: true,
            updatedAt: true,
            employee: { select: { id: true } },
          },
        })
        if (!user) throw new EmployeeError(404, "Account not found")
        if (user.employee)
          throw new EmployeeError(
            409,
            "This account already has employee details. Refresh and try again.",
          )
        // The form also re-sends the account's name, email and phone number.
        assertRecordUnchanged(user.updatedAt, expectedUpdatedAt)
        const status =
          parsed.value.status ??
          (user.isActive ? EmployeeStatus.ACTIVE : EmployeeStatus.INACTIVE)
        if ((status !== EmployeeStatus.INACTIVE) !== user.isActive)
          throw new EmployeeError(
            409,
            "Complete the employee details before changing account status",
          )
        const saved = await createEmployeeWithAttribution(
          tx,
          { ...parsed.value, status, userId: user.id },
          operation,
          "EXISTING_ACCOUNT_PROFILE",
        )
        await updateLinkedAccountRole(
          tx,
          user.id,
          request.body?.accountRole,
          operation,
        )
        return saved
      },
      { isolationLevel: "Serializable" },
    )
    return response
      .status(201)
      .json({ employee: withoutEmployeeAccountDetails(employee) })
  },
)

// PUT /api/employees/:id - Partially update employee data.
employeesRouter.put(
  "/:id",
  requireAdminPage("employees", "edit"),
  requirePermission(Permission.EMPLOYEES_MANAGE),
  async (request, response) => {
    const parsed = validateEmployeeInput(request.body, true)
    if ("error" in parsed) {
      return response.status(400).json({ error: parsed.error })
    }
    if (request.body?.password !== undefined)
      return response.status(400).json({
        error: "Create a login account using the separate account form.",
      })
    const expectedUpdatedAt = parseExpectedUpdatedAt(request.body)
    const operation = createManagementOperation(request.auth!)
    const employee = await getPrisma()!.$transaction(async (tx) => {
      if (
        parsed.value.status !== undefined ||
        parsed.value.employmentType !== undefined ||
        parsed.value.startDate !== undefined ||
        parsed.value.departmentId !== undefined ||
        request.body?.accountRole !== undefined
      )
        await lockPayrollPremiumSources(tx, "source")
      const saved = await updateEmployee(
        tx,
        String(request.params.id),
        parsed.value,
        { operation, expectedUpdatedAt },
      )
      await updateLinkedAccountRole(
        tx,
        saved.userId,
        request.body?.accountRole,
        operation,
      )
      return saved
    })
    return response.json({
      employee: withoutEmployeeAccountDetails(employee),
    })
  },
)

employeesRouter.post(
  "/:id/account",
  requireAdminPage("employees", "create"),
  requirePermission(Permission.EMPLOYEES_CREATE),
  async (request, response) => {
    const password: unknown = request.body?.password
    if (!isStrongPassword(password))
      return response.status(400).json({ error: PASSWORD_POLICY_MESSAGE })
    const passwordHash = await hashPassword(password)
    const operation = createManagementOperation(request.auth!)
    const employee = await getPrisma()!.$transaction(
      async (tx) => {
        if (request.body?.accountRole !== undefined)
          await lockPayrollPremiumSources(tx, "source")
        const existing = await tx.employee.findUnique({
          where: { id: String(request.params.id) },
          include: employeeInclude,
        })
        if (!existing) throw new EmployeeError(404, "Employee not found")
        if (existing.user)
          throw new EmployeeError(
            409,
            "Employee already has an account. Manage archived accounts from Archive.",
          )
        const account = await createEmployeeAccount(tx, existing, passwordHash)
        const updated = await updateEmployee(tx, existing.id, {
          userId: account.id,
        })
        const login = await tx.user.findUniqueOrThrow({
          where: { id: account.id },
          select: {
            role: true,
            isActive: true,
            departmentId: true,
            teamId: true,
          },
        })
        await writeAccountManagementChange(tx, operation, {
          subjectAccountId: account.id,
          origin: "EMPLOYEE_MANAGEMENT",
          action: "CREATED",
          changedFields: [
            "role",
            "isActive",
            "fullName",
            "email",
            "contactNumber",
          ],
          changes: {
            role: { before: null, after: login.role },
            isActive: { before: null, after: login.isActive },
          },
        })
        const changedFields = (
          ["userId", "departmentId", "teamId"] as const
        ).filter((key) => existing[key] !== updated[key])
        if (changedFields.length) {
          const changes: Extract<
            WorkforceManagementChangeInput,
            { action: "ASSIGNMENT_CHANGED" }
          >["changes"] = {}
          for (const key of changedFields)
            changes[key] = { before: existing[key], after: updated[key] }
          await writeWorkforceManagementChange(tx, operation, {
            origin: "EMPLOYEE_MANAGEMENT",
            action: "ASSIGNMENT_CHANGED",
            subjectType: "EMPLOYEE",
            subjectId: updated.id,
            changedFields,
            changes,
          })
        }
        if (login.departmentId) {
          await writeWorkforceManagementChange(tx, operation, {
            origin: "EMPLOYEE_MANAGEMENT",
            action: "ASSIGNMENT_CHANGED",
            subjectType: "DEPARTMENT",
            subjectId: login.departmentId,
            changedFields: [
              "departmentId",
              ...(login.teamId ? ["teamId" as const] : []),
            ],
            changes: {
              affectedAccountId: account.id,
              departmentId: { before: null, after: login.departmentId },
              ...(login.teamId
                ? { teamId: { before: null, after: login.teamId } }
                : {}),
            },
          })
        }
        return updated
      },
      { isolationLevel: "Serializable" },
    )
    return response
      .status(201)
      .json({ employee: withoutEmployeeAccountDetails(employee) })
  },
)

// Login lifecycle: STAFF logins only, never the actor's own.
employeesRouter.post(
  "/:id/account/password",
  requireAdminPage("employees", "edit"),
  requirePermission(Permission.EMPLOYEES_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    await changeEmployeePassword(
      request.auth!,
      String(request.params.id),
      request.body?.newPassword,
    )
    return response.status(204).send()
  },
)

employeesRouter.patch(
  "/:id/account/status",
  requireAdminPage("employees", "edit"),
  requirePermission(Permission.EMPLOYEES_MANAGE),
  async (request, response) => {
    if (typeof request.body?.isActive !== "boolean") {
      return response
        .status(400)
        .json({ error: "Provide a valid account status" })
    }
    await setEmployeeLoginStatus(
      request.auth!,
      String(request.params.id),
      request.body.isActive,
    )
    return response.status(204).send()
  },
)

for (const { method, path, action, grant } of [
  {
    method: "delete",
    path: "/:id/account",
    action: "archive",
    grant: "delete",
  },
  {
    method: "post",
    path: "/:id/account/restore",
    action: "restore",
    grant: "edit",
  },
  {
    method: "delete",
    path: "/:id/account/permanent",
    action: "permanent",
    grant: "delete",
  },
] as const) {
  employeesRouter[method](
    path,
    requireAdminPage("employees", grant),
    requirePermission(Permission.EMPLOYEES_MANAGE),
    async (request, response) => {
      await manageEmployeeLoginArchive(
        request.auth!,
        String(request.params.id),
        action,
      )
      return response.status(204).send()
    },
  )
}

// Employee writes share these conflict messages (P2002 is employee ID/email).
employeesRouter.use(
  mapPrismaErrors({
    P2002: {
      status: 409,
      message: "Employee ID or account email already exists",
    },
    P2003: {
      status: 400,
      message: "A selected department or team no longer exists",
    },
    P2025: { status: 409, message: "Employee changed; refresh and retry" },
    P2034: { status: 409, message: "Employee changed; refresh and retry" },
  }),
)
