import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"
import { Permissions } from "../src/features/auth/model/permissions.ts"
import {
  allowedReturnPath,
  loginPathForRoute,
  saveLoginPath,
  saveReturnPath,
  takeReturnPath,
} from "../src/features/auth/model/return-path.ts"
import {
  canAccessRoute,
  routePolicies,
} from "../src/features/workspaces/model/route-policy.ts"

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
}
beforeEach(() => store.clear())

const account = (role, id = role, permissions = []) => ({
  id,
  email: `${id}@example.test`,
  fullName: id,
  contactNumber: null,
  role,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions,
})
const client = account("USER", "client", [
  Permissions.DASHBOARD_READ,
  Permissions.PROFILE_READ,
  Permissions.PROFILE_CHANGE_PASSWORD,
])
const admin = account("ADMIN", "admin", Object.values(Permissions))

test("a signed-out person is sent to the sign-in page that fits the page they asked for", () => {
  for (const path of ["/module", "/employees", "/attendance", "/departments"])
    assert.equal(loginPathForRoute(path), "/internal/login", path)
  for (const path of ["/dashboard", "/messages", "/projects", "/not-a-page"])
    assert.equal(loginPathForRoute(path), "/login", path)
  // No page a client may open ever sends a client to the team portal.
  for (const { match } of routePolicies) {
    const path = match.path.replace(/\[[^\]]+\]/g, "record-1")
    if (canAccessRoute(client, path))
      assert.equal(loginPathForRoute(path), "/login", path)
  }
})

test("on a page both portals share, the tab's last sign-in page is used", () => {
  assert.equal(loginPathForRoute("/settings"), "/login")
  saveLoginPath("/internal/login")
  assert.equal(loginPathForRoute("/settings"), "/internal/login")
  saveLoginPath("/login")
  assert.equal(loginPathForRoute("/settings"), "/login")
  assert.equal(loginPathForRoute("/employees"), "/internal/login")
})

test("only pages of this app that the account may open are return targets", () => {
  assert.equal(
    allowedReturnPath(admin, "/employees?page=2"),
    "/employees?page=2",
  )
  assert.equal(allowedReturnPath(client, "/employees"), null)
  for (const path of [
    "https://evil.example/employees",
    "//evil.example/employees",
    "/\\evil.example/employees",
    "/\t/evil.example",
    "javascript:alert(1)",
    "employees",
    "/not-a-page",
    "",
    null,
    7,
  ])
    assert.equal(allowedReturnPath(admin, path), null, String(path))
})

test("the saved page is used once", () => {
  saveReturnPath("/employees?page=2", null)
  assert.equal(takeReturnPath(admin), "/employees?page=2")
  assert.equal(takeReturnPath(admin), null)
})

test("another person signing in on a shared tab starts at their own page", () => {
  saveReturnPath("/employees", "admin")
  assert.equal(
    takeReturnPath(account("ADMIN", "other", admin.permissions)),
    null,
  )
  saveReturnPath("/employees", "admin")
  assert.equal(takeReturnPath(admin), "/employees")
  saveReturnPath("/employees", null)
  assert.equal(takeReturnPath(client), null)
})

test("a damaged saved value is ignored", () => {
  for (const value of ["{", "null", "[]", '"/employees"', '{"path":1}']) {
    store.set("nexus.auth.returnPath", value)
    assert.equal(takeReturnPath(admin), null)
  }
})
