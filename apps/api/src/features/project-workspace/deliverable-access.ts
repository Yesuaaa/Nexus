import type {
  Prisma,
  ProjectDeliverableStatus,
  ProjectDeliverableSubmissionStatus,
} from "../../generated/prisma/client.js"
import { activeStaff } from "../../shared/query/accounts.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import {
  currentRecordReview,
  recordReviewSelect,
} from "../projects/deliverable-reviews.js"
import {
  getStaffContext,
  scopedProjectForEdit,
  type StaffContext,
} from "./workspace-access.js"

const projectDeliverableSelect = {
  id: true,
  title: true,
  description: true,
  expectedFileType: true,
  deliveryStatus: true,
  rejectionReason: true,
  reviewedAt: true,
  sentToClientAt: true,
  workflowFileId: true,
  updatedAt: true,
  completedAt: true,
  workflowFile: {
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      uploaderId: true,
      createdAt: true,
      clientVisible: true,
    },
  },
} satisfies Prisma.ProjectMilestoneSelect

export function canReleaseDeliverables(
  assignment: { isTeamLead: boolean } | null | undefined,
  assignmentCount: number,
) {
  return Boolean(assignment && (assignmentCount === 1 || assignment.isTeamLead))
}

export function isDeliverableReadyToSend(
  status: ProjectDeliverableStatus,
  file: {
    deliverableSubmission: { status: ProjectDeliverableSubmissionStatus } | null
  } | null,
  isSolo: boolean,
  recordNeedsRevision = false,
) {
  if (!file)
    return (
      status === "NOT_SUBMITTED" ||
      (status === "SENT_TO_CLIENT" && recordNeedsRevision)
    )
  const submissionStatus = file.deliverableSubmission?.status
  return (
    (status === "APPROVED" &&
      (!submissionStatus || submissionStatus === "APPROVED")) ||
    (status === "IN_REVIEW" &&
      (submissionStatus === "IN_REVIEW" ||
        (isSolo && submissionStatus === "ESCALATED")))
  )
}

export async function projectChatDeliverables(
  tx: Prisma.TransactionClient,
  projectId: string,
  clientId: string,
  canShare: boolean,
  isSolo: boolean,
) {
  const milestones = await tx.projectMilestone.findMany({
    where: { projectId },
    select: {
      id: true,
      title: true,
      description: true,
      expectedFileType: true,
      deliveryStatus: true,
      workflowFileId: true,
      recordSentAt: true,
      clientReviews: {
        where: { clientId, recordSentAt: { not: null } },
        select: recordReviewSelect,
      },
      workflowFile: {
        select: {
          name: true,
          deliverableSubmission: { select: { status: true } },
          clientDeliverableReviews: {
            where: { clientId },
            select: { status: true, note: true, createdAt: true },
          },
        },
      },
    },
    orderBy: { displayOrder: "asc" },
  })
  return milestones.map(
    ({ workflowFile, clientReviews, recordSentAt, ...milestone }) => {
      const recordReview = currentRecordReview(
        recordSentAt,
        clientId,
        clientReviews,
      )
      const review = workflowFile
        ? workflowFile.clientDeliverableReviews[0]
        : recordReview
      return {
        ...milestone,
        fileName: workflowFile?.name ?? null,
        canSendToClient:
          canShare &&
          isDeliverableReadyToSend(
            milestone.deliveryStatus,
            workflowFile,
            isSolo,
            recordReview?.status === "REVISION_REQUESTED",
          ),
        clientReview:
          milestone.deliveryStatus === "SENT_TO_CLIENT" && review
            ? {
                status: review.status,
                note: review.note,
                createdAt: review.createdAt,
              }
            : null,
      }
    },
  )
}

export async function getProjectDeliverableAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  workspaceId: string,
  projectId: string,
) {
  const context = await getStaffContext(tx, userId)
  const project = await scopedProjectForEdit(
    tx,
    context,
    workspaceId,
    projectId,
  )
  const request = await tx.serviceRequest.findUnique({
    where: { id: project.requestId! },
    select: {
      acceptedDepartmentId: true,
      workflow: { select: { state: true } },
    },
  })
  const isHead = Boolean(
    request?.acceptedDepartmentId &&
    context.headDepartmentIds.includes(request.acceptedDepartmentId),
  )
  const assignment = await tx.projectStaff.findFirst({
    where: {
      projectId: project.id,
      employee: {
        userId,
        status: "ACTIVE",
        user: activeStaff,
      },
    },
    select: { id: true, isTeamLead: true },
  })
  const hasTeamLead = Boolean(
    await tx.projectStaff.findFirst({
      where: {
        projectId: project.id,
        isTeamLead: true,
        employee: { status: "ACTIVE", user: activeStaff },
      },
      select: { id: true },
    }),
  )
  if (!isHead && !assignment)
    throw new ServiceRequestsError(
      403,
      "Only assigned project staff can manage deliverable attachments",
    )
  return {
    context,
    project,
    isHead,
    assignment,
    isTeamLead: assignment?.isTeamLead === true,
    hasTeamLead,
    request,
  }
}

export async function getDeliverableAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  workspaceId: string,
  projectId: string,
  deliverableId: string,
) {
  const access = await getProjectDeliverableAccess(
    tx,
    userId,
    workspaceId,
    projectId,
  )
  const milestone = await tx.projectMilestone.findFirst({
    where: { id: deliverableId, projectId },
    select: projectDeliverableSelect,
  })
  if (!milestone)
    throw new ServiceRequestsError(404, "Project deliverable not found")
  return { ...access, milestone }
}
export function recordDeliverableEvent(
  tx: Prisma.TransactionClient,
  requestId: string,
  deliverableId: string,
  userId: string,
  type: string,
  summary: string,
  internal = true,
) {
  return tx.workflowEvent.create({
    data: {
      requestId,
      entityId: deliverableId,
      actorId: userId,
      type,
      summary,
      internal,
    },
  })
}

export function deliverableInput(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Enter deliverable details")
  return input as Record<string, unknown>
}

export async function projectWorkspaceReviewAccess(
  tx: Prisma.TransactionClient,
  context: StaffContext,
  projectId: string,
  acceptedDepartmentId: string | null,
) {
  const [assignment, activeLead] = await Promise.all([
    tx.projectStaff.findFirst({
      where: {
        projectId,
        employee: {
          userId: context.id,
          status: "ACTIVE",
          user: activeStaff,
        },
      },
      select: { id: true, isTeamLead: true },
    }),
    tx.projectStaff.findFirst({
      where: {
        projectId,
        isTeamLead: true,
        employee: { status: "ACTIVE", user: activeStaff },
      },
      select: { id: true },
    }),
  ])
  return {
    isAssignedStaff: Boolean(assignment),
    isTeamLead: assignment?.isTeamLead === true,
    hasTeamLead: Boolean(activeLead),
    isDepartmentHead: Boolean(
      acceptedDepartmentId &&
      context.headDepartmentIds.includes(acceptedDepartmentId),
    ),
  }
}
