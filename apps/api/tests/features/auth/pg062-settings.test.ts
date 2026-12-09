import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { signAccessToken } from "../../../src/features/auth/auth.jwt.js"
import { startPgliteApp, testImageStorage } from "../../support/pglite-app.js"

const prefs = {
  timeZone: "UTC",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "24h",
  workflowNotifications: false,
}

test("PG-062 T001 Settings endpoints independently reject stale authentication", async (t) => {
  const { prisma, origin } = await startPgliteApp(t, {
    imageStorage: testImageStorage,
  })
  const base = `${origin}/api/auth`
  const validUntil = new Date(Date.now() + 120_000)
  const actors = await Promise.all(
    [
      "bad",
      "expired-token",
      "expired-row",
      "revoked",
      "inactive",
      "deleted",
      "foreign",
    ].map((id) =>
      prisma.user.create({
        data: {
          id: `pg062-${id}`,
          fullName: "Synthetic account",
          email: `pg062-${id}@example.test`,
          role: "ADMIN",
          passwordHash: "synthetic-unused",
          isActive: id !== "inactive",
          accountDeletedAt: id === "deleted" ? new Date() : null,
        },
      }),
    ),
  )
  const lanes: (string | undefined)[] = [undefined]
  for (const [index, user] of actors.entries()) {
    const session = await prisma.session.create({
      data: {
        id: `pg062-auth-session-${index}`,
        userId: user.id,
        tokenHash: `pg062-synthetic-session-hash-${index}`,
        expiresAt: index === 2 ? new Date(0) : validUntil,
        lastActiveAt: new Date(0),
      },
    })
    await prisma.refreshToken.create({
      data: {
        sessionId: session.id,
        tokenHash: `pg062-synthetic-refresh-${index}`,
      },
    })
    if (index === 3) await prisma.session.delete({ where: { id: session.id } })
    const { token } = await signAccessToken(
      user.id,
      session.id,
      index === 1 ? new Date(Date.now() - 10_000) : validUntil,
    )
    const [header, claims, signature] = token.split(".")
    lanes.push(
      index === 0
        ? `${header}.${claims}.${signature.startsWith("a") ? "b" : "a"}${signature.slice(1)}`
        : token,
    )
  }
  const snapshot = async () =>
    JSON.stringify(
      await Promise.all([
        prisma.user.findMany({ orderBy: { id: "asc" } }),
        prisma.session.findMany({ orderBy: { id: "asc" } }),
        prisma.refreshToken.findMany({ orderBy: { id: "asc" } }),
      ]),
    )
  const before = await snapshot()
  let variant = 0
  for (const [method, path, body] of [
    ["GET", "/settings", undefined],
    ["PATCH", "/settings", prefs],
    ["DELETE", "/sessions/pg062-auth-session-6", undefined],
    ["POST", "/sessions/revoke-others", undefined],
    ["POST", "/sessions/revoke-all", undefined],
    [
      "POST",
      "/change-password",
      {
        currentPassword: "synthetic-unused",
        newPassword: "Synthetic-pass-123!",
      },
    ],
  ] as const) {
    for (const token of lanes.slice(0, 7)) {
      variant += 1
      await t.test(
        `V${String(variant).padStart(3, "0")} ${method} ${path}`,
        async () => {
          const response = await fetch(base + path, {
            method,
            headers: {
              ...(token ? { authorization: `Bearer ${token}` } : {}),
              ...(body ? { "content-type": "application/json" } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
          })
          assert.equal(response.status, 401)
          const payload = (await response.json()) as Record<string, unknown>
          assert.ok(typeof payload.error === "string")
          assert.ok(
            Object.keys(payload).every(
              (key) => key === "error" || key === "code",
            ),
          )
          assert.ok(
            (await snapshot()) === before,
            "Rejected operation changed protected state",
          )
        },
      )
    }
  }
})

test("PG-062 T009 workflow visibility toggles without removing notification rows", async (t) => {
  const { prisma, origin } = await startPgliteApp(t, {
    imageStorage: testImageStorage,
  })
  const service = await prisma.service.create({
    data: {
      name: "PG-062 synthetic service",
      description: "Synthetic notification source",
    },
  })
  const actors = await Promise.all(
    ["a", "b"].map(async (suffix) => {
      const user = await prisma.user.create({
        data: {
          id: `pg062-bell-${suffix}`,
          fullName: "Synthetic bell actor",
          email: `pg062-bell-${suffix}@example.test`,
          role: "USER",
          passwordHash: "synthetic-unused",
        },
      })
      const request = await prisma.serviceRequest.create({
        data: {
          title: `PG-062 request ${suffix}`,
          clientId: user.id,
          serviceId: service.id,
          workflow: { create: {} },
        },
      })
      const event = await prisma.workflowEvent.create({
        data: {
          requestId: request.id,
          type: "REQUEST_ACCEPTED",
          summary: "Synthetic notification",
        },
      })
      await prisma.workflowNotification.create({
        data: {
          id: `notification-${suffix}`,
          userId: user.id,
          requestId: request.id,
          eventId: event.id,
          type: "synthetic",
          summary: "Synthetic notification",
        },
      })
      return { id: user.id, token: (await issueSession(user)).token }
    }),
  )
  const [a, b] = actors
  const snapshot = () =>
    prisma.workflowNotification.findMany({ orderBy: { id: "asc" } })
  const before = await snapshot()
  const verify = async (token: string, ids: string[]) => {
    const response = await fetch(
      `${origin}/api/request-workflows/notifications`,
      {
        headers: { authorization: `Bearer ${token}` },
      },
    )
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      notifications: { id: string }[]
      unreadCount: number
    }
    assert.deepEqual(
      body.notifications.map(({ id }) => id),
      ids,
    )
    assert.equal(body.unreadCount, ids.length)
  }
  await verify(a.token, ["notification-a"])
  for (const enabled of [false, true]) {
    await t.test(`V087 workflowNotifications=${enabled}`, async () => {
      const response = await fetch(`${origin}/api/auth/settings`, {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${a.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...prefs, workflowNotifications: enabled }),
      })
      assert.equal(response.status, 200)
      await verify(a.token, enabled ? ["notification-a"] : [])
      await verify(b.token, ["notification-b"])
      assert.deepEqual(await snapshot(), before)
    })
  }
})
