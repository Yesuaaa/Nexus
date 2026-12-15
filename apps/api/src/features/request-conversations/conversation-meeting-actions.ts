import type {
  ConversationMeeting,
  Prisma,
  ProjectConsultation,
} from "../../generated/prisma/client.js"
import { requireAvailableAppointmentTime } from "../projects/appointment-schedule.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import type { parseMeetingAction } from "./conversation-meetings.validation.js"

export const meetingInclude = {
  bookings: {
    select: {
      booking: {
        select: {
          id: true,
          referenceNumber: true,
          service: { select: { name: true } },
        },
      },
    },
    orderBy: { bookingId: "asc" },
  },
} as const satisfies Prisma.ConversationMeetingInclude

export function projectMeetingDto(
  meeting: Omit<ProjectConsultation, "invitationHash">,
) {
  return { ...meeting, conversationId: null, bookings: [] }
}

export async function applyMeetingAction(
  tx: Prisma.TransactionClient,
  meeting: ConversationMeeting | ProjectConsultation | null,
  command: ReturnType<typeof parseMeetingAction>,
  {
    userId,
    clientId,
    isHead,
  }: { userId: string; clientId: string; isHead: boolean },
) {
  if (!meeting) throw new ServiceRequestsError(404, "Meeting not found")
  const projectConsultation = "projectMessageId" in meeting
  if (
    meeting.status !== "SCHEDULED" ||
    (meeting.endsAt <= new Date() && command.type !== "COMPLETE") ||
    meeting.version !== command.expectedVersion
  )
    throw new ServiceRequestsError(
      409,
      "This meeting has changed. Refresh and try again.",
    )
  if (command.type === "REQUEST_RESCHEDULE" ? userId !== clientId : !isHead)
    throw new ServiceRequestsError(
      403,
      "You cannot perform this meeting action",
    )
  const changes: Pick<
    Prisma.ConversationMeetingUpdateInput,
    | "version"
    | "startsAt"
    | "endsAt"
    | "location"
    | "status"
    | "proposedStartsAt"
    | "rescheduleNote"
  > = {
    version: { increment: 1 },
  }
  switch (command.type) {
    case "REQUEST_RESCHEDULE":
      if (meeting.proposedStartsAt)
        throw new ServiceRequestsError(
          409,
          "A reschedule request is already pending",
        )
      changes.proposedStartsAt = command.startsAt
      changes.rescheduleNote = command.note
      break
    case "RESCHEDULE":
      await requireAvailableAppointmentTime(tx, {
        clientId,
        headId: userId,
        conversationId: projectConsultation ? null : meeting.conversationId,
        startsAt: command.startsAt,
        endsAt: command.endsAt,
        exclude: {
          type: projectConsultation ? "project-consultation" : "meeting",
          id: meeting.id,
        },
      })
      changes.startsAt = command.startsAt
      changes.endsAt = command.endsAt
      changes.location = command.location
      changes.proposedStartsAt = null
      changes.rescheduleNote = null
      break
    case "KEEP_SCHEDULE":
      if (!meeting.proposedStartsAt)
        throw new ServiceRequestsError(409, "No reschedule request is pending")
      changes.proposedStartsAt = null
      changes.rescheduleNote = null
      break
    case "COMPLETE":
      if (meeting.startsAt > new Date())
        throw new ServiceRequestsError(
          409,
          "A meeting cannot be completed before it starts",
        )
      changes.status = "COMPLETED"
      changes.proposedStartsAt = null
      changes.rescheduleNote = null
      break
    case "CANCEL":
      changes.status = "CANCELLED"
      changes.proposedStartsAt = null
      changes.rescheduleNote = null
      break
  }
  const where = {
    id: meeting.id,
    version: command.expectedVersion,
    status: "SCHEDULED",
    ...(command.type === "COMPLETE" ? {} : { endsAt: { gt: new Date() } }),
  } as const
  const result = projectConsultation
    ? await tx.projectConsultation.updateMany({ where, data: changes })
    : await tx.conversationMeeting.updateMany({ where, data: changes })
  if (!result.count)
    throw new ServiceRequestsError(
      409,
      "This meeting has changed. Refresh and try again.",
    )
  if (projectConsultation)
    return projectMeetingDto(
      await tx.projectConsultation.findUniqueOrThrow({
        where: { id: meeting.id },
        omit: { invitationHash: true },
      }),
    )
  return tx.conversationMeeting.findUniqueOrThrow({
    where: { id: meeting.id },
    omit: { invitationHash: true },
    include: meetingInclude,
  })
}
