import {
  authEmailMigrationRecorded,
  authEmailPoliciesInstalled,
} from "./auth-email-release.mjs"

export class RuntimePermissionsError extends Error {}

async function verifyInstalledPolicy(
  client,
  runtimeOid,
  table,
  policy,
  privileges,
  fullyMigrated,
) {
  const {
    rows: [result],
  } = await client.query(
    `SELECT relation.relrowsecurity
            AND EXISTS (
              SELECT 1 FROM pg_catalog.pg_policy AS policy
              WHERE policy.polrelid = relation.oid
                AND policy.polname = $3
                AND policy.polroles = ARRAY[$1::oid]
                AND policy.polcmd = '*'
                AND policy.polpermissive
                AND pg_catalog.pg_get_expr(policy.polqual, relation.oid) = 'true'
                AND pg_catalog.pg_get_expr(policy.polwithcheck, relation.oid) = 'true'
            )
            AND NOT EXISTS (
              SELECT 1 FROM unnest($4::text[]) AS privilege(name)
              WHERE NOT has_table_privilege($1::oid, relation.oid, privilege.name)
            ) AS permitted
     FROM pg_catalog.pg_class AS relation
     WHERE relation.oid = to_regclass($2)`,
    [runtimeOid, table, policy, privileges],
  )
  return result ? result.permitted : !fullyMigrated
}

export async function verifyHostedRuntimePermissions(
  client,
  runtimeOid,
  { fullyMigrated = false } = {},
) {
  const authEmailRecorded = await authEmailMigrationRecorded(client)
  if (
    (authEmailRecorded || fullyMigrated) &&
    !(await authEmailPoliciesInstalled(client, runtimeOid))
  ) {
    throw new RuntimePermissionsError(
      "The API database role in DATABASE_URL does not match the installed auth email permissions. Verify the runtime role before releasing.",
    )
  }

  if (
    !(await verifyInstalledPolicy(
      client,
      runtimeOid,
      'public."ProjectConsultation"',
      "project_consultation_runtime",
      ["SELECT", "INSERT", "UPDATE"],
      fullyMigrated,
    ))
  ) {
    throw new RuntimePermissionsError(
      "The API database role in DATABASE_URL lacks the required project consultation permissions. Verify the runtime role before releasing.",
    )
  }
  if (
    !(await verifyInstalledPolicy(
      client,
      runtimeOid,
      'public."WorkforceLogWindow"',
      "workforce_log_window_runtime",
      ["SELECT", "INSERT", "DELETE"],
      fullyMigrated,
    ))
  ) {
    throw new RuntimePermissionsError(
      "The API database role in DATABASE_URL lacks the required Workforce Logs permissions. Verify the runtime role before releasing.",
    )
  }
  return authEmailRecorded
}
