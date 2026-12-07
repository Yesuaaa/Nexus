import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, listen, startPgliteDatabase } from "./pglite-app.js"
import {
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"

import { actors, publishFixture } from "./pg045-payroll.js"
import { domainState, protectedState } from "./pg036-payroll-documents.js"

requirePg036Embedded()
const ownerKey = process.env.PG045_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
const port = Number(process.env.PG045_EXPRESS_PORT)
const nextPort = Number(process.env.PG045_NEXT_PORT)
assert.equal(process.env.PG045_MODE, "integration")
assert.ok(Number.isInteger(nextPort) && nextPort >= 1024 && nextPort <= 65535)
assert.notEqual(nextPort, port)
assert.equal(process.env.PG045_ORIGIN, `http://127.0.0.1:${nextPort}`)
assert.equal(process.env.API_PROXY_TARGET, `http://127.0.0.1:${port}`)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)

test("PG045 owned browser fixture", { timeout: 1800000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const fixture = await actors(prisma, "browser")
  const roles = {
    writer: fixture.admin,
    reader: fixture.owner,
    denied: fixture.foreign,
  }
  const { origin: temporaryOrigin, server: temporary } =
    await listen(createApp())
  const seed = await publishFixture(
    prisma,
    temporaryOrigin + "/api",
    fixture,
    1,
    false,
  )
  await closeServer(temporary)
  const receipts: {
    method: string
    path: string
    query: unknown
    status: number
    actor: string | null
    correlationId: string | null
  }[] = []
  const app = express()
  app.use("/__pg045", (req, res, next) => {
    if (req.get("x-pg045-key") !== ownerKey) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg045/session/:actor", (req, res) => {
    const role = req.params.actor
    if (role !== "writer" && role !== "reader" && role !== "denied") {
      res.sendStatus(404)
      return
    }
    const actor = roles[role]
    res.json({
      id: actor.user.id,
      token: actor.token,
      refreshToken: actor.refreshToken,
      employeeId: fixture.member.id,
      slipId: seed.slip.id,
      runId: seed.run.id,
    })
  })
  app.get("/__pg045/state", async (_req, res) => {
    const orderBy = { id: "asc" } as const
    res.json({
      receipts,
      protected: await protectedState(prisma),
      domain: await domainState(prisma),
      sessions: await prisma.session.findMany({
        orderBy,
        select: { id: true, userId: true, lastActiveAt: true },
      }),
    })
  })
  let shutdown!: () => void
  const finished = new Promise<void>((resolve) => {
    shutdown = resolve
  })
  app.post("/__pg045/shutdown", (_req, res) => {
    res.once("finish", shutdown)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    if (
      req.path.startsWith("/api/staff/my-payroll") ||
      req.path.startsWith("/api/payroll/runs/")
    ) {
      const { path, method, query } = req
      res.once("finish", () => {
        const correlationId = res.getHeader("X-Correlation-ID")
        receipts.push({
          method,
          path,
          query,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
          correlationId:
            typeof correlationId === "string" ? correlationId : null,
        })
      })
    }
    next()
  })
  app.use(createApp())
  const server = app.listen(port, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG045 owned Express ready")
  await finished
})
