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
import { endpoint, protectedState, fixture } from "./pg049-project-overview.js"

requirePg036Embedded()
const key = process.env.PG049_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG049_MODE, "integration")
assert.equal(process.env.PG049_ORIGIN, "http://127.0.0.1:31762")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31763")

test("PG049 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { db, prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const actors = await fixture(prisma, process.env.PG049_DATASET !== "empty")
  const receipts: object[] = []
  const app = express()
  app.use("/__pg049", (req, res, next) => {
    if (req.get("x-pg049-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg049/session/:role", (req, res) => {
    const role = req.params.role
    if (role !== "root" && role !== "admin") {
      res.sendStatus(404)
      return
    }
    const { user, token, refreshToken } = actors[role]
    res.json({ id: user.id, token, refreshToken })
  })
  app.get("/__pg049/state", async (_req, res) => {
    const links = await db.query(
      'SELECT p.id, p."workspaceGroupId", p."workPlan", r."acceptedDepartmentId" FROM "Project" p JOIN "ServiceRequest" r ON r.id = p."requestId" ORDER BY p.id',
    )
    res.json({
      domain: await protectedState(prisma),
      links: links.rows,
      receipts,
    })
  })
  let end!: () => void
  const done = new Promise<void>((resolve) => {
    end = resolve
  })
  app.post("/__pg049/shutdown", (_req, res) => {
    res.once("finish", end)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { path, method } = req
    if (path === endpoint)
      res.once("finish", () =>
        receipts.push({
          path,
          method,
          query: req.query,
          actor: req.auth?.user.id ?? null,
          status: res.statusCode,
          correlationId: res.getHeader("X-Correlation-ID"),
        }),
      )
    next()
  })
  app.use(createApp())
  const server = app.listen(31763, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG049 owned Express ready")
  await done
})
