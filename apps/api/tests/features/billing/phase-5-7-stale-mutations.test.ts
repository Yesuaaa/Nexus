import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
  startPgliteApp,
} from "../../support/pglite-app.js"

const target = process.env.BILLING_STALE_TEST_URL

test(
  "Phase 5.7 stale invoice cancellation and expense deletion preserve newer financial state",
  { timeout: 120_000 },
  async (t) => {
    const native = target ? new pg.Client({ connectionString: target }) : null
    let fixture
    if (native && target) {
      const url = new URL(target)
      assert.equal(url.hostname, "127.0.0.1")
      assert.equal(url.username, "postgres")
      assert.match(url.pathname, /^\/billing_stale_qa_[a-f0-9]+$/)
      await native.connect()
      t.after(() => native.end())
      const {
        rows: [identity],
      } = await native.query(
        "SELECT current_database() AS name, current_setting('server_version') AS version, to_regclass('\"Invoice\"') AS existing",
      )
      assert.equal(identity.name, url.pathname.slice(1))
      assert.match(identity.version, /^16\./)
      assert.equal(identity.existing, null)
      for (const migration of await migrationNames())
        await native.query(await readMigration(migration))
      process.env.DATABASE_URL = target
      process.env.JWT_SECRET = randomBytes(32).toString("base64url")
      const { origin, server } = await listen(createApp())
      t.after(async () => {
        await closeServer(server)
        await disconnectPrisma()
      })
      fixture = { prisma: getPrisma()!, base: origin + "/api" }
    } else fixture = await startPgliteApp(t)
    const { prisma, base } = fixture
    const [first, second, client] = await Promise.all(
      [Role.ADMIN, Role.ADMIN, Role.USER].map((role, index) =>
        prisma.user.create({
          data: {
            role,
            email: `phase57-stale-${index}@example.test`,
            passwordHash: "fixture",
            fullName: `Test user ${index}`,
          },
        }),
      ),
    )
    const [a, b] = await Promise.all([
      issueSession(first!),
      issueSession(second!),
    ])
    const service = await prisma.service.create({
      data: { name: "Stale operations", description: "QA fixture" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client!.id,
        serviceId: service.id,
        title: "QA fixture",
      },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "PHASE57-STALE",
        clientId: client!.id,
        requestId: request.id,
        description: "Invoice stale-state fixture",
        total: "100.00",
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2026-12-31"),
        createdById: first!.id,
      },
    })
    const expenseData = {
      amount: "30.00",
      category: "Supplies",
      description: "Expense stale-state fixture",
      expenseDate: "2026-12-01",
    }
    const receipt = Buffer.from("%PDF-1.4\n%%EOF\n")
    const expense = await prisma.expense.create({
      data: {
        ...expenseData,
        expenseDate: new Date(expenseData.expenseDate),
        createdById: first!.id,
        receipt: {
          create: {
            name: "stale-fixture.pdf",
            mimeType: "application/pdf",
            data: receipt,
          },
        },
      },
    })
    const send = (path: string, method: string, token: string, body?: object) =>
      fetch(base + "/billing" + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    assert.equal(
      (
        await send(`/invoices/${invoice.id}/issue`, "POST", b.token, {
          version: invoice.version,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await send(`/expenses/${expense.id}`, "PATCH", b.token, {
          ...expenseData,
          amount: "30.01",
          version: expense.version,
        })
      ).status,
      200,
    )
    const cancelPath = `/invoices/${invoice.id}/cancel`
    const expensePath = `/expenses/${expense.id}`
    const currentInvoiceVersion = invoice.version + 1
    const currentExpenseVersion = expense.version + 1
    const period = "?from=2026-12-01&to=2026-12-31"
    const financialSnapshot = async () => {
      const result = []
      for (const path of [
        "/overview",
        "/reports/receivables/dashboard",
        "/reports/project-financial-performance/dashboard" + period,
        "/reports/cash-planning/dashboard" + period,
      ]) {
        const response = await send(path, "GET", b.token)
        assert.equal(response.status, 200, path)
        const body = (await response.json()) as {
          totals?: unknown
          metrics?: unknown
          coverage?: unknown
          rows?: unknown
        }
        result.push(
          body.totals ?? {
            metrics: body.metrics,
            coverage: body.coverage,
            rows: body.rows,
          },
        )
      }
      return result
    }
    const before = await financialSnapshot()
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(before[0] as Record<string, string>).filter(([key]) =>
          [
            "invoiced",
            "collected",
            "outstanding",
            "expenses",
            "netCollections",
          ].includes(key),
        ),
      ),
      {
        invoiced: "100.00",
        collected: "0.00",
        outstanding: "100.00",
        expenses: "30.01",
        netCollections: "-30.01",
      },
    )
    for (const version of [undefined, -1, 1.5, "1", null]) {
      const payload = version === undefined ? undefined : { version }
      assert.equal(
        (await send(cancelPath, "POST", a.token, payload)).status,
        400,
      )
      assert.equal(
        (await send(expensePath, "DELETE", a.token, payload)).status,
        400,
      )
    }
    for (const role of [Role.SUPERADMIN, Role.STAFF, Role.USER]) {
      const actor = await prisma.user.create({
        data: {
          role,
          email: `phase57-stale-${role}@example.test`,
          passwordHash: "fixture",
        },
      })
      const { token } = await issueSession(actor)
      assert.equal(
        (
          await send(cancelPath, "POST", token, {
            version: currentInvoiceVersion,
          })
        ).status,
        403,
      )
      assert.equal(
        (
          await send(expensePath, "DELETE", token, {
            version: currentExpenseVersion,
          })
        ).status,
        403,
      )
    }
    const stale = await Promise.all([
      send(cancelPath, "POST", a.token, { version: invoice.version }),
      send(cancelPath, "POST", a.token, { version: invoice.version }),
      send(expensePath, "DELETE", a.token, { version: expense.version }),
      send(expensePath, "DELETE", a.token, { version: expense.version }),
    ])
    assert.deepEqual(
      stale.map((response) => response.status),
      [409, 409, 409, 409],
    )
    const cancel = await send(
      `/invoices/${invoice.id}/cancel`,
      "POST",
      a.token,
      { version: invoice.version },
    )
    const deletion = await send(`/expenses/${expense.id}`, "DELETE", a.token, {
      version: expense.version,
    })
    const finalInvoice = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    const finalExpense = await prisma.expense.findUnique({
      where: { id: expense.id },
      include: { receipt: true },
    })
    const auditEvents = await prisma.serviceOperationLog.count({
      where: {
        subjectId: { in: [invoice.id, expense.id] },
        event: { in: ["INVOICE_CANCELLED", "EXPENSE_DELETED"] },
      },
    })
    const result = {
      cancel: cancel.status,
      deletion: deletion.status,
      invoice: finalInvoice.status,
      expense: finalExpense?.amount.toFixed(2) ?? null,
      receipt: finalExpense?.receipt
        ? Buffer.from(finalExpense.receipt.data).equals(receipt)
        : false,
      auditEvents,
    }
    t.diagnostic(JSON.stringify(result))
    assert.deepEqual(result, {
      cancel: 409,
      deletion: 409,
      invoice: "ISSUED",
      expense: "30.01",
      receipt: true,
      auditEvents: 0,
    })
    assert.deepEqual(await financialSnapshot(), before)

    if (native) {
      // Force audit persistence to fail after the financial write in the same transaction.
      await native.query(`
        CREATE FUNCTION reject_stale_qa_audit() RETURNS trigger LANGUAGE plpgsql AS
        $$ BEGIN RAISE EXCEPTION 'synthetic QA audit failure'; END; $$;
        CREATE TRIGGER reject_stale_qa_audit BEFORE INSERT ON "ServiceOperationLog"
        FOR EACH ROW WHEN (NEW.event IN ('INVOICE_CANCELLED', 'EXPENSE_DELETED'))
        EXECUTE FUNCTION reject_stale_qa_audit();
      `)
      try {
        assert.equal(
          (
            await send(cancelPath, "POST", a.token, {
              version: currentInvoiceVersion,
            })
          ).status,
          500,
        )
        assert.equal(
          (
            await send(expensePath, "DELETE", a.token, {
              version: currentExpenseVersion,
            })
          ).status,
          500,
        )
        assert.deepEqual(await financialSnapshot(), before)
        const preserved = await prisma.expenseReceipt.findUniqueOrThrow({
          where: { expenseId: expense.id },
        })
        assert.deepEqual(Buffer.from(preserved.data), receipt)
      } finally {
        await native.query(
          'DROP TRIGGER reject_stale_qa_audit ON "ServiceOperationLog"; DROP FUNCTION reject_stale_qa_audit()',
        )
      }
    }
    const attempts = await Promise.all([
      send(cancelPath, "POST", a.token, { version: currentInvoiceVersion }),
      send(cancelPath, "POST", b.token, { version: currentInvoiceVersion }),
      send(expensePath, "DELETE", a.token, { version: currentExpenseVersion }),
      send(expensePath, "DELETE", b.token, { version: currentExpenseVersion }),
    ])
    assert.deepEqual(
      attempts
        .slice(0, 2)
        .map((response) => response.status)
        .sort(),
      [200, 409],
    )
    assert.deepEqual(
      attempts
        .slice(2)
        .map((response) => response.status)
        .sort(),
      [200, 404],
    )
    assert.equal(
      (await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } }))
        .status,
      "CANCELLED",
    )
    assert.equal(await prisma.expense.count({ where: { id: expense.id } }), 0)
    assert.equal(
      await prisma.expenseReceipt.count({ where: { expenseId: expense.id } }),
      0,
    )
    for (const [subjectId, event] of [
      [invoice.id, "INVOICE_CANCELLED"],
      [expense.id, "EXPENSE_DELETED"],
    ]) {
      assert.equal(
        await prisma.serviceOperationLog.count({ where: { subjectId, event } }),
        1,
      )
    }
    t.diagnostic(
      "Stale and invalid requests preserved all report totals, receipt bytes and audit history. Concurrent current writes each had one winner.",
    )
  },
)
