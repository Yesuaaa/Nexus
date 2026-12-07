import assert from "node:assert/strict"
import type { PGlite } from "@electric-sql/pglite"

export async function registrationState(
  db: PGlite,
): Promise<Record<string, unknown[]>> {
  const tables = await db.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
  )
  return Object.fromEntries(
    await Promise.all(
      tables.rows.map(async ({ tablename }) => {
        const quoted = tablename.replaceAll('"', '""')
        const rows = await db.query(
          `SELECT to_jsonb(t) AS row FROM "${quoted}" t ORDER BY to_jsonb(t)::text`,
        )
        return [tablename, rows.rows]
      }),
    ),
  )
}

export function assertRegistrationState(
  before: Awaited<ReturnType<typeof registrationState>>,
  after: typeof before,
  allowed: string[] = [],
) {
  assert.ok(
    JSON.stringify(Object.keys(before)) === JSON.stringify(Object.keys(after)),
    "stable table inventory",
  )
  for (const name of Object.keys(before)) {
    if (!allowed.includes(name)) {
      assert.ok(
        JSON.stringify(before[name]) === JSON.stringify(after[name]),
        `unchanged table ${name}`,
      )
      continue
    }
    const actual = new Set(after[name].map((row) => JSON.stringify(row)))
    assert.ok(
      before[name].every((row) => actual.has(JSON.stringify(row))),
      `preexisting rows preserved in ${name}`,
    )
    assert.equal(
      after[name].length,
      before[name].length + 1,
      `exactly one added row in ${name}`,
    )
  }
}
