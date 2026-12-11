import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import {
  activeAccount,
  activeDepartmentHead,
  activeStaff,
} from "../../shared/query/accounts.js"
import { appendEvent } from "../request-workflow/workflow.access.js"
import {
  auditLabel,
  projectAuditStatus,
} from "../project-management-logs/events.js"
import { writeProjectLog } from "../project-management-logs/writer.js"
import { finishLoggedRequest } from "../service-operation-logs/request-status-log.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { requireSettledInvoiceCheckouts } from "../request-workflow/workflow-cancellation.js"
import { lockRows, lockServiceRequest } from "../../shared/db/locks.js"
import {
  deliverablePaymentRequired,
  readSentDeliverableReviews,
  sentDeliverableWhere,
} from "./deliverable-reviews.js"

export const clientProjectScope = (
  userId: string,
): Prisma.ProjectWhereInput => ({
  clientId: userId,
  client: { ...activeAccount, role: "USER" },
  OR: [
    { requestId: { not: null }, startDate: { not: null } },
    { requestId: null, status: { not: "PLANNED" } },
  ],
})

const deliverableFileSelect = {
  id: true,
  name: true,
  mimeType: true,
  size: true,
  createdAt: true,
} satisfies Prisma.WorkflowFileSelect

// While staff prepare the version a client asked for, the client keeps the
// version they returned, so the deliverable does not drop off their project.
const clientDeliverableWhere = (
  userId: string,
): Prisma.ProjectMilestoneWhereInput => ({
  OR: [
    sentDeliverableWhere,
    {
      deliveryStatus: { not: "SENT_TO_CLIENT" },
      clientReviews: {
        some: {
          clientId: userId,
          status: "REVISION_REQUESTED",
          OR: [
            { workflowFile: { clientVisible: true } },
            { workflowFileId: null, recordSentAt: { not: null } },
          ],
        },
      },
    },
  ],
})

function contributorScope(
  userId: string,
  projectId: string,
): Prisma.ProjectWhereInput {
  return {
    OR: [
      {
        request: {
          acceptedDepartment: activeDepartmentHead(userId),
        },
      },
      {
        staff: {
          some: {
            employee: {
              userId,
              status: "ACTIVE",
              user: activeStaff,
              department: {
                acceptedServiceRequests: {
                  some: { project: { id: projectId } },
                },
              },
            },
          },
        },
      },
    ],
  }
}

function visibleScope(
  userId: string,
  projectId: string,
): Prisma.ProjectWhereInput {
  return {
    OR: [
      {
        clientId: userId,
        client: { ...activeAccount, role: "USER" },
        OR: [
          { requestId: null, status: { not: "PLANNED" } },
          { requestId: { not: null }, startDate: { not: null } },
        ],
      },
      contributorScope(userId, projectId),
    ],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value))
}

function projectTaskProgress(workPlan: unknown) {
  const phases =
    isRecord(workPlan) && Array.isArray(workPlan.phases) ? workPlan.phases : []
  const tasks = phases.flatMap((phase) =>
    isRecord(phase) && Array.isArray(phase.tasks)
      ? phase.tasks.filter(isRecord)
      : [],
  )
  return {
    completed: tasks.filter((task) => task.status === "DONE").length,
    total: tasks.length,
  }
}

const visibleProjectAssignment = {
  employee: { status: "ACTIVE", user: activeStaff },
} as const

const clientProjectStaff = {
  where: visibleProjectAssignment,
  orderBy: [{ isTeamLead: "desc" }, { id: "asc" }],
  take: 3,
  select: { isTeamLead: true, employee: { select: { fullName: true } } },
} satisfies Prisma.Project$staffArgs

function projectMemberInitials(name: string) {
  return name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase()
}

