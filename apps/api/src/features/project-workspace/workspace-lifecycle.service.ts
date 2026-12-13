import {
  projectAuditStatus,
  type ProjectLogEvent,
} from "../project-management-logs/events.js"
import { writeProjectLog } from "../project-management-logs/writer.js"
import { finishLoggedRequest } from "../service-operation-logs/request-status-log.js"
import type { Prisma, ProjectStatus } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { activeStaff } from "../../shared/query/accounts.js"
import { readBookingSettlements } from "../billing/booking-collections.js"
import {
  currentRecordReview,
  recordReviewSelect,
} from "../projects/deliverable-reviews.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { readWorkPlan } from "./templates.js"
import {
  type MutableWorkspaceProject,
  getMutableWorkspace,
  getStaffContext,
  lockAndRevalidateManagedWorkspace,
  requireWorkspaceManager,
} from "./workspace-access.js"
import { getProjectWorkspace } from "./workspace-details.service.js"
import { writeWorkspaceEvent } from "./workspace-activity.js"
import {
  requireCancellablePayments,
  requireSettledInvoiceCheckouts,
} from "../request-workflow/workflow-cancellation.js"

async function lockServiceChats(
  tx: Prisma.TransactionClient,
  projects: readonly { requestId: string | null }[],
) {
  const requests = await tx.serviceRequest.findMany({
    where: { id: { in: projects.flatMap(({ requestId }) => requestId ?? []) } },
    select: { conversationId: true },
  })
  // Chat writes check for an active booking while holding the conversation lock.
  await lockRows(
    tx,
    "RequestConversation",
    requests.map(({ conversationId }) => conversationId),
  )
}

export async function assignProjectTeamLead(
  userId: string,
  workspaceId: string,
  projectId: string,
  employeeId: unknown,
) {
  if (typeof employeeId !== "string" || !employeeId)
    throw new ServiceRequestsError(400, "Choose a project team member")

  await getPrisma()!.$transaction(async (tx) => {
    const context = await getStaffContext(tx, userId)
    const current = await getMutableWorkspace(tx, context, workspaceId)
    requireWorkspaceManager(context, current.projects)
    const { workspace } = await lockAndRevalidateManagedWorkspace(
      tx,
      userId,
      workspaceId,
      current,
    )
    const project = workspace.projects.find(({ id }) => id === projectId)
    if (
      !project ||
      !["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW"].includes(project.status)
    )
      throw new ServiceRequestsError(409, "Choose a planned or active project")

    const projectScope = workspace.groupId
      ? { workspaceGroupId: workspace.groupId }
      : { id: projectId }
    const projectCount = await tx.project.count({ where: projectScope })
    if (projectCount !== workspace.projects.length)
      throw new ServiceRequestsError(
        403,
        "Only the department head can manage the full project team",
      )
    const previousLeads = await tx.projectStaff.findMany({
      where: { project: projectScope, isTeamLead: true },
      select: {
        projectId: true,
        employeeId: true,
        employee: { select: { fullName: true } },
      },
    })
    await tx.projectStaff.updateMany({
      where: { project: projectScope, isTeamLead: true },
      data: { isTeamLead: false },
    })
    const updated = await tx.projectStaff.updateMany({
      where: {
        projectId,
        employeeId,
        employee: {
          departmentId: project.request?.acceptedDepartmentId,
          status: "ACTIVE",
          user: activeStaff,
        },
      },
      data: { isTeamLead: true },
    })
    if (!updated.count)
      throw new ServiceRequestsError(
        409,
        "Choose an active project team member",
      )
    const wasSelected = previousLeads.some(
      (lead) => lead.projectId === projectId && lead.employeeId === employeeId,
    )
    for (const lead of previousLeads) {
      if (lead.projectId === projectId && lead.employeeId === employeeId)
        continue
      await writeProjectLog(
        tx,
        userId,
        lead.projectId,
        "TEAM_LEAD_CHANGED",
        {
          "Team lead": [true, false],
        },
        { id: lead.employeeId, label: lead.employee.fullName },
      )
    }
    if (!wasSelected) {
      const employee = await tx.employee.findUniqueOrThrow({
        where: { id: employeeId },
        select: { fullName: true },
      })
      await writeProjectLog(
        tx,
        userId,
        projectId,
        "TEAM_LEAD_CHANGED",
        {
          "Team lead": [false, true],
        },
        { id: employeeId, label: employee.fullName },
      )
    }
  })
  return getProjectWorkspace(userId, workspaceId)
}

