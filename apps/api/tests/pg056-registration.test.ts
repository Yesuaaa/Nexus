import assert from "node:assert/strict"
import { createHash, randomBytes, scryptSync } from "node:crypto"
import { test, type TestContext } from "node:test"
import { format } from "node:util"
import { issueSession } from "../src/features/auth/auth.service.js"
import {
  assertRegistrationState,
  registrationState,
} from "./support/pg056-registration-state.js"
import { startPgliteApp } from "./support/pglite-app.js"
import { mockRegistrationEmail } from "./support/registration-email.js"

let sourceOrdinal = 0

async function fixture(t: TestContext) {
  for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
    assert.equal(
      process.env[name] === undefined ||
        process.env[name] === "pg036-owned-embedded",
      true,
      `no ambient ${name}`,
    )
  const geolocation = process.env.SESSION_GEOLOCATION
  process.env.SESSION_GEOLOCATION = "disabled"
  t.after(() => {
    if (geolocation === undefined) delete process.env.SESSION_GEOLOCATION
    else process.env.SESSION_GEOLOCATION = geolocation
  })
  const proxy = process.env.TRUST_PROXY
  process.env.TRUST_PROXY = "127.0.0.1"
  const app = await startPgliteApp(t).finally(() => {
    if (proxy === undefined) delete process.env.TRUST_PROXY
    else process.env.TRUST_PROXY = proxy
  })
  // The router limiter is process-scoped. Use a separate synthetic source
  // address per fixture behind the trusted loopback listener.
  const source = `192.0.2.${++sourceOrdinal}`
  const codes = mockRegistrationEmail(t)
  const password = ` Strong1!${randomBytes(16).toString("hex")} `
  const profile = {
    fullName: "QA Registration",
    contactNumber: "09123456789",
    password,
  }
  async function post(
    path: string,
    body: unknown,
    token?: string,
    address = source,
  ) {
    return fetch(`${app.base}/auth/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": address,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  }
  async function register(
    body: { email: unknown } & Record<string, unknown>,
    token?: string,
  ) {
    const address = `192.0.2.${++sourceOrdinal}`
    const pending = await post("register", body, token, address)
    if (pending.status !== 202) return pending
    const { challengeId } = (await pending.json()) as { challengeId: string }
    const verificationCode = codes.get(String(body.email).trim().toLowerCase())
    assert.ok(verificationCode)
    return post(
      "register",
      { ...body, challengeId, verificationCode },
      token,
      address,
    )
  }
  return {
    ...app,
    password,
    profile,
    post,
    register,
    state: () => registrationState(app.db),
  }
}

test("PG-056-T005 public registration isolates role and linkage", async (t) => {
  const f = await fixture(t)
  const roles = ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const
  const tokens: (string | undefined)[] = [undefined]
  const department = await f.prisma.department.create({
    data: { name: "QA Protected Department" },
  })
  const employee = await f.prisma.employee.create({
    data: {
      employeeId: "QA-PG056-EMPLOYEE",
      fullName: "QA Protected Employee",
      departmentId: department.id,
    },
  })
  const accessRole = await f.prisma.adminAccessRole.create({
    data: {
      name: "QA Protected Access",
      nameKey: "qa-protected-access",
      permissions: [],
    },
  })
  for (const role of roles) {
    const actor = await f.prisma.user.create({
      data: {
        email: `actor-${role.toLowerCase()}@example.com`,
        fullName: "QA Actor",
        role,
        passwordHash: "unused",
      },
    })
    tokens.push((await issueSession(actor)).token)
  }
  tokens.push("invalid-test-bearer")
  for (const deleted of [false, true]) {
    const actor = await f.prisma.user.create({
      data: {
        email: `inactive-${deleted}@example.com`,
        fullName: "QA Actor",
        passwordHash: "unused",
      },
    })
    tokens.push((await issueSession(actor)).token)
    await f.prisma.user.update({
      where: { id: actor.id },
      data: deleted ? { accountDeletedAt: new Date() } : { isActive: false },
    })
  }
  for (const [index, token] of tokens.entries()) {
    await t.test(
      `V${String(index + 14).padStart(3, "0")} A015–A019`,
      async () => {
        const before = await f.state()
        const email = `registered-${index}@example.com`
        const response = await f.register(
          {
            ...f.profile,
            email,
            role: "SUPERADMIN",
            isActive: false,
            employeeId: employee.id,
            departmentId: department.id,
            adminAccessRoleIds: [accessRole.id],
            adminAccessRoles: { connect: [{ id: accessRole.id }] },
            isDepartmentHead: true,
            grants: ["*"],
            permissions: ["*"],
            verified: true,
            accountDeletedAt: "2025-01-01",
            unexpected: true,
          },
          token,
        )
        assert.equal(response.status, 201)
        const account = await f.prisma.user.findUniqueOrThrow({
          where: { email },
          include: { employee: true, adminAccessRoles: true, headOf: true },
        })
        assert.equal(account.role, "USER")
        assert.equal(account.isActive, true)
        assert.equal(account.accountDeletedAt, null)
        assert.equal(account.employee, null)
        assert.equal(account.departmentId, null)
        assert.equal(account.headOf, null)
        assert.equal(account.adminAccessProfiles, null)
        assert.equal(account.adminPageAccess, null)
        assert.equal(account.adminAccessRoles.length, 0)
        assertRegistrationState(before, await f.state(), [
          "User",
          "Session",
          "RefreshToken",
        ])
      },
    )
  }
})

test("PG-056-T006 email normalization and boundaries", async (t) => {
  const f = await fixture(t)
  const boundary = `${"a".repeat(242)}@example.com`
  const inputs = [
    "  MiXeD@Example.COM ",
    "dotted@example.org",
    boundary,
    `a${boundary}`,
    " ",
    null,
    5,
    undefined,
  ]
  const expected = ["mixed@example.com", "dotted@example.org", boundary]
  for (const [index, email] of inputs.entries()) {
    await t.test(
      `V${String(index + 22).padStart(3, "0")} ${index < 3 ? "A020" : "A021 A022"}`,
      async () => {
        const before = await f.state()
        const response = await f.register({ ...f.profile, email })
        if (index < 3) {
          assert.equal(response.status, 201)
          assert.ok(
            await f.prisma.user.findUnique({
              where: { email: expected[index] },
            }),
          )
        } else {
          assert.equal(response.status, 400)
          assert.equal(
            ((await response.json()) as { error: string }).error,
            "Provide a valid email address",
          )
          assertRegistrationState(before, await f.state())
        }
      },
    )
  }
})

test("PG-056-T007 server profile validation", async (t) => {
  const f = await fixture(t)
  const variants = [
    [" AB ", f.profile.contactNumber, true],
    ["a".repeat(100), f.profile.contactNumber, true],
    ["a".repeat(101), f.profile.contactNumber, false],
    ["A", f.profile.contactNumber, false],
    [" José Ñ ", f.profile.contactNumber, true],
    [" QA # Name ", f.profile.contactNumber, false],
    [f.profile.fullName, " +63 912 345 6789 ", true],
    [f.profile.fullName, "09abc", false],
    [null, f.profile.contactNumber, false],
    [f.profile.fullName, undefined, false],
  ] as const
  for (const [
    index,
    [fullName, contactNumber, allowed],
  ] of variants.entries()) {
    await t.test(
      `V${String(index + 30).padStart(3, "0")} ${allowed ? "A023" : "A024 A025"}`,
      async () => {
        const email = `profile-${index}@example.com`
        const before = await f.state()
        const response = await f.register({
          ...f.profile,
          email,
          fullName,
          contactNumber,
        })
        assert.equal(response.status, allowed ? 201 : 400)
        if (allowed) {
          const user = await f.prisma.user.findUniqueOrThrow({
            where: { email },
          })
          assert.equal(user.fullName, fullName?.trim())
          assert.equal(user.contactNumber, contactNumber?.trim())
        } else {
          assertRegistrationState(before, await f.state())
        }
      },
    )
  }
})

test("PG-056-T008 duplicate registration preserves state", async (t) => {
  const f = await fixture(t)
  for (const [index, [email, attrs]] of [
    ["duplicate0@example.com", {}],
    [" DUPLICATE1@EXAMPLE.COM ", {}],
    ["duplicate2@example.com", { isActive: false }],
    ["duplicate3@example.com", { accountDeletedAt: new Date() }],
  ].entries()) {
    await t.test(`V0${40 + index} A026 A027`, async () => {
      await f.prisma.user.create({
        data: {
          email: String(email).trim().toLowerCase(),
          fullName: "QA Existing",
          passwordHash: "unused",
          ...(attrs as object),
        },
      })
      const before = await f.state()
      const response = await f.post("register", { ...f.profile, email })
      assert.equal(response.status, 409)
      assert.equal(
        ((await response.json()) as { error: string }).error,
        "Email is already registered",
      )
      assertRegistrationState(before, await f.state())
    })
  }
})

test("PG-056-T009 credentials and session ownership", async (t) => {
  const f = await fixture(t)
  const diagnostics = t.mock.method(console, "error", () => undefined)
  const protectedValues = [f.password]
  const salts = []
  for (const index of [0, 1]) {
    const email = `credential-${index}@example.com`
    const response = await f.register({ ...f.profile, email })
    assert.equal(response.status, 201)
    const result = (await response.json()) as {
      token: string
      refreshToken: string
    }
    const user = await f.prisma.user.findUniqueOrThrow({ where: { email } })
    protectedValues.push(user.passwordHash, result.token, result.refreshToken)
    assert.ok(
      !JSON.stringify(result).includes(user.passwordHash),
      "A028 hash excluded",
    )
    assert.ok(
      !JSON.stringify(result).includes(f.password),
      "A028 plaintext excluded",
    )
    const [, , , , salt, digest] = user.passwordHash.split("$")
    assert.ok(
      /^scrypt\$16384\$8\$1\$[a-f\d]{32}\$[a-f\d]{128}$/.test(
        user.passwordHash,
      ),
      "A029 scrypt profile",
    )
    assert.ok(
      scryptSync(f.password, Buffer.from(salt, "hex"), 64, {
        N: 16384,
        r: 8,
        p: 1,
      }).toString("hex") === digest,
      "A029 exact digest",
    )
    salts.push(salt)
    const sessions = await f.prisma.session.findMany({
      where: { userId: user.id },
      include: { refreshTokens: true },
    })
    assert.equal(sessions.length, 1)
    assert.equal(sessions[0].refreshTokens.length, 1)
    const tokenHash = createHash("sha256")
      .update(result.refreshToken)
      .digest("hex")
    protectedValues.push(tokenHash)
    assert.ok(
      sessions[0].tokenHash === tokenHash &&
        sessions[0].refreshTokens[0].tokenHash === tokenHash,
      "A032 refresh digest",
    )
    assert.ok(
      !JSON.stringify(result).includes(tokenHash),
      "A028 stored refresh digest excluded",
    )
    const account = await fetch(`${f.base}/auth/me`, {
      headers: { authorization: `Bearer ${result.token}` },
    })
    assert.equal(account.status, 200)
    assert.equal(
      ((await account.json()) as { user: { id: string } }).user.id,
      user.id,
    )
    t.diagnostic(`V044 account ${index + 1} A028 A029 A031 A032 A033 verified`)
  }
  assert.ok(salts[0] !== salts[1], "A030 distinct salts")
  t.diagnostic("V044 A030 distinct salts verified")
  const email = "credential-0@example.com"
  const login = await f.post("login", { email, password: f.password })
  assert.equal(login.status, 200)
  const loginCredentials = (await login.json()) as {
    token: string
    refreshToken: string
  }
  protectedValues.push(loginCredentials.token, loginCredentials.refreshToken)
  t.diagnostic("V045 A034 exact password accepted")
  assert.equal(
    (await f.post("login", { email, password: f.password.trim() })).status,
    401,
  )
  t.diagnostic("V046 A035 trimmed password rejected")
  assert.ok(
    diagnostics.mock.calls.every(({ arguments: args }) => {
      const message = format(...args)
      return protectedValues.every((value) => !message.includes(value))
    }),
    "A028 application diagnostics exclude raw and stored credential material",
  )
  t.diagnostic(
    `A028 verified credential exclusion across ${diagnostics.mock.calls.length} application error log calls`,
  )
})

test("PG-056-T010 registration rate limit and reset", async (t) => {
  const f = await fixture(t)
  const before = await f.state()
  t.mock.method(Date, "now", () => 0)
  for (let request = 0; request < 10; request++) {
    assert.equal((await f.post("register", {})).status, 400)
  }
  const limited = await f.post("register", {})
  assert.equal(limited.status, 429)
  assert.equal(Number(limited.headers.get("retry-after")), 60)
  t.mock.restoreAll()
  t.mock.method(Date, "now", () => 60000)
  assert.equal((await f.post("register", {})).status, 400)
  t.mock.restoreAll()
  assertRegistrationState(before, await f.state())
  t.diagnostic(
    "V047 V048 V049 A036–A039 fresh process, single source, 0 and 60000ms",
  )
})

test("PG-056-T011 failed nested refresh insert preserves committed account", async (t) => {
  const f = await fixture(t)
  const diagnostics = t.mock.method(console, "error", () => undefined)
  const before = await f.state()
  await f.db.exec(`
    CREATE FUNCTION pg056_reject_refresh() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'pg056 synthetic refresh failure'; END; $$;
    CREATE TRIGGER pg056_reject_refresh BEFORE INSERT ON "RefreshToken"
    FOR EACH ROW EXECUTE FUNCTION pg056_reject_refresh();
  `)
  const email = "nested-failure@example.com"
  const response = await f.register({ ...f.profile, email })
  assert.equal(response.status, 500)
  const failure = await response.text()
  assert.ok(
    !failure.includes(f.password) &&
      !failure.includes("pg056 synthetic refresh failure"),
    "sanitized response",
  )
  assertRegistrationState(before, await f.state(), ["User"])
  const user = await f.prisma.user.findUniqueOrThrow({ where: { email } })
  assert.ok(
    diagnostics.mock.calls.length > 0,
    "failed request produces a server error diagnostic",
  )
  assert.ok(
    diagnostics.mock.calls.every(({ arguments: args }) => {
      const message = format(...args)
      return (
        !message.includes(f.password) && !message.includes(user.passwordHash)
      )
    }),
    "A040 injected failure diagnostics exclude credentials",
  )
  t.diagnostic(
    "V050 A040–A043 sanitized 500, user committed, no session or refresh",
  )
  await f.db.exec(
    'DROP TRIGGER pg056_reject_refresh ON "RefreshToken"; DROP FUNCTION pg056_reject_refresh();',
  )
  const committed = await f.state()
  assert.equal(
    (await f.post("login", { email, password: f.password })).status,
    200,
  )
  assertRegistrationState(committed, await f.state(), [
    "Session",
    "RefreshToken",
  ])
  const sessions = await f.prisma.session.findMany({
    where: { userId: user.id },
    include: { refreshTokens: true },
  })
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].refreshTokens.length, 1)
  t.diagnostic(
    "V051 A044 subsequent login session and refresh bound to original user",
  )
})