export async function getProject(userId: string, id: string) {
  return getPrisma()!.$transaction(
    async (tx) => {
      const project = await tx.project.findFirst({
        where: { id, ...visibleScope(userId, id) },
        select: {
          id: true,
          clientId: true,
          name: true,
          description: true,
          status: true,
          startDate: true,
          createdAt: true,
          workPlan: true,
          templateKey: true,
          workspaceGroupId: true,
          request: {
            select: {
              id: true,
              referenceNumber: true,
              service: { select: { name: true } },
            },
          },
          milestones: {
            select: {
              id: true,
              title: true,
              completedAt: true,
              deliveryStatus: true,
              sentToClientAt: true,
            },
            orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
          },
        },
      })
      if (!project) throw new ServiceRequestsError(404, "Project not found")
      const isClient = project.clientId === userId
      const canManage = Boolean(
        await tx.project.count({
          where: { id, ...contributorScope(userId, id) },
        }),
      )
      const canReviewChanges = Boolean(
        await tx.project.count({
          where: {
            id,
            request: {
              acceptedDepartment: activeDepartmentHead(userId),
            },
          },
        }),
      )
      const sharedMilestones = isClient
        ? await tx.projectMilestone.findMany({
            where: { projectId: id, ...clientDeliverableWhere(userId) },
            select: {
              id: true,
              title: true,
              description: true,
              expectedFileType: true,
              deliveryStatus: true,
              sentToClientAt: true,
              workflowFile: { select: deliverableFileSelect },
              clientReviews: {
                where: {
                  clientId: userId,
                  OR: [
                    { workflowFile: { clientVisible: true } },
                    { workflowFileId: null, recordSentAt: { not: null } },
                  ],
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: 1,
                select: {
                  status: true,
                  note: true,
                  workflowFileId: true,
                  recordSentAt: true,
                  createdAt: true,
                  workflowFile: { select: deliverableFileSelect },
                },
              },
            },
            orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
          })
        : []
      const deliverables = sharedMilestones.map(
        ({ deliveryStatus, workflowFile, clientReviews, ...milestone }) => ({
          ...milestone,
          workflowFile:
            deliveryStatus === "SENT_TO_CLIENT"
              ? workflowFile
              : (clientReviews[0]?.workflowFile ?? null),
          clientReviews: clientReviews.map(
            ({ workflowFile: _reviewedFile, recordSentAt, ...review }) => {
              void _reviewedFile
              return recordSentAt ? { ...review, recordSentAt } : review
            },
          ),
        }),
      )
      const changeRequests =
        isClient || canReviewChanges
          ? await tx.projectChangeRequest.findMany({
              where: { projectId: id },
              select: {
                id: true,
                kind: true,
                details: true,
                status: true,
                responseNote: true,
                createdAt: true,
                reviewedAt: true,
                requestedBy: { select: { fullName: true } },
              },
              orderBy: { createdAt: "desc" },
            })
          : []
      const notes = isClient
        ? await tx.projectNoteRevision.findMany({
            where: {
              note: { projectId: id },
              status: "APPROVED",
              clientVisible: true,
            },
            select: {
              id: true,
              content: true,
              submittedAt: true,
              reviewedAt: true,
              author: { select: { fullName: true } },
            },
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
          })
        : []
      const team = isClient
        ? await tx.project.findUnique({
            where: { id },
            select: {
              staff: clientProjectStaff,
              _count: {
                select: { staff: { where: visibleProjectAssignment } },
              },
            },
          })
        : null
      const isWorkspaceManaged = Boolean(
        project.templateKey || project.workspaceGroupId,
      )
      const {
        clientId: _clientId,
        workPlan,
        templateKey: _templateKey,
        workspaceGroupId: _workspaceGroupId,
        ...safeProject
      } = project
      void _clientId
      void _templateKey
      void _workspaceGroupId
      const progress = projectTaskProgress(workPlan)
      return {
        ...safeProject,
        workspaceManaged: isWorkspaceManaged,
        milestones: isClient ? [] : project.milestones,
        progress,
        canManage:
          !isWorkspaceManaged &&
          canManage &&
          ["IN_PROGRESS", "CLIENT_REVIEW"].includes(project.status),
        canReviewChanges,
        deliverables,
        deliverablePaymentRequired:
          isClient && sharedMilestones.length > 0
            ? await deliverablePaymentRequired(tx, project.request?.id ?? null)
            : false,
        changeRequests,
        notes,
        ...(team && {
          team: {
            memberCount: team._count.staff,
            memberInitials: team.staff.map(({ employee }) =>
              projectMemberInitials(employee.fullName),
            ),
            leadInitials: team.staff[0]?.isTeamLead
              ? projectMemberInitials(team.staff[0].employee.fullName)
              : null,
          },
        }),
      }
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function listClientProjects(userId: string) {
  return getPrisma()!.$transaction(
    async (tx) => {
      const account = await tx.user.findFirst({
        where: { id: userId, ...activeAccount, role: "USER" },
        select: { id: true },
      })
      if (!account)
        throw new ServiceRequestsError(403, "Client project access required")
      const projects = await tx.project.findMany({
        where: clientProjectScope(userId),
        select: {
          id: true,
          name: true,
          description: true,
          status: true,
          startDate: true,
          updatedAt: true,
          workPlan: true,
          staff: clientProjectStaff,
          request: {
            select: {
              id: true,
              referenceNumber: true,
              service: { select: { name: true } },
            },
          },
          _count: {
            select: {
              staff: { where: visibleProjectAssignment },
              milestones: { where: clientDeliverableWhere(userId) },
            },
          },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      })
      return projects.map(({ workPlan, staff, _count, ...project }) => {
        const progress = projectTaskProgress(workPlan)
        return {
          ...project,
          completedTasks: progress.completed,
          taskCount: progress.total,
          deliverableCount: _count.milestones,
          memberCount: _count.staff,
          memberInitials: staff.map(({ employee }) =>
            projectMemberInitials(employee.fullName),
          ),
        }
      })
    },
    { isolationLevel: "RepeatableRead" },
  )
}

function projectBriefInput(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Enter project brief details")
  const value = input as Record<string, unknown>
  if (typeof value.name !== "string")
    throw new ServiceRequestsError(400, "Enter a project name")
  const name = value.name.trim()
  if (name.length < 2 || name.length > 160)
    throw new ServiceRequestsError(
      400,
      "Project name must be between 2 and 160 characters",
    )
  if (typeof value.description !== "string" || value.description.length > 6000)
    throw new ServiceRequestsError(
      400,
      "Project brief must be 6,000 characters or fewer",
    )
  return { name, description: value.description.trim() || null }
}

export async function updateClientProjectBrief(
  userId: string,
  projectId: string,
  input: unknown,
) {
  const brief = projectBriefInput(input)
  await getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Project", projectId)
    const current = await tx.project.findFirst({
      where: { id: projectId, ...clientProjectScope(userId) },
      select: { id: true, status: true, name: true, description: true },
    })
    if (!current)
      throw new ServiceRequestsError(404, "Active project not found")
    const cancellationPending = await tx.projectChangeRequest.count({
      where: {
        projectId,
        requestedById: userId,
        kind: "CANCELLATION",
        status: "PENDING",
      },
    })
    if (cancellationPending)
      throw new ServiceRequestsError(
        409,
        "Brief updates are paused while the cancellation request is under review",
      )
    if (!["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(current.status))
      throw new ServiceRequestsError(
        409,
        "The brief can no longer be edited for this project",
      )
    await tx.project.update({ where: { id: projectId }, data: brief })
    const descriptionEdited = current.description !== brief.description
    if (current.name !== brief.name || descriptionEdited)
      await writeProjectLog(tx, userId, projectId, "CLIENT_BRIEF_UPDATED", {
        Name: [auditLabel(current.name), auditLabel(brief.name)],
        "Brief edited": [false, descriptionEdited],
      })
  })
  return getProject(userId, projectId)
}

const projectEventSelect = {
  id: true,
  name: true,
  requestId: true,
  request: { select: { workflow: { select: { requestId: true } } } },
} satisfies Prisma.ProjectSelect

/** Records a client's action and notifies the responsible Department Head. */
async function appendClientEvent(
  tx: Prisma.TransactionClient,
  userId: string,
  project: Prisma.ProjectGetPayload<{ select: typeof projectEventSelect }>,
  type: string,
  summary: string,
) {
  // Events belong to a booking workflow; older projects may not have one.
  if (project.requestId && project.request?.workflow)
    await appendEvent(tx, project.requestId, userId, type, summary, project.id)
}

export async function createProjectChangeRequest(
  userId: string,
  projectId: string,
  input: unknown,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Describe the change you need")
  const rawDetails = (input as Record<string, unknown>).details
  if (typeof rawDetails !== "string")
    throw new ServiceRequestsError(400, "Describe the change you need")
  const details = rawDetails.trim()
  if (details.length < 10 || details.length > 4000)
    throw new ServiceRequestsError(
      400,
      "Describe the change in 10 to 4,000 characters",
    )
  await getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Project", projectId)
    const project = await tx.project.findFirst({
      where: { id: projectId, ...clientProjectScope(userId) },
      select: { ...projectEventSelect, status: true },
    })
    if (!project)
      throw new ServiceRequestsError(404, "Active project not found")
    if (!["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status))
      throw new ServiceRequestsError(
        409,
        "Change requests are unavailable for this project",
      )
    const cancellationPending = await tx.projectChangeRequest.count({
      where: {
        projectId,
        requestedById: userId,
        kind: "CANCELLATION",
        status: "PENDING",
      },
    })
    if (cancellationPending)
      throw new ServiceRequestsError(
        409,
        "Change requests are paused while the cancellation request is under review",
      )
    const pending = await tx.projectChangeRequest.count({
      where: {
        projectId,
        requestedById: userId,
        kind: "CHANGE",
        status: "PENDING",
      },
    })
    if (pending)
      throw new ServiceRequestsError(
        409,
        "You already have a change request under review",
      )
    const request = await tx.projectChangeRequest.create({
      data: { projectId, requestedById: userId, kind: "CHANGE", details },
      select: { id: true },
    })
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    })
    await appendClientEvent(
      tx,
      userId,
      project,
      "PROJECT_CHANGE_REQUESTED",
      `The client asked for a change to “${project.name}”. Review the request in Project Workspace.`,
    )
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "CHANGE_REQUEST_SUBMITTED",
      {
        Status: [null, projectAuditStatus("PENDING")],
      },
      { id: request.id },
    )
  })
  return getProject(userId, projectId)
}

export async function createProjectCancellationRequest(
  userId: string,
  projectId: string,
  input: unknown,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Explain why you need to cancel")
  const rawDetails = (input as Record<string, unknown>).details
  if (typeof rawDetails !== "string")
    throw new ServiceRequestsError(400, "Explain why you need to cancel")
  const details = rawDetails.trim()
  if (details.length < 10 || details.length > 2000)
    throw new ServiceRequestsError(
      400,
      "Give a reason between 10 and 2,000 characters",
    )
  await getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Project", projectId)
    const project = await tx.project.findFirst({
      where: { id: projectId, ...clientProjectScope(userId) },
      select: { id: true, name: true, status: true, requestId: true },
    })
    if (!project)
      throw new ServiceRequestsError(404, "Active project not found")
    if (!["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status))
      throw new ServiceRequestsError(
        409,
        "Cancellation requests are unavailable for this project",
      )
    if (!project.requestId)
      throw new ServiceRequestsError(
        409,
        "A Department Head must be assigned before requesting cancellation",
      )
    const pending = await tx.projectChangeRequest.count({
      where: {
        projectId,
        requestedById: userId,
        kind: "CANCELLATION",
        status: "PENDING",
      },
    })
    if (pending)
      throw new ServiceRequestsError(
        409,
        "A cancellation request is already under review",
      )
    const request = await tx.projectChangeRequest.create({
      data: {
        projectId,
        requestedById: userId,
        kind: "CANCELLATION",
        details,
      },
      select: { id: true },
    })
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    })
    await appendEvent(
      tx,
      project.requestId,
      userId,
      "PROJECT_CANCELLATION_REQUESTED",
      `The client requested cancellation of “${project.name}”. Review the request in Project Workspace.`,
      project.id,
    )
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "CANCELLATION_REQUEST_SUBMITTED",
      {
        Status: [null, projectAuditStatus("PENDING")],
      },
      { id: request.id },
    )
  })
  return getProject(userId, projectId)
}

