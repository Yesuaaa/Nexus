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

import { protectedState, seedWorkload } from "./pg044-workload.js"

requirePg036Embedded()
const ownerKey = process.env.PG044_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
const port = Number(process.env.PG044_EXPRESS_PORT)
const nextPort = Number(process.env.PG044_NEXT_PORT)
assert.equal(process.env.PG044_MODE, "integration")
assert.ok(Number.isInteger(nextPort) && nextPort >= 1024 && nextPort <= 65535)
assert.notEqual(nextPort, port)
assert.equal(process.env.PG044_ORIGIN, `http://127.0.0.1:${nextPort}`)
assert.equal(process.env.API_PROXY_TARGET, `http://127.0.0.1:${port}`)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)

test("PG044 owned browser fixture", { timeout: 1800000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const seed = await seedWorkload(prisma)
  const actors = { writer: seed.head, reader: seed.reader, denied: seed.denied }
  const receipts: {
    method: string
    path: string
    query: unknown
    status: number
    actor: string | null
    correlationId: string | null
  }[] = []
  const app = express()
  app.use("/__pg044", (req, res, next) => {
    if (req.get("x-pg044-key") !== ownerKey) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg044/session/:actor", (req, res) => {
    const role = req.params.actor
    if (role !== "writer" && role !== "reader" && role !== "denied") {
      res.sendStatus(404)
      return
    }
    const actor = actors[role]
    res.json({
      id: actor.user.id,
      token: actor.token,
      refreshToken: actor.refreshToken,
      employeeId: seed.staff.id,
    })
  })
  app.get("/__pg044/state", async (_req, res) => {
    const orderBy = { id: "asc" } as const
    res.json({
      receipts,
      protected: await protectedState(prisma),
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
  app.post("/__pg044/shutdown", (_req, res) => {
    res.once("finish", shutdown)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    if (
      req.path === "/api/administrative-workload" ||
      req.path === "/api/workload/capacity"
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
  console.log("PG044 owned Express ready")
  await finished
})
