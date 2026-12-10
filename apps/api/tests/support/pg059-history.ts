import { issueSession } from "../../src/features/auth/auth.service.js"
import type {
  PrismaClient,
  Role,
  ServiceRequestStatus,
} from "../../src/generated/prisma/client.js"
import { seedPg057 } from "./pg057-inbox.js"

export const summaryA = {
  total: 12,
  pending: 3,
  inProgress: 4,
  underConsultation: 3,
  activated: 1,
  completed: 2,
  cancelled: 3,
}
export const summaryB = {
  total: 2,
  pending: 1,
  inProgress: 0,
  underConsultation: 0,
  activated: 0,
  completed: 1,
  cancelled: 0,
}
export const summaryEmpty = {
  total: 0,
  pending: 0,
  inProgress: 0,
  underConsultation: 0,
  activated: 0,
  completed: 0,
  cancelled: 0,
}
export const descFirst = [
  "r12",
  "r11",
  "r10",
  "r09",
  "r08",
  "r07",
  "r06",
  "r05",
  "r04",
  "r03",
]
export const descSecond = ["r02", "r01"]
export const ascFirst = [
  "r01",
  "r02",
  "r03",
  "r04",
  "r05",
  "r06",
  "r07",
  "r08",
  "r09",
  "r10",
]
export const ascSecond = ["r11", "r12"]

export async function seedPg059History(prisma: PrismaClient, prefix: string) {
  const common = await seedPg057(prisma, prefix)
  async function actor(suffix: string, role: Role) {
    const user = await prisma.user.create({
      data: {
        id: `${prefix}-${suffix}`,
        email: `${prefix}-${suffix}@example.test`,
        role,
        fullName: `Synthetic ${suffix}`,
        passwordHash: "synthetic-unused",
      },
    })
    return { ...user, token: (await issueSession(user)).token }
  }
  const empty = await actor("empty", "USER")
  const staff = await actor("staff", "STAFF")
  const superadmin = await actor("superadmin", "SUPERADMIN")
  const ownerConversation = await prisma.requestConversation.create({
    data: { clientId: common.owner.id, departmentId: common.departmentA.id },
  })
  const foreignConversation = await prisma.requestConversation.create({
    data: { clientId: common.foreign.id, departmentId: common.departmentB.id },
  })
  const associatedPackage = await prisma.servicePackage.create({
    data: {
      serviceId: common.shared.id,
      name: "relation-only-marker",
      description: "Synthetic package",
      pricingModel: "FIXED",
      amount: "25000.00",
    },
  })
  const statuses: ServiceRequestStatus[] = [
    "SUBMITTED",
    "UNDER_REVIEW",
    "ACTIVATED",
    "AWAITING_CLIENT_INFO",
    "READY_FOR_QUOTATION",
    "CONCLUDED",
    "CLOSED",
    "CANCELLED",
    "SUBMITTED",
    "SUBMITTED",
    "CONCLUDED",
    "CLOSED",
  ]
  for (const [offset, status] of statuses.entries()) {
    const index = offset + 1
    const suffix = `r${String(index).padStart(2, "0")}`
    const date = new Date(Date.UTC(2026, 10, index === 11 ? 12 : index))
    await prisma.serviceRequest.create({
      data: {
        id: `${prefix}-${suffix}`,
        clientId: common.owner.id,
        serviceId: common.shared.id,
        title: `Synthetic ${suffix}`,
        referenceNumber: `${prefix}-ref-${suffix}`,
        status,
        createdAt: date,
        packageId: index === 2 ? associatedPackage.id : null,
        packageName:
          index === 2 ? "snapshot-unique-marker" : "Standard service",
        projectGoals: "Synthetic owner goals",
        ...(index === 2
          ? {
              acceptedDepartmentId: common.departmentA.id,
              acceptedById: common.headA.id,
              acceptedAt: date,
              conversationId: ownerConversation.id,
            }
          : {}),
      },
    })
  }
  await prisma.serviceRequest.createMany({
    data: [
      {
        id: `${prefix}-b01`,
        clientId: common.foreign.id,
        serviceId: common.shared.id,
        title: "foreign-only-marker",
        status: "SUBMITTED",
      },
      {
        id: `${prefix}-b02`,
        clientId: common.foreign.id,
        serviceId: common.shared.id,
        title: "Synthetic foreign",
        status: "CONCLUDED",
        acceptedDepartmentId: common.departmentB.id,
        acceptedById: common.headB.id,
        acceptedAt: new Date("2026-11-12T00:00:00Z"),
        conversationId: foreignConversation.id,
      },
    ],
  })
  const requestId = (suffix: string) => `${prefix}-${suffix}`
  return {
    ...common,
    empty,
    staff,
    superadmin,
    ownerConversation,
    foreignConversation,
    prefix,
    requestId,
  }
}
