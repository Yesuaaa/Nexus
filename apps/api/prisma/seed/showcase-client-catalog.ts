import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { assertShowcaseRealtimeDisabled } from "../demo-seed/showcase-realtime.js"

const offerings = [
  {
    key: "brand",
    name: "Brand Identity Workshop",
    description:
      "Plan a visual identity and agree on the direction for your first campaign.",
    features: ["Discovery call", "Visual direction board", "Brand checklist"],
    amount: "18000.00",
  },
  {
    key: "photography",
    name: "Product Photography",
    description:
      "Prepare a shot list and produce edited photos for a sample product launch.",
    features: ["Shot list", "Studio session", "Edited product photos"],
    amount: "24000.00",
  },
  {
    key: "campaign",
    name: "Campaign Planning",
    description:
      "Map out a launch campaign, including its audience, channels, and milestones.",
    features: ["Audience brief", "Channel plan", "Launch calendar"],
    amount: "15000.00",
  },
]

export async function seedShowcaseClientCatalog(prisma: PrismaClient) {
  return prisma.$transaction(async (tx) => {
    await assertShowcaseRealtimeDisabled(tx)
    const department = await tx.department.findUniqueOrThrow({
      where: { id: "showcase-bootstrap-department" },
    })
    for (const offering of offerings) {
      const id = "showcase-client-service-" + offering.key
      const service = await tx.service.upsert({
        where: { id },
        update: {},
        create: {
          id,
          name: offering.name,
          description: offering.description,
          requiresConsultation: true,
          requiresAgreement: false,
          requiresPayment: false,
          consultationNotes:
            "Bring a short project brief to the discovery call.",
          clientRequirements: ["Share a project goal and preferred timeline."],
          departments: { connect: { id: department.id } },
          keyBenefits: {
            create: [
              { title: "Project discovery", description: offering.description },
            ],
          },
          packages: {
            create: [
              {
                name: "Standard",
                description: offering.description,
                includedFeatures: offering.features,
                pricingModel: "FIXED",
                currency: "PHP",
                amount: offering.amount,
                isRecommended: true,
              },
            ],
          },
        },
        include: { departments: true, packages: true },
      })
      if (
        !service.isActive ||
        service.name !== offering.name ||
        !service.requiresConsultation ||
        service.requiresPayment ||
        !service.departments.some(({ id }) => id === department.id) ||
        !service.packages.some(
          ({ isActive, name }) => isActive && name === "Standard",
        )
      )
        throw new Error(
          "The existing showcase service differs from the client catalog fixture",
        )
    }
  })
}
