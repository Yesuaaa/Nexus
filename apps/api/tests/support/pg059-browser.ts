import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { pg057Snapshot } from "./pg057-inbox.js"
import { seedPg059History } from "./pg059-history.js"
import {
  closeServer,
  startPgliteDatabase,
  testImageStorage,
} from "./pglite-app.js"

const key = process.env.PG059_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31885")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
  assert.equal(process.env[name], "pg059-owned-embedded", name)
process.once("exit", (code) =>
  console.log(`PG-059 fixture process exit ${code}`),
)

test("PG-059 owned rewrite fixture", { timeout: 300_000 }, async (t) => {
  const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
    imageStorage: testImageStorage,
  })
  const seeded = await seedPg059History(prisma, "pg059-rewrite")
  const baseline = await pg057Snapshot(db)
  const app = express()
  const receipts: unknown[] = []
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  app.use("/__pg059", (req, res, next) => {
    if (req.get("x-pg059-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg059/session/:lane", (req, res) => {
    const actor =
      req.params.lane === "headA"
        ? seeded.owner
        : req.params.lane === "headB"
          ? seeded.foreign
          : req.params.lane === "admin"
            ? seeded.admin
            : undefined
    if (!actor) {
      res.sendStatus(404)
      return
    }
    res.json({ actor: actor.id, token: actor.token, prefix: seeded.prefix })
  })
  app.get("/__pg059/state", async (_req, res) => {
    const current = await pg057Snapshot(db)
    const changed = Object.keys(baseline).filter(
      (table) =>
        JSON.stringify(baseline[table]) !== JSON.stringify(current[table]),
    )
    res.json({
      changed,
      tableCount: Object.keys(baseline).length,
      receipts,
      before: baseline.ServiceRequest.map((row) => JSON.parse(row)),
      after: current.ServiceRequest.map((row) => JSON.parse(row)),
      logs: current.ServiceOperationLog.filter(
        (entry) => !baseline.ServiceOperationLog.includes(entry),
      ).map((entry) => JSON.parse(entry)),
    })
  })
  app.post("/__pg059/shutdown", (_req, res) => {
    res.once("finish", finish)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const path = req.path
    if (path.startsWith("/api/client/service-requests"))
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
  const server = app.listen(31885, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG-059 owned Express ready")
  await done
})