export async function reviewProjectChangeRequest(
  userId: string,
  projectId: string,
  changeRequestId: string,
  input: unknown,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Choose a decision")
  const value = input as Record<string, unknown>
  const decision = value.decision
  const responseNote =
    typeof value.responseNote === "string" ? value.responseNote.trim() : ""
  if (decision !== "ACCEPTED" && decision !== "NOT_APPROVED")
    throw new ServiceRequestsError(400, "Choose whether to accept the request")
  if (decision === "NOT_APPROVED" && responseNote.length < 3)
    throw new ServiceRequestsError(
      400,
      "Give the client a reason before declining the request",
    )
  if (responseNote.length > 2000)
    throw new ServiceRequestsError(
      400,
      "Response must be 2,000 characters or fewer",
    )
  await getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Project", projectId)
    const head = await tx.project.findFirst({
      where: {
        id: projectId,
        request: {
          acceptedDepartment: activeDepartmentHead(userId),
        },
      },
      select: { id: true, status: true },
    })
    if (!head)
      throw new ServiceRequestsError(
        403,
        "Only the responsible Department Head can review this request",
      )
    if (!["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(head.status))
      throw new ServiceRequestsError(
        409,
        "Change requests cannot be reviewed after this project ends",
      )
    const changed = await tx.projectChangeRequest.updateMany({
      where: {
        id: changeRequestId,
        projectId,
        kind: "CHANGE",
        status: "PENDING",
      },
      data: {
        status: decision,
        responseNote: responseNote || null,
        reviewedById: userId,
        reviewedAt: new Date(),
      },
    })
    if (!changed.count)
      throw new ServiceRequestsError(
        409,
        "This change request has already been reviewed",
      )
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: new Date() },
    })
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "CHANGE_REQUEST_REVIEWED",
      {
        Status: [projectAuditStatus("PENDING"), projectAuditStatus(decision)],
      },
      { id: changeRequestId },
    )
  })
  return getProject(userId, projectId)
}

