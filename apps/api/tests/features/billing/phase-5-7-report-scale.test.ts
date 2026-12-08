import assert from "node:assert/strict"
import { test } from "node:test"
import { performance } from "node:perf_hooks"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "Phase 5.7 Revenue pagination and CSV reconcile as the invoice dataset grows",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "phase57-scale-admin@example.test",
        passwordHash: "fixture",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "phase57-scale-client@example.test",
        passwordHash: "fixture",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Phase 5.7 scale fixture", description: "Reporting test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Scale fixture",
      },
    })
    const { token } = await issueSession(admin)
    const headers = { Authorization: `Bearer ${token}` }
    const report = `${base}/billing/reports/revenue`
    const query = "from=2026-12-01&to=2026-12-31"
    let previous = 0
    for (const count of [100, 1000]) {
      await prisma.invoice.createMany({
        data: Array.from({ length: count - previous }, (_, offset) => ({
          invoiceNumber: `SCALE-${previous + offset}`,
          clientId: client.id,
          requestId: request.id,
          description: "Scale fixture",
          total: "12.34",
          createdById: admin.id,
          status: "ISSUED",
          issueDate: new Date("2026-12-01"),
          dueDate: new Date("2026-12-31"),
        })),
      })
      previous = count
      const dashboardUrl = `${report}/dashboard?${query}&page=2`
      const warmup = await fetch(dashboardUrl, { headers })
      assert.equal(warmup.status, 200)
      await warmup.text()
      const dashboardStarted = performance.now()
      const dashboard = await fetch(dashboardUrl, { headers })
      assert.equal(dashboard.status, 200)
      const data = (await dashboard.json()) as {
        rows: unknown[]
        total: number
        metrics: { label: string; value: string }[]
      }
      const dashboardMs = Math.round(performance.now() - dashboardStarted)
      assert.equal(data.total, count)
      assert.equal(data.rows.length, 10)
      assert.equal(
        data.metrics.find(({ label }) => label === "Total Billed")?.value,
        ((count * 1234) / 100).toFixed(2),
      )
      const csvStarted = performance.now()
      const response = await fetch(`${report}/export?${query}`, { headers })
      assert.equal(response.status, 200)
      const csv = await response.text()
      const csvMs = Math.round(performance.now() - csvStarted)
      assert.equal(csv.match(/SCALE-\d+/g)?.length, count)
      t.diagnostic(
        JSON.stringify({
          count,
          dashboardMs,
          csvMs,
          csvBytes: Buffer.byteLength(csv),
        }),
      )
    }
  },
)
