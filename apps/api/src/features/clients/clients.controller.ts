import { Router } from "express"
import { requireAuth, requirePermission } from "../auth/auth.middleware.js"
import { Role } from "../../generated/prisma/client.js"
import { allowsAdminPage, Permission } from "../auth/auth.permissions.js"
import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { clientsRepository } from "./clients.repository.js"
import { parseClientFilters, parseClientInput } from "./clients.schema.js"
import { passwordIssue } from "../../shared/password-policy.js"
import { parsePage } from "../../shared/query/pagination.js"
import { isRecordId } from "../../shared/validation.js"
import { fail, mapPrismaErrors } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { usersRepository } from "../users/users.repository.js"

export const clientsRouter = Router()
clientsRouter.use(requireAuth, requirePermission(Permission.CLIENTS_READ))

for (const method of ["post", "patch"] as const) {
  clientsRouter[method](
    method === "post" ? "/" : "/:id",
    method === "post"
      ? requirePermission(Permission.CLIENTS_CREATE)
      : requireAdminPage("clients", "edit"),
    async (request, response) => {
      const creating = method === "post"
      const actor = request.auth!.user
      if (creating && !allowsAdminPage(actor, "clients", "create"))
        fail(403, "Insufficient page permissions")
      if (
        !creating &&
        actor.role !== Role.SUPERADMIN &&
        (actor.role !== Role.ADMIN ||
          !allowsAdminPage(actor, "clients", "edit", false))
      )
        fail(403, "Insufficient page permissions")
      if (!creating && !isRecordId(String(request.params.id)))
        return response.status(400).json({ error: "Invalid client id" })
      const input = parseClientInput(request.body, creating)
      if (!input)
        return response.status(400).json({
          error:
            (creating && passwordIssue(request.body?.password)) ||
            "Provide a valid name, email, contact number, and account status.",
        })
      const client = await clientsRepository.save(
        input,
        creating ? null : String(request.params.id),
        createManagementOperation(request.auth!),
      )
      if (!client)
        return response.status(404).json({ error: "Client not found" })
      return response.status(creating ? 201 : 200).json({ client })
    },
  )
}

for (const { method, path, action, grant } of [
  { method: "patch", path: "/:id/status", action: "status", grant: "edit" },
  { method: "delete", path: "/:id", action: "archive", grant: "delete" },
  { method: "post", path: "/:id/restore", action: "restore", grant: "edit" },
  {
    method: "delete",
    path: "/:id/permanent",
    action: "permanent",
    grant: "delete",
  },
] as const) {
  clientsRouter[method](path, async (request, response) => {
    const auth = request.auth!
    const actor = auth.user
    if (
      actor.role !== Role.SUPERADMIN &&
      (actor.role !== Role.ADMIN ||
        !allowsAdminPage(actor, "clients", grant, false))
    )
      fail(403, "Insufficient page permissions")
    const id = String(request.params.id)
    if (!isRecordId(id)) fail(400, "Invalid client id")
    const account = await clientsRepository.findAccount(id)
    if (
      !account ||
      (account.accountDeletedAt &&
        (action === "archive" || action === "status"))
    )
      fail(404, "Client not found")

    const operation = createManagementOperation(auth)
    const role = Role.USER
    const origin = "CLIENT_MANAGEMENT"
    let changed
    if (action === "status") {
      const isActive: unknown = request.body?.isActive
      if (typeof isActive !== "boolean")
        fail(400, "Provide a valid account status")
      changed = await usersRepository.updateStatus(
        id,
        role,
        account.isActive,
        isActive,
        operation,
        origin,
      )
    } else if (action === "archive") {
      if (account.isActive)
        fail(409, "Deactivate the client account before moving it to Archive.")
      changed = await usersRepository.softDeleteInactiveUser(
        id,
        role,
        operation,
        origin,
      )
    } else {
      if (!account.accountDeletedAt || account.isActive)
        fail(
          409,
          "Only inactive accounts in Archive can be restored or permanently deleted.",
        )
      changed =
        action === "restore"
          ? await usersRepository.restoreUser(
              id,
              role,
              account.accountDeletedAt,
              operation,
              origin,
            )
          : await usersRepository.permanentlyDeleteUser(id, role, operation, {
              origin,
              accountDeletedAt: account.accountDeletedAt,
              linkedMessage:
                "This client has related records and must remain in Archive to preserve its history.",
            })
    }
    if (!changed)
      fail(409, "The client changed during this request. Please try again.")
    return response.status(204).send()
  })
}
clientsRouter.get("/", async (request, response) => {
  const filters = parseClientFilters(request.query)
  if (!filters)
    return response.status(400).json({ error: "Invalid client filters" })
  return response.json(await clientsRepository.list(filters))
})
clientsRouter.get("/:id", async (request, response) => {
  const id = String(request.params.id)
  if (!isRecordId(id))
    return response.status(400).json({ error: "Invalid client id" })
  const result = await clientsRepository.detail(id)
  if (!result) return response.status(404).json({ error: "Client not found" })
  return response.json(result)
})
clientsRouter.get("/:id/service-requests", async (request, response) => {
  const id = String(request.params.id)
  const page = parsePage(request.query.page)
  if (!isRecordId(id) || page === null)
    return response.status(400).json({ error: "Invalid client id or page" })
  const result = await clientsRepository.serviceRequests(id, page)
  if (!result) return response.status(404).json({ error: "Client not found" })
  return response.json(result)
})
clientsRouter.get("/:id/projects", async (request, response) => {
  const id = String(request.params.id)
  const page = parsePage(request.query.page)
  if (!isRecordId(id) || page === null)
    return response.status(400).json({ error: "Invalid client id or page" })
  const result = await clientsRepository.projects(id, page)
  if (!result) return response.status(404).json({ error: "Client not found" })
  return response.json(result)
})

// Client writes are Serializable; give their conflicts client-specific wording.
clientsRouter.use(
  mapPrismaErrors({
    P2002: {
      status: 409,
      message: "An account with this email already exists.",
    },
    P2034: {
      status: 409,
      message: "The client changed during this request. Please try again.",
    },
  }),
)
