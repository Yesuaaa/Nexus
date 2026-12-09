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
const ownerKey = process.env.PG042_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
const port = Number(process.env.PG042_EXPRESS_PORT)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)

test("PG042 owned browser fixture", { timeout: 1800000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const writer = await account(prisma, "pg042-browser-writer", "USER")
  const reader = await account(prisma, "pg042-browser-reader", "SUPERADMIN")
  const denied = await account(prisma, "pg042-browser-denied")
  const project = await prisma.project.create({
    data: {
      name: "Initial Project",
      status: "IN_PROGRESS",
      clientId: writer.user.id,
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
  app.use("/__pg042", (req, res, next) => {
    if (req.get("x-pg042-key") !== ownerKey) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg042/session/:actor", (req, res) => {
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
      projectId: project.id,
    })
  })
  app.get("/__pg042/state", async (_req, res) => {
    const orderBy = { id: "asc" } as const
    res.json({
      receipts,
      protected: {
        users: await prisma.user.findMany({
          orderBy,
          select: { id: true, role: true, fullName: true, departmentId: true },
        }),
        projects: await prisma.project.findMany({ orderBy }),
        departments: await prisma.department.findMany({ orderBy }),
        teams: await prisma.team.findMany({ orderBy }),
        logs: await prisma.projectManagementLog.findMany({ orderBy }),
        serviceLogs: await prisma.serviceOperationLog.findMany({ orderBy }),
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
  app.post("/__pg042/shutdown", (_req, res) => {
    res.once("finish", shutdown)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    if (
      req.path === "/api/project-management-logs" ||
      req.path.startsWith("/api/projects/")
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
  console.log("PG042 owned Express ready")
  await finished
})
