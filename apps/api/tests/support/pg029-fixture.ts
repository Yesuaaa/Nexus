import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

export const stamp = new Date("2026-11-14T08:00:00Z")
export const oversight = "/api/administrative-conversations"

export async function seedOversight(prisma: PrismaClient) {
  const user = (name: string, role: "SUPERADMIN" | "USER" | "ADMIN") =>
    prisma.user.create({
      data: {
        fullName: name,
        email: name.toLowerCase().replaceAll(" ", "-") + "@example.test",
        role,
        passwordHash: "synthetic",
      },
    })
  const reader = await user("Fixture Reader", "SUPERADMIN")
  const denied = await user("Fixture Denied", "ADMIN")
  const client = await user("Fixture Client", "USER")
  const department = await prisma.department.create({
    data: { name: "Fixture Department" },
  })
  const service = await prisma.service.create({
    data: { name: "Fixture Service", description: "Synthetic" },
  })
  const thread = await prisma.requestConversation.create({
    data: {
      clientId: client.id,
      departmentId: department.id,
      updatedAt: stamp,
    },
  })
  const booking = await prisma.serviceRequest.create({
    data: {
      title: "Fixture Booking",
      serviceId: service.id,
      clientId: client.id,
      conversationId: thread.id,
      acceptedDepartmentId: department.id,
      createdAt: stamp,
    },
  })
  const project = await prisma.project.create({
    data: {
      name: "Fixture Project",
      status: "IN_PROGRESS",
      startDate: stamp,
      updatedAt: stamp,
      clientId: client.id,
      requestId: booking.id,
    },
  })
  await prisma.serviceRequestMessage.create({
    data: {
      conversationId: thread.id,
      senderId: client.id,
      body: "PG029-PRIVATE-SENTINEL",
      clientMessageId: "00000000-0000-4000-8000-000000000029",
      createdAt: stamp,
    },
  })
  const session = await issueSession(reader)
  const snapshot = async () => ({
    threads: await prisma.requestConversation.findMany({
      orderBy: { id: "asc" },
    }),
    bookings: await prisma.serviceRequest.findMany({ orderBy: { id: "asc" } }),
    projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
    messages: await prisma.serviceRequestMessage.findMany({
      orderBy: { id: "asc" },
    }),
    projectReads: await prisma.projectConversationRead.findMany({
      orderBy: [{ projectId: "asc" }, { userId: "asc" }],
    }),
  })
  return {
    reader,
    denied,
    client,
    department,
    service,
    thread,
    project,
    booking,
    session,
    snapshot,
  }
}

export function oversightGet(origin: string, token: string, suffix = "") {
  return fetch(origin + oversight + suffix, {
    headers: { authorization: "Bearer " + token },
    signal: AbortSignal.timeout(15_000),
  })
}
