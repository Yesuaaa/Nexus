import assert from "node:assert/strict"
import {
  assertRegistrationState,
  registrationState,
} from "./support/pg056-registration-state.js"
import { test } from "node:test"
import { mockRegistrationEmail } from "./support/registration-email.js"
import { hashPassword } from "../src/features/auth/auth.password.js"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { publicUser } from "../src/features/users/users.dto.js"
import { PASSWORD_POLICY_MESSAGE } from "../src/shared/password-policy.js"
import { isMeetingLocation, safeHttpsUrl } from "../src/shared/validation.js"
import {
  startPgliteApp,
  testImageStorage,
  upcomingEmployeeStartDate,
} from "./support/pglite-app.js"

type PublicUser = ReturnType<typeof publicUser>

test("safeHttpsUrl only keeps credential-free HTTPS URLs", () => {
  assert.equal(
    safeHttpsUrl("https://cdn.example.com/a b.png"),
    "https://cdn.example.com/a%20b.png",
  )
  for (const value of [
    null,
    undefined,
    "",
    "http://cdn.example.com/avatar.png",
    "javascript:alert(1)",
    "JavaScript:alert(document.cookie)",
    "data:image/png;base64,AAAA",
    "ftp://cdn.example.com/avatar.png",
    "https://user:secret@cdn.example.com/avatar.png",
    "//cdn.example.com/avatar.png",
    "not a url",
  ])
    assert.equal(safeHttpsUrl(value), null, String(value))
})

test("a meeting location may be plain text but not an unsafe web link", () => {
  for (const value of [
    "https://meet.example.com/a",
    "Office: 3rd floor",
    "Cafe near http://example.com",
    "+63 2 8123 4567",
  ])
    assert.equal(isMeetingLocation(value), true, value)
  for (const value of [
    "http://meet.example.com/a",
    "HTTP://meet.example.com/a",
    "https://user:secret@meet.example.com/a",
    "https://meet.example.com@other.example.com/a",
  ])
    assert.equal(isMeetingLocation(value), false, value)
})

