import type { Prisma } from "../../generated/prisma/client.js"
import { lockRows } from "../../shared/db/locks.js"
import { HttpError } from "../../shared/http-error.js"
import { hasProjectConsultations } from "../project-conversations/project-consultation-schema.js"
import {
  consultationCalendarWhere,
  meetingCalendarWhere,
  projectConsultationCalendarWhere,
} from "./calendar.queries.js"

export async function requireAvailableAppointmentTime(
  tx: Prisma.TransactionClient,
  appointment: {
    clientId: string
    headId: string
    conversationId: string | null
    startsAt: Date
    endsAt: Date
    exclude?: {
      type: "consultation" | "meeting" | "project-consultation"
      id: string
    }
  },
): Promise<void> {
  const { clientId, headId, conversationId, startsAt, endsAt, exclude } =
    appointment
  // All appointment writes take these locks in the same order.
  await lockRows(tx, "RequestConversation", conversationId)
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"client-schedule:" + clientId}, 0))`
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"head-schedule:" + headId}, 0))`
  const projectConsultationsAvailable = await hasProjectConsultations(tx)

  const scopes = [
    { kind: "CLIENT", userId: clientId },
    { kind: "HEAD", userId: headId },
  ] as const
  for (const scope of scopes) {
    const filter = {
      scope,
      period: { from: startsAt, until: endsAt },
      scheduledOnly: true,
    }
    const consultation = await tx.workflowConsultation.findFirst({
      where: {
        ...consultationCalendarWhere(filter),
        ...(exclude?.type === "consultation"
          ? { id: { not: exclude.id } }
          : {}),
      },
      select: { id: true },
    })
    if (
      consultation ||
      (await tx.conversationMeeting.findFirst({
        where: {
          ...meetingCalendarWhere(filter),
          ...(exclude?.type === "meeting" ? { id: { not: exclude.id } } : {}),
        },
        select: { id: true },
      })) ||
      (projectConsultationsAvailable &&
        (await tx.projectConsultation.findFirst({
          where: {
            ...projectConsultationCalendarWhere(filter),
            ...(exclude?.type === "project-consultation"
              ? { id: { not: exclude.id } }
              : {}),
          },
          select: { id: true },
        })))
    ) {
      throw new HttpError(
        409,
        scope.kind === "CLIENT"
          ? "The client already has an appointment during this time. Choose another time."
          : "You already have an appointment during this time. Choose another time.",
      )
    }
  }
}
