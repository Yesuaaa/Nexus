import type { ServiceLogEvent } from "../../src/features/service-operation-logs/log-writer.js"
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client.js"

export const DEFAULT_DEPARTMENTS = [
  {
    name: "Executive",
    code: "EXEC",
    description: "Executive leadership and strategic management",
  },
  {
    name: "Administration",
    code: "ADMIN",
    description: "Internal operations, facilities, and administration",
  },
  {
    name: "Advertising",
    code: "ADV",
    description: "Paid media, campaigns, and ad operations",
  },
  {
    name: "Marketing",
    code: "MKT",
    description: "Brand strategy, growth, and communications",
  },
  {
    name: "Customer Success",
    code: "CS",
    description: "Client relationship management and client support",
  },
  {
    name: "SEO",
    code: "SEO",
    description: "Search engine optimization and content performance",
  },
  {
    name: "Information Technology",
    code: "IT",
    description: "Technical infrastructure, software, and systems",
  },
] as const

type CatalogPackage = {
  name: string
  description: string
  features: readonly string[]
  recommended?: boolean
}

type CatalogService = {
  name: string
  description: string
  departmentName: (typeof DEFAULT_DEPARTMENTS)[number]["name"]
  iconKey: string
  imagePath: string
  packages: readonly CatalogPackage[]
  keyBenefits?: readonly { title: string; description: string }[]
}

/**
 * The published catalog, matching migration
 * 20261207100000_replace_legacy_service_catalog. The original 15 seed listings
 * were retired by that migration and deleted by
 * 20261207110000_delete_unused_legacy_services; never add them back here.
 */
export const CATALOG_SERVICES: readonly CatalogService[] = [
  {
    name: "Brand Identity Design",
    description:
      "Develop a visual identity with a logo, color palette, typography, and usage guidelines.",
    departmentName: "Advertising",
    iconKey: "design",
    imagePath: "services/9630d84a-0f72-4d89-ba48-f1de0d5fbf5b.webp",
    packages: [
      {
        name: "Basic",
        description: "Core visual identity assets.",
        features: ["Logo design", "Color palette", "Typography"],
      },
      {
        name: "Standard",
        description: "A complete visual identity for your brand.",
        features: [
          "Logo design",
          "Color palette",
          "Typography",
          "Brand guidelines",
        ],
        recommended: true,
      },
      {
        name: "Premium",
        description: "An extended visual identity and brand asset package.",
        features: [
          "Logo design",
          "Color palette",
          "Typography",
          "Brand guidelines",
          "Social media brand assets",
        ],
      },
    ],
    keyBenefits: [
      {
        title: "Distinctive Brand Identity",
        description:
          "Stand out from competitors with a unique and memorable visual identity that reflects your brand’s personality.",
      },
      {
        title: "Stronger Brand Credibility",
        description:
          "Build customer trust through a professional and recognizable brand presence.",
      },
      {
        title: "Consistent Brand Experience",
        description:
          "Maintain a cohesive visual identity across all digital and print touchpoints.",
      },
    ],
  },
  {
    name: "Customer Onboarding",
    description:
      "Build welcome materials and a handoff process that guide new customers through their first steps.",
    departmentName: "Customer Success",
    iconKey: "business",
    imagePath: "services/a17978cc-bd3f-46b9-b77d-abe88501a2ba.webp",
    packages: [
      {
        name: "Standard",
        description: "Welcome materials and customer handoff support.",
        features: ["Welcome materials", "Onboarding steps", "Handoff process"],
      },
    ],
  },
  {
    name: "Landing Page Optimization",
    description:
      "Improve how visitors use landing pages through a review of page speed, accessibility, and conversion paths.",
    departmentName: "Information Technology",
    iconKey: "sparkles",
    imagePath: "services/49d50c56-bcde-48ef-a9d6-9342b1e31d9c.webp",
    packages: [
      {
        name: "Essential",
        description: "A review of key landing page issues.",
        features: [
          "Page speed review",
          "Accessibility review",
          "Prioritized recommendations",
        ],
      },
      {
        name: "Comprehensive",
        description: "An expanded landing page and conversion review.",
        features: [
          "Page speed review",
          "Accessibility review",
          "Conversion path review",
          "Prioritized recommendations",
        ],
      },
    ],
  },
  {
    name: "Marketing Analytics & Reporting",
    description:
      "Set up campaign measurement, build performance dashboards, and identify opportunities based on the results.",
    departmentName: "Marketing",
    iconKey: "advertising",
    imagePath: "services/1855c626-685c-48fe-8330-1428aa5d95a0.webp",
    packages: [
      {
        name: "Essential",
        description: "Campaign measurement and reporting setup.",
        features: ["Measurement review", "Performance dashboard"],
      },
      {
        name: "Comprehensive",
        description: "Campaign reporting with deeper performance analysis.",
        features: [
          "Measurement review",
          "Performance dashboard",
          "Opportunity analysis",
        ],
      },
    ],
  },
  {
    name: "Technical SEO Audit",
    description:
      "Review crawlability, indexing, and site structure and deliver a prioritized list of fixes.",
    departmentName: "SEO",
    iconKey: "search",
    imagePath: "services/b769be1e-bd1d-4440-b473-57b2f4a8695c.webp",
    packages: [
      {
        name: "Standard",
        description: "A technical review with prioritized recommendations.",
        features: [
          "Crawlability review",
          "Indexing review",
          "Site structure review",
          "Prioritized fixes",
        ],
      },
    ],
  },
]

