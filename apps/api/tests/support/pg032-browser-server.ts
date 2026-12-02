import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import { auditRow, history } from "./pg032-logs.js"

const guard = "pg032-embedded-only"
if (process.env.DATABASE_URL !== guard || process.env.DIRECT_URL !== guard)
  throw new Error("PG-032 requires both embedded-only datasource guards")

test(
  "PG-032 owned Workforce Logs upstream",
  { timeout: 1_800_000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    const bound = process.env.DATABASE_URL
    if (
      !bound ||
      !/^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/.test(
        bound,
      ) ||
      process.env.DIRECT_URL !== undefined
    )
      throw new Error("Expected only the owned PGlite socket")
    process.env.DIRECT_URL = bound
    const [identity] = await prisma.$queryRaw<
      { database: string; actor: string }[]
    >`SELECT current_database() AS database, current_user AS actor`
    if (identity?.database !== "postgres" || identity.actor !== "postgres")
      throw new Error("Unexpected embedded database identity")
    const superadmin = await prisma.user.create({
      data: {
        role: "SUPERADMIN",
        email: "pg032-reader@example.test",
        fullName: "Synthetic Log Reader",
        passwordHash: "test-only",
      },
    })
    const admin = await prisma.user.create({
      data: {
        role: "ADMIN",
        email: "pg032-denied@example.test",
        fullName: "Synthetic Denied Reader",
        passwordHash: "test-only",
      },
    })
    const sessions = {
      superadmin: await issueSession(superadmin),
      admin: await issueSession(admin),
    }
    const timestamp = new Date(Date.now() - 120_000)
    await prisma.attendanceAudit.create({
      data: {
        ...auditRow("pg032-rewrite", timestamp),
        actorId: superadmin.id,
        actorRoleAtTime: "SUPERADMIN",
      },
    })
    const receipts: {
      path: string
      status: number
      actor: string | null
      query: string
    }[] = []
    const app = express()
    app.get("/__pg032", async (_req, res) =>
      res.json({
        superadmin: superadmin.id,
        admin: admin.id,
        timestamp,
        receipts,
        history: await history(prisma),
        users: await prisma.user.findMany({
          orderBy: { id: "asc" },
          select: { id: true, fullName: true, role: true, updatedAt: true },
        }),
        activity: await prisma.session.findMany({
          orderBy: { userId: "asc" },
          select: { userId: true, lastActiveAt: true },
        }),
      }),
    )
    app.get("/__pg032/session/:actor", (req, res) => {
      const actor = req.params.actor
      if (actor !== "admin" && actor !== "superadmin")
        return res.sendStatus(404)
      const { token, refreshToken } = sessions[actor]
      return res.set("Cache-Control", "no-store").json({ token, refreshToken })
    })
    app.use((req, res, next) => {
      if (req.path === "/api/workforce-compliance-logs") {
        const path = `${req.method} ${req.path}`
        const query = req.originalUrl.split("?")[1] ?? ""
        res.once("finish", () =>
          receipts.push({
            path,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            query,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(5324, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    await new Promise<void>((resolve) => {
      process.stdin.once("end", resolve)
      process.once("SIGTERM", resolve)
      process.stdin.resume()
    })
  },
)
