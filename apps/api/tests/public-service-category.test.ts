import assert from "node:assert/strict"
import { test } from "node:test"
import {
  applyMigrations,
  readMigration,
  startPgliteApp,
} from "./support/pglite-app.js"

test(
  "public service slugs are backfilled, unique, and stable after a rename",
  { timeout: 120_000 },
  async (t) => {
    const migration = "20261202120000_public_service_slugs"
    const { prisma, origin } = await startPgliteApp(t, {
      migrate: async (db) => {
        await applyMigrations(db, (name) => name < migration)
        await db.exec(`
          INSERT INTO "Service" ("id", "name", "description", "updatedAt")
          VALUES ('old-id', 'Café Design', 'Design', now()),
                 ('cafe-design', 'Legacy Service', 'Legacy', now());
        `)
        await db.exec(await readMigration(migration))
        await applyMigrations(db, (name) => name > migration)
      },
    })
    const created = await prisma.service.create({
      data: { name: "Cafe Design!", description: "Another design service" },
    })
    assert.equal(created.slug, "cafe-design-3")
    await prisma.service.update({
      where: { id: "old-id" },
      data: { name: "Renamed Design" },
    })
    for (const [identifier, expected] of [
      [
        "old-id",
        { id: "old-id", slug: "cafe-design-2", name: "Renamed Design" },
      ],
      [
        "cafe-design-2",
        { id: "old-id", slug: "cafe-design-2", name: "Renamed Design" },
      ],
      [
        "cafe-design",
        { id: "cafe-design", slug: "legacy-service", name: "Legacy Service" },
      ],
    ] as const) {
      const response = await fetch(
        `${origin}/api/public/services/${identifier}`,
      )
      assert.equal(response.status, 200)
      const { service } = (await response.json()) as {
        service: { id: string; slug: string; name: string }
      }
      assert.deepEqual(
        { id: service.id, slug: service.slug, name: service.name },
        expected,
      )
    }
    await prisma.service.update({
      where: { id: created.id },
      data: { isActive: false },
    })
    assert.equal(
      (await fetch(`${origin}/api/public/services/${created.slug}`)).status,
      404,
    )
  },
)

test(
  "public service categories filter before pagination and exclude inactive services",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, origin } = await startPgliteApp(t)
    await prisma.service.createMany({
      data: [
        ...Array.from({ length: 13 }, (_, index) => ({
          name: `Web ${String(index).padStart(2, "0")}`,
          description: "Website",
          iconKey: "code",
        })),
        { name: "Design", description: "Website", iconKey: "design" },
        {
          name: "Inactive",
          description: "Website",
          iconKey: "code",
          isActive: false,
        },
      ],
    })
    const response = await fetch(
      `${origin}/api/public/services?q=Website&category=code&page=2`,
    )
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      total: number
      services: { name: string; iconKey: string }[]
    }
    assert.equal(body.total, 13)
    assert.deepEqual(
      body.services.map((service) => service.name),
      ["Web 12"],
    )
    assert.equal(body.services[0]?.iconKey, "code")
    const invalid = await fetch(
      `${origin}/api/public/services?category=invalid`,
    )
    assert.equal(invalid.status, 400)
  },
)