export async function reviewProjectCancellationRequest(
  userId: string,
  projectId: string,
  cancellationRequestId: string,
  input: unknown,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Choose a decision")
  const value = input as Record<string, unknown>
  const decision = value.decision
  const responseNote =
    typeof value.responseNote === "string" ? value.responseNote.trim() : ""
  if (decision !== "ACCEPTED" && decision !== "NOT_APPROVED")
    throw new ServiceRequestsError(400, "Choose whether to approve the request")
  if (decision === "NOT_APPROVED" && responseNote.length < 3)
    throw new ServiceRequestsError(
      400,
      "Give the client a reason before declining the request",
    )
  if (responseNote.length > 2000)
    throw new ServiceRequestsError(
      400,
      "Response must be 2,000 characters or fewer",
    )
  await getPrisma()!.$transaction(async (tx) => {
    // The booking is locked before its project, as in the workspace and
    // billing paths, so its invoice checkouts cannot change under the check.
    const initial = await tx.project.findUnique({
      where: { id: projectId },
      select: { requestId: true },
    })
    await lockServiceRequest(tx, initial?.requestId)
    await lockRows(tx, "Project", projectId)
    const project = await tx.project.findFirst({
      where: {
        id: projectId,
        request: {
          acceptedDepartment: activeDepartmentHead(userId),
        },
      },
      select: { id: true, name: true, status: true, requestId: true },
    })
    if (!project)
      throw new ServiceRequestsError(
        403,
        "Only the responsible Department Head can review this request",
      )
    if (project.requestId !== (initial?.requestId ?? null))
      throw new ServiceRequestsError(
        409,
        "This project changed. Refresh and try again.",
      )
    if (
      decision === "ACCEPTED" &&
      !["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status)
    )
      throw new ServiceRequestsError(
        409,
        "This project can no longer be cancelled",
      )
    const changed = await tx.projectChangeRequest.updateMany({
      where: {
        id: cancellationRequestId,
        projectId,
        kind: "CANCELLATION",
        status: "PENDING",
      },
      data: {
        status: decision,
        responseNote: responseNote || null,
        reviewedById: userId,
        reviewedAt: new Date(),
      },
    })
    if (!changed.count)
      throw new ServiceRequestsError(
        409,
        "This cancellation request has already been reviewed",
      )
    let declinedChanges = 0
    if (decision === "ACCEPTED") {
      // The project keeps its payments, but a held capture can no longer be
      // applied once the request is cancelled.
      if (project.requestId)
        await requireSettledInvoiceCheckouts(tx, [project.requestId])
      await tx.project.update({
        where: { id: projectId },
        data: { status: "CANCELLED", updatedAt: new Date() },
      })
      if (project.requestId) {
        await tx.requestWorkflow.updateMany({
          where: {
            requestId: project.requestId,
            state: { in: ["ACTIVE_PROJECT", "ON_HOLD"] },
          },
          data: { state: "CANCELLED" },
        })
        await finishLoggedRequest(tx, project.requestId, userId, "CANCELLED")
      }
      const declined = await tx.projectChangeRequest.updateMany({
        where: {
          projectId,
          kind: "CHANGE",
          status: "PENDING",
        },
        data: {
          status: "NOT_APPROVED",
          responseNote:
            "This project was cancelled after the client's cancellation request was approved.",
          reviewedById: userId,
          reviewedAt: new Date(),
        },
      })
      declinedChanges = declined.count
    } else {
      await tx.project.update({
        where: { id: projectId },
        data: { updatedAt: new Date() },
      })
    }
    if (project.requestId)
      await appendEvent(
        tx,
        project.requestId,
        userId,
        decision === "ACCEPTED"
          ? "PROJECT_CANCELLATION_APPROVED"
          : "PROJECT_CANCELLATION_DECLINED",
        decision === "ACCEPTED"
          ? `The Department Head approved cancellation of “${project.name}”. The project is now cancelled.`
          : `The Department Head declined the cancellation request for “${project.name}”.`,
        project.id,
      )
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "CANCELLATION_REQUEST_REVIEWED",
      {
        Status: [projectAuditStatus("PENDING"), projectAuditStatus(decision)],
        "Project status": [
          projectAuditStatus(project.status),
          projectAuditStatus(
            decision === "ACCEPTED" ? "CANCELLED" : project.status,
          ),
        ],
        "Pending changes declined": [0, declinedChanges],
      },
      { id: cancellationRequestId },
    )
  })
  return getProject(userId, projectId)
}

