import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"

const unbound = "pg031-embedded-only"
if (
  process.env.DATABASE_URL !== unbound ||
  process.env.DIRECT_URL !== unbound
) {
  throw new Error(
    "PG-031 requires both embedded-only datasource guards before setup",
  )
}

test(
  "PG-031 owned module detail upstream",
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
      throw new Error(
        "PG-031 requires the harness-owned loopback PGlite socket",
      )
    process.env.DIRECT_URL = bound
    const identity = await prisma.$queryRaw<
      { database: string; actor: string }[]
    >`SELECT current_database() AS database, current_user AS actor`
    if (
      identity.length !== 1 ||
      identity[0].database !== "postgres" ||
      identity[0].actor !== "postgres"
    )
      throw new Error("Unexpected PGlite fixture identity")
    const accounts = {
      superadmin: await prisma.user.create({
        data: {
          email: "pg031-superadmin@example.test",
          role: "SUPERADMIN",
          fullName: "Module fixture",
          passwordHash: "synthetic",
        },
      }),
      admin: await prisma.user.create({
        data: {
          email: "pg031-admin@example.test",
          role: "ADMIN",
          fullName: "Denied module fixture",
          passwordHash: "synthetic",
        },
      }),
    }
    const sessions = {
      superadmin: await issueSession(accounts.superadmin),
      admin: await issueSession(accounts.admin),
    }
    const app = express()
    const receipts: { path: string; status: number; actor: string | null }[] =
      []
    app.get("/__pg031", async (_req, res) => {
      res.json({
        superadmin: accounts.superadmin.id,
        admin: accounts.admin.id,
        provider: "embedded PGlite over owned loopback socket",
        receipts,
        state: {
          users: await prisma.user.findMany({
            orderBy: { id: "asc" },
            select: {
              id: true,
              email: true,
              role: true,
              fullName: true,
              updatedAt: true,
            },
          }),
          employees: await prisma.employee.findMany({ orderBy: { id: "asc" } }),
          departments: await prisma.department.findMany({
            orderBy: { id: "asc" },
          }),
          projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
          requests: await prisma.serviceRequest.findMany({
            orderBy: { id: "asc" },
          }),
        },
        sessionActivity: await prisma.session.findMany({
          select: { lastActiveAt: true, userId: true },
          orderBy: { userId: "asc" },
        }),
      })
    })
    app.get("/__pg031/session/:actor", (req, res) => {
      const actor = req.params.actor
      if (actor !== "admin" && actor !== "superadmin")
        return res.sendStatus(404)
      const { token, refreshToken } = sessions[actor]
      return res.set("Cache-Control", "no-store").json({ token, refreshToken })
    })
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/modules")) {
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
    const server = app.listen(5314, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    await new Promise<void>((resolve) => {
      process.once("SIGTERM", resolve)
      process.once("SIGINT", resolve)
      process.stdin.once("end", resolve)
      process.stdin.resume()
    })
  },
)
