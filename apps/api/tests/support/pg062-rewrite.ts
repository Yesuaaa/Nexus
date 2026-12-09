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

const key = process.env.PG062_REWRITE_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:51932")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], "pg062-owned-embedded")
}

test("PG-062 genuine rewrite fixture", { timeout: 240_000 }, async (t) => {
  const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
    imageStorage: testImageStorage,
  })
  const actor = await prisma.user.create({
    data: {
      id: "pg062-rewrite-a",
      email: "pg062-rewrite-a@example.test",
      role: "ADMIN",
      fullName: "Synthetic A",
      passwordHash: "synthetic-unused",
    },
  })
  const other = await prisma.user.create({
    data: {
      id: "pg062-rewrite-b",
      email: "pg062-rewrite-b@example.test",
      role: "USER",
      fullName: "Synthetic B",
      passwordHash: "synthetic-unused",
      settings: { appearance: "dark" },
    },
  })
  const { token } = await issueSession(actor)
  await issueSession(other)
  const sessions = () =>
    prisma.session.findMany({
      select: { id: true, userId: true },
      orderBy: { id: "asc" },
    })
  const originalSessions = await sessions()
  const protectedState = async () => {
    const snapshot = await pg057Snapshot(db)
    snapshot.User = snapshot.User.map((raw) => {
      const row = JSON.parse(raw) as Record<string, unknown>
      if (row.id === actor.id) {
        delete row.settings
        delete row.updatedAt
      }
      return JSON.stringify(row)
    })
    return snapshot
  }
  const before = await protectedState()
  const foreignSession = originalSessions.find(
    ({ userId }) => userId === other.id,
  )
  assert.ok(foreignSession)
  const app = express()
  const receipts: object[] = []
  let stop!: () => void
  const stopped = new Promise<void>((resolve) => {
    stop = resolve
  })
  app.use("/__pg062", (req, res, next) => {
    if (req.get("x-pg062-key") !== key) return void res.sendStatus(404)
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg062/fixture", (_req, res) =>
    res.json({ token, foreignSession: foreignSession.id }),
  )
  app.get("/__pg062/state", async (_req, res) => {
    const users = await prisma.user.findMany({
      select: { id: true, settings: true },
      orderBy: { id: "asc" },
    })
    const after = await sessions()
    const protectedAfter = await protectedState()
    const changedTables = Object.keys(before).filter(
      (table) =>
        JSON.stringify(before[table]) !== JSON.stringify(protectedAfter[table]),
    )
    res.json({
      users,
      receipts,
      changedTables,
      protectedTableCount: Object.keys(before).length,
      sessionsUnchanged:
        JSON.stringify(after) === JSON.stringify(originalSessions),
    })
  })
  app.post("/__pg062/shutdown", (_req, res) => {
    res.once("finish", stop)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const path = req.path
    if (
      path === "/api/auth/settings" ||
      path.startsWith("/api/auth/sessions/")
    ) {
      const receipt = randomUUID()
      res.set("x-pg062-receipt", receipt)
      res.once("finish", () =>
        receipts.push({
          receipt,
          path,
          method: req.method,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
          correlation: res.getHeader("x-correlation-id") ?? null,
        }),
      )
    }
    next()
  })
  app.use(createApp())
  const server = app.listen(51932, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  await stopped
})