export async function cancelProjectWorkspace(
  userId: string,
  workspaceId: string,
) {
  await getPrisma()!.$transaction(
    async (tx) => {
      const context = await getStaffContext(tx, userId)
      const current = await getMutableWorkspace(tx, context, workspaceId)
      requireWorkspaceManager(context, current.projects)
      const { workspace } = await lockAndRevalidateManagedWorkspace(
        tx,
        userId,
        workspaceId,
        current,
      )
      const cancellable = workspace.projects.filter(({ status }) =>
        ["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(status),
      )
      if (!cancellable.length)
        throw new ServiceRequestsError(409, "This project is already archived")

      // Active projects keep their payments, but every request cancelled here
      // must have no held capture or live checkout (rows locked above).
      for (const { name, requestId } of cancellable) {
        if (!requestId) continue
        try {
          await requireSettledInvoiceCheckouts(tx, [requestId])
        } catch (error) {
          // With several services, say which booking is holding this up.
          if (cancellable.length > 1 && error instanceof ServiceRequestsError)
            throw new ServiceRequestsError(
              error.status,
              `${name}: ${error.message}`,
            )
          throw error
        }
      }
      await requireCancellablePayments(
        tx,
        cancellable.flatMap(({ status, requestId }) =>
          status === "PLANNED" && requestId ? [requestId] : [],
        ),
      )

      const updated = await tx.project.updateMany({
        where: {
          id: { in: cancellable.map(({ id }) => id) },
          status: {
            in: ["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"],
          },
        },
        data: { status: "CANCELLED", updatedAt: new Date() },
      })
      if (updated.count !== cancellable.length)
        throw new ServiceRequestsError(
          409,
          "The project changed while you were cancelling it. Refresh and try again.",
        )
      await lockServiceChats(tx, cancellable)
      for (const project of cancellable) {
        await writeProjectLog(tx, userId, project.id, "WORKSPACE_CANCELLED", {
          Status: [
            projectAuditStatus(project.status),
            projectAuditStatus("CANCELLED"),
          ],
        })
        if (project.requestId) {
          await finishLoggedRequest(tx, project.requestId, userId, "CANCELLED")
          await tx.requestWorkflow.updateMany({
            where: { requestId: project.requestId },
            data: { state: "CANCELLED" },
          })
        }
        if (project.requestId)
          await writeWorkspaceEvent(
            tx,
            project.requestId,
            project.id,
            userId,
            "WORKSPACE_CANCELLED",
            "Cancelled the project workspace.",
          )
      }
    },
    { timeout: 20_000 },
  )
  return { saved: true }
}

export async function updateProjectWorkspaceStatus(
  userId: string,
  workspaceId: string,
  action: "ON_HOLD" | "RESUME" | "COMPLETE",
) {
  await getPrisma()!.$transaction(async (tx) => {
    const context = await getStaffContext(tx, userId)
    const current = await getMutableWorkspace(tx, context, workspaceId)
    requireWorkspaceManager(context, current.projects)
    const { workspace } = await lockAndRevalidateManagedWorkspace(
      tx,
      userId,
      workspaceId,
      current,
    )

    let affected: MutableWorkspaceProject[]
    let status: ProjectStatus
    let eventType: ProjectLogEvent
    let summary: string

    if (action === "ON_HOLD") {
      affected = workspace.projects.filter(({ status: currentStatus }) =>
        ["IN_PROGRESS", "CLIENT_REVIEW"].includes(currentStatus),
      )
      status = "ON_HOLD"
      eventType = "WORKSPACE_ON_HOLD"
      summary = "Put the project workspace on hold."
      if (!affected.length)
        throw new ServiceRequestsError(
          409,
          "Only projects in progress can be put on hold",
        )
    } else if (action === "RESUME") {
      affected = workspace.projects.filter(
        ({ status: currentStatus }) => currentStatus === "ON_HOLD",
      )
      status = "IN_PROGRESS"
      eventType = "WORKSPACE_RESUMED"
      summary = "Resumed the project workspace."
      if (!affected.length)
        throw new ServiceRequestsError(409, "This project is not on hold")
    } else {
      // A cancelled service has nothing left to finish, so it neither blocks
      // the others nor becomes completed with them.
      const remaining = workspace.projects.filter(
        ({ status: currentStatus }) => currentStatus !== "CANCELLED",
      )
      if (!remaining.length)
        throw new ServiceRequestsError(
          409,
          "Cancelled projects cannot be completed",
        )
      if (
        remaining.some(
          ({ status: currentStatus }) =>
            !["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD", "COMPLETED"].includes(
              currentStatus,
            ),
        )
      )
        throw new ServiceRequestsError(
          409,
          "Start every service before completing the workspace",
        )

      affected = remaining.filter(({ status }) => status !== "COMPLETED")
      if (!affected.length)
        throw new ServiceRequestsError(
          409,
          "This workspace is already complete",
        )
      const projects = await tx.project.findMany({
        where: { id: { in: affected.map(({ id }) => id) } },
        select: {
          clientId: true,
          workPlan: true,
          milestones: {
            select: {
              id: true,
              deliveryStatus: true,
              recordSentAt: true,
              clientReviews: {
                where: { recordSentAt: { not: null } },
                select: recordReviewSelect,
              },
              workflowFile: {
                select: {
                  clientVisible: true,
                  clientDeliverableReviews: {
                    select: { milestoneId: true, clientId: true, status: true },
                  },
                },
              },
            },
          },
        },
      })
      const hasUnfinishedTasks = projects.some((project) => {
        const plan = readWorkPlan(project.workPlan)
        return (
          !plan ||
          plan.phases.some((phase) =>
            phase.tasks.some((task) => task.status !== "DONE"),
          )
        )
      })
      if (hasUnfinishedTasks)
        throw new ServiceRequestsError(
          409,
          "Finish every project task before completing the workspace",
        )
      if (
        projects.some((project) =>
          project.milestones.some(
            ({ deliveryStatus }) => deliveryStatus !== "SENT_TO_CLIENT",
          ),
        )
      )
        throw new ServiceRequestsError(
          409,
          "Send every deliverable to the client before completing the workspace",
        )
      if (
        projects.some((project) =>
          project.milestones.some(
            ({ id, workflowFile, recordSentAt, clientReviews }) =>
              workflowFile
                ? workflowFile.clientDeliverableReviews.some(
                    ({ milestoneId, clientId, status }) =>
                      milestoneId === id &&
                      clientId === project.clientId &&
                      status === "REVISION_REQUESTED",
                  )
                : currentRecordReview(
                    recordSentAt,
                    project.clientId,
                    clientReviews,
                  )?.status === "REVISION_REQUESTED",
          ),
        )
      )
        throw new ServiceRequestsError(
          409,
          "Send the client the revisions they asked for before completing the workspace",
        )

      const settlements = await readBookingSettlements(
        tx,
        affected.flatMap(({ requestId }) => requestId ?? []),
      )
      for (const { name, requestId } of affected) {
        const settlement = requestId ? settlements.get(requestId) : undefined
        if (settlement === "PAID") continue
        const requirement =
          settlement === "BALANCE_DUE"
            ? "The service must be paid in full before completing the workspace"
            : settlement === "DRAFT_INVOICES"
              ? "Issue or cancel draft invoices before completing the workspace"
              : "Confirm the agreed service price or issue an invoice before completing the workspace"
        throw new ServiceRequestsError(
          409,
          affected.length === 1 ? requirement : `${name}: ${requirement}`,
        )
      }
      if (
        projects.some((project) =>
          project.milestones.some(
            ({ id, workflowFile, recordSentAt, clientReviews }) =>
              workflowFile
                ? !workflowFile.clientVisible ||
                  !workflowFile.clientDeliverableReviews.some(
                    ({ milestoneId, clientId, status }) =>
                      milestoneId === id &&
                      clientId === project.clientId &&
                      status === "APPROVED",
                  )
                : currentRecordReview(
                    recordSentAt,
                    project.clientId,
                    clientReviews,
                  )?.status !== "APPROVED",
          ),
        )
      )
        throw new ServiceRequestsError(
          409,
          "The client must accept every deliverable before completing the workspace",
        )
      status = "COMPLETED"
      eventType = "WORKSPACE_COMPLETED"
      summary = "Completed the project workspace."
    }

    const updated = await tx.project.updateMany({
      where: {
        id: { in: affected.map(({ id }) => id) },
        status:
          action === "ON_HOLD"
            ? { in: ["IN_PROGRESS", "CLIENT_REVIEW"] }
            : action === "RESUME"
              ? "ON_HOLD"
              : { in: ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"] },
      },
      data: { status, updatedAt: new Date() },
    })
    if (updated.count !== affected.length)
      throw new ServiceRequestsError(
        409,
        "The project changed while you were updating its status. Reload and try again.",
      )

    if (status === "COMPLETED") await lockServiceChats(tx, affected)
    for (const project of affected) {
      await writeProjectLog(tx, userId, project.id, eventType, {
        Status: [
          projectAuditStatus(project.status),
          projectAuditStatus(status),
        ],
      })
      if (project.requestId && status === "COMPLETED")
        await finishLoggedRequest(tx, project.requestId, userId, "CONCLUDED")
      if (project.requestId)
        await writeWorkspaceEvent(
          tx,
          project.requestId,
          project.id,
          userId,
          eventType,
          summary,
        )
    }
  })
  return getProjectWorkspace(userId, workspaceId)
}
