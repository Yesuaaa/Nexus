import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { digest, seedPg052 } from "./pg052-client-deliverable.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"

const key = process.env.PG052_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG052_MODE, "integration")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31779")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], undefined, name)
}

test(
  "PG-052 owned Express rewrite fixture",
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
    const seeds = await seedPg052(prisma)
    const department = await prisma.department.create({
      data: { name: "PG-052 rewrite department" },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PG052-REWRITE-STAFF",
        fullName: "PG-052 rewrite staff",
        userId: seeds.staff.user.id,
        departmentId: department.id,
      },
    })
    assert.ok(seeds.p.requestId)
    await prisma.serviceRequest.update({
      where: { id: seeds.p.requestId },
      data: { acceptedDepartmentId: department.id },
    })
    await prisma.projectStaff.create({
      data: {
        projectId: seeds.p.id,
        employeeId: employee.id,
        approvedById: seeds.admin.user.id,
      },
    })
    const app = express()
    const receipts: unknown[] = []
    app.use("/__pg052", (req, res, next) => {
      if (req.get("x-pg052-key") !== key) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg052/session/:lane", (req, res) => {
      const { lane } = req.params
      if (
        lane !== "owner" &&
        lane !== "foreign" &&
        lane !== "admin" &&
        lane !== "staff"
      ) {
        res.sendStatus(404)
        return
      }
      const { user, token, refreshToken } = seeds[lane]
      res.json({ id: user.id, token, refreshToken })
    })
    app.get("/__pg052/state", async (_req, res) => {
      const files = await prisma.workflowFile.findMany({
        orderBy: { id: "asc" },
      })
      res.json({
        receipts,
        files: files.map(({ data, ...row }) => ({
          ...row,
          bytes: Buffer.from(data).toString("base64"),
          hash: digest(data),
        })),
        reviews: await prisma.projectDeliverableClientReview.findMany(),
        audits: await prisma.projectManagementLog.findMany(),
        milestones: await prisma.projectMilestone.findMany({
          orderBy: { id: "asc" },
        }),
        projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
      })
    })
    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    app.post("/__pg052/shutdown", (_req, res) => {
      res.once("finish", finish)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const { path, method } = req
      if (path.startsWith("/api/projects/")) {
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
    const server = app.listen(31779, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-052 owned Express ready")
    await done
  },
)
