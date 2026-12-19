import { Router } from "express"
import { Role } from "../../generated/prisma/client.js"
import {
  requireAuth,
  requirePermission,
  requireRole,
} from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import { usersService } from "./users.service.js"
import {
  readAdminAccess,
  readAdminAccessCatalog,
  updateAdminAccess,
} from "./admin-access.service.js"
import { listAdministrationLogs } from "./administration-logs.service.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import { publicUser, publicUserInclude } from "./users.dto.js"

export const usersRouter = Router()
usersRouter.use(requireAuth)
usersRouter.use(requireRole(Role.SUPERADMIN))

usersRouter.get(
  "/logs",
  requirePermission(Permission.ACCOUNTS_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    return response.json(await listAdministrationLogs(request.query))
  },
)

usersRouter.get("/access-catalog", async (_request, response) => {
  response.set("Cache-Control", "private, no-store")
  return response.json(await readAdminAccessCatalog())
})

usersRouter.get("/:id/access", async (request, response) => {
  response.set("Cache-Control", "private, no-store")
  return response.json(
    await readAdminAccess(request.auth!, String(request.params.id)),
  )
})

usersRouter.patch("/:id/access", async (request, response) => {
  response.set("Cache-Control", "private, no-store")
  return response.json(
    await updateAdminAccess(
      request.auth!,
      String(request.params.id),
      request.body ?? {},
    ),
  )
})

usersRouter.get(
  "/:id",
  requirePermission(Permission.ACCOUNTS_READ),
  async (request, response) => {
    const id = request.params.id
    if (!isRecordId(id)) fail(400, "Invalid account ID")
    const user = await getPrisma()!.user.findUnique({
      where: { id },
      include: publicUserInclude,
    })
    if (!user) fail(404, "Account not found")
    response.set("Cache-Control", "private, no-store")
    return response.json({ user: publicUser(user) })
  },
)

usersRouter.post(
  "/:id/password",
  requirePermission(Permission.ACCOUNTS_RESET_PASSWORD),
  async (request, response) => {
    await usersService.changePassword(
      request.auth!,
      String(request.params.id),
      request.body?.newPassword,
    )
    return response.status(204).send()
  },
)

usersRouter.patch(
  "/:id/status",
  requirePermission(Permission.ACCOUNTS_STATUS_BASIC),
  async (request, response) => {
    const result = await usersService.changeStatus(
      request.auth!,
      String(request.params.id),
      request.body?.isActive,
    )
    return response.json(result)
  },
)

usersRouter.post(
  "/:id/restore",
  requirePermission(Permission.ACCOUNTS_STATUS_BASIC),
  async (request, response) => {
    const result = await usersService.restoreUser(
      request.auth!,
      String(request.params.id),
    )
    return response.json(result)
  },
)

usersRouter.delete(
  "/:id",
  requirePermission(Permission.ACCOUNTS_STATUS_BASIC),
  async (request, response) => {
    const result = await usersService.softDeleteUser(
      request.auth!,
      String(request.params.id),
    )
    return response.json(result)
  },
)

usersRouter.delete(
  "/:id/permanent",
  requirePermission(Permission.ACCOUNTS_STATUS_BASIC),
  async (request, response) => {
    const result = await usersService.permanentlyDeleteUser(
      request.auth!,
      String(request.params.id),
    )
    return response.json(result)
  },
)

usersRouter.get(
  "/",
  requirePermission(Permission.ACCOUNTS_READ),
  async (request, response) => {
    const result = await usersService.listUsers(request.query)
    return response.json(result)
  },
)

usersRouter.post(
  "/",
  requirePermission(Permission.ACCOUNTS_CREATE_BASIC),
  async (request, response) => {
    const result = await usersService.createUser(
      request.auth!,
      request.body ?? {},
    )
    return response.status(201).json(result)
  },
)

usersRouter.patch(
  "/:id",
  requirePermission(Permission.ACCOUNTS_ASSIGN_BASIC),
  async (request, response) => {
    return response.json(
      await usersService.updateUser(
        request.auth!,
        String(request.params.id),
        request.body ?? {},
      ),
    )
  },
)

usersRouter.patch(
  "/:id/role",
  requirePermission(Permission.ACCOUNTS_ASSIGN_BASIC),
  async (request, response) => {
    const result = await usersService.changeRole(
      request.auth!,
      String(request.params.id),
      request.body?.role,
    )
    return response.json(result)
  },
)