export async function reviewClientDeliverable(
  userId: string,
  projectId: string,
  milestoneId: string,
  input: unknown,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ServiceRequestsError(400, "Choose an action for the deliverable")
  const value = input as Record<string, unknown>
  const decision = value.decision
  const note = typeof value.note === "string" ? value.note.trim() : ""
  if (decision !== "APPROVED" && decision !== "REVISION_REQUESTED")
    throw new ServiceRequestsError(
      400,
      "Choose whether to approve or request a revision",
    )
  if (decision === "REVISION_REQUESTED" && note.length < 3)
    throw new ServiceRequestsError(
      400,
      "Enter a reason for the requested revision",
    )
  if (note.length > 2000)
    throw new ServiceRequestsError(
      400,
      "Note must be 2,000 characters or fewer",
    )
  await getPrisma()!.$transaction(async (tx) => {
    const initial = await tx.project.findFirst({
      where: { id: projectId, ...clientProjectScope(userId) },
      select: { requestId: true },
    })
    if (!initial)
      throw new ServiceRequestsError(404, "Active project not found")
    await lockServiceRequest(tx, initial.requestId)
    await lockRows(tx, "Project", projectId)
    const project = await tx.project.findFirst({
      where: { id: projectId, ...clientProjectScope(userId) },
      select: { ...projectEventSelect, status: true },
    })
    if (!project)
      throw new ServiceRequestsError(404, "Active project not found")
    if (project.status === "CANCELLED")
      throw new ServiceRequestsError(
        409,
        "This project is not accepting reviews",
      )
    const milestone = await tx.projectMilestone.findFirst({
      where: {
        id: milestoneId,
        projectId,
        ...sentDeliverableWhere,
      },
      select: {
        id: true,
        workflowFileId: true,
        recordSentAt: true,
        title: true,
      },
    })
    if (!milestone)
      throw new ServiceRequestsError(404, "Shared deliverable not found")
    if (
      value.recordSentAt !== undefined &&
      value.recordSentAt !== milestone.recordSentAt?.toISOString()
    )
      throw new ServiceRequestsError(
        409,
        "This deliverable was sent again. Refresh before reviewing it.",
      )
    if (
      value.expectedWorkflowFileId !== undefined &&
      value.expectedWorkflowFileId !== milestone.workflowFileId
    )
      throw new ServiceRequestsError(
        409,
        "This deliverable was sent again. Refresh before reviewing it.",
      )
    const review = await tx.projectDeliverableClientReview.createMany({
      data: {
        milestoneId,
        workflowFileId: milestone.workflowFileId,
        recordSentAt: milestone.workflowFileId ? null : milestone.recordSentAt,
        clientId: userId,
        status: decision,
        note: note || null,
      },
      skipDuplicates: true,
    })
    if (!review.count)
      throw new ServiceRequestsError(
        409,
        "You have already reviewed this version of the deliverable",
      )
    const reviewFinished =
      project.status === "CLIENT_REVIEW" &&
      (decision === "REVISION_REQUESTED" ||
        (await readSentDeliverableReviews(tx, projectId, userId)).every(
          Boolean,
        ))
    await tx.project.update({
      where: { id: projectId },
      data: {
        ...(reviewFinished ? { status: "IN_PROGRESS" } : {}),
        updatedAt: new Date(),
      },
    })
    await appendClientEvent(
      tx,
      userId,
      project,
      decision === "APPROVED"
        ? "PROJECT_DELIVERABLE_CLIENT_APPROVED"
        : "PROJECT_DELIVERABLE_REVISION_REQUESTED",
      decision === "APPROVED"
        ? `The client approved “${milestone.title}”.`
        : `The client asked for a revision of “${milestone.title}”. Read their note in Project Workspace.`,
    )
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "DELIVERABLE_CLIENT_REVIEWED",
      {
        "Client decision": [null, projectAuditStatus(decision)],
      },
      { id: milestoneId, label: milestone.title },
    )
  })
  return getProject(userId, projectId)
}

