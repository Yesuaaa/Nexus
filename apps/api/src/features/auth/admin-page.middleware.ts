import type { RequestHandler } from "express"
import type { AdminPageAction } from "./admin-access-catalog.js"
import { allowsAdminPage } from "./auth.permissions.js"
import { fail } from "../../shared/http-error.js"

export function requireAdminPage(
  page: string,
  action: AdminPageAction,
): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth || !allowsAdminPage(request.auth.user, page, action))
      fail(403, "Insufficient page permissions")
    next()
  }
}

export type PageGrant = readonly [string, AdminPageAction]

export function guardAdminPages(
  resolve: (path: string, method: string) => readonly PageGrant[],
): RequestHandler {
  return (request, _response, next) => {
    const user = request.auth?.user
    if (user?.role === "ADMIN" && Array.isArray(user.adminPageAccess)) {
      // Express matches routes case-insensitively, so `/runs/:id/APPROVE`
      // reaches the `/approve` handler. Resolve the page grant from the same
      // lowercased path, or a case variant would fall through to a weaker rule.
      const access = resolve(
        request.path.toLowerCase().replace(/\/$/, "") || "/",
        request.method === "HEAD" ? "GET" : request.method,
      )
      if (!access.some((grant) => allowsAdminPage(user, ...grant)))
        fail(403, "Insufficient page permissions")
    }
    next()
  }
}
