import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  account,
  domainState,
  requirePg036Embedded,
  seedRun,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"
import { approveReport } from "./pg038-retained.js"

requirePg036Embedded()
const ownerKey = process.env.PG038_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG038_EXPRESS_PORT, "5386")

test(
  "PG-038 owned reports browser fixture",
  { timeout: 1800000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    await verifyPg036Embedded(prisma)
    const preparer = await account(prisma, "browser-preparer")
    const approver = await account(prisma, "browser-approver")
    const admin = await account(prisma, "browser-writer")
    const reader = await account(prisma, "browser-reader", "SUPERADMIN")
    const source = await seedRun(
      prisma,
      preparer.user.id,
      approver.user.id,
      "PG038 Actual Report",
      [
        {
          snapshot: "Synthetic Jo Payroll",
          amount: "0.10",
          number: "PG038-JO",
        },
        {
          snapshot: "Synthetic Lee Payroll",
          amount: "0.20",
          number: "PG038-LEE",
        },
      ],
      "draft",
    )
    await approveReport(prisma, source, approver.user.id, "0.30")
    const batch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: source.calculation.id,
        createdBy: preparer.user.id,
      },
    })
    await prisma.payrollDisbursementItem.create({
      data: {
        payrollItemId: source.items[0]!.id,
        batchId: batch.id,
        amount: "0.10",
        destination: {
          create: {
            kind: "TEST_BANK",
            lastFour: "0000",
            createdBy: preparer.user.id,
          },
        },
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "FAILED",
            createdBy: preparer.user.id,
          },
        },
      },
    })
    const receipts: {
      path: string
      method: string
      status: number
      actor: string | null
      hasBody: boolean
    }[] = []
    const app = express()
    app.use("/__pg038", (req, res, next) => {
      if (req.get("x-pg038-key") !== ownerKey) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg038", async (_req, res) =>
      res.json({
        run: source.run.id,
        revision: source.calculation.id,
        items: source.items.map((item) => item.id),
        writer: admin.user.id,
        reader: reader.user.id,
        receipts,
        state: await domainState(prisma),
      }),
    )
    app.get("/__pg038/session/:role", (req, res) => {
      const actor =
        req.params.role === "writer"
          ? admin
          : req.params.role === "reader"
            ? reader
            : null
      if (!actor) return res.sendStatus(404)
      return res.json({ token: actor.token, refreshToken: actor.refreshToken })
    })
    let shutdown!: () => void
    const cleanup = new Promise<void>((resolve) => {
      shutdown = resolve
    })
    app.post("/__pg038/shutdown", (_req, res) => {
      res.once("finish", shutdown)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      if (/^\/api\/payroll\/reports(\/|$)/.test(req.path)) {
        const path = req.path
        res.once("finish", () =>
          receipts.push({
            path,
            method: req.method,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
            hasBody:
              req.get("content-length") !== undefined &&
              req.get("content-length") !== "0",
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(5386, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    t.diagnostic(
      "PG038 owned Express fixture ready on 127.0.0.1:5386 with embedded PGlite and payment disabled",
    )
    console.log("PG038 owned Express ready")
    try {
      await cleanup
    } finally {
      t.diagnostic("PG038 Express fixture received scoped shutdown")
    }
  },
)
