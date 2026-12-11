import assert from "node:assert/strict"
import { test } from "node:test"
import {
  account,
  json,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "Payroll Overview counts pending approvals older than the selected periods",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await account(prisma, "pending-admin")
    const oldest = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "pending oldest",
      undefined,
      "draft",
    )
    await prisma.payrollRun.update({
      where: { id: oldest.run.id },
      data: { status: "PENDING_APPROVAL" },
    })
    for (const label of ["newer one", "newer two", "newer three"])
      await seedRun(
        prisma,
        admin.user.id,
        admin.user.id,
        label,
        undefined,
        "draft",
      )
    const overview = await json<{
      pendingApprovals: number
      scope: { periods: number }
      attention: object[]
    }>(await request(base, admin, "/payroll/overview?periods=3"))
    assert.equal(overview.scope.periods, 3)
    assert.equal(overview.pendingApprovals, 1)
    // The list below the cards still follows the selected range.
    assert.deepEqual(overview.attention, [])
  },
)
