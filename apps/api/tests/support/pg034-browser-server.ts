import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  actor,
  bindEmbedded,
  compensationState,
  requireEmbedded,
  seedVersion,
} from "./pg034-compensation.js"

requireEmbedded()
assert.match(process.env.PG034_BROWSER_KEY ?? "", /^[a-f0-9]{32}$/)

test(
  "PG-034 owned Compensation Express fixture",
  { timeout: 900_000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    await bindEmbedded(prisma)
    const admin = await actor(prisma, "integration-admin")
    const reader = await actor(prisma, "integration-reader", "SUPERADMIN")
    const department = await prisma.department.create({
      data: { name: "PG034 Synthetic Department" },
    })
    const employee = await prisma.employee.create({
      data: {
        id: "pg034-rewrite",
        employeeId: "PG034-REWRITE",
        fullName: "PG034 Synthetic Employee",
        status: "ACTIVE",
        departmentId: department.id,
      },
    })
    const sibling = await prisma.employee.create({
      data: {
        id: "pg034-rewrite-sibling",
        employeeId: "PG034-SIBLING",
        fullName: "PG034 Synthetic Sibling",
        status: "ACTIVE",
      },
    })
    const initial = await seedVersion(
      prisma,
      employee.id,
      admin.user.id,
      "2020-01-01",
    )
    await seedVersion(prisma, sibling.id, admin.user.id, "2020-01-01")
    const receipts: {
      path: string
      method: string
      actor: string | null
      status: number
      day: string | null
    }[] = []
    const app = express()
    app.use("/__pg034", (req, res, next) => {
      if (req.get("x-pg034-key") !== process.env.PG034_BROWSER_KEY) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg034", async (_req, res) =>
      res.json({
        admin: admin.user.id,
        reader: reader.user.id,
        employee,
        sibling: sibling.id,
        initial: initial.id,
        receipts,
        state: await compensationState(prisma),
      }),
    )
    app.get("/__pg034/session/:role", (req, res) => {
      const value =
        req.params.role === "admin"
          ? admin
          : req.params.role === "reader"
            ? reader
            : null
      if (!value) return res.sendStatus(404)
      return res.json({ token: value.token, refreshToken: value.refreshToken })
    })
    app.use((req, res, next) => {
      const path = req.path
      if (
        path === "/api/departments" ||
        path.startsWith("/api/payroll/compensation")
      ) {
        res.once("finish", () =>
          receipts.push({
            path,
            method: req.method,
            actor: req.auth?.user.id ?? null,
            status: res.statusCode,
            day:
              typeof req.body?.effectiveFrom === "string"
                ? req.body.effectiveFrom
                : null,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(5344, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-034 owned Express ready on 127.0.0.1:5344")
    await new Promise<void>((resolve) => {
      process.stdin.once("end", resolve)
      process.once("SIGTERM", resolve)
      process.stdin.resume()
    })
  },
)
