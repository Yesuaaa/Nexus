import assert from "node:assert/strict"
import { test } from "node:test"
import type { Router } from "express"
import { payrollPageGrants } from "../../../src/features/auth/finance-page-access.js"
import { payrollRouter } from "../../../src/features/payroll/payroll.controller.js"
import { account, request } from "../../support/pg036-payroll-documents.js"
import { startPgliteApp } from "../../support/pglite-app.js"

/** Every method and path registered on a router and the routers it mounts. */
function registeredRoutes(router: Router): { method: string; path: string }[] {
  return router.stack.flatMap((layer) => {
    if (layer.route) {
      // `router.get(["/a", "/b"])` keeps the whole list as the route path.
      const paths = [layer.route.path as string | string[]].flat()
      const methods = new Set(layer.route.stack.map(({ method }) => method))
      return paths.flatMap((path) =>
        [...methods].map((method) => ({ method: method.toUpperCase(), path })),
      )
    }
    const mounted = layer.handle as unknown as Router
    return Array.isArray(mounted.stack) ? registeredRoutes(mounted) : []
  })
}

test("every payroll route names the page access an Admin needs", () => {
  const routes = registeredRoutes(payrollRouter)
  for (const expected of ["/approvals", "/payslips/:id", "/disbursements/:id"])
    assert.ok(
      routes.some(({ path }) => path === expected),
      `${expected} wasn't found, so this check no longer sees every route`,
    )
  // An empty grant list refuses every Admin with saved page access.
  assert.deepEqual(
    routes.filter(
      ({ method, path }) =>
        payrollPageGrants(path.replace(/:\w+/g, "id").toLowerCase(), method)
          .length === 0,
    ),
    [],
  )
})

test(
  "Payroll Approvals opens with approvals read access only",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = async (label: string, adminPageAccess: string[]) => {
      const actor = await account(prisma, label)
      await prisma.user.update({
        where: { id: actor.user.id },
        data: { adminPageAccess },
      })
      return actor
    }
    const reviewer = await admin("approvals-reader", ["payroll-approvals:read"])
    const runsOnly = await admin("approvals-runs-only", ["payroll-runs:read"])
    const superadmin = await account(
      prisma,
      "approvals-superadmin",
      "SUPERADMIN",
    )
    for (const [actor, status] of [
      [reviewer, 200],
      [superadmin, 200],
      [runsOnly, 403],
    ] as const)
      assert.equal(
        (await request(base, actor, "/payroll/approvals")).status,
        status,
      )
  },
)
