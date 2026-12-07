import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { Router } from "express"
import { requireAuth, requirePermission } from "../auth/auth.middleware.js"
import { hasPermission, Permission } from "../auth/auth.permissions.js"
import { recordIdParam } from "../../shared/validation.js"
import { departmentsService } from "./departments.service.js"
import { teamsService } from "./teams.service.js"
import { createManagementOperation } from "../../shared/management-history.js"

// Service errors are HttpErrors; Express 5 forwards them to `handleError`.
export const departmentsRouter = Router()
departmentsRouter.use(requireAuth)
departmentsRouter.param("departmentId", recordIdParam("Invalid department ID"))

// Project Management needs department metadata and actual project counts.
// Both read permissions are checked; the existing general department routes
// remain unchanged for Staff and People & HR.
departmentsRouter.get(
  "/project-management-directory",
  requirePermission(Permission.MODULES_ACCESS_ALL),
  requirePermission(Permission.ORGANIZATION_READ_ALL),
  requirePermission(Permission.DEPARTMENTS_READ),
  async (_request, response) => {
    response.json(await departmentsService.listProjectManagementDepartments())
  },
)

departmentsRouter.get(
  "/project-management-directory/:departmentId",
  requirePermission(Permission.MODULES_ACCESS_ALL),
  requirePermission(Permission.ORGANIZATION_READ_ALL),
  requirePermission(Permission.DEPARTMENTS_READ),
  async (request, response) => {
    response.json(
      await departmentsService.getProjectManagementDepartmentDetails(
        String(request.params.departmentId),
      ),
    )
  },
)

// Directory readers receive summaries; HR readers retain management metadata.
departmentsRouter.get(
  "/",
  requirePermission(Permission.DEPARTMENTS_READ),
  async (request, response) => {
    response.json(await departmentsService.listDepartments(request.auth!.user))
  },
)

// GET /api/departments/eligible-heads - List staff users who can be assigned as department head
departmentsRouter.get("/eligible-heads", async (request, response) => {
  const permission =
    request.query.new === "true"
      ? Permission.DEPARTMENTS_CREATE
      : Permission.DEPARTMENTS_MANAGE
  if (!hasPermission(request.auth!.user, permission))
    return response.status(403).json({ error: "Insufficient permissions" })
  response.json(await departmentsService.listEligibleHeads(request.query))
})

// GET /api/departments/employee-options - Search employee records for department assignment
departmentsRouter.get(
  "/employee-options",
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response.json(await departmentsService.getEmployeeOptions(request.query))
  },
)

// GET /api/departments/:id - Get department details with list of members and teams
departmentsRouter.get(
  "/:id",
  requirePermission(Permission.DEPARTMENTS_READ),
  // This response contains employee contact, HR and account lifecycle details.
  // Head staffing uses the independently scoped workload/workflow endpoints.
  requirePermission(Permission.DEPARTMENTS_DETAILS),
  async (request, response) => {
    response.json(
      await departmentsService.getDepartmentById(String(request.params.id)),
    )
  },
)

// POST /api/departments - Create a new department
departmentsRouter.post(
  "/",
  requireAdminPage("departments", "create"),
  requirePermission(Permission.DEPARTMENTS_CREATE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await departmentsService.createDepartment(
          request.body,
          createManagementOperation(request.auth!),
        ),
      )
  },
)

// PUT /api/departments/:id - Update department details or head
departmentsRouter.put(
  "/:id",
  requireAdminPage("departments", "edit"),
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response.json(
      await departmentsService.updateDepartment(
        String(request.params.id),
        request.body,
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// POST /api/departments/:id/members - Assign employees to this department
departmentsRouter.post(
  "/:id/members",
  requireAdminPage("departments", "edit"),
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response.json(
      await departmentsService.assignMembers(
        String(request.params.id),
        request.body,
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// DELETE /api/departments/:id/members/:memberId - Remove employee from department
departmentsRouter.delete(
  "/:id/members/:memberId",
  requireAdminPage("departments", "delete"),
  requirePermission(Permission.DEPARTMENTS_DELETE),
  async (request, response) => {
    response.json(
      await departmentsService.removeMember(
        String(request.params.id),
        String(request.params.memberId),
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// DELETE /api/departments/:id - Delete department
departmentsRouter.delete(
  "/:id",
  requireAdminPage("departments", "delete"),
  requirePermission(Permission.DEPARTMENTS_DELETE),
  async (request, response) => {
    response.json(
      await departmentsService.deleteDepartment(
        String(request.params.id),
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// POST /api/departments/:id/teams - Create a team in department
departmentsRouter.post(
  "/:id/teams",
  requireAdminPage("departments", "edit"),
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await teamsService.createTeam(
          String(request.params.id),
          request.body,
          createManagementOperation(request.auth!),
        ),
      )
  },
)

// PUT /api/departments/:id/teams/:teamId - Update a team
departmentsRouter.put(
  "/:id/teams/:teamId",
  requireAdminPage("departments", "edit"),
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response.json(
      await teamsService.updateTeam(
        String(request.params.id),
        String(request.params.teamId),
        request.body,
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// DELETE /api/departments/:id/teams/:teamId - Delete a team
departmentsRouter.delete(
  "/:id/teams/:teamId",
  requireAdminPage("departments", "delete"),
  requirePermission(Permission.DEPARTMENTS_DELETE),
  async (request, response) => {
    response.json(
      await teamsService.deleteTeam(
        String(request.params.id),
        String(request.params.teamId),
        createManagementOperation(request.auth!),
      ),
    )
  },
)

// PATCH /api/departments/:id/members/:memberId - Update member position and team
departmentsRouter.patch(
  "/:id/members/:memberId",
  requireAdminPage("departments", "edit"),
  requirePermission(Permission.DEPARTMENTS_MANAGE),
  async (request, response) => {
    response.json(
      await departmentsService.updateMember(
        String(request.params.id),
        String(request.params.memberId),
        request.body ?? {},
        createManagementOperation(request.auth!),
      ),
    )
  },
)
