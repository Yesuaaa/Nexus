import assert from "node:assert/strict"
import { test } from "node:test"
import {
  applyMigrations,
  readMigration,
  startPgliteDatabase,
} from "../../support/pglite-app.js"

const privateDefaults = "20261207235900_private_payroll_table_defaults"
const privateTables = "20261211200000_payroll_private_tables"
const authPolicies = "20261209010000_auth_email_runtime_policies"

test("payroll migrations close legacy client grants and preserve the dedicated runtime", async (t) => {
  const { db } = await startPgliteDatabase(t, {
    async migrate(database) {
      await applyMigrations(
        database,
        (name) => name !== privateDefaults && name !== privateTables,
      )
    },
  })
  await db.exec(`
    CREATE ROLE authenticator LOGIN;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE ROLE nexus_payroll_runtime LOGIN;
    GRANT anon, authenticated TO authenticator;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role, nexus_payroll_runtime;

    ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO anon;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO nexus_payroll_runtime;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO nexus_payroll_runtime;
    GRANT SELECT, INSERT, UPDATE ON public."PayrollPreferences" TO nexus_payroll_runtime;
    GRANT ALL ON public."PayrollTaxInput", public."PayrollTaxSnapshot", public."PayrollEmployeeLoan",
      public."PayrollPremiumEvidence", public."PayrollPreferences" TO PUBLIC, anon, authenticated, service_role;
  `)
  await db.exec(await readMigration(privateDefaults))
  await db.exec('CREATE TABLE public."NewReleaseTable" (id integer)')
  const defaultAccess = await db.query(`
    SELECT has_table_privilege('anon', 'public."NewReleaseTable"', 'SELECT') AS anon_select,
      has_table_privilege('authenticated', 'public."NewReleaseTable"', 'SELECT, INSERT') AS authenticated_access,
      has_table_privilege('service_role', 'public."NewReleaseTable"', 'SELECT, INSERT') AS service_access,
      has_table_privilege('nexus_payroll_runtime', 'public."NewReleaseTable"', 'SELECT') AS runtime_select
  `)
  assert.deepEqual(defaultAccess.rows, [
    {
      anon_select: false,
      authenticated_access: false,
      service_access: false,
      runtime_select: true,
    },
  ])

  await db.query(`SELECT set_config('application_name', 'nexus-release-auth:' || oid::text, false)
    FROM pg_roles WHERE rolname = 'nexus_payroll_runtime'`)
  await db.exec(await readMigration(authPolicies))
  await db.exec(await readMigration(privateTables))

  const tables = await db.query(`
    SELECT relname AS name, relrowsecurity AS rls,
      has_table_privilege('anon', oid, 'SELECT, INSERT') AS anon_access,
      has_table_privilege('authenticator', oid, 'SELECT, INSERT') AS authenticator_access,
      has_table_privilege('service_role', oid, 'SELECT, INSERT') AS service_access
    FROM pg_class WHERE relnamespace = 'public'::regnamespace
      AND relname IN ('PayrollTaxInput', 'PayrollTaxSnapshot', 'PayrollEmployeeLoan', 'PayrollPremiumEvidence')
    ORDER BY relname
  `)
  assert.deepEqual(
    tables.rows,
    [
      "PayrollEmployeeLoan",
      "PayrollPremiumEvidence",
      "PayrollTaxInput",
      "PayrollTaxSnapshot",
    ].map((name) => ({
      name,
      rls: true,
      anon_access: false,
      authenticator_access: false,
      service_access: false,
    })),
  )

  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE nexus_payroll_runtime")
    await tx.exec(`INSERT INTO public."PayrollPreferences"
      (id, revision, "showCompanyLogo", "showEmployeeId", "requirePublicationConfirmation", "requireSimulationConfirmation")
      VALUES ('payroll-preferences', 1, false, false, true, true)`)
    const preferences = await tx.query(
      `SELECT revision FROM public."PayrollPreferences" WHERE id = 'payroll-preferences'`,
    )
    assert.deepEqual(preferences.rows, [{ revision: 1 }])
  })
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE anon")
      await tx.query('SELECT revision FROM public."PayrollPreferences"')
    }),
    /permission denied/,
  )
})
