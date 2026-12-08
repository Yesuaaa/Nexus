import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { pg057Snapshot } from "./pg057-inbox.js"
import { seedPg058Overview } from "./pg058-overview.js"
import {
  closeServer,
  startPgliteDatabase,
  testImageStorage,
} from "./pglite-app.js"

const key = process.env.PG058_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31875")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
  assert.equal(process.env[name], "pg058-owned-embedded", name)
process.once("exit", (code) =>
  console.log(`PG-058 fixture process exit ${code}`),
)

test("PG-058 owned rewrite fixture", { timeout: 300_000 }, async (t) => {
  const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
    imageStorage: testImageStorage,
  })
  const seeded = await seedPg058Overview(prisma, "pg058-rewrite")
  const staff = await prisma.user.create({
    data: {
      id: "pg058-rewrite-staff",
      role: "STAFF",
      fullName: "Synthetic Staff",
      email: "pg058-staff@example.test",
      passwordHash: "synthetic-unused",
    },
  })
  const staffSession = { ...staff, token: (await issueSession(staff)).token }
  const baseline = await pg057Snapshot(db)
  const app = express()
  const receipts: unknown[] = []
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  app.use("/__pg058", (req, res, next) => {
    if (req.get("x-pg058-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg058/session/:lane", (req, res) => {
    const actor =
      req.params.lane === "headA"
        ? seeded.headA
        : req.params.lane === "headB"
          ? seeded.headB
          : req.params.lane === "staff"
            ? staffSession
            : undefined
    if (!actor) {
      res.sendStatus(404)
      return
    }
    res.json({ actor: actor.id, token: actor.token, prefix: seeded.prefix })
  })
  app.get("/__pg058/state", async (_req, res) => {
    const current = await pg057Snapshot(db)
    const changed = Object.keys(baseline).filter(
      (table) =>
        JSON.stringify(baseline[table]) !== JSON.stringify(current[table]),
    )
    res.json({ changed, tableCount: Object.keys(baseline).length, receipts })
  })
  app.post("/__pg058/shutdown", (_req, res) => {
    res.once("finish", finish)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const path = req.path
    if (path.startsWith("/api/request-inbox"))
      res.once("finish", () =>
        receipts.push({
          path,
          method: req.method,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
          correlationId: res.getHeader("X-Correlation-ID"),
        }),
      )
    next()
  })
  app.use(createApp())
  const server = app.listen(31875, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG-058 owned Express ready")
  await done
})
