import assert from "node:assert/strict"
import type { PGlite } from "@electric-sql/pglite"
import type { PrismaClient, Role } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

export async function seedPg057(prisma: PrismaClient, prefix: string) {
  async function actor(name: string, role: Role) {
    const user = await prisma.user.create({
      data: {
        id: `${prefix}-${name}`,
        email: `${prefix}-${name}@example.com`,
        fullName: name,
        passwordHash: "synthetic-unused",
        role,
      },
    })
    return { ...user, token: (await issueSession(user)).token }
  }
  const headA = await actor("head-a", "STAFF")
  const headB = await actor("head-b", "STAFF")
  const headC = await actor("head-c", "STAFF")
  const owner = await actor("owner", "USER")
  const foreign = await actor("foreign", "USER")
  const admin = await actor("admin", "ADMIN")
  const departmentA = await prisma.department.create({
    data: { name: `${prefix} A`, headId: headA.id },
  })
  const departmentB = await prisma.department.create({
    data: { name: `${prefix} B`, headId: headB.id },
  })
  const departmentC = await prisma.department.create({
    data: { name: `${prefix} C`, headId: headC.id },
  })
  const shared = await prisma.service.create({
    data: {
      name: `${prefix} Shared`,
      description: "Synthetic offering",
      departments: {
        connect: [{ id: departmentA.id }, { id: departmentB.id }],
      },
    },
  })
  const other = await prisma.service.create({
    data: {
      name: `${prefix} Other`,
      description: "Unrelated offering",
      departments: { connect: [{ id: departmentC.id }] },
    },
  })
  async function booking(
    suffix: string,
    clientId = owner.id,
    serviceId = shared.id,
  ) {
    return prisma.serviceRequest.create({
      data: {
        id: `${prefix}-${suffix}`,
        clientId,
        serviceId,
        title: `Synthetic ${suffix}`,
        packageName: "Pilot",
        projectGoals: "QA goal",
      },
    })
  }
  return {
    headA,
    headB,
    headC,
    owner,
    foreign,
    admin,
    departmentA,
    departmentB,
    departmentC,
    shared,
    other,
    booking,
  }
}

export async function pg057Snapshot(db: PGlite) {
  const { rows } = await db.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const statements = rows.map(({ name }) => {
    assert.match(name, /^\w+$/)
    const projection =
      name === "Session"
        ? "(to_jsonb(t) - 'lastActiveAt')::text"
        : "to_jsonb(t)::text"
    return `SELECT '${name}' AS name, coalesce(json_agg(record ORDER BY record), '[]') AS records FROM (SELECT ${projection} AS record FROM "${name}" t) rows`
  })
  const result = await db.query<{ name: string; records: string[] }>(
    `${statements.join(" UNION ALL ")} ORDER BY name`,
  )
  return Object.fromEntries(
    result.rows.map(({ name, records }) => [name, records]),
  )
}

export function assertPg057Unchanged(
  before: Record<string, string[]>,
  after: Record<string, string[]>,
) {
  assert.ok(
    JSON.stringify(Object.keys(before)) === JSON.stringify(Object.keys(after)),
    "same table population",
  )
  for (const [table, rows] of Object.entries(before)) {
    assert.ok(
      JSON.stringify(rows) === JSON.stringify(after[table]),
      `protected table ${table}`,
    )
  }
}
