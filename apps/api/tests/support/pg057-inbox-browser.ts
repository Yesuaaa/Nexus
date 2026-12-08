import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import { pg057Snapshot, seedPg057 } from "./pg057-inbox.js"

const key = process.env.PG057_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31865")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
  assert.equal(process.env[name], undefined, name)

test(
  "PG-057 owned Express rewrite fixture",
  { timeout: 300_000 },
  async (t) => {
    const { prisma, db, beforeShutdown } = await startPgliteDatabase(t)
    const seeded = await seedPg057(prisma, "pg057-browser")
    const target = await seeded.booking("target")
    const foreign = await seeded.booking(
      "foreign",
      seeded.foreign.id,
      seeded.other.id,
    )
    const baseline = await pg057Snapshot(db)
    const app = express()
    const receipts: unknown[] = []
    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    app.use("/__pg057", (req, res, next) => {
      if (req.get("x-pg057-key") !== key) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg057/session/:lane", (req, res) => {
      const actors = {
        headA: seeded.headA,
        headB: seeded.headB,
        admin: seeded.admin,
      }
      const lane = req.params.lane
      if (lane !== "headA" && lane !== "headB" && lane !== "admin") {
        res.sendStatus(404)
        return
      }
      const actor = actors[lane]
      res.json({
        actor: actor.id,
        token: actor.token,
        targetId: target.id,
        foreignId: foreign.id,
        departmentId: seeded.departmentA.id,
      })
    })
    app.get("/__pg057/state", async (_req, res) => {
      const current = await pg057Snapshot(db)
      const changed = Object.keys(baseline).filter(
        (table) =>
          JSON.stringify(baseline[table]) !== JSON.stringify(current[table]),
      )
      const targetState = await prisma.serviceRequest.findUniqueOrThrow({
        where: { id: target.id },
        select: {
          id: true,
          status: true,
          acceptedDepartmentId: true,
          acceptedById: true,
          acceptedAt: true,
          conversationId: true,
          conversation: { select: { clientId: true, departmentId: true } },
          workflow: { select: { state: true } },
        },
      })
      const events = await prisma.workflowEvent.findMany({
        where: { requestId: target.id },
        select: { actorId: true, requestId: true },
      })
      const audit = await prisma.serviceOperationLog.findMany({
        where: { requestId: target.id },
        select: { actorId: true, event: true, correlationId: true },
      })
      const notifications = await prisma.workflowNotification.findMany({
        where: { requestId: target.id },
        select: { userId: true },
      })
      const signatures = Object.fromEntries(
        Object.entries(current).map(([table, rows]) => [
          table,
          rows
            .map((row) => createHmac("sha256", key).update(row).digest("hex"))
            .sort(),
        ]),
      )
      const withoutTarget = (rows: string[]) =>
        rows.filter(
          (row) => (JSON.parse(row) as { id: string }).id !== target.id,
        )
      const unrelatedRequestsEqual =
        JSON.stringify(withoutTarget(current.ServiceRequest)) ===
        JSON.stringify(withoutTarget(baseline.ServiceRequest))
      res.json({
        changed,
        target: targetState,
        events,
        audit,
        receipts,
        notifications,
        ownerId: seeded.owner.id,
        signatures,
        unrelatedRequestsEqual,
      })
    })
    app.post("/__pg057/shutdown", (_req, res) => {
      res.once("finish", finish)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const { path, method } = req
      if (
        req.path.startsWith("/api/request-inbox") ||
        req.path.startsWith("/api/request-conversations")
      ) {
        res.once("finish", () =>
          receipts.push({
            method,
            path,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            correlationId: res.getHeader("X-Correlation-ID"),
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(31865, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-057 owned Express ready")
    await done
  },
)
