import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { seedPg053 } from "./pg053-project-workspace.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"

const key = process.env.PG053_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG053_MODE, "integration")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31789")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], undefined, name)
}

test(
  "PG-053 owned Express rewrite fixture",
  { timeout: 600_000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t, {
      imageStorage: {
        async upload() {
          throw new Error("Storage disabled")
        },
        async uploadWebp() {
          throw new Error("Storage disabled")
        },
        async remove() {
          throw new Error("Storage disabled")
        },
        publicUrl() {
          return "http://127.0.0.1:1/disabled"
        },
      },
    })

    const seeds = await seedPg053(prisma)
    await prisma.projectWorkspaceGroup.create({
      data: {
        id: "pg053-rewrite-group",
        name: "PG-053 original group",
        structure: "SEPARATE",
        clientId: seeds.client.id,
        createdById: seeds.headA.id,
      },
    })
    await prisma.project.update({
      where: { id: seeds.assignedA.id },
      data: {
        workspaceGroupId: "pg053-rewrite-group",
        updatedAt: new Date("2035-01-01T00:00:00Z"),
      },
    })
    await prisma.project.update({
      where: { id: "pg053-project-a-unassigned" },
      data: { updatedAt: new Date("2035-01-02T00:00:00Z") },
    })

    const app = express()
    const receipts: unknown[] = []
    app.use("/__pg053", (req, res, next) => {
      if (req.get("x-pg053-key") !== key) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })

    app.get("/__pg053/session/:lane", (req, res) => {
      const { lane } = req.params
      if (
        lane !== "headA" &&
        lane !== "headB" &&
        lane !== "staffA" &&
        lane !== "admin"
      ) {
        res.sendStatus(404)
        return
      }
      const actor = seeds[lane]
      res.json({
        id: actor.id,
        token: seeds.sessions.get(actor.id),
        refreshToken: seeds.refreshTokens.get(actor.id),
      })
    })
    app.get("/__pg053/state", async (_req, res) => {
      res.json({
        receipts,
        groups: await prisma.projectWorkspaceGroup.findMany({
          orderBy: { id: "asc" },
        }),
        audits: await prisma.projectManagementLog.findMany({
          orderBy: { id: "asc" },
        }),
        projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
        staff: await prisma.projectStaff.findMany({ orderBy: { id: "asc" } }),
      })
    })

    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    app.post("/__pg053/shutdown", (_req, res) => {
      res.once("finish", finish)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const { path, method } = req
      if (path.startsWith("/api/project-workspace")) {
        res.once("finish", () =>
          receipts.push({
            path,
            method,
            actor: req.auth?.user.id,
            status: res.statusCode,
            correlationId: res.getHeader("X-Correlation-ID"),
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(31789, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-053 owned Express ready")
    await done
  },
)
