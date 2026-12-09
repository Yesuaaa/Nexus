import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { pg057Snapshot } from "./pg057-inbox.js"
import {
  closeServer,
  startPgliteDatabase,
  testImageStorage,
} from "./pglite-app.js"

const key = process.env.PG063_REWRITE_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:51964")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], "pg063-rewrite-owned-embedded")
}
for (const name of [
  "PAYROLL_LOCAL_SIMULATOR",
  "PAYROLL_XENDIT_TEST_ENABLED",
  "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
  "WORKFLOW_XENDIT_TEST_ENABLED",
  "WORKFLOW_XENDIT_LIVE_ENABLED",
]) {
  assert.equal(process.env[name], "false")
}

test(
  "PG-063 T023 genuine workload rewrite fixture",
  { timeout: 240000 },
  async (t) => {
    const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
      imageStorage: testImageStorage,
    })
    const local = await prisma.department.create({
      data: { name: "PG063 Planning" },
    })
    const other = await prisma.department.create({
      data: { name: "PG063 Outside" },
    })
    async function actor(id: string, departmentId: string) {
      const user = await prisma.user.create({
        data: {
          id,
          email: `${id}@pg063.test`,
          fullName: id,
          role: "STAFF",
          passwordHash: "test-only",
          departmentId,
        },
      })
      return { id, token: (await issueSession(user)).token }
    }
    const head = await actor("pg063-head", local.id)
    const ordinary = await actor("pg063-staff", local.id)
    const foreign = await actor("pg063-foreign", other.id)
    await prisma.department.update({
      where: { id: local.id },
      data: { headId: head.id },
    })
    await prisma.department.update({
      where: { id: other.id },
      data: { headId: foreign.id },
    })
    const employee = await prisma.employee.create({
      data: {
        id: "pg063-local-employee",
        employeeId: "PG063-LOCAL",
        fullName: "Synthetic Alice",
        userId: ordinary.id,
        departmentId: local.id,
      },
    })
    async function protectedState() {
      const snapshot = await pg057Snapshot(db)
      snapshot.Employee = snapshot.Employee.map((raw) => {
        const row = JSON.parse(raw) as Record<string, unknown>
        if (row.id !== employee.id) return raw
        delete row.updatedAt
        return JSON.stringify(row)
      })
      return snapshot
    }
    const before = await protectedState()
    const receipts: object[] = []
    const app = express()
    let stop!: () => void
    const stopped = new Promise<void>((resolve) => {
      stop = resolve
    })
    app.use("/__pg063", (req, res, next) => {
      if (req.get("x-pg063-key") !== key) return void res.sendStatus(404)
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg063/fixture", (_req, res) =>
      res.json({ head, ordinary, foreign, employeeId: employee.id }),
    )
    app.get("/__pg063/state", async (_req, res) => {
      const after = await protectedState()
      const capacity = await db.query(
        'SELECT "employeeId", week, "scheduledHours", "timeOffHours", "updatedById" FROM "WorkloadCapacity" ORDER BY "employeeId", week',
      )
      const audit = await db.query(
        'SELECT event, "actorId", "subjectId", changes FROM "ServiceOperationLog" ORDER BY id',
      )
      res.json({
        receipts,
        capacities: capacity.rows,
        audit: audit.rows,
        tableCount: Object.keys(before).length,
        changedTables: Object.keys(before).filter(
          (table) =>
            JSON.stringify(before[table]) !== JSON.stringify(after[table]),
        ),
      })
    })
    app.post("/__pg063/shutdown", (_req, res) => {
      res.once("finish", stop)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const path = req.path
      if (path === "/api/workload" || path === "/api/workload/capacity") {
        const receipt = randomUUID()
        res.set("x-pg063-receipt", receipt)
        res.once("finish", () =>
          receipts.push({
            receipt,
            path,
            method: req.method,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            correlation: res.getHeader("x-correlation-id") ?? null,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(51964, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    await stopped
  },
)
