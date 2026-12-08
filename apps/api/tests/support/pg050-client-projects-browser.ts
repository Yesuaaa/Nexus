import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer } from "./pglite-app.js"
import {
  counts,
  embedded,
  endpoint,
  population,
  state,
} from "./pg050-client-projects.js"

const key = process.env.PG050_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG050_MODE, "integration")
assert.equal(process.env.PG050_ORIGIN, "http://127.0.0.1:31765")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31766")

test("PG050 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { db, prisma, beforeShutdown } = await embedded(t)
  const actors = await population(prisma)
  await counts(prisma, actors)
  const receipts: object[] = []
  const app = express()
  app.use("/__pg050", (req, res, next) => {
    if (req.get("x-pg050-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg050/session/:actor", (req, res) => {
    const lane = req.params.actor
    if (
      lane !== "a" &&
      lane !== "b" &&
      lane !== "empty" &&
      lane !== "staff" &&
      lane !== "admin"
    ) {
      res.sendStatus(404)
      return
    }
    const { user, token, refreshToken } = actors[lane]
    res.json({ id: user.id, token, refreshToken })
  })
  app.get("/__pg050/state", async (_req, res) => {
    const links = await db.query(
      'SELECT p.id, p."clientId", p.status, p."requestId", p."startDate" FROM "Project" p ORDER BY p.id',
    )
    const sessions = await db.query(
      'SELECT id, "userId", "lastActiveAt", "expiresAt" FROM "Session" ORDER BY id',
    )
    res.json({
      domain: await state(prisma),
      links: links.rows,
      sessions: sessions.rows,
      receipts,
    })
  })
  let end!: () => void
  const done = new Promise<void>((resolve) => {
    end = resolve
  })
  app.post("/__pg050/shutdown", (_req, res) => {
    res.once("finish", end)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { path, method } = req
    if (path === endpoint || path === endpoint + "/p2") {
      res.once("finish", () =>
        receipts.push({
          path,
          method,
          actor: req.auth?.user.id ?? null,
          status: res.statusCode,
          correlationId: res.getHeader("X-Correlation-ID"),
        }),
      )
    }
    next()
  })
  app.use(createApp())
  const server = app.listen(31766, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG050 owned Express ready")
  await done
})
