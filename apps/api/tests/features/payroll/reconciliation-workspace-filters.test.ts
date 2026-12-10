import assert from "node:assert/strict"
import { test } from "node:test"
import {
  actor,
  seedBatch,
  sourceRun,
  startDisbursements,
} from "../../support/pg035-disbursements.js"

test(
  "reconciliation workspace filters preserve access and return filtered pages",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "workspace-admin")
    const reader = await actor(prisma, "workspace-reader", "SUPERADMIN")
    const staff = await actor(prisma, "workspace-staff", "STAFF")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "workspace",
      [{ amount: "100.00" }],
    )
    const endpoint = `${base}/payroll/runs/${source.run.id}/reconciliation`
    const request = (query: string, headers = admin.headers) =>
      fetch(`${endpoint}?${query}`, { headers })
    assert.equal(
      (await request("source=XENDIT_TEST", staff.headers)).status,
      403,
    )
    const filtered = await request("source=XENDIT_TEST")
    assert.equal(filtered.status, 200)
    const body = (await filtered.json()) as { employees: { total: number } }
    assert.equal(body.employees.total, 0)
    assert.equal((await request("source=INVALID")).status, 400)
    assert.equal((await request("lifecycle=UNDER_REVIEW")).status, 200)
    assert.equal((await request("lifecycle=INVALID")).status, 400)
    assert.equal((await request("payoutStatus=REVERSED")).status, 200)

    const unfiltered = (await (await request("")).json()) as {
      preview: { totalEmployees: number; currentExceptions: number }
    }
    assert.equal(unfiltered.preview.totalEmployees, 1)
    assert.equal(unfiltered.preview.currentExceptions, 0)
    const batch = await seedBatch(
      prisma,
      source,
      admin.user.id,
      "workspace-batch",
      "BLOCKED",
    )
    const destination = await prisma.payrollEmployeeDestination.create({
      data: {
        id: "workspace-destination",
        employeeId: source.items[0]!.employeeId,
        channel: "PH_GCASH",
        holderName: "Synthetic",
        masked: "•••• 0001",
        ciphertext: "private-do-not-return",
        nonce: "synthetic",
        tag: "synthetic",
        status: "APPROVED",
        submittedBy: admin.user.id,
      },
    })
    const payout = await prisma.payrollXenditPayout.create({
      data: {
        itemId: batch.items[0]!.id,
        status: "FAILED",
        requestHash: "private-hash",
      },
    })
    const attempt = await prisma.payrollXenditAttempt.create({
      data: {
        payoutId: payout.id,
        destinationId: destination.id,
        amount: "100.00",
        status: "FAILED",
        providerId: "synthetic-provider",
        failureCode: "FAILED",
        requestedBy: admin.user.id,
        requestHash: "private-hash",
      },
    })
    await prisma.payrollXenditWebhookEvent.create({
      data: {
        id: "workspace-event",
        attemptId: attempt.id,
        event: "payout.failed",
        providerUpdatedAt: new Date("2026-12-01T00:00:00Z"),
      },
    })
    const historyUrl = `${endpoint}/employees/${source.items[0]!.id}/history`
    assert.equal(
      (await fetch(historyUrl, { headers: staff.headers })).status,
      403,
    )
    const history = await fetch(historyUrl, { headers: admin.headers })
    assert.equal(history.status, 200)
    const historyText = await history.text()
    assert.match(historyText, /workspace-event/)
    assert.match(historyText, /synthetic-provider/)
    assert.doesNotMatch(
      historyText,
      /private-do-not-return|private-hash|destinationId/,
    )
    assert.equal(
      (
        await fetch(`${endpoint}/employees/nonexistent/history`, {
          headers: admin.headers,
        })
      ).status,
      404,
    )
  },
)
