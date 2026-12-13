import type { Prisma, ProjectStatus } from "../../generated/prisma/client.js"
import { readWorkPlan, workPlanVersion } from "./templates.js"
import {
  type StaffContext,
  terminalProjectStatuses,
} from "./workspace-access.js"
import { activityTypes } from "./workspace-activity.js"
import {
  currentRecordReview,
  recordReviewSelect,
} from "../projects/deliverable-reviews.js"
import {
  canReleaseDeliverables,
  isDeliverableReadyToSend,
} from "./deliverable-access.js"

export const projectInclude = {
  client: { select: { id: true, fullName: true } },
  internalChat: { select: { id: true } },
  request: {
    select: {
      id: true,
      title: true,
      referenceNumber: true,
      acceptedDepartmentId: true,
      workflow: { select: { state: true } },
      service: { select: { name: true } },
    },
  },
  milestones: {
    select: {
      id: true,
      title: true,
      description: true,
      expectedFileType: true,
      deliveryStatus: true,
      rejectionReason: true,
      reviewedAt: true,
      sentToClientAt: true,
      workflowFileId: true,
      recordSentAt: true,
      clientReviews: {
        where: { recordSentAt: { not: null } },
        select: recordReviewSelect,
      },
      updatedAt: true,
      workflowFile: {
        select: {
          id: true,
          name: true,
          mimeType: true,
          size: true,
          uploaderId: true,
          createdAt: true,
          clientVisible: true,
          deliverableSubmission: { select: { status: true } },
          clientDeliverableReviews: {
            select: {
              milestoneId: true,
              clientId: true,
              status: true,
              note: true,
              createdAt: true,
            },
          },
        },
      },
      completedAt: true,
    },
    orderBy: [{ displayOrder: "asc" as const }, { id: "asc" as const }],
  },
  staff: {
    select: {
      approvedAt: true,
      isTeamLead: true,
      employee: {
        select: {
          id: true,
          fullName: true,
          userId: true,
          departmentId: true,
          position: true,
          status: true,
          profileSpecialties: true,
          user: {
            select: { role: true, isActive: true, accountDeletedAt: true },
          },
        },
      },
    },
  },
  workspaceGroup: {
    select: { id: true, name: true, structure: true, updatedAt: true },
  },
} satisfies Prisma.ProjectInclude

type WorkspaceProject = Prisma.ProjectGetPayload<{
  include: typeof projectInclude
}>

function summarizeStatus(projects: WorkspaceProject[]): ProjectStatus {
  if (projects.some(({ status }) => status === "CLIENT_REVIEW"))
    return "CLIENT_REVIEW"
  if (projects.some(({ status }) => status === "IN_PROGRESS"))
    return "IN_PROGRESS"
  if (projects.some(({ status }) => status === "ON_HOLD")) return "ON_HOLD"
  if (projects.some(({ status }) => status === "PLANNED")) return "PLANNED"
  // Cancelled services do not count once the others are finished.
  if (projects.some(({ status }) => status === "COMPLETED")) return "COMPLETED"
  return "CANCELLED"
}

// Matches the review rule in deliverable-access.ts: a lead who lost their
// active staff login no longer holds back the Department Head.
function isCurrentStaff({
  status,
  user,
}: WorkspaceProject["staff"][number]["employee"]) {
  return (
    status === "ACTIVE" &&
    user?.role === "STAFF" &&
    user.isActive &&
    !user.accountDeletedAt
  )
}

