import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "Superadmins apply presets and save independent module page permissions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const actor = async (role: "SUPERADMIN" | "ADMIN", name: string) => {
      const user = await prisma.user.create({
        data: {
          role,
          email: name + "@access.test",
          fullName: name,
          passwordHash: "unused",
          ...(role === "ADMIN" ? { adminAccessProfiles: [] } : {}),
        },
      })
      return { id: user.id, token: (await issueSession(user)).token }
    }
    const root = await actor("SUPERADMIN", "Superadmin")
    const admin = await actor("ADMIN", "Admin")
    const request = (
      path: string,
      token: string,
      method = "GET",
      body?: unknown,
    ) =>
      fetch(base + path, {
        method,
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    const endpoint = "/users/" + admin.id + "/access"
    const response = await request(endpoint, root.token)
    assert.equal(response.status, 200, await response.clone().text())
    const matrix = (await response.json()) as {
      access: string[]
      pages: { id: string; group: string; actions: string[] }[]
      presets: { id: string; access: string[] }[]
    }
    assert.deepEqual(matrix.access, [])
    assert.deepEqual(
      matrix.pages.find(({ id }) => id === "services")?.actions,
      ["read", "create", "edit", "delete"],
    )
    assert.equal(matrix.presets.length, 4)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.equal((await request(endpoint, admin.token)).status, 403)
    assert.equal(
      (
        await request(endpoint, admin.token, "PATCH", {
          access: [],
          previousAccess: [],
        })
      ).status,
      403,
    )
    assert.equal((await request("/users/access-roles", root.token)).status, 404)

    const legacy = await actor("ADMIN", "Legacy")
    await prisma.user.update({
      where: { id: legacy.id },
      data: { adminAccessRoles: { connect: { id: "WORKFORCE" } } },
    })
    const existing = await request(
      "/users/" + legacy.id + "/access",
      root.token,
    )
    const prior = (await existing.json()) as { access: string[] }
    assert.ok(prior.access.includes("workforce-policies:delete"))
    assert.ok(prior.access.includes("leave:edit"))
    assert.ok(!prior.access.includes("services:read"))

    // Vendor Bills are refused until granted, so the editor must not list them
    // as already on, and saving something else must not grant them.
    const payroll = await actor("ADMIN", "Payroll")
    await prisma.user.update({
      where: { id: payroll.id },
      data: { adminAccessRoles: { connect: { id: "PAYROLL" } } },
    })
    const vendorBills = () => request("/billing/vendor-bills", payroll.token)
    assert.equal((await vendorBills()).status, 403)
    const payrollEndpoint = "/users/" + payroll.id + "/access"
    const { access: shown } = (await (
      await request(payrollEndpoint, root.token)
    ).json()) as { access: string[] }
    assert.ok(shown.includes("billing-invoices:edit"))
    assert.deepEqual(
      shown.filter((key) => key.startsWith("billing-vendor-bills:")),
      [],
    )
    const saved = await request(payrollEndpoint, root.token, "PATCH", {
      access: shown.filter((key) => key !== "payroll-reports:create"),
      previousAccess: shown,
    })
    assert.equal(saved.status, 200, await saved.clone().text())
    assert.equal((await vendorBills()).status, 403)
    assert.equal(
      (await request("/billing/invoices", payroll.token)).status,
      200,
    )

    const save = (access: string[], previousAccess: string[] = []) =>
      request(endpoint, root.token, "PATCH", { access, previousAccess })
    assert.equal((await save(["services:delete"])).status, 400)
    assert.equal((await save(["accounts:reset-password"])).status, 400)
    const access = ["billing-expenses:read", "services:delete", "services:read"]
    const updated = await save(access)
    assert.equal(updated.status, 200, await updated.clone().text())
    assert.equal((await save([])).status, 409)
    assert.equal((await request("/services", admin.token)).status, 200)
    assert.equal(
      (await request("/services", admin.token, "POST", {})).status,
      403,
    )
    assert.equal(
      (
        await request("/services/missing/status", admin.token, "PATCH", {
          isActive: false,
        })
      ).status,
      403,
    )
    assert.equal(
      (await request("/services/missing", admin.token, "DELETE")).status,
      404,
    )
    assert.equal((await request("/billing/expenses", admin.token)).status, 200)
    assert.equal(
      (await request("/billing/expenses", admin.token, "POST", {})).status,
      403,
    )
    assert.equal((await request("/billing/invoices", admin.token)).status, 403)
    assert.equal((await request("/billing/settings", admin.token)).status, 403)
    assert.equal(
      (
        await request(
          "/users/" + root.id + "/password",
          admin.token,
          "POST",
          {},
        )
      ).status,
      403,
    )

    const hr = matrix.presets.find(({ id }) => id === "HR")
    assert.ok(hr)
    assert.equal((await save(hr.access, access)).status, 200)
    assert.equal((await request("/employees", admin.token)).status, 200)
    assert.equal((await request("/services", admin.token)).status, 403)
    const me = await request("/auth/me", admin.token)
    const account = (await me.json()) as { user: { adminPageAccess: string[] } }
    assert.deepEqual(account.user.adminPageAccess, hr.access)
    assert.ok(!("adminAccessRoles" in account.user))

    const review = ["workforce-logs:read", "workforce-logs:edit"]
    assert.equal((await save(review, hr.access)).status, 200)
    assert.equal(
      (await request("/leave/requests?scope=team", admin.token)).status,
      403,
    )
    assert.equal(
      (await request("/attendance/adjustments?scope=team", admin.token)).status,
      403,
    )
    assert.equal(
      (await request("/attendance/policies", admin.token)).status,
      403,
    )
    const logs = await request(
      "/users/logs?subjectId=" + admin.id + "&event=ACCESS_CHANGED",
      root.token,
    )
    assert.equal(logs.status, 200)
    assert.match(await logs.text(), /Page permissions/)
  },
)
