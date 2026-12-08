import assert from "node:assert/strict"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test("Phase 5.7 Revenue by Client retains separate same-name clients", async (t) => {
  const { prisma, base } = await startPgliteApp(t)
  const admin = await prisma.user.create({
    data: {
      email: "phase57-admin@example.test",
      passwordHash: "fixture",
      role: Role.ADMIN,
    },
  })
  const service = await prisma.service.create({
    data: { name: "Phase 5.7 fixture", description: "Reporting test" },
  })
  const displayName = "Same Name Studio"
  const clients = await Promise.all(
    ["A", "B"].map((suffix) =>
      prisma.user.create({
        data: {
          email: `phase57-${suffix}@example.test`,
          fullName: displayName,
          passwordHash: "fixture",
          role: Role.USER,
        },
      }),
    ),
  )
  const amounts = ["100.10", "200.20"]
  for (const [index, client] of clients.entries()) {
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: `QA ${index}`,
      },
    })
    const project = await prisma.project.create({
      data: {
        clientId: client.id,
        requestId: request.id,
        name: `Phase 5.7 Project ${index}`,
      },
    })
    await prisma.invoice.create({
      data: {
        invoiceNumber: `PHASE57-${index}`,
        requestId: request.id,
        projectId: project.id,
        clientId: client.id,
        createdById: admin.id,
        status: "ISSUED",
        description: "Reporting fixture",
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-31"),
        total: amounts[index]!,
      },
    })
  }
  const { token } = await issueSession(admin)
  const headers = { Authorization: `Bearer ${token}` }
  const report = `${base}/billing/reports/revenue`
  const range = "from=2026-12-01&to=2026-12-31"
  const overview = await fetch(`${base}/billing/overview`, { headers })
  assert.equal(overview.status, 200)
  const { topClients, totals } = (await overview.json()) as {
    topClients: { id: string; balance: string }[]
    totals: { invoiced: string }
  }
  assert.deepEqual(
    topClients.map(({ id, balance }) => [id, balance]),
    [
      [clients[1]!.id, "200.20"],
      [clients[0]!.id, "100.10"],
    ],
  )
  assert.equal(totals.invoiced, "300.30")

  const filtered = await fetch(
    `${report}/dashboard?${range}&clientId=${clients[0]!.id}`,
    { headers },
  )
  assert.equal(filtered.status, 200)
  const { rows } = (await filtered.json()) as { rows: { cells: string[] }[] }
  assert.deepEqual(
    rows.map((row) => row.cells[0]),
    ["PHASE57-0"],
  )
  const exported = await fetch(
    `${report}/export?${range}&clientId=${clients[0]!.id}`,
    { headers },
  )
  assert.equal(exported.status, 200)
  const csv = await exported.text()
  assert.match(csv, /PHASE57-0/)
  assert.doesNotMatch(csv, /PHASE57-1/)

  const projectReport = `${base}/billing/reports/project-financial-performance`
  const projects = await fetch(`${projectReport}/dashboard?${range}`, {
    headers,
  })
  assert.equal(projects.status, 200)
  const performance = (await projects.json()) as {
    rows: { cells: string[] }[]
    coverage: { attributedRevenue: string; totalRevenue: string }
  }
  assert.equal(performance.coverage.attributedRevenue, "300.30")
  assert.equal(performance.coverage.totalRevenue, "300.30")
  assert.deepEqual(performance.rows.map((row) => row.cells[3]).sort(), amounts)
  const projectsExport = await fetch(`${projectReport}/export?${range}`, {
    headers,
  })
  assert.equal(projectsExport.status, 200)
  const projectsCsv = await projectsExport.text()
  assert.match(projectsCsv, /Phase 5.7 Project 0/)
  assert.match(projectsCsv, /Phase 5.7 Project 1/)

  const dashboard = await fetch(`${report}/dashboard?${range}`, { headers })
  assert.equal(dashboard.status, 200)
  const { breakdown } = (await dashboard.json()) as {
    breakdown: { label: string; value: string }[]
  }
  t.diagnostic(JSON.stringify({ topClients, totals, breakdown }))
  assert.deepEqual(
    breakdown.map(({ label, value }) => [label, value]),
    [
      [`${displayName} · ${clients[1]!.email}`, "200.20"],
      [`${displayName} · ${clients[0]!.email}`, "100.10"],
    ],
  )
})