export async function getClientDeliverableFile(
  userId: string,
  projectId: string,
  milestoneId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const milestone = await tx.projectMilestone.findFirst({
      where: {
        id: milestoneId,
        projectId,
        project: clientProjectScope(userId),
        ...clientDeliverableWhere(userId),
      },
      select: {
        deliveryStatus: true,
        workflowFileId: true,
        project: { select: { requestId: true } },
        clientReviews: {
          where: { clientId: userId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { workflowFileId: true },
        },
      },
    })
    const fileId =
      milestone?.deliveryStatus === "SENT_TO_CLIENT"
        ? milestone.workflowFileId
        : milestone?.clientReviews[0]?.workflowFileId
    if (
      fileId &&
      (await deliverablePaymentRequired(
        tx,
        milestone?.project.requestId ?? null,
      ))
    )
      throw new ServiceRequestsError(
        403,
        "Settle the project balance to download deliverable files",
      )
    const file = fileId
      ? await tx.workflowFile.findFirst({
          where: { id: fileId, clientVisible: true },
          select: { name: true, mimeType: true, size: true, data: true },
        })
      : null
    if (!file)
      throw new ServiceRequestsError(404, "Shared deliverable not found")
    return file
  })
}

export async function setMilestoneCompletion(
  userId: string,
  projectId: string,
  milestoneId: string,
  completed: boolean,
) {
  await getPrisma()!.$transaction(async (tx) => {
    // Serialize with activation/hold and recheck assignments at the write.
    const editable = await tx.project.updateMany({
      where: {
        id: projectId,
        status: { in: ["IN_PROGRESS", "CLIENT_REVIEW"] },
        templateKey: null,
        workspaceGroupId: null,
        ...contributorScope(userId, projectId),
      },
      data: { updatedAt: new Date() },
    })
    if (!editable.count)
      throw new ServiceRequestsError(
        404,
        "Active project not found or you cannot update its milestones",
      )
    const milestone = await tx.projectMilestone.findFirst({
      where: { id: milestoneId, projectId },
    })
    if (!milestone) throw new ServiceRequestsError(404, "Milestone not found")
    if (Boolean(milestone.completedAt) === completed) return
    await tx.projectMilestone.update({
      where: { id: milestoneId },
      data: { completedAt: completed ? new Date() : null },
    })
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "MILESTONE_COMPLETION_CHANGED",
      {
        Completed: [Boolean(milestone.completedAt), completed],
      },
      { id: milestoneId, label: milestone.title },
    )
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        requestId: true,
        clientId: true,
        request: {
          select: { acceptedDepartment: { select: { headId: true } } },
        },
      },
    })
    if (project.requestId) {
      const event = await tx.workflowEvent.create({
        data: {
          requestId: project.requestId,
          actorId: userId,
          type: "PROJECT_MILESTONE_UPDATED",
          summary: `${completed ? "Completed" : "Reopened"} milestone: ${milestone.title}`,
          entityId: projectId,
        },
      })
      const recipients = new Set(
        [project.clientId, project.request?.acceptedDepartment?.headId].filter(
          (value): value is string => Boolean(value) && value !== userId,
        ),
      )
      await tx.workflowNotification.createMany({
        data: [...recipients].map((recipient) => ({
          userId: recipient,
          requestId: project.requestId!,
          eventId: event.id,
        })),
      })
    }
  })
  return getProject(userId, projectId)
}
