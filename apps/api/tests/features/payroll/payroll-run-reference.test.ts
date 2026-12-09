import assert from "node:assert/strict"
import { test } from "node:test"
import {
  applyMigrations,
  readMigration,
  startPgliteApp,
} from "../../support/pglite-app.js"
import {
  account,
  json,
  request,
} from "../../support/pg036-payroll-documents.js"

const migration = "20261207000000_payroll_run_reference"

test(
  "Payroll references backfill deterministically, survive updates and advance per cutoff year",
  { timeout: 90_000 },
  async (t) => {
    const { db, prisma, base } = await startPgliteApp(t, {
      async migrate(db) {
        await applyMigrations(db, (name) => name < migration)
        await db.exec(`
        INSERT INTO "User" (id, email, "passwordHash", "updatedAt")
          VALUES ('historical-user', 'historical@example.test', 'fixture', now());
        INSERT INTO "PayrollConfiguration" (id, frequency, "effectiveFrom", "createdById", "changeReason", "updatedAt")
          VALUES ('legacy-config', 'MONTHLY', '2026-01-01', 'historical-user', 'fixture', now());
        INSERT INTO "PayrollPeriod" (id, "configurationId", "startDate", "endDate", "cutoffLabel", "createdById") VALUES
          ('oct-old', 'legacy-config', '2026-10-01', '2026-10-31', 'October', 'historical-user'),
          ('nov-old', 'legacy-config', '2026-11-01', '2026-11-30', 'November', 'historical-user'),
          ('sep-new', 'legacy-config', '2026-09-01', '2026-09-30', 'September', 'historical-user'),
          ('dec-new', 'legacy-config', '2026-12-01', '2026-12-31', 'December', 'historical-user'),
          ('jan-new', 'legacy-config', '2027-01-01', '2027-01-31', 'January', 'historical-user');
        INSERT INTO "PayrollRun" (id, "periodId", "createdById", "createdAt", "updatedAt", status) VALUES
          ('historical-second', 'nov-old', 'historical-user', '2026-12-02', '2026-12-02', 'DRAFT'),
          ('historical-first', 'oct-old', 'historical-user', '2026-12-01', '2026-12-01', 'APPROVED');
      `)
        await db.exec(await readMigration(migration))
        await applyMigrations(db, (name) => name > migration)
      },
    })
    const admin = await account(prisma, "reference-manager")
    const historical = await prisma.payrollRun.findMany({
      orderBy: { id: "asc" },
      select: { id: true, periodId: true, reference: true },
    })
    assert.deepEqual(historical, [
      {
        id: "historical-first",
        periodId: "oct-old",
        reference: "PR-2026-00001",
      },
      {
        id: "historical-second",
        periodId: "nov-old",
        reference: "PR-2026-00002",
      },
    ])
    await assert.rejects(
      db.query('UPDATE "PayrollRun" SET status = $1 WHERE id = $2', [
        "DRAFT",
        "historical-first",
      ]),
      /Approved payroll runs are immutable/,
    )
    await assert.rejects(
      db.query('DELETE FROM "PayrollRun" WHERE id = $1', ["historical-first"]),
      /Approved payroll runs are immutable/,
    )
    const results = await Promise.all(
      ["sep-new", "dec-new", "jan-new"].map(async (periodId) =>
        json<{ id: string; reference: string }>(
          await request(base, admin, "/payroll/runs", "POST", { periodId }),
          201,
        ),
      ),
    )
    assert.deepEqual(results.map(({ reference }) => reference).sort(), [
      "PR-2026-00003",
      "PR-2026-00004",
      "PR-2027-00001",
    ])
    await assert.rejects(
      db.query('UPDATE "PayrollRun" SET reference = $1 WHERE id = $2', [
        "PR-2026-99999",
        results[0]!.id,
      ]),
      /immutable/,
    )
    const found = await json<{ rows: { id: string; reference: string }[] }>(
      await request(base, admin, "/payroll/runs?search=PR-2027-00001"),
    )
    assert.equal(found.rows.length, 1)
    assert.equal(found.rows[0]?.id, results[2]!.id)
    assert.equal(found.rows[0]?.reference, results[2]!.reference)
  },
)
