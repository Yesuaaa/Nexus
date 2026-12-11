import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import {
  bindEmbedded,
  payrollActor,
  payrollRows,
  payrollSnapshot,
  requireEmbeddedGuard,
} from "./pg033-payroll.js"

requireEmbeddedGuard()
assert.match(process.env.PG033_BROWSER_KEY ?? "", /^[a-f0-9]{32}$/)

test(
  "PG-033 owned Payroll Approvals upstream",
  { timeout: 900_000 },
  async (t) => {
    const finalGate = process.env.PG033_FINAL_GATE === "1"
    if (finalGate)
      t.mock.timers.enable({
        apis: ["Date"],
        now: new Date("2026-12-24T12:00:00Z"),
      })
    const { prisma, beforeShutdown } = await startPgliteDatabase(t)
    await bindEmbedded(prisma)
    const preparer = await payrollActor(prisma, "preparer", "ADMIN")
    const reviewer = await payrollActor(prisma, "reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "reader", "SUPERADMIN")
    const seed = await payrollRows(prisma, preparer.user.id)
    const run = finalGate
      ? null
      : await seed(1, { cutoff: "Synthetic Integrated January" })
    if (!finalGate) await seed(2, { status: "DRAFT" })
    if (finalGate)
      await prisma.employee.update({
        where: { employeeId: "PG033-EMP-001" },
        data: { startDate: new Date("2027-01-01") },
      })
    const receipts: {
      path: string
      actor: string | null
      query: string
      revision: string | null
      status: number
    }[] = []
    const app = express()
    app.use("/__pg033", (req, res, next) => {
      if (req.get("x-pg033-key") !== process.env.PG033_BROWSER_KEY) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg033", async (_req, res) =>
      res.json({
        plan: run,
        reviewer: reviewer.user.id,
        reader: reader.user.id,
        receipts,
        state: await payrollSnapshot(prisma),
      }),
    )
    if (finalGate) {
      const followups = express.Router()
      app.use("/__pg033", followups)
      app.post("/__pg033/final-gate-fixture", async (_req, res) => {
        const author = await payrollActor(prisma, "gate3-author", "ADMIN")
        const approver = await payrollActor(prisma, "gate3-approver", "ADMIN")
        const delivery = await payrollActor(prisma, "gate3-delivery", "ADMIN")
        const employee = await prisma.employee.create({
          data: {
            employeeId: "GATE3-001",
            fullName: "Synthetic Gate 3 Employee",
            employmentType: "FULL_TIME",
            startDate: new Date("2026-11-01"),
          },
        })
        const config = await prisma.payrollConfiguration.findFirstOrThrow({
          where: { frequency: "MONTHLY" },
        })
        const period = await prisma.payrollPeriod.create({
          data: {
            configurationId: config.id,
            startDate: new Date("2026-11-01"),
            endDate: new Date("2026-11-30"),
            cutoffLabel: "Gate 3 November",
            createdById: author.user.id,
          },
        })
        const november = await prisma.payrollRun.create({
          data: { periodId: period.id, createdById: author.user.id },
        })
        followups.post(
          "/final-gate-december-close",
          async (_request, response) => {
            t.mock.timers.setTime(Date.parse("2026-12-31T12:00:00Z"))
            const { issueSession } =
              await import("../../src/features/auth/auth.service.js")
            const regularPeriod = await prisma.payrollPeriod.create({
              data: {
                configurationId: config.id,
                startDate: new Date("2026-12-01"),
                endDate: new Date("2026-12-31"),
                cutoffLabel: "Gate 3 December",
                createdById: author.user.id,
              },
            })
            const regular = await prisma.payrollRun.create({
              data: { periodId: regularPeriod.id, createdById: author.user.id },
            })
            response.json({
              runId: regular.id,
              author: (await issueSession(author.user)).token,
              reviewer: (await issueSession(approver.user)).token,
              delivery: (await issueSession(delivery.user)).token,
            })
          },
        )
        followups.post("/final-gate-separation", async (_request, response) => {
          const person = await prisma.employee.create({
            data: {
              employeeId: "GATE3-002",
              fullName: "Synthetic Gate 3 Separation",
              employmentType: "FULL_TIME",
              startDate: new Date("2024-01-01"),
            },
          })
          const create = async (start: string, end: string) => {
            const p = await prisma.payrollPeriod.create({
              data: {
                configurationId: config.id,
                startDate: new Date(start),
                endDate: new Date(end),
                cutoffLabel: start,
                createdById: author.user.id,
              },
            })
            return prisma.payrollRun.create({
              data: { periodId: p.id, createdById: author.user.id },
            })
          }
          response.json({
            employeeId: person.id,
            prior: (await create("2026-09-01", "2026-09-30")).id,
            final: (await create("2026-10-01", "2026-10-31")).id,
          })
        })
        res.json({
          employeeId: employee.id,
          novemberId: november.id,
          author: author.token,
          reviewer: approver.token,
          delivery: delivery.token,
        })
      })
      app.get("/__pg033/final-gate-receipts", (_req, res) => res.json(receipts))
    }
    app.get("/__pg033/session/:role", (req, res) => {
      const session =
        req.params.role === "reviewer"
          ? reviewer
          : req.params.role === "reader"
            ? reader
            : null
      if (!session) return res.sendStatus(404)
      return res.json({
        token: session.token,
        refreshToken: session.refreshToken,
      })
    })
    app.post("/__pg033/remittance-fixture", async (_req, res) => {
      const source = await seed(3, { status: "APPROVED" })
      const obligation = await prisma.payrollAgencyObligation.create({
        data: {
          calculationId: source.revision.id,
          agency: "SSS",
          employeeAmount: "1375.00",
          employerExpense: "2780.00",
        },
      })
      res.json({ runId: source.id, obligationId: obligation.id })
    })
    app.post("/__pg033/final-pay-fixture", async (_req, res) => {
      const source = await seed(5, {
        status: "CALCULATED",
        cutoff: "Synthetic Final Pay Run",
      })
      const item = await prisma.payrollRunItem.findUniqueOrThrow({
        where: { id: source.revision.item },
      })
      const period = await prisma.payrollEmploymentPeriod.create({
        data: {
          employeeId: item.employeeId,
          startDate: new Date("2025-01-01"),
          lastEmployedDate: new Date("2026-01-05"),
          separationReason: "Synthetic voluntary resignation",
          verifiedAt: new Date(),
          verifiedById: preparer.user.id,
        },
      })
      res.json({ runId: source.id, cutoff: source.cutoff, periodId: period.id })
    })
    app.post("/__pg033/saved-earning-fixture", async (_req, res) => {
      const cutoff = "Synthetic Saved Earning November"
      const source = await seed(4, { status: "CALCULATED", cutoff })
      const run = await prisma.payrollRun.findUniqueOrThrow({
        where: { id: source.id },
      })
      await prisma.payrollPeriod.update({
        where: { id: run.periodId },
        data: {
          startDate: new Date("2026-11-01"),
          endDate: new Date("2026-11-30"),
        },
      })
      const employee = await prisma.employee.findUniqueOrThrow({
        where: { employeeId: "PG033-EMP-001" },
      })
      res.json({ runId: source.id, cutoff, employeeId: employee.id })
    })
    app.post("/__pg033/benefit-fixture", async (_req, res) => {
      const source = await seed(4, {
        status: "CALCULATED",
        cutoff: "Synthetic Benefit Run",
      })
      res.json({ runId: source.id, cutoff: source.cutoff })
    })
    app.use((req, res, next) => {
      const path = req.path
      if (path.startsWith("/api/payroll/"))
        res.once("finish", () =>
          receipts.push({
            path: req.method + " " + path,
            actor: req.auth?.user.id ?? null,
            query: new URL(req.originalUrl, "http://127.0.0.1").search,
            revision:
              typeof req.body?.calculationId === "string"
                ? req.body.calculationId
                : null,
            status: res.statusCode,
          }),
        )
      next()
    })
    app.use(createApp())
    const server = app.listen(5334, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-033 owned Express ready on 127.0.0.1:5334")
    await new Promise<void>((resolve) => {
      process.stdin.once("end", resolve)
      process.once("SIGTERM", resolve)
      process.stdin.resume()
    })
  },
)
