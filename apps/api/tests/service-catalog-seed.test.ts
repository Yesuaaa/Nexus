import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import type { PrismaClient } from "../src/generated/prisma/client.js"
import { validateDepartmentCreateInput } from "../src/features/departments/departments.schema.js"
import {
  DEFAULT_DEPARTMENTS,
  seedServiceCatalog,
} from "../prisma/demo-seed/setup.js"
import {
  applyMigrations,
  migrationNames,
  readMigration,
  startPgliteDatabase,
} from "./support/pglite-app.js"

const catalogMigration = "20261207100000_replace_legacy_service_catalog"
const catalogNames = [
  "Brand Identity Design",
  "Customer Onboarding",
  "Landing Page Optimization",
  "Marketing Analytics & Reporting",
  "Technical SEO Audit",
]

test("the seed entry point runs the local-only guard for development accounts", () => {
  const seed = fileURLToPath(
    new URL("../prisma/demo-seed/setup.js", import.meta.url),
  )
  const target = "postgresql://fixture:fixture@127.0.0.1:1/nexus_dev"
  const result = spawnSync(process.execPath, [seed, "--dev-accounts"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: target,
      DIRECT_URL: target,
    },
    encoding: "utf8",
    timeout: 10_000,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /The development seed requires the local nexus_dev/,
  )
})

/** The listings the catalog refresh retired, read from the migration itself. */
async function retiredListings() {
  const sql = await readMigration(catalogMigration)
  const listing = /\$legacy\$(\{[\s\S]*?\})\$legacy\$/.exec(sql)?.[1]
  assert.ok(listing, "The catalog migration lists the retired services")
  return Object.entries(JSON.parse(listing) as Record<string, string>).map(
    ([name, description]) => ({ name, description }),
  )
}

/** Every field the catalog defines, independent of generated IDs and times. */
async function catalogSnapshot(prisma: PrismaClient) {
  const services = await prisma.service.findMany({
    orderBy: { name: "asc" },
    include: {
      departments: { select: { code: true } },
      packages: { orderBy: { displayOrder: "asc" } },
      keyBenefits: { orderBy: { displayOrder: "asc" } },
    },
  })
  return services.map((service) => ({
    name: service.name,
    description: service.description,
    iconKey: service.iconKey,
    imagePath: service.imagePath,
    imageAltText: service.imageAltText,
    isActive: service.isActive,
    departments: service.departments.map(({ code }) => code).sort(),
    packages: service.packages.map((item) => ({
      name: item.name,
      description: item.description,
      includedFeatures: item.includedFeatures,
      pricingModel: item.pricingModel,
      currency: item.currency,
      amount: item.amount?.toString() ?? null,
      billingInterval: item.billingInterval,
      isPricingPublic: item.isPricingPublic,
      isActive: item.isActive,
      displayOrder: item.displayOrder,
      isRecommended: item.isRecommended,
    })),
    keyBenefits: service.keyBenefits.map((benefit) => ({
      title: benefit.title,
      description: benefit.description,
      displayOrder: benefit.displayOrder,
    })),
  }))
}

test("seeded departments follow the Department Management rules", () => {
  // Otherwise the seeded text would block edits in Department Management.
  for (const department of DEFAULT_DEPARTMENTS)
    assert.deepEqual(validateDepartmentCreateInput(department), {
      value: { ...department, color: "blue", headId: null },
    })
})

test(
  "the service seed creates the refreshed catalog on a new database",
  { timeout: 120_000 },
  async (t) => {
    const { db, prisma } = await startPgliteDatabase(t)
    const retired = await retiredListings()

    await seedServiceCatalog(prisma)
    await seedServiceCatalog(prisma)
    const seeded = await catalogSnapshot(prisma)
    assert.deepEqual(
      seeded.map(({ name }) => name),
      catalogNames,
    )
    assert.equal(
      await prisma.service.count({
        where: { name: { in: retired.map(({ name }) => name) } },
      }),
      0,
    )
    assert.ok(seeded.every(({ isActive }) => isActive))
    const brand = seeded.find(({ name }) => name === "Brand Identity Design")
    assert.equal(brand?.packages.length, 3)
    assert.equal(brand?.keyBenefits.length, 3)

    // The seed must publish exactly what the catalog migration publishes.
    await prisma.service.deleteMany()
    await prisma.service.create({ data: retired[0]! })
    await db.exec(await readMigration(catalogMigration))
    await prisma.service.delete({ where: { name: retired[0]!.name } })
    assert.deepEqual(await catalogSnapshot(prisma), seeded)
  },
)

