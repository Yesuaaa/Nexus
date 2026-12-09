import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import { hashPassword } from "../src/features/auth/auth.password.js"
import { verifyAccessToken } from "../src/features/auth/auth.jwt.js"
import { startPgliteApp } from "./support/pglite-app.js"
import { pg057Snapshot } from "./support/pg057-inbox.js"

test(
  "settings validate preferences and isolate and revoke sessions",
  { timeout: 90000 },
  async (t) => {
    const { prisma, origin, db } = await startPgliteApp(t)
    const base = `${origin}/api/auth`
    const request = (
      token: string,
      path: string,
      method = "GET",
      body?: unknown,
    ) =>
      fetch(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    const password = "Profile-password-123!"
    const passwordHash = await hashPassword(password)
    const actors = []
    for (const role of ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const) {
      const user = await prisma.user.create({
        data: {
          role,
          fullName: `${role} Profile`,
          email: `${role.toLowerCase()}@profile.example`,
          passwordHash,
        },
      })
      actors.push({ user, token: (await issueSession(user)).token })
    }

    const actor = actors[0]!
    const other = actors[1]!
    const first = await request(actor.token, "/settings")
    assert.equal(first.status, 200)
    const initial = (await first.json()) as {
      preferences: Record<string, unknown>
      sessions: { id: string; current: boolean }[]
    }
    assert.equal(initial.preferences.appearance, "light")
    assert.equal(initial.sessions.length, 1)
    assert.equal(initial.sessions[0]!.current, true)
    const prefs = {
      timeZone: "Asia/Tokyo",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "24h",
      workflowNotifications: false,
    }
    assert.equal(
      (await request(actor.token, "/settings", "PATCH", prefs)).status,
      200,
    )
    const saved = (await (await request(actor.token, "/settings")).json()) as {
      preferences: unknown
    }
    assert.deepEqual(saved.preferences, { ...prefs, appearance: "light" })
    const appearance = (token = actor.token) =>
      request(token, "/settings").then(
        async (response) =>
          ((await response.json()) as { preferences: Record<string, unknown> })
            .preferences,
      )
    const setAppearance = (value: string) =>
      request(actor.token, "/settings", "PATCH", { appearance: value })
    assert.equal((await setAppearance("dark")).status, 200)
    assert.deepEqual(await appearance(), { ...prefs, appearance: "dark" })
    const changed = { ...prefs, timeFormat: "12h" }
    assert.equal(
      (await request(actor.token, "/settings", "PATCH", changed)).status,
      200,
    )
    assert.deepEqual(await appearance(), { ...changed, appearance: "dark" })
    const concurrent = await Promise.all([
      request(actor.token, "/settings", "PATCH", prefs),
      setAppearance("light"),
    ])
    assert.deepEqual(
      concurrent.map((response) => response.status),
      [200, 200],
    )
    assert.deepEqual(await appearance(), { ...prefs, appearance: "light" })
    assert.equal((await setAppearance("dark")).status, 200)
    assert.equal((await appearance(other.token)).appearance, "light")
    assert.equal((await setAppearance("system")).status, 400)
    for (const invalid of [
      { ...prefs, timeZone: "invalid" },
      { ...prefs, dateFormat: "bad" },
      { ...prefs, dateFormat: ["YYYY-MM-DD"] },
      { ...prefs, timeFormat: ["24h"] },
      { ...prefs, constructor: "bad" },
      { ...prefs, toString: "bad" },
      { ...prefs, workflowNotifications: "false" },
      { ...prefs, role: "ADMIN" },
      { ...prefs, appearance: "light" },
      {},
      [],
    ])
      assert.equal(
        (await request(actor.token, "/settings", "PATCH", invalid)).status,
        400,
      )
    const foreign = (await (
      await request(other.token, "/settings")
    ).json()) as {
      sessions: { id: string }[]
      preferences: { workflowNotifications: boolean }
    }
    assert.equal(foreign.preferences.workflowNotifications, true)
    assert.equal(
      (
        await request(
          actor.token,
          "/sessions/" + foreign.sessions[0]!.id,
          "DELETE",
        )
      ).status,
      404,
    )
    const second = await issueSession(
      actor.user,
      "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0",
    )
    const secondList = (await (
      await request(second.token, "/settings")
    ).json()) as {
      sessions: { id: string; current: boolean; device: string }[]
    }
    const current = secondList.sessions.find((row) => row.current)!
    await prisma.session.update({
      where: { id: current.id },
      data: { approximateLocation: "Quezon City, Philippines" },
    })
    const located = (await (
      await request(second.token, "/settings")
    ).json()) as { sessions: { id: string; location: string | null }[] }
    assert.equal(
      located.sessions.find((row) => row.id === current.id)!.location,
      "Quezon City, Philippines",
    )

    assert.equal(current.device, "Windows · Chrome")
    assert.equal(
      (await request(actor.token, "/sessions/" + current.id, "DELETE")).status,
      204,
    )
    assert.equal((await request(second.token, "/settings")).status, 401)
    assert.equal(
      (
        await request(actor.token, "/refresh", "POST", {
          refreshToken: second.refreshToken,
        })
      ).status,
      401,
    )
    assert.equal((await request(actor.token, "/settings")).status, 200)
    const third = await issueSession(actor.user)
    assert.equal(
      (await request(actor.token, "/sessions/revoke-others", "POST")).status,
      204,
    )
    assert.equal((await request(third.token, "/settings")).status, 401)
    assert.equal((await request(actor.token, "/settings")).status, 200)
    const fourth = await issueSession(actor.user)
    assert.equal(
      (await request(actor.token, "/sessions/revoke-all", "POST")).status,
      204,
    )
    for (const session of [actor, fourth])
      assert.equal((await request(session.token, "/settings")).status, 401)
    assert.equal(
      (
        await request(fourth.token, "/refresh", "POST", {
          refreshToken: fourth.refreshToken,
        })
      ).status,
      401,
    )
    assert.equal((await request(other.token, "/settings")).status, 200)

    for (const [index, item] of actors.entries()) {
      await t.test(
        `PG-062 T002 V0${43 + index} own session projection`,
        async () => {
          const user = await prisma.user.create({
            data: {
              id: `pg062-projection-${index}`,
              email: `pg062-projection-${index}@example.test`,
              fullName: "Synthetic projection actor",
              role: item.user.role,
              passwordHash,
            },
          })
          const { token } = await issueSession(user, "Windows Chrome/131")
          const { sessionId } = await verifyAccessToken(token)
          const older = new Date("2026-01-01T00:00:00Z")
          const stale = new Date(0)
          const tied = ["a", "b", "expired"].map((suffix) => ({
            id: `pg062-${index}-${suffix}`,
            tokenHash: `pg062-test-session-${index}-${suffix}`,
            userId: user.id,
            createdAt: older,
            expiresAt:
              suffix === "expired" ? stale : new Date(Date.now() + 60000),
          }))
          await prisma.session.createMany({ data: tied })
          await prisma.session.update({
            where: { id: sessionId },
            data: {
              lastActiveAt: stale,
              approximateLocation: "Synthetic City",
            },
          })
          const before = await pg057Snapshot(db)
          const response = await request(token, "/settings")
          assert.equal(response.status, 200)
          const body = (await response.json()) as typeof initial
          assert.deepEqual(Object.keys(body.preferences).sort(), [
            "appearance",
            "dateFormat",
            "timeFormat",
            "timeZone",
            "workflowNotifications",
          ])
          assert.deepEqual(
            body.sessions.map(({ id }) => id),
            [sessionId, tied[0].id, tied[1].id],
          )
          assert.deepEqual(body.preferences, {
            timeZone: "Asia/Manila",
            dateFormat: "MM/DD/YYYY",
            timeFormat: "12h",
            workflowNotifications: true,
            appearance: "light",
          })
          for (const session of body.sessions) {
            assert.deepEqual(Object.keys(session).sort(), [
              "createdAt",
              "current",
              "device",
              "id",
              "lastActiveAt",
              "location",
            ])
          }
          assert.deepEqual(
            body.sessions.filter(({ current }) => current).map(({ id }) => id),
            [sessionId],
          )
          const currentDetails = body.sessions[0] as {
            device?: string
            location?: string
          }
          assert.equal(currentDetails.device, "Windows · Chrome")
          assert.equal(currentDetails.location, "Synthetic City")
          assert.ok(
            JSON.stringify(await pg057Snapshot(db)) === JSON.stringify(before),
            "Settings read changed protected state",
          )
          const touched = await prisma.session.findUniqueOrThrow({
            where: { id: sessionId },
          })
          assert.ok(touched.lastActiveAt && touched.lastActiveAt > stale)
        },
      )
    }
    await t.test(
      "PG-062 T003 V047 JSON settings merge projection",
      async () => {
        await prisma.user.update({
          where: { id: actor.user.id },
          data: {
            settings: {
              appearance: "dark",
              profileAbout: "Synthetic biography",
            },
          },
        })
        const { token } = await issueSession(actor.user)
        const foreign = await prisma.user.findUniqueOrThrow({
          where: { id: other.user.id },
          select: { settings: true },
        })
        const response = await request(token, "/settings", "PATCH", prefs)
        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), {
          ...prefs,
          appearance: "dark",
        })
        const after = await prisma.user.findUniqueOrThrow({
          where: { id: actor.user.id },
          select: { settings: true },
        })
        assert.deepEqual(after.settings, {
          ...prefs,
          appearance: "dark",
          profileAbout: "Synthetic biography",
        })
        const appearanceWrite = await request(token, "/settings", "PATCH", {
          appearance: "light",
        })
        assert.equal(appearanceWrite.status, 200)
        assert.deepEqual(await appearanceWrite.json(), {
          ...prefs,
          appearance: "light",
        })
        const persisted = await prisma.user.findUniqueOrThrow({
          where: { id: actor.user.id },
          select: { settings: true },
        })
        assert.deepEqual(persisted.settings, {
          ...prefs,
          appearance: "light",
          profileAbout: "Synthetic biography",
        })
        assert.deepEqual(
          await prisma.user.findUniqueOrThrow({
            where: { id: other.user.id },
            select: { settings: true },
          }),
          foreign,
        )
      },
    )
    const owned = await issueSession(actor.user)
    const state = async () =>
      JSON.stringify(
        await Promise.all([
          prisma.user.findMany({
            orderBy: { id: "asc" },
            select: {
              id: true,
              settings: true,
              updatedAt: true,
              passwordHash: true,
            },
          }),
          prisma.session.findMany({
            orderBy: { id: "asc" },
            select: { id: true, userId: true, expiresAt: true },
          }),
          prisma.refreshToken.findMany({
            orderBy: { id: "asc" },
            select: { id: true, sessionId: true },
          }),
        ]),
      )
    await t.test(
      "PG-062 T003 V048 exact repeated preference saves",
      async () => {
        const expected = { ...prefs, appearance: "light" }
        const foreignBefore = await prisma.user.findUniqueOrThrow({
          where: { id: other.user.id },
          select: { settings: true },
        })
        for (let pass = 0; pass < 2; pass += 1) {
          const response = await request(
            owned.token,
            "/settings",
            "PATCH",
            prefs,
          )
          assert.equal(response.status, 200)
          assert.deepEqual(await response.json(), expected)
        }
        const row = await prisma.user.findUniqueOrThrow({
          where: { id: actor.user.id },
          select: { settings: true },
        })
        assert.deepEqual(row.settings, {
          ...expected,
          profileAbout: "Synthetic biography",
        })
        assert.deepEqual(
          await prisma.user.findUniqueOrThrow({
            where: { id: other.user.id },
            select: { settings: true },
          }),
          foreignBefore,
        )
      },
    )
    const omissions = Object.keys(prefs).map((key) =>
      Object.fromEntries(
        Object.entries(prefs).filter(([field]) => field !== key),
      ),
    )
    for (const [variant, payloads, error] of [
      ["V049", [null], "Invalid JSON"],
      ["V050", [[]], "Provide valid preferences"],
      ["V051", [{}], "Provide valid preferences"],
      ["V052", omissions, "Provide valid preferences"],
      ["V053", [{ ...prefs, role: "SUPERADMIN" }], "Provide valid preferences"],
      [
        "V054",
        [{ ...prefs, workflowNotifications: "false" }],
        "Provide valid preferences",
      ],
      ["V055", [{ ...prefs, dateFormat: "YYYY" }], "Provide valid preferences"],
      ["V056", [{ ...prefs, timeFormat: "36h" }], "Provide valid preferences"],
      ["V057", [{ ...prefs, timeZone: "" }], "Choose a valid time zone"],
      [
        "V058",
        [{ ...prefs, timeZone: "Synthetic/Invalid" }],
        "Choose a valid time zone",
      ],
      [
        "V059",
        [{ ...prefs, timeZone: "A".repeat(101) }],
        "Provide valid preferences",
      ],
      ["V060", [{ appearance: "system" }], "Choose light or dark appearance"],
      ["V061", [{ appearance: null }], "Choose light or dark appearance"],
      ["V062", [{ ...prefs, appearance: "dark" }], "Provide valid preferences"],
    ] as const) {
      await t.test(`PG-062 T004 ${variant}`, async () => {
        const before = await state()
        const protectedBefore = await pg057Snapshot(db)
        for (const payload of payloads) {
          const response = await fetch(`${base}/settings`, {
            method: "PATCH",
            headers: {
              authorization: `Bearer ${owned.token}`,
              "content-type": "application/json",
            },
            body: JSON.stringify(payload),
          })
          assert.equal(response.status, 400)
          const body = (await response.json()) as { error: string }
          assert.equal(body.error, error)
          assert.ok(
            (await state()) === before,
            "Invalid settings changed protected data",
          )
          assert.ok(
            JSON.stringify(await pg057Snapshot(db)) ===
              JSON.stringify(protectedBefore),
            "Invalid mutation changed protected tables",
          )
        }
      })
    }
    for (const [variant, kind] of [
      ["V073", "foreign"],
      ["V074", "missing"],
      ["V075", "other"],
      ["V076", "current"],
      ["V077", "others"],
      ["V078", "no-peers"],
      ["V079", "all"],
    ] as const) {
      await t.test(`PG-062 T006 ${variant} ${kind}`, async () => {
        const own = await prisma.user.create({
          data: {
            email: `pg062-${variant}@example.test`,
            fullName: "Synthetic session owner",
            role: "USER",
            passwordHash,
          },
        })
        const first = await issueSession(own)
        const peer = kind === "no-peers" ? undefined : await issueSession(own)
        const list = (userId: string) =>
          prisma.session.findMany({
            where: { userId },
            orderBy: { id: "asc" },
            select: {
              id: true,
              refreshTokens: { select: { id: true }, orderBy: { id: "asc" } },
            },
          })
        const before = await list(own.id)
        const beforeForeign = await list(other.user.id)
        const ownerBefore = await prisma.user.findUniqueOrThrow({
          where: { id: own.id },
        })
        const currentResponse = await request(first.token, "/settings")
        const currentList = (await currentResponse.json()) as typeof initial
        const currentId = currentList.sessions.find(
          ({ current }) => current,
        )?.id
        assert.ok(currentId)
        const peerId = before.find(({ id }) => id !== currentId)?.id
        const target =
          kind === "foreign"
            ? beforeForeign[0].id
            : kind === "missing"
              ? "pg062-missing"
              : kind === "current"
                ? currentId
                : peerId
        const bulk = kind === "all" || kind === "others" || kind === "no-peers"
        const response = bulk
          ? await request(
              first.token,
              kind === "all"
                ? "/sessions/revoke-all"
                : "/sessions/revoke-others",
              "POST",
            )
          : await request(first.token, `/sessions/${target}`, "DELETE")
        const denied = kind === "foreign" || kind === "missing"
        assert.equal(response.status, denied ? 404 : 204)
        if (denied)
          assert.deepEqual(await response.json(), {
            error: "Session not found",
          })
        const removed =
          kind === "all"
            ? before.map(({ id }) => id)
            : kind === "current"
              ? [currentId]
              : kind === "other" || kind === "others"
                ? [peerId]
                : []
        const surviving = before.filter(({ id }) => !removed.includes(id))
        assert.deepEqual(await list(own.id), surviving)
        assert.deepEqual(await list(other.user.id), beforeForeign)
        assert.ok(
          (await prisma.refreshToken.count({
            where: {
              id: {
                in: before
                  .filter(({ id }) => removed.includes(id))
                  .flatMap(({ refreshTokens }) =>
                    refreshTokens.map(({ id }) => id),
                  ),
              },
            },
          })) === 0,
        )
        const ownerAfter = await prisma.user.findUniqueOrThrow({
          where: { id: own.id },
        })
        assert.ok(ownerAfter.passwordHash === ownerBefore.passwordHash)
        assert.deepEqual(ownerAfter.settings, ownerBefore.settings)
        for (const [session, id] of [
          [first, currentId],
          [peer, peerId],
        ] as const) {
          if (!session || !id) continue
          const gone = removed.includes(id)
          assert.equal(
            (await request(session.token, "/me")).status,
            gone ? 401 : 200,
          )
          if (gone)
            assert.equal(
              (
                await request(session.token, "/refresh", "POST", {
                  refreshToken: session.refreshToken,
                })
              ).status,
              401,
            )
        }
      })
    }
  },
)
