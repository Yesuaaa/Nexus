import "dotenv/config"
import { pathToFileURL } from "node:url"
import type { Prisma } from "../../src/generated/prisma/client.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"

const productionReference = "SR-EEBB5499-0FB0-40C9-BB20-18F28F9FF7A2"

const catalog = [
  {
    slug: "production",
    name: "Production",
    description: "Production",
    iconKey: "sparkles",
    imagePath: "services/4292c997-578f-4369-96f6-5b051e165dce.webp",
    imageAltText: "Production image",
    clientRequirements: ["Production Requirements"],
    requiresConsultation: true,
    requiresAgreement: true,
    requiresPayment: true,
    consultationNotes: "Production Consultation",
    keyBenefits: {
      create: {
        title: "Production Benefit",
        description: "Production Description",
      },
    },
    packages: {
      create: {
        name: "Production Package",
        description: "Production Description",
        includedFeatures: ["Consult", "The best"],
        pricingModel: "CUSTOM_QUOTE",
        currency: "USD",
        isRecommended: true,
      },
    },
  },
  {
    slug: "productiona",
    name: "ProductionA",
    description: productionReference,
    iconKey: "design",
    imagePath: "services/b903b794-2ee8-4c75-a0aa-95657d9623b6.webp",
    imageAltText: "Service image",
    clientRequirements: [productionReference],
    requiresConsultation: false,
    requiresAgreement: true,
    requiresPayment: true,
    keyBenefits: {
      create: { title: productionReference, description: productionReference },
    },
    packages: {
      create: {
        name: "Package Name",
        description: productionReference,
        includedFeatures: [productionReference],
        pricingModel: "FIXED",
        amount: "1000.00",
        currency: "PHP",
      },
    },
  },
  {
    slug: "product-photography",
    name: "Product Photography",
    description:
      "Studio product photography with edited images for online catalogs and marketing.",
    requiresConsultation: false,
    requiresAgreement: false,
    requiresPayment: false,
  },
] satisfies Prisma.ServiceCreateInput[]

export async function seedCatalog(tx: Prisma.TransactionClient) {
  const existing = await tx.service.findMany({
    where: { slug: { in: catalog.map(({ slug }) => slug) } },
    select: { slug: true },
  })
  const slugs = new Set(existing.map(({ slug }) => slug))
  const missing = catalog.filter(({ slug }) => !slugs.has(slug))
  if (!missing.length) return 0

  const department = await tx.department.upsert({
    where: { name: "Production" },
    create: { name: "Production" },
    update: {},
    select: { id: true },
  })
  for (const service of missing) {
    await tx.service.create({
      data: {
        ...service,
        isActive: true,
        requiresQuotationApproval: false,
        departments: { connect: { id: department.id } },
      },
    })
  }
  return missing.length
}

async function main() {
  const url = URL.parse(process.env.LOCAL_SERVICE_SEED_DATABASE_URL ?? "")
  if (
    !url ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/nexus_dev" ||
    !["", "?sslmode=disable"].includes(url.search)
  ) {
    throw new Error(
      "Set LOCAL_SERVICE_SEED_DATABASE_URL to the local nexus_dev PostgreSQL database.",
    )
  }
  process.env.DATABASE_URL = url.toString()
  const prisma = getPrisma()
  if (!prisma) throw new Error("Could not initialize local PostgreSQL.")

  const created = await prisma.$transaction(
    async (tx) => {
      const [target] = await tx.$queryRaw<{ name: string }[]>`
      SELECT current_database() AS name
    `
      if (target?.name !== "nexus_dev")
        throw new Error("The connection did not reach nexus_dev.")

      return seedCatalog(tx)
    },
    { isolationLevel: "Serializable" },
  )

  console.log(
    `Created ${created} services. Skipped ${catalog.length - created} existing services.`,
  )
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void main()
    .catch((error: unknown) => {
      console.error(
        error instanceof Error ? error.message : "Local service seed failed.",
      )
      process.exitCode = 1
    })
    .finally(disconnectPrisma)
}
