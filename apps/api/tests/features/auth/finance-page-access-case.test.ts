import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  account,
  json,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"
import { startPgliteApp } from "../../support/pglite-app.js"

const denied = { error: "Insufficient page permissions" }

// Express routes match case-insensitively, so every spelling below reaches the
// same handler. The page guard has to demand the same page for all of them.
const runOperations = [
  {
    method: "GET",
    paths: ["/approval-history", "/APPROVAL-HISTORY", "/Approval-History"],
  },
  {
    method: "POST",
    paths: [
      "/reconciliation/decisions",
      "/RECONCILIATION/decisions",
      "/Reconciliation/DECISIONS",
    ],
  },
  { method: "POST", paths: ["/approve", "/APPROVE", "/Approve"] },
  { method: "POST", paths: ["/reject", "/REJECT", "/Reject"] },
] as const
const reportExports = [
  "/payroll/reports/export",
  "/payroll/reports/EXPORT",
  "/payroll/REPORTS/Export",
]

test(
  "finance page permissions cannot be bypassed by changing the URL letter case",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = async (label: string, adminPageAccess: string[]) => {
      const actor = await account(prisma, label)
      await prisma.user.update({
        where: { id: actor.user.id },
        data: { adminPageAccess },
      })
      return actor
    }
    const runsOnly = await admin("case-runs-only", [
      "payroll-runs:read",
      "payroll-runs:edit",
      "payroll-reports:read",
    ])
    const reviewer = await admin("case-reviewer", [
      "payroll-approvals:read",
      "payroll-approvals:edit",
      "payroll-reconciliation:read",
      "payroll-reconciliation:edit",
      "payroll-reports:create",
    ])
    const operations = await account(prisma, "showcase-operations")
    const operationsUser = await prisma.user.update({
      where: { id: operations.user.id },
      data: {
        email: "operations@showcase.invalid",
        adminPageAccess: ["payroll-approvals:read"],
      },
    })
    const operationsSession = await issueSession(operationsUser)
    const expensesReader = await admin("case-expenses", [
      "billing-expenses:read",
    ])
    const fixture = await seedRun(
      prisma,
      reviewer.user.id,
      reviewer.user.id,
      "letter case",
      undefined,
      "draft",
    )
    const runPath = "/payroll/runs/" + fixture.run.id
    const call = (
      actor: typeof runsOnly,
      path: string,
      method: string = "GET",
    ) => request(base, actor, path, method, method === "GET" ? undefined : {})

    const queue = await json<{ rows: unknown[] }>(
      await request(base, operationsSession, "/payroll/approvals?page=1"),
    )
    assert.ok(Array.isArray(queue.rows))
    const unreadable = await call(runsOnly, "/payroll/approvals?page=1")
    assert.equal(unreadable.status, 403)
    assert.deepEqual(await unreadable.json(), denied)
    for (const path of ["/approve", "/reject"]) {
      const response = await request(
        base,
        operationsSession,
        runPath + path,
        "POST",
        {},
      )
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), denied)
    }

    for (const { method, paths } of runOperations)
      for (const path of paths) {
        const response = await call(runsOnly, runPath + path, method)
        assert.equal(response.status, 403, method + " " + path)
        assert.deepEqual(await response.json(), denied, method + " " + path)
      }
    for (const path of reportExports) {
      const response = await call(runsOnly, path)
      assert.equal(response.status, 403, path)
      assert.deepEqual(await response.json(), denied, path)
    }
    for (const path of [runPath, runPath.replace("/runs/", "/RUNS/")])
      assert.equal((await call(runsOnly, path)).status, 200, path)

    for (const path of ["/payroll/approvals", "/payroll/APPROVALS"]) {
      const response = await call(runsOnly, path)
      assert.equal(response.status, 403, path)
      assert.deepEqual(await response.json(), denied, path)
      assert.equal((await call(reviewer, path)).status, 200, path)
    }

    for (const path of runOperations[0].paths)
      assert.equal((await call(reviewer, runPath + path)).status, 200, path)
    for (const { paths } of runOperations.slice(2))
      for (const path of paths) {
        const response = await call(reviewer, runPath + path, "POST")
        assert.equal(response.status, 400, path)
        assert.deepEqual(await response.json(), {
          error: "A valid calculation revision is required",
        })
      }
    for (const path of runOperations[1].paths) {
      const response = await call(reviewer, runPath + path, "POST")
      assert.equal(response.status, 400, path + " " + (await response.text()))
    }
    for (const path of reportExports)
      assert.equal((await call(reviewer, path)).status, 200, path)
    assert.equal(
      (await call(reviewer, runPath + "/calculate", "POST")).status,
      403,
    )

    for (const path of ["/billing/expenses", "/billing/EXPENSES"])
      assert.equal((await call(expensesReader, path)).status, 200, path)
    for (const path of ["/billing/invoices", "/billing/INVOICES"]) {
      const response = await call(expensesReader, path)
      assert.equal(response.status, 403, path)
      assert.deepEqual(await response.json(), denied, path)
    }
    for (const path of ["/billing/expenses", "/billing/Expenses"])
      assert.equal((await call(expensesReader, path, "POST")).status, 403, path)

    // The invoice and schedule forms share the request list and the defaults.
    for (const page of ["invoices", "recurring"]) {
      const actor = await admin("lookup-" + page, [
        `billing-${page}:read`,
        `billing-${page}:create`,
        `billing-${page}:edit`,
      ])
      for (const path of ["/billing/requests", "/billing/settings"])
        assert.equal((await call(actor, path)).status, 200, page + " " + path)
      assert.equal(
        (await call(actor, "/billing/settings", "PATCH")).status,
        403,
      )
      assert.equal(
        (await call(actor, "/billing/payment-methods", "POST")).status,
        403,
      )
    }
    for (const path of ["/billing/requests", "/billing/settings"])
      assert.equal((await call(expensesReader, path)).status, 403, path)
  },
)
