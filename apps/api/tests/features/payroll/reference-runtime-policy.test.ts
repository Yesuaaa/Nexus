import assert from "node:assert/strict"
import { test } from "node:test"
import { PGlite } from "@electric-sql/pglite"
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist"
import { applyMigrations, readMigration } from "../../support/pglite-app.js"

test("payroll reference trigger works under the verified runtime RLS policy", async (t) => {
  const db = new PGlite({ extensions: { btree_gist } })
  t.after(() => db.close())
  const migration = "20261211120000_payroll_reference_runtime_policy"
  await applyMigrations(db, (name) => name < migration)
  await db.exec(`
    CREATE ROLE payroll_runtime LOGIN;
    CREATE ROLE unrelated_runtime LOGIN;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE authenticator LOGIN;
    CREATE ROLE service_role;
    CREATE POLICY auth_email_api_runtime ON public."RegistrationEmailChallenge" TO payroll_runtime USING (true) WITH CHECK (true);
    CREATE POLICY auth_email_api_runtime ON public."PasswordResetChallenge" TO payroll_runtime USING (true) WITH CHECK (true);
    GRANT USAGE ON SCHEMA public TO payroll_runtime, unrelated_runtime;
    GRANT SELECT ON public."PayrollPeriod" TO payroll_runtime;
    GRANT SELECT, INSERT ON public."PayrollRun" TO payroll_runtime;
    GRANT SELECT, INSERT, UPDATE ON public."PayrollRunReferenceCounter" TO payroll_runtime, unrelated_runtime;
    ALTER TABLE public."PayrollRunReferenceCounter" ENABLE ROW LEVEL SECURITY;
    INSERT INTO public."User" (id, email, "fullName", "passwordHash", role, "updatedAt")
      VALUES ('actor', 'actor@example.test', 'Actor', 'test', 'SUPERADMIN', now());
    INSERT INTO public."PayrollConfiguration" (id, frequency, "effectiveFrom", "createdById", "changeReason", "updatedAt")
      VALUES ('config', 'MONTHLY', '2026-01-01', 'actor', 'test configuration', now());
    INSERT INTO public."PayrollPeriod" (id, "configurationId", "startDate", "endDate", "cutoffLabel", "createdById") VALUES
      ('first', 'config', '2026-01-01', '2026-01-31', 'January', 'actor'),
      ('second', 'config', '2026-02-01', '2026-02-28', 'February', 'actor');
  `)
  const insert = (id: string) =>
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE payroll_runtime")
      await tx.query(
        `INSERT INTO public."PayrollRun" (id, "periodId", "createdById", "updatedAt") VALUES ($1, $1, 'actor', now())`,
        [id],
      )
    })
  await assert.rejects(insert("first"), { code: "42501" })
  await db.exec(await readMigration(migration))
  await insert("first")
  await insert("second")
  assert.deepEqual(
    (await db.query('SELECT reference FROM "PayrollRun" ORDER BY reference'))
      .rows,
    [{ reference: "PR-2026-00001" }, { reference: "PR-2026-00002" }],
  )
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE unrelated_runtime")
      await tx.exec('INSERT INTO "PayrollRunReferenceCounter" VALUES (2027, 1)')
    }),
    { code: "42501" },
  )
})
