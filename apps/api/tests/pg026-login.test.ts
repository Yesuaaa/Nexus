import assert from "node:assert/strict"
import { test } from "node:test"
import { hashPassword } from "../src/features/auth/auth.password.js"
import { tokenHash } from "../src/features/auth/auth.service.js"
import { startPgliteApp } from "./support/pglite-app.js"

const credentials = "Synthetic workforce fixture 123!"

const login = (base: string, email: string, password: string) =>
  fetch(base + "/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  })

test(
  "PG-026-F013-A001-T013 account denial and persisted attribution",
  { timeout: 120_000 },
  async (t) => {
    const { base, prisma } = await startPgliteApp(t)
    const passwordHash = await hashPassword(credentials)
    for (const [state, isActive, accountDeletedAt] of [
      ["active", true, null],
      ["inactive", false, null],
      ["archive", false, new Date("2026-01-01")],
    ] as const) {
      await prisma.user.create({
        data: {
          email: state + "@pg026.test",
          role: "ADMIN",
          isActive,
          accountDeletedAt,
          passwordHash,
        },
      })
    }
    const users = () => prisma.user.findMany({ orderBy: { id: "asc" } })
    const before = await users()
    const baseline = await prisma.session.count()
    const refreshBaseline = await prisma.refreshToken.count()
    const inactive = await login(base, "inactive@pg026.test", credentials)
    assert.equal(inactive.status, 403)
    assert.deepEqual(await inactive.json(), {
      error: "This account has been deactivated",
      code: "ACCOUNT_DEACTIVATED",
    })
    for (const [name, password] of [
      ["inactive", "Wrong synthetic password"],
      ["archive", credentials],
      ["unknown", credentials],
      ["active", "Wrong synthetic password"],
    ]) {
      const denial = await login(base, name + "@pg026.test", password)
      assert.equal(denial.status, 401)
      assert.deepEqual(await denial.json(), {
        error: "Invalid email or password",
      })
    }
    const afterDenied = await prisma.session.count()
    const afterDeniedRefresh = await prisma.refreshToken.count()
    const afterDeniedUsers = await users()
    const response = await login(base, "active@pg026.test", credentials)
    const result = (await response.json()) as {
      user?: { id: string }
      refreshToken?: string
      token?: string
    }
    const rows = await prisma.session.findMany({
      include: { refreshTokens: true },
    })
    const afterValid = await users()
    assert.equal(afterDenied, baseline)
    assert.equal(afterDeniedRefresh, refreshBaseline)
    assert.ok(
      JSON.stringify(afterDeniedUsers) === JSON.stringify(before),
      "denials must preserve protected User records",
    )
    assert.ok(
      JSON.stringify(afterValid) === JSON.stringify(before),
      "login must preserve protected User records",
    )
    assert.equal(response.status, 200)
    assert.equal(rows.length, baseline + 1)
    const owner = before.find((user) => user.email === "active@pg026.test")
    assert.ok(owner && result.user && result.refreshToken && result.token)
    assert.equal(result.user.id, owner.id)
    const session = rows.find((item) => item.userId === owner.id)
    assert.ok(session)
    assert.equal(session.refreshTokens.length, 1)
    assert.ok(session.tokenHash === tokenHash(result.refreshToken))
    assert.ok(session.refreshTokens[0].tokenHash === session.tokenHash)
    assert.equal("passwordHash" in result.user, false)
    assert.equal("password" in result.user, false)
  },
)
