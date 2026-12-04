import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  account,
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"

requirePg036Embedded()
const ownerKey = process.env.PG040_BROWSER_KEY ?? ""
assert.match(ownerKey, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG040_EXPRESS_PORT, "5406")

test(
  "PG-040 owned Settings browser fixture",
  { timeout: 1800000 },
  async (t) => {
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    await verifyPg036Embedded(prisma)
    const writer = await account(prisma, "pg040-browser-writer")
    const reader = await account(prisma, "pg040-browser-reader", "SUPERADMIN")
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01T00:00:00Z"),
        createdById: writer.user.id,
        changeReason: "Synthetic PG-040 monthly payroll",
      },
    })
    const receipts: {
      path: string
      method: string
      status: number
      actor: string | null
    }[] = []
    const app = express()
    app.use("/__pg040", (req, res, next) => {
      if (req.get("x-pg040-key") !== ownerKey) return res.sendStatus(404)
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg040", async (_req, res) =>
      res.json({
        writer: writer.user.id,
        reader: reader.user.id,
        receipts,
        state: {
          schedules: await prisma.payrollConfiguration.findMany({
            orderBy: { effectiveFrom: "asc" },
          }),
          preferences: await prisma.payrollPreferences.findMany(),
          audit: await prisma.workforceManagementChange.findMany({
            orderBy: { id: "asc" },
          }),
        },
      }),
    )
    app.get("/__pg040/session/:role", (req, res) => {
      const actor =
        req.params.role === "writer"
          ? writer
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
    app.post("/__pg040/shutdown", (_req, res) => {
      res.once("finish", shutdown)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      if (/^\/api\/payroll\/settings(?:\/|$)/.test(req.path)) {
        const path = req.path
        res.once("finish", () =>
          receipts.push({
            path,
            method: req.method,
            status: res.statusCode,
            actor: req.auth?.user.id ?? null,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(5406, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG040 owned Express ready")
    await cleanup
  },
)
