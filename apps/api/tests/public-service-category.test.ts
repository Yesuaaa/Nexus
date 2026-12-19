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

    for (const page of [1, 2, 3]) {
      const response = await fetch(
        `${origin}/api/public/services?q=Website&category=code&page=${page}&pageSize=6`,
      )
      assert.equal(response.status, 200)
      const { services, ...pagination } = (await response.json()) as {
        total: number
        page: number
        pageSize: number
        services: { name: string; iconKey: string }[]
      }
      assert.deepEqual(pagination, { total: 13, page, pageSize: 6 })
      assert.deepEqual(
        services.map(({ name }) => name),
        Array.from(
          { length: page === 3 ? 1 : 6 },
          (_, index) =>
            `Web ${String((page - 1) * 6 + index).padStart(2, "0")}`,
        ),
      )
    }
    const invalidPageSize = await fetch(
      `${origin}/api/public/services?pageSize=13`,
    )
    assert.equal(invalidPageSize.status, 400)

    const invalid = await fetch(
      `${origin}/api/public/services?category=invalid`,
    )
    assert.equal(invalid.status, 400)
  },
)

test(
  "the catalog refresh deletes unused seed listings and preserves referenced services",
  { timeout: 120_000 },
  async (t) => {
    const migration = "20261207100000_replace_legacy_service_catalog"
    const { db, prisma, base } = await startPgliteApp(t, {
      migrate: (database) =>
        applyMigrations(database, (name) => name < migration),
    })
    const sql = await readMigration(migration)
    const cleanup = await readMigration(
      "20261207110000_delete_unused_legacy_services",
    )
    await db.exec(sql)
    await db.exec(cleanup)
    assert.equal(await prisma.service.count(), 0)

    const old = await prisma.service.create({
      data: {
        name: "Social Media Management",
        description:
          "Plan, publish, and monitor social media content across client channels.",
      },
    })
    const unused = await prisma.service.create({
      data: {
        name: "Digital Printing",
        description:
          "Prepare and produce printed marketing and business materials.",
      },
    })
    await prisma.service.create({
      data: { name: "Graphic Design", description: "A customized listing." },
    })
    const brand = await prisma.service.create({
      data: {
        name: "Brand Identity Design",
        description: "An initial listing",
      },
    })
    const clientId = "catalog-fixture-client"
    // Seed the historical schema directly so newer Prisma defaults are not inserted.
    await db.query(
      `INSERT INTO "User" ("id", "email", "passwordHash", "updatedAt")
       VALUES ($1, $2, $3, now())`,
      [clientId, "catalog@example.com", "unused"],
    )
    const booking = await prisma.serviceRequest.create({
      data: {
        serviceId: old.id,
        clientId,
        title: "Existing booking",
      },
    })

    await prisma.department.create({
      data: { name: "Advertising", code: "ADV" },
    })
    await assert.rejects(
      db.exec(sql),
      /Missing department for catalog refresh: CS/,
    )
    assert.equal(await prisma.service.count(), 4)
    assert.equal(
      (await prisma.service.findUniqueOrThrow({ where: { id: brand.id } }))
        .description,
      brand.description,
    )
    await prisma.department.createMany({
      data: [
        { name: "Customer Success", code: "CS" },
        { name: "Information Technology", code: "IT" },
        { name: "Marketing", code: "MKT" },
        { name: "SEO", code: "SEO" },
      ],
    })
    await db.exec(sql)
    assert.equal(
      (await prisma.service.findUniqueOrThrow({ where: { id: unused.id } }))
        .isActive,
      false,
    )
    await db.exec(cleanup)
    await db.exec(cleanup)

    const response = await fetch(`${base}/public/services`)
    assert.equal(response.status, 200)
    const { services } = (await response.json()) as {
      services: { name: string }[]
    }
    assert.deepEqual(services.map(({ name }) => name).sort(), [
      "Brand Identity Design",
      "Customer Onboarding",
      "Graphic Design",
      "Landing Page Optimization",
      "Marketing Analytics & Reporting",
      "Technical SEO Audit",
    ])
    assert.equal(
      (await fetch(`${base}/public/services/${old.slug}`)).status,
      404,
    )
    const historicalBooking = await prisma.serviceRequest.findUniqueOrThrow({
      where: { id: booking.id },
      include: { service: true },
    })
    assert.equal(historicalBooking.service.id, old.id)
    assert.equal(historicalBooking.service.isActive, false)
    assert.equal(
      await prisma.service.findUnique({ where: { id: unused.id } }),
      null,
    )

    const updatedBrand = await prisma.service.findUniqueOrThrow({
      where: { id: brand.id },
      include: { departments: true, packages: true, keyBenefits: true },
    })
    assert.equal(updatedBrand.slug, brand.slug)
    assert.deepEqual(
      updatedBrand.departments.map(({ code }) => code),
      ["ADV"],
    )
    assert.equal(updatedBrand.packages.length, 3)
    assert.equal(
      updatedBrand.packages.find(({ isRecommended }) => isRecommended)?.name,
      "Standard",
    )
    assert.equal(updatedBrand.keyBenefits.length, 3)
    assert.match(updatedBrand.imagePath ?? "", /^services\/.+\.webp$/)
  },
)
