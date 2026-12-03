import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  actor,
  bindEmbedded,
  enableSimulator,
  requireEmbedded,
  snapshot,
  sourceRun,
} from "./pg035-disbursements.js"

requireEmbedded()
assert.match(process.env.PG035_BROWSER_KEY ?? "", /^[a-f0-9]{32}$/)
test(
  "PG-035 owned Disbursements Express fixture",
  { timeout: 900000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    await bindEmbedded(prisma)
    if (process.env.PG035_BROWSER_MODE === "integration") {
      enableSimulator(t)
      await prisma.payrollPreferences.create({
        data: {
          id: "payroll-preferences",
          revision: 1,
          showCompanyLogo: true,
          showEmployeeId: true,
          requirePublicationConfirmation: true,
          requireSimulationConfirmation: true,
        },
      })
    }
    const admin = await actor(prisma, "rewrite-writer")
    const approver = await actor(prisma, "rewrite-approver")
    const reader = await actor(prisma, "rewrite-reader", "SUPERADMIN")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      approver.user.id,
      "PG035-Synthetic-Period",
      [
        { name: "Synthetic First Payee", amount: "18.05" },
        { name: "Synthetic Zero Payee", amount: "0.00" },
      ],
    )
    await sourceRun(
      prisma,
      admin.user.id,
      approver.user.id,
      "PG035-Synthetic-Sibling",
      [{ amount: "80.00" }],
    )
    const receipts: {
      path: string
      method: string
      actor: string | null
      status: number
      body: unknown
    }[] = []
    const app = express()
    app.use("/__pg035", (req, res, next) => {
      if (req.get("x-pg035-key") !== process.env.PG035_BROWSER_KEY) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg035", async (_req, res) =>
      res.json({
        admin: admin.user.id,
        reader: reader.user.id,
        runId: source.run.id,
        calculationId: source.revision.id,
        obligations: source.items.map(
          ({ id, employeeNameSnapshot, netAmount }) => ({
            id,
            employeeNameSnapshot,
            netAmount: netAmount?.toFixed(2),
          }),
        ),
        receipts,
        state: await snapshot(prisma),
      }),
    )
    app.get("/__pg035/session/:role", (req, res) => {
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
        path.startsWith("/api/payroll/disbursements") ||
        path.endsWith("/reconciliation")
      ) {
        res.once("finish", () => {
          const body =
            typeof req.body === "object" && req.body !== null
              ? Object.fromEntries(
                  ["runId", "kind", "outcome", "idempotencyKey"]
                    .filter((key) => typeof req.body[key] === "string")
                    .map((key) => [key, req.body[key]]),
                )
              : null
          receipts.push({
            path,
            method: req.method,
            actor: req.auth?.user.id ?? null,
            status: res.statusCode,
            body,
          })
        })
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(5346, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log(
      "PG-035 owned Express ready on 127.0.0.1:5346 (real provider disabled)",
    )
    await new Promise<void>((resolve) => {
      process.stdin.once("end", resolve)
      process.once("SIGTERM", resolve)
      process.stdin.resume()
    })
  },
)
