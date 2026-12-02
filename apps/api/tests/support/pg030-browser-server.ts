import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"

test("PG-030 owned selector upstream", { timeout: 1_800_000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  const admin = await prisma.user.create({
    data: {
      email: "pg030-admin@example.test",
      role: "SUPERADMIN",
      fullName: "Selector fixture",
      passwordHash: "synthetic",
    },
  })
  const client = await prisma.user.create({
    data: {
      email: "pg030-client@example.test",
      role: "USER",
      fullName: "Client fixture",
      passwordHash: "synthetic",
    },
  })
  const sessions = {
    admin: await issueSession(admin),
    client: await issueSession(client),
  }
  const app = express()
  const receipts: { path: string; status: number; actor: string | null }[] = []
  app.get("/__pg030", async (_req, res) => {
    res.json({
      admin: admin.id,
      client: client.id,
      receipts,
      state: {
        users: await prisma.user.findMany({ orderBy: { id: "asc" } }),
        employees: await prisma.employee.findMany(),
        departments: await prisma.department.findMany(),
        projects: await prisma.project.findMany(),
        requests: await prisma.serviceRequest.findMany(),
      },
      sessionActivity: await prisma.session.findMany({
        select: { lastActiveAt: true, userId: true },
        orderBy: { userId: "asc" },
      }),
    })
  })
  app.get("/__pg030/session/:actor", (req, res) => {
    const actor = req.params.actor
    if (actor !== "admin" && actor !== "client") return res.sendStatus(404)
    const { token, refreshToken } = sessions[actor]
    return res.set("Cache-Control", "no-store").json({ token, refreshToken })
  })
  app.use((req, res, next) => {
    if (req.path === "/api/auth/me" || req.path.startsWith("/api/modules")) {
      const path = req.method + " " + req.path
      res.once("finish", () =>
        receipts.push({
          path,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
        }),
      )
    }
    next()
  })
  app.use(createApp())
  const server = app.listen(5304, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  await new Promise<void>((resolve) => process.once("SIGTERM", resolve))
})