test(
  "re-running the service seed keeps retired listings deleted and catalog edits intact",
  { timeout: 120_000 },
  async (t) => {
    const { db, prisma } = await startPgliteDatabase(t, {
      migrate: (database) =>
        applyMigrations(database, (name) => name < catalogMigration),
    })
    const retired = await retiredListings()

    // A database the original seed populated before the catalog refresh.
    await prisma.department.createMany({
      data: [
        { name: "Executive", code: "EXEC" },
        { name: "Administration", code: "ADMIN" },
        { name: "Advertising", code: "ADV" },
        { name: "Marketing", code: "MKT" },
        { name: "Customer Success", code: "CS" },
        { name: "SEO", code: "SEO" },
        { name: "Information Technology", code: "IT" },
      ],
    })
    for (const listing of retired)
      await prisma.service.create({
        data: {
          ...listing,
          departments: { connect: { name: "Marketing" } },
        },
      })
    // The fixture still has the User columns from before the catalog release.
    const clientId = randomUUID()
    await db.query(
      `INSERT INTO "User" ("id", "email", "passwordHash", "updatedAt")
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
      [clientId, "seed-client@example.com", "unused"],
    )
    const booked = await prisma.service.findUniqueOrThrow({
      where: { name: retired[0]!.name },
    })
    await prisma.serviceRequest.create({
      data: { clientId, serviceId: booked.id, title: "Booking" },
    })
    for (const name of await migrationNames())
      if (name >= catalogMigration) await db.exec(await readMigration(name))
    assert.deepEqual(
      (await prisma.service.findMany({ orderBy: { name: "asc" } })).map(
        ({ name, isActive }) => ({ name, isActive }),
      ),
      [...catalogNames.map((name) => ({ name, isActive: true }))]
        .concat({ name: booked.name, isActive: false })
        .sort((a, b) => a.name.localeCompare(b.name)),
    )

    // Service Management edits made after the release.
    const brand = await prisma.service.update({
      where: { name: "Brand Identity Design" },
      data: {
        description: "Our refreshed identity offer.",
        iconKey: "sparkles",
        isActive: false,
        departments: { set: [{ name: "Marketing" }] },
        keyBenefits: { deleteMany: {} },
      },
    })
    await prisma.servicePackage.update({
      where: { serviceId_name: { serviceId: brand.id, name: "Standard" } },
      data: {
        description: "Fixed-price identity package.",
        pricingModel: "FIXED",
        amount: "25000.00",
        isRecommended: false,
      },
    })
    await prisma.servicePackage.delete({
      where: { serviceId_name: { serviceId: brand.id, name: "Premium" } },
    })
    const edited = await catalogSnapshot(prisma)

    await seedServiceCatalog(prisma)
    await seedServiceCatalog(prisma, { catalogDepartmentsOnly: true })
    await seedServiceCatalog(prisma)

    assert.equal(
      await prisma.service.count({
        where: { name: { in: retired.map(({ name }) => name) } },
      }),
      1,
    )
    assert.equal(
      (await prisma.service.findUniqueOrThrow({ where: { id: booked.id } }))
        .isActive,
      false,
    )
    assert.deepEqual(await catalogSnapshot(prisma), edited)
  },
)

test(
  "re-running the service seed does not recreate deleted or renamed catalog services",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteDatabase(t)
    assert.equal(await seedServiceCatalog(prisma), catalogNames.length)

    // Service Management: retire and delete one service, rename another.
    await prisma.service.update({
      where: { name: "Customer Onboarding" },
      data: { isActive: false },
    })
    await prisma.service.delete({ where: { name: "Customer Onboarding" } })
    await prisma.service.update({
      where: { name: "Technical SEO Audit" },
      data: { name: "SEO Health Check" },
    })
    const managed = await catalogSnapshot(prisma)

    assert.equal(await seedServiceCatalog(prisma), 0)
    assert.equal(
      await seedServiceCatalog(prisma, { catalogDepartmentsOnly: true }),
      0,
    )
    assert.deepEqual(await catalogSnapshot(prisma), managed)
    assert.deepEqual(
      managed.map(({ name }) => name),
      [
        "Brand Identity Design",
        "Landing Page Optimization",
        "Marketing Analytics & Reporting",
        "SEO Health Check",
      ],
    )

    // Every service deleted: the operation log still shows the catalog was managed.
    await prisma.service.updateMany({ data: { isActive: false } })
    await prisma.service.deleteMany()
    await prisma.serviceOperationLog.create({
      data: {
        event: "SERVICE_DELETED",
        source: "catalog",
        outcome: "SUCCESS",
        subjectId: "deleted-service",
        correlationId: randomUUID(),
      },
    })
    assert.equal(await seedServiceCatalog(prisma), 0)
    assert.equal(await prisma.service.count(), 0)
  },
)

test(
  "the seed leaves renamed departments that keep a seed code unchanged",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteDatabase(t)
    await prisma.department.create({
      data: {
        name: "Growth Marketing",
        code: "MKT",
        description: "Renamed by an admin.",
      },
    })
    await prisma.department.create({
      data: { name: "SEO", code: null, description: "Saved by an admin." },
    })

    assert.equal(await seedServiceCatalog(prisma), catalogNames.length)
    await seedServiceCatalog(prisma, { catalogDepartmentsOnly: true })

    const departments = await prisma.department.findMany({
      orderBy: { name: "asc" },
      select: {
        name: true,
        code: true,
        description: true,
        services: { select: { name: true }, orderBy: { name: "asc" } },
      },
    })
    assert.deepEqual(
      departments.map(({ name, code }) => ({ name, code })),
      [
        { name: "Administration", code: "ADMIN" },
        { name: "Advertising", code: "ADV" },
        { name: "Customer Success", code: "CS" },
        { name: "Executive", code: "EXEC" },
        { name: "Growth Marketing", code: "MKT" },
        { name: "Information Technology", code: "IT" },
        { name: "SEO", code: null },
      ],
    )
    const byName = new Map(departments.map((item) => [item.name, item]))
    assert.equal(
      byName.get("Growth Marketing")?.description,
      "Renamed by an admin.",
    )
    assert.equal(byName.get("SEO")?.description, "Saved by an admin.")
    // Catalog services link by code like the catalog migration, else by name.
    assert.deepEqual(
      byName.get("Growth Marketing")?.services.map(({ name }) => name),
      ["Marketing Analytics & Reporting"],
    )
    assert.deepEqual(
      byName.get("SEO")?.services.map(({ name }) => name),
      ["Technical SEO Audit"],
    )
  },
)
