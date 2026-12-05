import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"

requirePg036Embedded()
const port = 31747
const nonce = process.env.PG046_BROWSER_KEY ?? ""
assert.match(nonce, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG046_MODE, "integration")
assert.equal(process.env.PG046_ORIGIN, "http://127.0.0.1:31746")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31747")

test("PG046 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  await verifyPg036Embedded(prisma)
  const create = async (id: string) => {
    const user = await prisma.user.create({
      data: {
        id: "pg046-" + id,
        email: id + "@pg046.test",
        role: "STAFF",
        fullName: "Synthetic " + id,
        passwordHash: "synthetic-unused",
      },
    })
    const employee = await prisma.employee.create({
      data: {
        userId: user.id,
        employeeId: "PG046-" + id,
        fullName: user.fullName!,
      },
    })
    return {
      ...(await issueSession(user)),
      id: user.id,
      employeeId: employee.id,
    }
  }
  const actors = {
    owner: await create("owner"),
    foreign: await create("foreign"),
  }
  const receipts: {
    method: string
    path: string
    status: number
    actor: string | null
    correlationId: string | null
  }[] = []
  const app = express()
  app.use("/__pg046", (req, res, next) => {
    if (req.get("x-pg046-key") !== nonce) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg046/session/:actor", (req, res) => {
    const id = req.params.actor
    if (id !== "owner" && id !== "foreign") {
      res.sendStatus(404)
      return
    }
    res.json(actors[id])
  })
  app.get("/__pg046/state", async (_req, res) => {
    const users = await prisma.user.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        fullName: true,
        contactNumber: true,
        email: true,
        role: true,
        isActive: true,
        accountDeletedAt: true,
        departmentId: true,
        teamId: true,
        profileImagePath: true,
        profileBannerPath: true,
      },
    })
    const employees = await prisma.employee.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        userId: true,
        fullName: true,
        contactNumber: true,
        departmentId: true,
        teamId: true,
        status: true,
      },
    })
    res.json({ users, employees, receipts })
  })
  let finish!: () => void
  const finished = new Promise<void>((done) => {
    finish = done
  })
  app.post("/__pg046/shutdown", (_req, res) => {
    res.once("finish", finish)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { method, path } = req
    if (path === "/api/auth/profile" || path === "/api/auth/me")
      res.once("finish", () => {
        const header = res.getHeader("X-Correlation-ID")
        receipts.push({
          method,
          path,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
          correlationId: typeof header === "string" ? header : null,
        })
      })
    next()
  })
  app.use(createApp())
  const server = app.listen(port, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG046 owned Express ready")
  await finished
})
