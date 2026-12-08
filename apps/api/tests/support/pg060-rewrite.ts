import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { pg057Snapshot, seedPg057 } from "./pg057-inbox.js"
import {
  closeServer,
  startPgliteDatabase,
  testImageStorage,
} from "./pglite-app.js"

const key = process.env.PG060_REWRITE_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:51862")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], "pg060-owned-embedded", name)
}
for (const name of [
  "PAYROLL_LOCAL_SIMULATOR",
  "PAYROLL_XENDIT_TEST_ENABLED",
  "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
  "WORKFLOW_XENDIT_TEST_ENABLED",
  "WORKFLOW_XENDIT_LIVE_ENABLED",
]) {
  assert.equal(process.env[name], "false", name)
}

test(
  "PG-060 owned Express rewrite fixture",
  { timeout: 300_000 },
  async (t) => {
    const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
      imageStorage: testImageStorage,
    })
    const actors = await seedPg057(prisma, "pg060-rewrite")
    const service = await prisma.service.update({
      where: { id: actors.shared.id },
      data: {
        name: "Synthetic Website Design",
        slug: "pg060-website-design",
        packages: {
          create: {
            name: "Starter",
            description: "Synthetic plan",
            pricingModel: "FIXED",
            amount: "1250.50",
            isRecommended: true,
          },
        },
      },
      include: { packages: true },
    })
    await prisma.service.update({
      where: { id: actors.other.id },
      data: { isActive: false },
    })
    const baseline = await pg057Snapshot(db)
    const receipts: object[] = []
    const app = express()
    let shutdown!: () => void
    const done = new Promise<void>((resolve) => {
      shutdown = resolve
    })
    app.use("/__pg060", (req, res, next) => {
      if (req.get("x-pg060-key") !== key) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg060/fixture", (_req, res) => {
      res.json({
        owner: { id: actors.owner.id, token: actors.owner.token },
        admin: { id: actors.admin.id, token: actors.admin.token },
        service: {
          id: service.id,
          slug: service.slug,
          packageId: service.packages[0].id,
        },
      })
    })
    app.get("/__pg060/state", async (_req, res) => {
      const current = await pg057Snapshot(db)
      const delta = (table: string) =>
        current[table]
          .filter((row) => !baseline[table].includes(row))
          .map((row) => JSON.parse(row) as object)
      res.json({
        changed: Object.keys(baseline).filter(
          (table) =>
            JSON.stringify(baseline[table]) !== JSON.stringify(current[table]),
        ),
        protectedTables: Object.keys(baseline),
        inquiries: delta("ServiceInquiry"),
        requests: delta("ServiceRequest"),
        logs: delta("ServiceOperationLog"),
        receipts,
      })
    })
    app.post("/__pg060/shutdown", (_req, res) => {
      res.once("finish", shutdown)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const path = req.path
      if (
        /^\/api\/(public\/services|client\/service-requests|client\/services)/.test(
          path,
        )
      ) {
        const receiptId = randomUUID()
        res.setHeader("X-PG060-Receipt", receiptId)
        res.once("finish", () =>
          receipts.push({
            path,
            method: req.method,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            correlation: res.getHeader("x-correlation-id") ?? null,
            receiptId,
            transport:
              req.get("x-pg060-browser-lane") === "chromium"
                ? "browser-rewrite"
                : "direct",
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(51862, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-060 owned Express ready")
    await done
  },
)