/**
 * Creates the company departments that do not exist yet. A department that
 * already uses a seed name or code, including one an admin renamed but kept
 * the code of, is left as Department Management last saved it.
 */
async function seedDepartments(
  tx: Prisma.TransactionClient,
  departments: readonly (typeof DEFAULT_DEPARTMENTS)[number][],
) {
  for (const department of departments) {
    const existing = await tx.department.findFirst({
      where: { OR: [{ name: department.name }, { code: department.code }] },
      select: { id: true },
    })
    if (!existing) await tx.department.create({ data: department })
  }
}

/** The department a catalog service belongs to: by code, as the catalog migration links it, else by name. */
async function catalogDepartment(
  tx: Prisma.TransactionClient,
  name: CatalogService["departmentName"],
) {
  const code = DEFAULT_DEPARTMENTS.find(
    (department) => department.name === name,
  )?.code
  const byCode = code
    ? await tx.department.findUnique({ where: { code }, select: { id: true } })
    : null
  return (
    byCode ??
    (await tx.department.findUnique({ where: { name }, select: { id: true } }))
  )
}

const serviceManagementEvents = [
  "SERVICE_CREATED",
  "SERVICE_UPDATED",
  "SERVICE_STATUS_CHANGED",
  "SERVICE_DELETED",
] satisfies ServiceLogEvent[]

/**
 * Whether this database already has, or has had, a service catalog. Service
 * Management renames and deletes services, so a missing catalog name never
 * means the service is missing: any existing service, or a Service Management
 * change still in the operation log, means the catalog belongs to the admins.
 */
async function hasServiceCatalog(tx: Prisma.TransactionClient) {
  if (await tx.service.findFirst({ select: { id: true } })) return true
  const change = await tx.serviceOperationLog.findFirst({
    where: { event: { in: serviceManagementEvents } },
    select: { id: true },
  })
  return change !== null
}

/** Creates every catalog service; only called on a database without a catalog. */
async function createCatalog(
  tx: Prisma.TransactionClient,
  services: readonly CatalogService[],
) {
  for (const service of services) {
    const department = await catalogDepartment(tx, service.departmentName)
    if (!department)
      throw new Error(
        `Cannot seed ${service.name}: department ${service.departmentName} was not found`,
      )
    await tx.service.create({
      data: {
        name: service.name,
        description: service.description,
        iconKey: service.iconKey,
        imagePath: service.imagePath,
        imageAltText: `${service.name} image`,
        isActive: true,
        departments: { connect: [{ id: department.id }] },
        packages: {
          create: service.packages.map((item, index) => ({
            name: item.name,
            description: item.description,
            includedFeatures: [...item.features],
            pricingModel: "CUSTOM_QUOTE",
            displayOrder: index,
            isRecommended: item.recommended ?? false,
          })),
        },
        keyBenefits: {
          create: (service.keyBenefits ?? []).map((benefit, index) => ({
            ...benefit,
            displayOrder: index,
          })),
        },
      },
    })
  }
  return services.length
}

/**
 * Seeds the missing company departments and, on a database that has never had
 * a service catalog, the catalog services. Safe to rerun: once any service
 * exists the seed never creates, recreates, or changes a service, so deleted,
 * renamed, and edited services and the retired listings stay as they are.
 * `catalogDepartmentsOnly` limits department seeding to the departments the
 * catalog uses. Returns the number of services created.
 */
export async function seedServiceCatalog(
  prisma: PrismaClient,
  { catalogDepartmentsOnly = false } = {},
) {
  const departments = catalogDepartmentsOnly
    ? DEFAULT_DEPARTMENTS.filter(({ name }) =>
        CATALOG_SERVICES.some((service) => service.departmentName === name),
      )
    : DEFAULT_DEPARTMENTS
  return prisma.$transaction(
    async (tx) => {
      await seedDepartments(tx, departments)
      if (await hasServiceCatalog(tx)) return 0
      return createCatalog(tx, CATALOG_SERVICES)
    },
    { timeout: 30_000 },
  )
}
