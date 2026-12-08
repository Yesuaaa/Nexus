import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"
import { directory, domain, fixture } from "./pg047-directory.js"

requirePg036Embedded()
const key = process.env.PG047_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG047_MODE, "integration")
assert.equal(process.env.PG047_ORIGIN, "http://127.0.0.1:31756")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31757")

test("PG047 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const actors = await fixture(prisma)
  const receipts: object[] = []
  const app = express()
  app.use("/__pg047", (req, res, next) => {
    if (req.get("x-pg047-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg047/session/:role", (req, res) => {
    const role = req.params.role
    if (role !== "root" && role !== "admin") {
      res.sendStatus(404)
      return
    }
    const { user, token, refreshToken } = actors[role]
    res.json({ id: user.id, token, refreshToken })
  })
  app.get("/__pg047/state", async (_req, res) =>
    res.json({ domain: await domain(prisma), receipts }),
  )
  let end!: () => void
  const done = new Promise<void>((resolve) => {
    end = resolve
  })
  app.post("/__pg047/shutdown", (_req, res) => {
    res.once("finish", end)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { path, method } = req
    if (path.startsWith(directory))
      res.once("finish", () =>
        receipts.push({
          path,
          method,
          actor: req.auth?.user.id ?? null,
          status: res.statusCode,
          correlationId: res.getHeader("X-Correlation-ID"),
        }),
      )
    next()
  })
  app.use(createApp())
  const server = app.listen(31757, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG047 owned Express ready")
  await done
})
