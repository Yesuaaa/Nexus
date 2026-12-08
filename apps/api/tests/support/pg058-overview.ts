import type {
  PrismaClient,
  ServiceRequestStatus,
} from "../../src/generated/prisma/client.js"
import { seedPg057 } from "./pg057-inbox.js"

export const expectedHeadA = {
  total: 10,
  statusCounts: {
    SUBMITTED: 3,
    UNDER_REVIEW: 1,
    ACTIVATED: 1,
    CONCLUDED: 1,
    AWAITING_CLIENT_INFO: 1,
    READY_FOR_QUOTATION: 1,
    CLOSED: 1,
    CANCELLED: 1,
  },
  ids: ["m01", "m02", "m03", "m04", "m05"],
}

export const expectedHeadB = {
  total: 3,
  statusCounts: { SUBMITTED: 2, UNDER_REVIEW: 1 },
  ids: ["f01", "f02", "m01"],
}

export async function seedPg058Overview(prisma: PrismaClient, prefix: string) {
  const seed = await seedPg057(prisma, prefix)
  const service = (suffix: string, departmentId: string) =>
    prisma.service.create({
      data: {
        name: `${prefix} ${suffix}`,
        description: "Synthetic offering",
        departments: { connect: { id: departmentId } },
      },
    })
  const sa = await service("A only", seed.departmentA.id)
  const sb = await service("B only", seed.departmentB.id)
  const epoch = Date.parse("2026-11-12T00:30:00Z")
  async function request(
    id: string,
    serviceId: string,
    status: ServiceRequestStatus,
    rank: number,
    accepting?: "A" | "B",
  ) {
    const createdAt = new Date(epoch + (rank - 10) * 86_400_000)
    return prisma.serviceRequest.create({
      data: {
        id: `${prefix}-${id}`,
        referenceNumber: id === "m01" ? null : `${prefix}-ref-${id}`,
        title: `Synthetic ${id}`,
        description: "pg058-private-description",
        projectGoals: "pg058-private-goal",
        projectRequirements: "pg058-private-requirements",
        additionalDetails: "pg058-private-details",
        status,
        createdAt,
        serviceId,
        clientId: id.startsWith("f") ? seed.foreign.id : seed.owner.id,
        acceptedDepartmentId:
          accepting === "A"
            ? seed.departmentA.id
            : accepting === "B"
              ? seed.departmentB.id
              : null,
        acceptedById:
          accepting === "A"
            ? seed.headA.id
            : accepting === "B"
              ? seed.headB.id
              : null,
        acceptedAt: accepting ? createdAt : null,
      },
    })
  }
  await request("m01", seed.shared.id, "SUBMITTED", 10)
  await request("m02", sa.id, "SUBMITTED", 9)
  await request("m03", sa.id, "UNDER_REVIEW", 9, "A")
  await request("m04", sb.id, "ACTIVATED", 8, "A")
  await request("m05", sa.id, "CONCLUDED", 7, "A")
  await request("m06", sa.id, "AWAITING_CLIENT_INFO", 6, "A")
  await request("m07", sa.id, "READY_FOR_QUOTATION", 5, "A")
  await request("m08", sa.id, "CLOSED", 4)
  await request("m09", sa.id, "CANCELLED", 3)
  await request("m10", sa.id, "SUBMITTED", 2)
  await request("f01", seed.shared.id, "UNDER_REVIEW", 12, "B")
  await request("f02", sb.id, "SUBMITTED", 11)
  return { ...seed, sa, sb, request, prefix }
}
