import { projectAuditStatus } from "../project-management-logs/events.js"
import { writeProjectLog } from "../project-management-logs/writer.js"
import { getPrisma } from "../../lib/db.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { parseWorkflowUpload } from "../request-workflow/workflow.files.js"
import {
  deliverableAttachmentMessage,
  readDeliverableCard,
  recordProjectDeliverableMessage,
} from "../project-conversations/deliverable-messages.js"
import { lockRows } from "../../shared/db/locks.js"
import { requireStaffProjectChat } from "../internal-conversations/project-staff-chat-access.js"
import {
  deliverableInput,
  getDeliverableAccess,
  recordDeliverableEvent,
} from "./deliverable-access.js"
import { getProjectWorkspace } from "./workspace-details.service.js"

export async function uploadProjectDeliverable(
  userId: string,
  workspaceId: string,
  projectId: string,
  deliverableId: string,
  input: unknown,
) {
  const parsed = parseWorkflowUpload(input)
  const { note: noteValue, internalConversationId } = deliverableInput(input)
  if (
    noteValue !== undefined &&
    (typeof noteValue !== "string" ||
      noteValue.length > 2000 ||
      noteValue.includes("\u0000"))
  )
    throw new ServiceRequestsError(
      400,
      "Use a submission note up to 2,000 characters",
    )
  const note = typeof noteValue === "string" ? noteValue.trim() : ""
  await getPrisma()!.$transaction(async (tx) => {
    const initial = await getDeliverableAccess(
      tx,
      userId,
      workspaceId,
      projectId,
      deliverableId,
    )
    await lockRows(tx, "ServiceRequest", initial.project.requestId, "share")
    await lockRows(tx, "User", userId, "share")
    await lockRows(tx, "Project", projectId)
    const { project, milestone, assignment, request } =
      await getDeliverableAccess(
        tx,
        userId,
        workspaceId,
        projectId,
        deliverableId,
      )
    if (!assignment)
      throw new ServiceRequestsError(
        403,
        "Only assigned project staff can attach deliverables",
      )
    if (!request?.workflow || project.status === "CANCELLED")
      throw new ServiceRequestsError(409, "Deliverable uploads are unavailable")
    const lockedProject = await tx.project.findUniqueOrThrow({
      where: { id: project.id },
      select: { status: true },
    })
    if (
      !["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(
        lockedProject.status,
      )
    )
      throw new ServiceRequestsError(
        409,
        "Deliverable submissions are unavailable for this project",
      )
    const staffChatId =
      internalConversationId === undefined
        ? undefined
        : await requireStaffProjectChat(
            tx,
            userId,
            projectId,
            internalConversationId,
          )
    const messageKey = { senderId: userId, clientMessageId: parsed.uploadId }
    if (
      staffChatId &&
      (await tx.projectStaff.count({ where: { projectId } })) < 2
    )
      throw new ServiceRequestsError(
        409,
        "Submitting a deliverable in staff chat requires a project team",
      )
    const messageSelect = { body: true, deliverable: true }
    const existing = staffChatId
      ? await tx.internalMessage.findUnique({
          where: {
            conversationId_senderId_clientMessageId: {
              conversationId: staffChatId,
              ...messageKey,
            },
          },
          select: messageSelect,
        })
      : await tx.projectMessage.findUnique({
          where: {
            projectId_senderId_clientMessageId: { projectId, ...messageKey },
          },
          select: messageSelect,
        })
    if (existing) {
      const card = readDeliverableCard(existing.deliverable)
      const metadata = existing.deliverable
      const sameBody =
        existing.body === (note || deliverableAttachmentMessage) ||
        (!note && existing.body === "Submitted for review.")
      if (
        !card ||
        card.id !== deliverableId ||
        card.fileName !== parsed.name ||
        !sameBody ||
        !metadata ||
        typeof metadata !== "object" ||
        Array.isArray(metadata) ||
        metadata.sha256 !== parsed.sha256
      )
        throw new ServiceRequestsError(
          409,
          "This upload ID was already used for another submission",
        )
      return
    }
    const existingUpload = await tx.workflowFile.findUnique({
      where: {
        requestId_uploaderId_uploadId: {
          requestId: project.requestId!,
          uploaderId: userId,
          uploadId: parsed.uploadId,
        },
      },
      select: { id: true },
    })
    if (existingUpload)
      throw new ServiceRequestsError(
        409,
        "This upload ID was already used for another submission",
      )
    await lockRows(tx, "ProjectMilestone", deliverableId)
    const current = await tx.projectMilestone.findUniqueOrThrow({
      where: { id: deliverableId },
      select: {
        deliveryStatus: true,
        workflowFileId: true,
        title: true,
        recordSentAt: true,
      },
    })
    // A client's revision request reopens the version that was sent to them.
    const revisionRequested =
      current.deliveryStatus === "SENT_TO_CLIENT" &&
      (current.workflowFileId || current.recordSentAt)
        ? await tx.projectDeliverableClientReview.count({
            where: {
              milestoneId: deliverableId,
              workflowFileId: current.workflowFileId,
              ...(current.workflowFileId
                ? {}
                : { recordSentAt: current.recordSentAt }),
              clientId: project.clientId,
              status: "REVISION_REQUESTED",
            },
          })
        : 0
    if (
      !["NOT_SUBMITTED", "REJECTED"].includes(current.deliveryStatus) &&
      !revisionRequested
    )
      throw new ServiceRequestsError(
        409,
        "Remove the pending attachment or wait for a revision request before replacing it",
      )
    const latestVersion = await tx.projectDeliverableSubmission.aggregate({
      where: { milestoneId: deliverableId },
      _max: { version: true },
    })
    const file = await tx.workflowFile.create({
      data: {
        requestId: project.requestId!,
        uploaderId: userId,
        uploadId: parsed.uploadId,
        name: parsed.name,
        mimeType: parsed.mimeType,
        size: parsed.size,
        sha256: parsed.sha256,
        data: parsed.data,
        clientVisible: false,
      },
      select: { id: true },
    })
    await tx.projectDeliverableSubmission.create({
      data: {
        milestoneId: deliverableId,
        workflowFileId: file.id,
        submittedById: userId,
        version: (latestVersion._max.version ?? 0) + 1,
        note: note || null,
        status: "IN_REVIEW",
      },
    })
    await tx.projectMilestone.update({
      where: { id: deliverableId },
      data: {
        workflowFileId: file.id,
        deliveryStatus: "IN_REVIEW",
        rejectionReason: null,
        reviewedAt: null,
        reviewedById: null,
      },
    })
    await tx.project.update({
      where: { id: project.id },
      data: { updatedAt: new Date() },
    })
    await recordDeliverableEvent(
      tx,
      project.requestId!,
      deliverableId,
      userId,
      "PROJECT_DELIVERABLE_UPLOADED",
      `Attached a file to “${milestone.title}”.`,
    )
    await recordProjectDeliverableMessage(tx, {
      projectId,
      senderId: userId,
      deliverableId,
      title: current.title,
      fileId: file.id,
      fileName: parsed.name,
      kind: "submission",
      note,
      uploadId: parsed.uploadId,
      sha256: parsed.sha256,
      internalConversationId: staffChatId,
    })
    await writeProjectLog(
      tx,
      userId,
      projectId,
      current.workflowFileId ? "ATTACHMENT_REPLACED" : "ATTACHMENT_ADDED",
      {
        Status: [
          projectAuditStatus(current.deliveryStatus),
          projectAuditStatus("IN_REVIEW"),
        ],
        "Attachment present": [Boolean(current.workflowFileId), true],
        "Attachment type": [null, parsed.mimeType],
      },
      { id: deliverableId, label: current.title },
    )
  })
  return getProjectWorkspace(userId, workspaceId)
}

