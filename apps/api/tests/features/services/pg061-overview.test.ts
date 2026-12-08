import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import type { Role } from "../../../src/generated/prisma/client.js"
import {
  assertPg057Unchanged,
  pg057Snapshot,
} from "../../support/pg057-inbox.js"
import { startPgliteApp, testImageStorage } from "../../support/pglite-app.js"

async function fixture(t: TestContext) {
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.equal(process.env[key], "pg036-owned-embedded", `Unverified ${key}`)
  }
  for (const key of [
    "PAYROLL_LOCAL_SIMULATOR",
    "PAYROLL_XENDIT_TEST_ENABLED",
    "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
    "WORKFLOW_XENDIT_TEST_ENABLED",
    "WORKFLOW_XENDIT_LIVE_ENABLED",
  ]) {
    assert.equal(process.env[key], "false", `Unverified ${key}`)
  }
  const app = await startPgliteApp(t, { imageStorage: testImageStorage })
  async function actor(id: string, role: Role, grants?: string[]) {
    const user = await app.prisma.user.create({
      data: {
        id,
        email: `${id}@example.test`,
        fullName: id,
        passwordHash: "synthetic-only",
        role,
        ...(grants ? { adminPageAccess: grants } : {}),
      },
    })
    return { id, token: (await issueSession(user)).token }
  }
  const get = (token?: string, query = "") =>
    fetch(`${app.base}/services${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
  return { ...app, actor, get }
}

type ServiceRow = {
  id: string
  imageUrl: string | null
  departments: {
    id: string
    name: string
    code: string | null
    color: string
  }[]
  pricingTemplate: object
  packages: {
    id: string
    name: string
    amount: string
    isActive: boolean
    isPricingPublic: boolean
  }[]
}

async function read(response: Response) {
  assert.equal(response.status, 200)
  return ((await response.json()) as { services: ServiceRow[] }).services
}

test("PG-061 T002 independent API sessions and grants", async (t) => {
  const f = await fixture(t)
  const expired = await f.actor("expired", "ADMIN", ["services:read"])
  const disabled = await f.actor("disabled", "ADMIN", ["services:read"])
  const deleted = await f.actor("deleted", "ADMIN", ["services:read"])
  await f.prisma.session.updateMany({
    where: { userId: expired.id },
    data: { expiresAt: new Date(0) },
  })
  await f.prisma.user.update({
    where: { id: disabled.id },
    data: { isActive: false },
  })
  await f.prisma.user.update({
    where: { id: deleted.id },
    data: { accountDeletedAt: new Date() },
  })
  for (const [variant, token, expected] of [
    ["V007", undefined, 401],
    ["V008", expired.token, 401],
    ["V009", disabled.token, 401],
    ["V010", deleted.token, 401],
    ["V011", (await f.actor("user", "USER")).token, 403],
    ["V012", (await f.actor("staff", "STAFF")).token, 403],
    ["V013", (await f.actor("admin-denied", "ADMIN", [])).token, 403],
    [
      "V014",
      (await f.actor("admin-read", "ADMIN", ["services:read"])).token,
      200,
    ],
    ["V015", (await f.actor("superadmin", "SUPERADMIN")).token, 200],
  ] as const) {
    await t.test(variant, async () => {
      const response = await f.get(token)
      assert.equal(response.status, expected)
      const body = (await response.json()) as object
      if (expected !== 200) assert.equal(Object.hasOwn(body, "services"), false)
      else assert.deepEqual(body, { services: [] })
    })
  }
})

test("PG-061 T003 authorized management sees both active and inactive global services", async (t) => {
  const f = await fixture(t)
  const admin = await f.actor("read", "ADMIN", ["services:read"])
  const superadmin = await f.actor("root", "SUPERADMIN")
  const design = await f.prisma.department.create({ data: { name: "Design" } })
  const operations = await f.prisma.department.create({
    data: { name: "Operations" },
  })
  for (const [index, id] of ["A", "B", "C"].entries()) {
    await f.prisma.service.create({
      data: {
        id,
        name: id,
        slug: id.toLowerCase(),
        description: "Synthetic overview service",
        isActive: id !== "B",
        createdAt: new Date(Date.UTC(2026, 0, 3 - index)),
        ...(id === "C"
          ? {}
          : {
              departments: {
                connect: { id: id === "A" ? design.id : operations.id },
              },
            }),
      },
    })
  }
  for (const [variant, token, query] of [
    ["V016", admin.token, ""],
    ["V017", superadmin.token, ""],
    ["V018", admin.token, "?q=absent&page=999&departmentId=unrelated"],
  ] as const) {
    await t.test(variant, async () => {
      const services = await read(await f.get(token, query))
      assert.deepEqual(
        services.map(({ id }) => id),
        ["A", "B", "C"],
      )
      assert.deepEqual(
        services.map(({ departments }) => departments.map(({ name }) => name)),
        [["Design"], ["Operations"], []],
      )
    })
  }
})

test("PG-061 T004 management wire projection", async (t) => {
  const f = await fixture(t)
  const admin = await f.actor("reader", "ADMIN", ["services:read"])
  const department = await f.prisma.department.create({
    data: { name: "Operations" },
  })
  const templateTime = new Date("2026-01-01T00:00:00.000Z")
  await f.prisma.service.create({
    data: {
      id: "A",
      slug: "a",
      name: "A",
      description: "Synthetic",
      imagePath: "pg061-a.webp",
      departments: { connect: { id: department.id } },
      pricingTemplate: {
        create: {
          id: "pg061-private-template",
          name: "Private template",
          pricingModel: "FIXED",
          currency: "PHP",
          amount: "1250.50",
          isPublic: false,
          createdAt: templateTime,
          updatedAt: templateTime,
        },
      },
      packages: {
        create: {
          id: "inactive",
          name: "Inactive",
          description: "Synthetic",
          pricingModel: "FIXED",
          amount: "250.25",
          isActive: false,
          isPricingPublic: false,
        },
      },
    },
  })
  await f.prisma.service.create({
    data: { id: "B", slug: "b", name: "B", description: "Synthetic" },
  })
  const services = await read(await f.get(admin.token))
  const a = services.find(({ id }) => id === "A")
  const b = services.find(({ id }) => id === "B")
  assert.ok(a && b)
  await t.test("V019", () => {
    assert.equal(Object.hasOwn(a, "imagePath"), false)
    assert.equal(a.imageUrl, "https://images.example.com/pg061-a.webp")
    for (const key of [
      "employees",
      "members",
      "sessions",
      "head",
      "serviceRequests",
      "inquiries",
    ]) {
      assert.equal(Object.hasOwn(a, key), false)
    }
  })
  await t.test("V020", () => {
    assert.equal(Object.hasOwn(b, "imagePath"), false)
    assert.equal(b.imageUrl, null)
  })
  await t.test("V021", () => {
    assert.deepEqual(a.pricingTemplate, {
      id: "pg061-private-template",
      name: "Private template",
      pricingModel: "FIXED",
      currency: "PHP",
      amount: "1250.5",
      billingInterval: null,
      isPublic: false,
      createdAt: templateTime.toISOString(),
      updatedAt: templateTime.toISOString(),
    })
  })
  await t.test("V022", () => {
    assert.equal(a.packages.length, 1)
    assert.deepEqual(
      a.packages.map(({ id, amount, isActive, isPricingPublic }) => ({
        id,
        amount,
        isActive,
        isPricingPublic,
      })),
      [
        {
          id: "inactive",
          amount: "250.25",
          isActive: false,
          isPricingPublic: false,
        },
      ],
    )
  })
  await t.test("V023", () => {
    assert.equal(a.departments.length, 1)
    assert.deepEqual(Object.keys(a.departments[0]).sort(), [
      "code",
      "color",
      "id",
      "name",
    ])
    assert.equal(a.departments[0].id, department.id)
  })
})

test("PG-061 T005 exact root and relation ordering", async (t) => {
  const f = await fixture(t)
  const admin = await f.actor("reader", "ADMIN", ["services:read"])
  const operations = await f.prisma.department.create({
    data: { name: "Operations" },
  })
  const design = await f.prisma.department.create({ data: { name: "Design" } })
  for (const id of ["C", "B", "A"]) {
    await f.prisma.service.create({
      data: {
        id,
        slug: id.toLowerCase(),
        name: id,
        description: "Synthetic ordering",
        createdAt: new Date(id === "C" ? "2026-01-01" : "2026-01-02"),
        ...(id === "A"
          ? {
              departments: {
                connect: [{ id: operations.id }, { id: design.id }],
              },
              packages: {
                create: ["P2", "P1", "P3"].map((name) => ({
                  name,
                  description: "Synthetic",
                  pricingModel: "FIXED" as const,
                  displayOrder: name === "P3" ? 0 : 1,
                })),
              },
            }
          : {}),
      },
    })
  }
  const services = await read(await f.get(admin.token))
  await t.test("V024 distinct dates", async () => {
    await f.prisma.service.update({
      where: { id: "B" },
      data: { createdAt: new Date("2026-01-03") },
    })
    const distinct = await read(await f.get(admin.token))
    assert.deepEqual(
      distinct.map(({ id }) => id),
      ["B", "A", "C"],
    )
  })
  await t.test("V025 shared date", () =>
    assert.deepEqual(
      services.map(({ id }) => id),
      ["A", "B", "C"],
    ),
  )
  await t.test("V026 package order", () =>
    assert.deepEqual(
      services[0].packages.map(({ name }) => name),
      ["P3", "P1", "P2"],
    ),
  )
  await t.test("V027 department order", () =>
    assert.deepEqual(
      services[0].departments.map(({ name }) => name),
      ["Design", "Operations"],
    ),
  )
})

test("PG-061 T006 reads preserve protected rows and distinguish session touch", async (t) => {
  const f = await fixture(t)
  await f.prisma.service.create({
    data: {
      id: "protected",
      slug: "protected",
      name: "Protected",
      description: "Synthetic",
    },
  })
  for (const [variant, role, stale, status] of [
    ["V028", "ADMIN", true, 200],
    ["V029", "ADMIN", false, 200],
    ["V030", "USER", false, 403],
  ] as const) {
    await t.test(variant, async () => {
      const actor = await f.actor(
        variant,
        role,
        role === "ADMIN" ? ["services:read"] : undefined,
      )
      if (stale)
        await f.prisma.session.updateMany({
          where: { userId: actor.id },
          data: { lastActiveAt: new Date(0) },
        })
      const sessions = () =>
        f.prisma.session.findMany({ where: { userId: actor.id } })
      const beforeSessions = await sessions()
      const before = await pg057Snapshot(f.db)
      const response = await f.get(actor.token)
      assert.equal(response.status, status)
      await response.json()
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
      const after = await sessions()
      if (stale) {
        assert.ok(after[0].lastActiveAt && after[0].lastActiveAt > new Date(0))
        assert.deepEqual(
          after.map((row) => ({ ...row, lastActiveAt: new Date(0) })),
          beforeSessions,
        )
      } else assert.deepEqual(after, beforeSessions)
    })
  }
})
