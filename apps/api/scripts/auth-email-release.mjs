import { readFile } from "node:fs/promises"
import { cpSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { authEmailReleaseApplicationName } from "./migration-targets.mjs"

export const authEmailMigration = "20261209010000_auth_email_runtime_policies"

const migrationFile = new URL(
  `../prisma/migrations/${authEmailMigration}/migration.sql`,
  import.meta.url,
)

export function authEmailMigrationPrefix() {
  const root = realpathSync(tmpdir())
  const namePrefix = join(root, "nexus-release-prefix-")
  const prefix = realpathSync(mkdtempSync(namePrefix))
  process.once("exit", () => {
    if (dirname(prefix) === root && prefix.startsWith(namePrefix)) {
      rmSync(prefix, { recursive: true, force: true })
    }
  })
  const source = new URL("../prisma/migrations/", import.meta.url)
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (
      entry.name === "migration_lock.toml" ||
      (entry.isDirectory() && entry.name < authEmailMigration)
    ) {
      cpSync(new URL(entry.name, source), join(prefix, entry.name), {
        recursive: true,
      })
    }
  }
  return prefix
}

export async function authEmailMigrationRecorded(client) {
  const {
    rows: [ledger],
  } = await client.query(
    "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present",
  )
  if (!ledger.present) return false

  const { rows } = await client.query(
    `SELECT finished_at IS NOT NULL AS finished
     FROM public._prisma_migrations
     WHERE migration_name = $1 AND rolled_back_at IS NULL`,
    [authEmailMigration],
  )
  if (rows.some(({ finished }) => !finished)) {
    throw new Error(
      "The auth email migration has an unresolved Prisma ledger entry",
    )
  }
  return rows.length > 0
}

export async function authEmailPoliciesInstalled(client, runtimeOid) {
  const {
    rows: [result],
  } = await client.query(
    `SELECT count(*) = 2 AS installed
     FROM pg_catalog.pg_policy AS policy
     JOIN pg_catalog.pg_class AS relation ON relation.oid = policy.polrelid
     WHERE policy.polname = 'auth_email_api_runtime'
       AND relation.oid IN (to_regclass('public."RegistrationEmailChallenge"'),
                            to_regclass('public."PasswordResetChallenge"'))
       AND relation.relrowsecurity
       AND policy.polroles = ARRAY[$1::oid]
       AND policy.polcmd = '*'
       AND policy.polpermissive
       AND pg_catalog.pg_get_expr(policy.polqual, relation.oid) = 'true'
       AND pg_catalog.pg_get_expr(policy.polwithcheck, relation.oid) = 'true'
       AND NOT EXISTS (
         SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS privilege(name)
         WHERE NOT has_table_privilege($1::oid, relation.oid, privilege.name)
       )
       AND NOT EXISTS (
         SELECT 1 FROM pg_catalog.pg_roles AS client_role
         WHERE client_role.rolname IN ('anon', 'authenticated', 'authenticator', 'service_role')
           AND (pg_catalog.pg_has_role(client_role.oid, $1::oid, 'MEMBER')
                OR has_table_privilege(client_role.oid, relation.oid, 'SELECT,INSERT,UPDATE,DELETE'))
       )
       AND NOT EXISTS (
         SELECT 1 FROM aclexplode(relation.relacl) AS acl WHERE acl.grantee = 0
       )`,
    [runtimeOid],
  )
  return result.installed
}

export async function applyAuthEmailMigration(client, runtimeOid) {
  // The policy definitions and privileges also let a retry detect a commit made
  // before Prisma recorded it. No changes are replayed in that case.
  if (await authEmailPoliciesInstalled(client, runtimeOid)) return

  const sql = await readFile(migrationFile, "utf8")
  const applicationName = authEmailReleaseApplicationName(runtimeOid)
  const transactionBody = /^BEGIN;\r?\n([\s\S]+)\r?\nCOMMIT;\s*$/.exec(sql)?.[1]
  if (!transactionBody) {
    throw new Error("Expected a transactional auth email migration")
  }
  // Set the input on the same connection and transaction that runs the SQL.
  // This does not rely on the pooler forwarding connection startup parameters.
  await client.query("BEGIN")
  try {
    await client.query("SELECT set_config('application_name', $1, true)", [
      applicationName,
    ])
    await client.query(transactionBody)
    if (!(await authEmailPoliciesInstalled(client, runtimeOid))) {
      throw new Error(
        "The checked-in auth email policies could not be verified",
      )
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {})
    throw error
  }
}