export async function removeProjectDeliverableAttachment(
  userId: string,
  workspaceId: string,
  projectId: string,
  deliverableId: string,
) {
  await getPrisma()!.$transaction(async (tx) => {
    const initial = await getDeliverableAccess(
      tx,
      userId,
      workspaceId,
      projectId,
      deliverableId,
    )
    await lockRows(tx, "ServiceRequest", initial.project.requestId, "share")
    await lockRows(tx, "User", userId, "share")
    await lockRows(tx, "Project", projectId)
    const { project, milestone, assignment } = await getDeliverableAccess(
      tx,
      userId,
      workspaceId,
      projectId,
      deliverableId,
    )
    if (!assignment)
      throw new ServiceRequestsError(
        403,
        "Only assigned project staff can remove deliverable attachments",
      )
    if (!milestone.workflowFileId)
      throw new ServiceRequestsError(409, "This deliverable has no attachment")
    await lockRows(tx, "ProjectMilestone", deliverableId)
    const current = await tx.projectMilestone.findUniqueOrThrow({
      where: { id: deliverableId },
      select: { deliveryStatus: true, workflowFileId: true, title: true },
    })
    if (
      !["IN_REVIEW", "REJECTED", "NOT_SUBMITTED"].includes(
        current.deliveryStatus,
      )
    )
      throw new ServiceRequestsError(
        409,
        "Approved deliverables can no longer be removed",
      )
    if (!current.workflowFileId)
      throw new ServiceRequestsError(409, "This deliverable has no attachment")
    await tx.projectDeliverableSubmission.updateMany({
      where: {
        milestoneId: deliverableId,
        workflowFileId: current.workflowFileId,
        status: { in: ["IN_REVIEW", "ESCALATED"] },
      },
      data: { status: "WITHDRAWN" },
    })
    const status =
      current.deliveryStatus === "REJECTED" ? "REJECTED" : "NOT_SUBMITTED"
    await tx.projectMilestone.update({
      where: { id: deliverableId },
      data: {
        workflowFileId: null,
        deliveryStatus: status,
      },
    })
    await tx.project.update({
      where: { id: project.id },
      data: { updatedAt: new Date() },
    })
    await recordDeliverableEvent(
      tx,
      project.requestId!,
      deliverableId,
      userId,
      "PROJECT_DELIVERABLE_REMOVED",
      `Removed the attachment for “${current.title}”.`,
    )
    await writeProjectLog(
      tx,
      userId,
      projectId,
      "ATTACHMENT_REMOVED",
      {
        Status: [
          projectAuditStatus(current.deliveryStatus),
          projectAuditStatus(status),
        ],
        "Attachment present": [true, false],
      },
      { id: deliverableId, label: current.title },
    )
  })
  return getProjectWorkspace(userId, workspaceId)
}

export async function downloadProjectDeliverable(
  userId: string,
  workspaceId: string,
  projectId: string,
  deliverableId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const { milestone } = await getDeliverableAccess(
      tx,
      userId,
      workspaceId,
      projectId,
      deliverableId,
    )
    if (!milestone.workflowFileId)
      throw new ServiceRequestsError(404, "No attachment is available")
    const file = await tx.workflowFile.findUnique({
      where: { id: milestone.workflowFileId },
      select: { name: true, mimeType: true, size: true, data: true },
    })
    if (!file) throw new ServiceRequestsError(404, "No attachment is available")
    return file
  })
}

export async function downloadProjectDeliverableSubmission(
  userId: string,
  workspaceId: string,
  projectId: string,
  deliverableId: string,
  submissionId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await getDeliverableAccess(
      tx,
      userId,
      workspaceId,
      projectId,
      deliverableId,
    )
    const submission = await tx.projectDeliverableSubmission.findFirst({
      where: { id: submissionId, milestoneId: deliverableId },
      select: {
        workflowFile: {
          select: { name: true, mimeType: true, size: true, data: true },
        },
      },
    })
    if (!submission?.workflowFile)
      throw new ServiceRequestsError(404, "Deliverable version not found")
    return submission.workflowFile
  })
}
