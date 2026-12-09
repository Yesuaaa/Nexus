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
import {
  directory,
  metadata,
  protectedState,
  fixture,
} from "./pg048-department-workspaces.js"

requirePg036Embedded()
const key = process.env.PG048_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG048_MODE, "integration")
assert.equal(process.env.PG048_ORIGIN, "http://127.0.0.1:31759")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31760")

test("PG048 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { db, prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const actors = await fixture(prisma)
  const receipts: object[] = []
  const app = express()
  app.use("/__pg048", (req, res, next) => {
    if (req.get("x-pg048-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg048/session/:role", (req, res) => {
    const role = req.params.role
    if (role !== "root" && role !== "admin") {
      res.sendStatus(404)
      return
    }
    const { user, token, refreshToken } = actors[role]
    res.json({ id: user.id, token, refreshToken })
  })
  app.get("/__pg048/state", async (_req, res) => {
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
  app.post("/__pg048/shutdown", (_req, res) => {
    res.once("finish", end)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { path, method } = req
    if (
      path === metadata ||
      path === directory ||
      path.startsWith("/api/project-workspace/admin/departments/")
    )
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
  const server = app.listen(31760, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG048 owned Express ready")
  await done
})