test(
  "account policy: strong new passwords, legacy logins, shared email rule and consistent user DTOs",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, origin, db } = await startPgliteApp(t, {
      imageStorage: testImageStorage,
    })
    const base = `${origin}/api`
    const api = (
      path: string,
      {
        method = "GET",
        token,
        body,
      }: {
        method?: string
        token?: string
        body?: unknown
      } = {},
    ) =>
      fetch(`${base}${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    const errorOf = async (response: Response) =>
      ((await response.json()) as { error: string }).error
    const weakPasswords = [
      "Short-1a",
      "a long lowercase passphrase",
      "NoDigitsOrSymbolsHere",
      "NoSymbols12345",
      "no-uppercase-12345",
    ]
    const strongPassword = "Strong-Password-123"

    const actorHash = await hashPassword("Actor-password-123!")
    const superadmin = await prisma.user.create({
      data: {
        email: "root@policy.example",
        fullName: "Root Admin",
        role: "SUPERADMIN",
        passwordHash: actorHash,
      },
    })
    const admin = await prisma.user.create({
      data: {
        email: "admin@policy.example",
        fullName: "Ops Admin",
        role: "ADMIN",
        passwordHash: actorHash,
      },
    })
    const superadminToken = (await issueSession(superadmin)).token
    const adminToken = (await issueSession(admin)).token
    const department = await prisma.department.create({
      data: { name: "Design", code: "DSN", color: "teal" },
    })

    await t.test(
      "registration enforces the password policy and waits for email verification",
      async (registrationTest) => {
        const codes = mockRegistrationEmail(registrationTest)
        const initial = await registrationState(db)
        const registration = {
          email: "new.client@policy.example",
          fullName: "New Client",
          contactNumber: "09123456789",
        }
        for (const password of weakPasswords) {
          const response = await api("/auth/register", {
            method: "POST",
            body: { ...registration, password },
          })
          assert.equal(response.status, 400, password)
          assert.equal(await errorOf(response), PASSWORD_POLICY_MESSAGE)
        }
        assert.equal(
          await prisma.user.count({ where: { email: registration.email } }),
          0,
        )
        assertRegistrationState(initial, await registrationState(db))
        t.diagnostic(
          "V006 original weak-password requests left all observed state unchanged",
        )
        process.env.AUTH_EMAIL_ENABLED = "false"
        const unavailable = await api("/auth/register", {
          method: "POST",
          body: { ...registration, password: strongPassword },
        })
        assert.equal(unavailable.status, 503)
        assert.equal(
          await errorOf(unavailable),
          "Account email is temporarily unavailable",
        )
        assertRegistrationState(initial, await registrationState(db))
        assert.equal(codes.size, 0)

        process.env.AUTH_EMAIL_ENABLED = "true"
        const requested = await api("/auth/register", {
          method: "POST",
          body: { ...registration, password: strongPassword },
        })
        assert.equal(requested.status, 202)
        assert.ok(codes.get(registration.email))
        t.diagnostic("V007 valid-password request started email verification")
        assertRegistrationState(initial, await registrationState(db), [
          "RegistrationEmailChallenge",
        ])
        const boundary =
          strongPassword +
          "é".repeat(Math.floor((1024 - strongPassword.length) / 2)) +
          (strongPassword.length % 2 ? "a" : "")
        for (const [variant, password, status] of [
          ["V008", null, 400],
          ["V009", boundary, 202],
          ["V010", boundary + "a", 400],
        ] as const) {
          const before = await registrationState(db)
          const response = await api("/auth/register", {
            method: "POST",
            body: {
              ...registration,
              email: `pg056-${variant.toLowerCase()}@example.com`,
              password,
            },
          })
          assert.equal(response.status, status, variant)
          if (status === 400)
            assert.equal(
              await errorOf(response),
              PASSWORD_POLICY_MESSAGE,
              variant,
            )
          assertRegistrationState(
            before,
            await registrationState(db),
            status === 202 ? ["RegistrationEmailChallenge"] : [],
          )
          t.diagnostic(
            `${variant} registration status ${status} and protected state verified`,
          )
        }
      },
    )

    await t.test(
      "existing weak passwords still log in, but self change-password enforces the policy",
      async () => {
        const legacyPassword = "legacy"
        const legacy = await prisma.user.create({
          data: {
            email: "legacy@policy.example",
            fullName: "Legacy Client",
            passwordHash: await hashPassword(legacyPassword),
          },
        })
        const login = await api("/auth/login", {
          method: "POST",
          body: { email: legacy.email, password: legacyPassword },
        })
        assert.equal(login.status, 200)
        const { token } = (await login.json()) as { token: string }
        for (const newPassword of weakPasswords) {
          const response = await api("/auth/change-password", {
            method: "POST",
            token,
            body: { currentPassword: legacyPassword, newPassword },
          })
          assert.equal(response.status, 400, newPassword)
          assert.equal(await errorOf(response), PASSWORD_POLICY_MESSAGE)
        }
        const unchanged = await prisma.user.findUniqueOrThrow({
          where: { id: legacy.id },
        })
        assert.equal(unchanged.passwordHash, legacy.passwordHash)
        assert.equal(
          (
            await api("/auth/change-password", {
              method: "POST",
              token,
              body: {
                currentPassword: legacyPassword,
                newPassword: strongPassword,
              },
            })
          ).status,
          204,
        )
        const again = await api("/auth/login", {
          method: "POST",
          body: { email: legacy.email, password: strongPassword },
        })
        assert.equal(again.status, 200)
        const same = await api("/auth/change-password", {
          method: "POST",
          token: ((await again.json()) as { token: string }).token,
          body: {
            currentPassword: strongPassword,
            newPassword: strongPassword,
          },
        })
        assert.equal(same.status, 400)
        assert.equal(
          await errorOf(same),
          "Choose a password that is different from your current one",
        )
      },
    )

    await t.test(
      "account management and employee logins share the policy",
      async () => {
        const account = {
          email: "managed@policy.example",
          fullName: "Managed Client",
          role: "USER",
        }
        const weakAccount = await api("/users", {
          method: "POST",
          token: superadminToken,
          body: { ...account, password: weakPasswords[1] },
        })
        assert.equal(weakAccount.status, 400)
        assert.equal(await errorOf(weakAccount), PASSWORD_POLICY_MESSAGE)
        assert.equal(
          (
            await api("/users", {
              method: "POST",
              token: superadminToken,
              body: { ...account, password: strongPassword },
            })
          ).status,
          201,
        )
        const weakEmployee = await api("/employees", {
          method: "POST",
          token: adminToken,
          body: {
            employeeId: "EXP-WEAK",
            fullName: "Weak Password",
            email: "weak.employee@policy.example",
            contactNumber: "09123456789",
            position: "Designer",
            employmentType: "FULL_TIME",
            startDate: upcomingEmployeeStartDate(),
            departmentId: department.id,
            teamId: null,
            password: weakPasswords[3],
          },
        })
        assert.equal(weakEmployee.status, 400)
        assert.equal(await errorOf(weakEmployee), PASSWORD_POLICY_MESSAGE)
      },
    )

    await t.test(
      "employee records accept emails on any valid domain",
      async () => {
        for (const [employeeId, email] of [
          ["EXP-IO", "Ana.Cruz@Studio.io"],
          ["EXP-ORG", "ben@nonprofit.org"],
        ] as const) {
          const response = await api("/employees", {
            method: "POST",
            token: adminToken,
            body: {
              employeeId,
              fullName: "Domain Tester",
              email,
              contactNumber: "09123456789",
              position: "Designer",
              employmentType: "FULL_TIME",
              startDate: upcomingEmployeeStartDate(),
              departmentId: department.id,
              teamId: null,
              password: strongPassword,
            },
          })
          assert.equal(response.status, 201, await response.clone().text())
          const stored = await prisma.employee.findUniqueOrThrow({
            where: { employeeId },
            include: { user: { select: { email: true } } },
          })
          assert.equal(stored.email, email.toLowerCase())
          assert.equal(stored.user?.email, email.toLowerCase())
        }
      },
    )

    await t.test(
      "/me, login, profile and the users list agree on imageUrl and headOf",
      async () => {
        const password = "Staff-password-123!"
        const passwordHash = await hashPassword(password)
        const cases = [
          {
            email: "head@policy.example",
            profileImagePath: null,
            employeeImage: "https://cdn.example.com/head.png",
            expected: "https://cdn.example.com/head.png",
            heads: true,
          },
          {
            email: "insecure@policy.example",
            profileImagePath: null,
            employeeImage: "http://cdn.example.com/insecure.png",
            expected: null,
            heads: false,
          },
          {
            email: "uploaded@policy.example",
            profileImagePath: "avatars/uploaded.png",
            employeeImage: "https://cdn.example.com/ignored.png",
            expected: "https://images.example.com/avatars/uploaded.png",
            heads: false,
          },
        ]
        for (const [index, item] of cases.entries()) {
          const user = await prisma.user.create({
            data: {
              email: item.email,
              fullName: `Staff ${index}`,
              role: "STAFF",
              passwordHash,
              profileImagePath: item.profileImagePath,
              departmentId: department.id,
            },
          })
          await prisma.employee.create({
            data: {
              employeeId: `EXP-IMG-${index}`,
              fullName: `Staff ${index}`,
              email: item.email,
              userId: user.id,
              departmentId: department.id,
              profileImageUrl: item.employeeImage,
            },
          })
          if (item.heads)
            await prisma.department.update({
              where: { id: department.id },
              data: { headId: user.id },
            })

          const login = await api("/auth/login", {
            method: "POST",
            body: { email: item.email, password },
          })
          assert.equal(login.status, 200)
          const session = (await login.json()) as {
            token: string
            user: PublicUser
          }
          const me = (
            (await (
              await api("/auth/me", { token: session.token })
            ).json()) as {
              user: PublicUser
            }
          ).user
          const profileBody = (await (
            await api("/auth/profile", { token: session.token })
          ).json()) as { user: PublicUser; imageUrl: string | null }
          const profile = profileBody.user
          // The profile page's own avatar applies the same HTTPS-only rule.
          assert.equal(profileBody.imageUrl, item.expected, "profile imageUrl")
          const listed = (
            (await (
              await api(`/users?search=${encodeURIComponent(item.email)}`, {
                token: superadminToken,
              })
            ).json()) as { users: PublicUser[] }
          ).users.find((candidate) => candidate.id === user.id)
          assert.ok(listed, item.email)
          const expectedHead = item.heads
            ? { id: department.id, name: department.name }
            : null
          const expectedDepartment = {
            id: department.id,
            name: department.name,
            code: department.code,
            color: department.color,
          }
          for (const [source, dto] of Object.entries({
            login: session.user,
            me,
            profile,
            list: listed,
          })) {
            assert.equal(dto.imageUrl, item.expected, `${source} imageUrl`)
            assert.deepEqual(dto.headOf, expectedHead, `${source} headOf`)
            assert.deepEqual(
              dto.department,
              expectedDepartment,
              `${source} department`,
            )
          }
        }
      },
    )
  },
)
