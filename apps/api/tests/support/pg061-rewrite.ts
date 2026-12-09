import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { pg057Snapshot } from "./pg057-inbox.js"
import {
  closeServer,
  startPgliteDatabase,
  testImageStorage,
} from "./pglite-app.js"

const key = process.env.PG061_REWRITE_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:51912")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], "pg061-owned-embedded", name)
}
for (const name of [
  "PAYROLL_LOCAL_SIMULATOR",
  "PAYROLL_XENDIT_TEST_ENABLED",
  "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
  "WORKFLOW_XENDIT_TEST_ENABLED",
  "WORKFLOW_XENDIT_LIVE_ENABLED",
]) {
  assert.equal(process.env[name], "false", name)
}

test(
  "PG-061 owned Express rewrite fixture",
  { timeout: 300_000 },
  async (t) => {
    const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
      imageStorage: testImageStorage,
    })
    const actors = await Promise.all(
      (["ADMIN", "USER"] as const).map(async (role) => {
        const user = await prisma.user.create({
          data: {
            id: `pg061-rewrite-${role.toLowerCase()}`,
            email: `pg061-${role.toLowerCase()}@example.test`,
            fullName: `Synthetic ${role}`,
            role,
            passwordHash: "synthetic-only",
            ...(role === "ADMIN" ? { adminPageAccess: ["services:read"] } : {}),
          },
        })
        return { id: user.id, token: (await issueSession(user)).token }
      }),
    )
    for (const [id, name, isActive, createdAt] of [
      [
        "pg061-active",
        "Synthetic active service",
        true,
        "2026-01-02T00:00:00Z",
      ],
      [
        "pg061-inactive",
        "Synthetic inactive service",
        false,
        "2026-01-01T00:00:00Z",
      ],
    ] as const) {
      await prisma.service.create({
        data: {
          id,
          name,
          isActive,
          description: "Synthetic catalog",
          createdAt: new Date(createdAt),
        },
      })
    }
    const baseline = await pg057Snapshot(db)
    const receipts: object[] = []
    let shutdown!: () => void
    const done = new Promise<void>((resolve) => {
      shutdown = resolve
    })
    const app = express()
    app.use("/__pg061", (req, res, next) => {
      if (req.get("x-pg061-key") !== key) return void res.sendStatus(404)
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg061/fixture", (_req, res) =>
      res.json({ admin: actors[0], user: actors[1] }),
    )
    app.get("/__pg061/state", async (_req, res) => {
      const current = await pg057Snapshot(db)
      res.json({
        protectedTables: Object.keys(baseline),
        changed: Object.keys(baseline).filter(
          (name) =>
            JSON.stringify(baseline[name]) !== JSON.stringify(current[name]),
        ),
        receipts,
      })
    })
    app.post("/__pg061/shutdown", (_req, res) => {
      res.once("finish", shutdown)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      if (req.path === "/api/services" && req.method === "GET") {
        const receipt = randomUUID()
        res.set("x-pg061-receipt", receipt)
        res.once("finish", () =>
          receipts.push({
            path: "/api/services",
            method: req.method,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            correlation: res.getHeader("x-correlation-id") ?? null,
            receipt,
            lane: req.get("x-pg061-lane") ?? null,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(51912, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    await done
  },
)