function projectWorkstream(
  project: WorkspaceProject,
  includePlan: boolean,
  context: StaffContext,
) {
  const plan = readWorkPlan(project.workPlan)
  const tasks =
    plan?.phases.flatMap(({ tasks: phaseTasks }) => phaseTasks) ?? []
  const assignment = project.staff.find(
    ({ employee }) =>
      employee.userId === context.id && isCurrentStaff(employee),
  )
  const isTeamLead = assignment?.isTeamLead === true
  const canRelease =
    Boolean(project.request?.workflow) &&
    ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status) &&
    canReleaseDeliverables(assignment, project.staff.length)
  return {
    id: project.id,
    requestId: project.request?.id ?? null,
    name: project.name,
    description: project.description,
    serviceName: project.request?.service.name ?? "Custom project",
    referenceNumber: project.request?.referenceNumber ?? null,
    workflowState: project.request?.workflow?.state ?? null,
    status: project.status,
    startDate: project.startDate,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    templateKey: project.templateKey,
    taskCount: tasks.length,
    completedTaskCount: tasks.filter(({ status }) => status === "DONE").length,
    plan: includePlan ? plan : undefined,
    planVersion: includePlan ? workPlanVersion(project.workPlan) : undefined,
    milestones: project.milestones.map(
      ({ workflowFile, recordSentAt, clientReviews, ...milestone }) => {
        const recordReview = currentRecordReview(
          recordSentAt,
          project.client.id,
          clientReviews,
        )
        const review = workflowFile
          ? workflowFile.clientVisible &&
            workflowFile.clientDeliverableReviews.find(
              ({ milestoneId, clientId }) =>
                milestoneId === milestone.id && clientId === project.client.id,
            )
          : recordReview
        return {
          ...milestone,
          workflowFile: workflowFile && {
            id: workflowFile.id,
            name: workflowFile.name,
            mimeType: workflowFile.mimeType,
            size: workflowFile.size,
            uploaderId: workflowFile.uploaderId,
            createdAt: workflowFile.createdAt,
            clientVisible: workflowFile.clientVisible,
          },
          canSendToClient:
            canRelease &&
            isDeliverableReadyToSend(
              milestone.deliveryStatus,
              workflowFile,
              project.staff.length === 1,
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
    ),
    isTeamLead,
    hasTeamLead: project.staff.some(
      ({ employee, isTeamLead }) => isTeamLead && isCurrentStaff(employee),
    ),
    isDepartmentHead: Boolean(
      project.request?.acceptedDepartmentId &&
      context.headDepartmentIds.includes(project.request.acceptedDepartmentId),
    ),
    canReviewDeliverables:
      isTeamLead ||
      Boolean(
        project.request?.acceptedDepartmentId &&
        context.headDepartmentIds.includes(
          project.request.acceptedDepartmentId,
        ),
      ),
    staff: project.staff.map(({ employee, approvedAt, isTeamLead }) => {
      const {
        userId: _userId,
        user: _user,
        departmentId: _departmentId,
        ...safeEmployee
      } = employee
      void _userId
      void _user
      void _departmentId
      return { ...safeEmployee, approvedAt, isTeamLead }
    }),
    canUploadDeliverables: Boolean(assignment),
    staffChatId:
      assignment &&
      project.request?.acceptedDepartmentId &&
      assignment.employee.departmentId === project.request.acceptedDepartmentId
        ? (project.internalChat?.id ?? null)
        : null,
  }
}

export async function activityCounts(
  tx: Prisma.TransactionClient,
  projects: WorkspaceProject[],
) {
  const requestIds = projects.flatMap(({ requestId }) =>
    requestId ? [requestId] : [],
  )
  if (!requestIds.length) return new Map<string, number>()
  const grouped = await tx.workflowEvent.groupBy({
    by: ["requestId"],
    where: { requestId: { in: requestIds }, type: { in: [...activityTypes] } },
    _count: { _all: true },
  })
  return new Map(
    grouped.map(({ requestId, _count }) => [requestId, _count._all]),
  )
}

export function workspaceRows(
  projects: WorkspaceProject[],
  counts: Map<string, number>,
  context: StaffContext,
  mixedGroupIds: Set<string>,
  includePlan = false,
) {
  const buckets = new Map<string, WorkspaceProject[]>()
  for (const project of projects) {
    const key = project.workspaceGroupId ?? `project:${project.id}`
    const bucket = buckets.get(key) ?? []
    bucket.push(project)
    buckets.set(key, bucket)
  }
  return [...buckets.values()].map((groupProjects) => {
    const first = groupProjects[0]
    const group = first.workspaceGroup
    const mixed = Boolean(group && mixedGroupIds.has(group.id))
    const requestIds = groupProjects.flatMap(({ requestId }) =>
      requestId ? [requestId] : [],
    )
    const activityCount = requestIds.reduce(
      (sum, requestId) => sum + (counts.get(requestId) ?? 0),
      0,
    )
    const updatedAt = groupProjects.reduce(
      (latest, project) =>
        project.updatedAt > latest ? project.updatedAt : latest,
      (mixed ? undefined : group?.updatedAt) ?? first.updatedAt,
    )
    const canManage = groupProjects.every(({ request }) =>
      Boolean(
        request?.acceptedDepartmentId &&
        context.headDepartmentIds.includes(request.acceptedDepartmentId),
      ),
    )
    return {
      id: group?.id ?? first.id,
      rowId: group ? `group:${group.id}` : `ungrouped-project:${first.id}`,
      kind: group ? ("group" as const) : ("ungrouped-project" as const),
      name: group?.name ?? first.name,
      structure: group?.structure ?? "SEPARATE",
      status: summarizeStatus(groupProjects),
      client: first.client,
      updatedAt,
      activityCount,
      canCreate: context.canCreate,
      canManage,
      canRename:
        canManage &&
        !mixed &&
        groupProjects.some(
          ({ status }) => !terminalProjectStatuses.includes(status),
        ),
      workstreams: groupProjects.map((project) => ({
        ...projectWorkstream(project, includePlan, context),
        canAssign: Boolean(
          project.request?.acceptedDepartmentId &&
          context.headDepartmentIds.includes(
            project.request.acceptedDepartmentId,
          ),
        ),
        canReviewRequests: Boolean(
          project.request?.acceptedDepartmentId &&
          context.headDepartmentIds.includes(
            project.request.acceptedDepartmentId,
          ),
        ),
      })),
    }
  })
}
