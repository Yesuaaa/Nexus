import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  account,
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"

requirePg036Embedded()
const ownerKey = process.env.PG043_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
const port = Number(process.env.PG043_EXPRESS_PORT)
const nextPort = Number(process.env.PG043_NEXT_PORT)
assert.equal(process.env.PG043_MODE, "integration")
assert.ok(Number.isInteger(nextPort) && nextPort >= 1024 && nextPort <= 65535)
assert.notEqual(nextPort, port)
assert.equal(process.env.PG043_ORIGIN, `http://127.0.0.1:${nextPort}`)
assert.equal(process.env.API_PROXY_TARGET, `http://127.0.0.1:${port}`)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)

test("PG043 owned browser fixture", { timeout: 1800000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const writer = await account(prisma, "pg043-browser-writer", "ADMIN")
  const reader = await account(prisma, "pg043-browser-reader", "SUPERADMIN")
  const denied = await account(prisma, "pg043-browser-denied")
  const service = await prisma.service.create({
    data: {
      name: "Synthetic Quartz Service",
      description: "PRIVATE-PG043",
      isActive: true,
    },
  })
  const actors = { writer, reader, denied }
  const receipts: {
    method: string
    path: string
    query: unknown
    status: number
    actor: string | null
    correlationId: string | null
  }[] = []
  const app = express()
  app.use("/__pg043", (req, res, next) => {
    if (req.get("x-pg043-key") !== ownerKey) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg043/session/:actor", (req, res) => {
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
      serviceId: service.id,
    })
  })
  app.get("/__pg043/state", async (_req, res) => {
    const orderBy = { id: "asc" } as const
    res.json({
      receipts,
      protected: {
        users: await prisma.user.findMany({
          orderBy,
          select: { id: true, role: true, fullName: true, departmentId: true },
        }),
        services: await prisma.service.findMany({ orderBy }),
        departments: await prisma.department.findMany({ orderBy }),
        teams: await prisma.team.findMany({ orderBy }),
        logs: await prisma.serviceOperationLog.findMany({ orderBy }),
        workforce: await prisma.workforceManagementChange.findMany({ orderBy }),
      },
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
  app.post("/__pg043/shutdown", (_req, res) => {
    res.once("finish", shutdown)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    if (
      req.path === "/api/service-operation-logs" ||
      req.path.startsWith("/api/services/")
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
  console.log("PG043 owned Express ready")
  await finished
})
