import { financialApproverScope } from "../auth/auth.permissions.js"
import { Prisma } from "../../generated/prisma/client.js"
import { recordedInvoiceCollections } from "../billing/booking-collections.js"
import { readTransaction } from "../../lib/database-read.js"
import { activeStaff } from "../../shared/query/accounts.js"
import { workflowAccess, type WorkflowTx } from "./workflow.access.js"
import { projectWorkspaceIdentity } from "../project-workspace/workspace-identity.js"
import { xenditCardLimits } from "./xendit-client.js"
import { workflowCheckoutMode } from "./workflow-simulator.js"
import { isSandboxWorkflowPayment } from "./workflow-payment.js"
import { bookedFixedPrice } from "./workflow-pricing.js"
import { bookingStaffAvailability, bookingTeams } from "./workflow-staffing.js"

const eventSelect = {
  id: true,
  type: true,
  summary: true,
  entityId: true,
  createdAt: true,
  actor: { select: { id: true, fullName: true } },
} as const
export const fileSelect = {
  id: true,
  name: true,
  mimeType: true,
  size: true,
  uploaderId: true,
  createdAt: true,
} as const

export function nextAction(state: string) {
  const labels: Record<string, string> = {
    PENDING_REVIEW: "A department head will review your request.",
    CONSULTATION:
      "Complete the requirements and consultation before preparing a quotation.",
    QUOTATION_PENDING:
      "The department head is preparing the quotation or awaiting internal approval.",
    CLIENT_APPROVAL:
      "The client must formally accept or request revisions to the latest valid quotation.",
    REVISION_REQUESTED: "The department head will send a revised quotation.",
    AGREEMENT_PAYMENT_PENDING:
      "Complete the required payment before the department head assigns staff and activates the service workspace.",
    READY_FOR_ACTIVATION:
      "Next: activate the service and open its project workspace. The department head reviews staff assignments during setup.",
    ACTIVE_PROJECT: "Your project workspace is ready.",
    ON_HOLD: "This request is on hold. The department head can resume it.",
    CANCELLED: "This workflow has been cancelled.",
    DECLINED: "The quotation was declined. This workflow has ended.",
  }
  return labels[state] || "Review the conversation for the next action."
}

export async function snapshot(
  tx: WorkflowTx,
  userId: string,
  requestId: string,
) {
  const { request, permissions } = await workflowAccess(tx, userId, requestId)
  const participant = permissions.isClient || permissions.manage
  const financialDocuments = participant || permissions.verifyPayment
  const workflow = request.workflow
  const state =
    workflow?.state ||
    (request.status === "CANCELLED" ? "CANCELLED" : "PENDING_REVIEW")
  const consultationComplete =
    participant &&
    Boolean(
      (await tx.workflowConsultation.count({
        where: { requestId, status: "COMPLETED" },
      })) ||
      (await tx.conversationMeetingBooking.count({
        where: {
          bookingId: requestId,
          meeting: {
            OR: [
              { status: "COMPLETED" },
              { status: "SCHEDULED", endsAt: { lte: new Date() } },
            ],
          },
        },
      })),
    )
  const base = {
    request: {
      id: request.id,
      referenceNumber: request.referenceNumber,
      title: request.title,
      serviceName: request.service.name,
      packageName: request.packageName,
      pricingModel: request.pricingModel,
      fixedPrice: permissions.manage ? bookedFixedPrice(request) : null,
      goals: participant ? request.projectGoals : "",
      requirements: participant ? request.projectRequirements : "",
      expectedTimeline: request.expectedTimeline,
      client: { id: request.client.id, fullName: request.client.fullName },
      department: request.acceptedDepartment
        ? {
            id: request.acceptedDepartment.id,
            name: request.acceptedDepartment.name,
          }
        : null,
    },
    state,
    previousState: workflow?.previousState ?? null,
    version: workflow?.version ?? 0,
    nextAction: nextAction(state),
    consultationRequired:
      workflow?.consultationRequired ?? request.service.requiresConsultation,
    consultationComplete,
    quotationApprovalRequired:
      workflow?.quotationApprovalRequired ??
      request.service.requiresQuotationApproval,
    paymentRequired:
      workflow?.paymentRequired ?? request.service.requiresPayment,
    checkoutMode: await workflowCheckoutMode(tx, request.client.id),
    checkoutLimits: xenditCardLimits,
    permissions,
  }
  if (!workflow)
    return {
      ...base,
      requirements: [],
      files: [],
      consultations: [],
      quotations: [],
      approval: null,
      agreement: null,
      payment: null,
      project: null,
      events: [],
    }
  const [
    requirements,
    files,
    consultations,
    quotations,
    approval,
    agreement,
    payment,
    project,
    events,
  ] = await Promise.all([
    participant
      ? tx.workflowRequirement.findMany({
          where: { requestId },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            title: true,
            details: true,
            mandatory: true,
            status: true,
            submission: true,
            fileId: true,
            attachments: {
              select: { id: true },
              orderBy: { createdAt: "asc" },
            },
            reviewNote: true,
            createdAt: true,
          },
        })
      : [],
    tx.workflowFile.findMany({
      where: {
        requestId,
        ...(permissions.isClient ? { clientVisible: true } : {}),
        ...(!participant
          ? {
              OR: [
                ...(permissions.verifyPayment
                  ? [
                      { agreements: { some: { requestId } } },
                      { signatures: { some: { requestId } } },
                      { payments: { some: { requestId } } },
                    ]
                  : []),
                { uploaderId: userId },
              ],
            }
          : {}),
      },
      select: fileSelect,
      orderBy: { createdAt: "asc" },
    }),
    participant
      ? tx.workflowConsultation.findMany({
          where: { requestId },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            startsAt: true,
            endsAt: true,
            location: true,
            notes: true,
            status: true,
          },
        })
      : [],
    tx.workflowQuotation.findMany({
      where: {
        requestId,
        ...(permissions.isClient ? { publishedAt: { not: null } } : {}),
        ...(!participant && !permissions.approveQuotation
          ? { status: "ACCEPTED" }
          : {}),
      },
      orderBy: { version: "asc" },
      select: {
        id: true,
        version: true,
        status: true,
        scope: true,
        deliverables: true,
        lineItems: true,
        total: true,
        currency: true,
        timeline: true,
        paymentTerms: true,
        paymentDue: true,
        validUntil: true,
        decisionNote: true,
        ...(participant ? { createdById: true } : {}),
        createdAt: true,
      },
    }),
    tx.workflowApproval.findUnique({
      where: { requestId },
      select: {
        quotationId: true,
        amount: true,
        currency: true,
        approvedById: true,
        approvedAt: true,
      },
    }),
    financialDocuments
      ? tx.workflowAgreement.findUnique({
          where: { requestId },
          select: {
            id: true,
            mandatory: true,
            status: true,
            documentFileId: true,
            signedFileId: true,
          },
        })
      : null,
    financialDocuments
      ? tx.workflowPayment.findUnique({
          where: { requestId },
          select: {
            id: true,
            mandatory: true,
            amount: true,
            refundedAmount: true,
            currency: true,
            status: true,
            proofFileId: true,
            reference: true,
            verifiedById: true,
            isTest: true,
          },
        })
      : null,
    participant
      ? tx.project.findUnique({
          where: { requestId },
          select: {
            id: true,
            name: true,
            status: true,
            startDate: true,
            workspaceGroupId: true,
          },
        })
      : null,
    tx.workflowEvent.findMany({
      where: {
        requestId,
        internal: false,
        ...(!participant
          ? {
              OR: [
                ...(permissions.approveQuotation
                  ? [{ type: { startsWith: "QUOTATION_" } }]
                  : []),
                ...(permissions.verifyPayment
                  ? [
                      { type: { startsWith: "PAYMENT_" } },
                      { type: { startsWith: "AGREEMENT_" } },
                    ]
                  : []),
              ],
            }
          : {}),
      },
      select: eventSelect,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ])
  let internal
  if (!permissions.isClient) {
    const [staff, teams, approvers, internalEvents] = await Promise.all([
      permissions.manage
        ? tx.employee.findMany({
            // Team members who left the department or lost their login stay
            // listed, so the head can see why activation needs a new approval.
            where: {
              OR: [
                {
                  departmentId: request.acceptedDepartmentId!,
                  user: activeStaff,
                },
                { projectAssignments: { some: { project: { requestId } } } },
              ],
            },
            orderBy: [{ status: "asc" }, { fullName: "asc" }],
            select: {
              id: true,
              fullName: true,
              position: true,
              status: true,
              departmentId: true,
              user: {
                select: { role: true, isActive: true, accountDeletedAt: true },
              },
              profileSpecialties: true,
              projectAssignments: {
                select: {
                  projectId: true,
                  project: { select: { status: true, requestId: true } },
                },
              },
            },
          })
        : [],
      permissions.manage && request.acceptedDepartmentId
        ? bookingTeams(tx, request.acceptedDepartmentId)
        : [],
      permissions.manage
        ? tx.user.findMany({
            where: {
              ...financialApproverScope,
              isActive: true,
              accountDeletedAt: null,
            },
            select: { id: true, fullName: true },
            orderBy: { fullName: "asc" },
          })
        : [],
      tx.workflowEvent.findMany({
        where: {
          requestId,
          internal: true,
          ...(!permissions.manage
            ? {
                OR: [
                  ...(permissions.approveQuotation
                    ? [{ type: { startsWith: "QUOTATION_" } }]
                    : []),
                  ...(permissions.verifyPayment
                    ? [{ type: { startsWith: "PAYMENT_" } }]
                    : []),
                  { type: "APPROVERS_ASSIGNED" },
                ],
              }
            : {}),
        },
        select: eventSelect,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ])
    const availability = staff.length
      ? await bookingStaffAvailability(
          tx,
          staff.map(({ id }) => id),
        )
      : undefined
    internal = {
      teams: teams.map(({ id, name, employees }) => ({
        id,
        name,
        employeeIds: employees.map(({ id }) => id),
      })),
      staff: staff.map((employee) => ({
        id: employee.id,
        fullName: employee.fullName,
        position: employee.position,
        status: employee.status,
        eligible:
          employee.status === "ACTIVE" &&
          employee.departmentId === request.acceptedDepartmentId &&
          employee.user?.role === activeStaff.role &&
          employee.user.isActive &&
          !employee.user.accountDeletedAt,
        skills: employee.profileSpecialties,
        availability: availability?.get(employee.id),
        activeProjectCount: employee.projectAssignments.filter(({ project }) =>
          ["IN_PROGRESS", "CLIENT_REVIEW"].includes(project.status),
        ).length,
        assigned: employee.projectAssignments.some(
          (assignment) => assignment.project.requestId === requestId,
        ),
      })),
      approvers,
      quotationApproverId: workflow.quotationApproverId,
      paymentVerifierId: workflow.paymentVerifierId,
      events: internalEvents,
    }
  }
  const latestQuote = quotations.at(-1)
  const sentQuote =
    participant && latestQuote?.status === "SENT" ? latestQuote : null
  const showPreparationCredit = permissions.manage && !approval
  const invoiceCollections =
    workflow.paymentRequired && (showPreparationCredit || sentQuote)
      ? await recordedInvoiceCollections(
          tx,
          requestId,
          sentQuote?.currency ?? bookedFixedPrice(request)?.currency ?? "PHP",
        )
      : null
  const paymentRemaining =
    invoiceCollections && sentQuote
      ? Prisma.Decimal.max(
          0,
          sentQuote.paymentDue.minus(invoiceCollections),
        ).toFixed(2)
      : undefined

  // Prisma decimals use a canonical two-place string in the public contract.
  return {
    ...base,
    commencementInvoicePayments: showPreparationCredit
      ? invoiceCollections?.toFixed(2)
      : undefined,
    requirements: requirements.map(({ attachments, ...requirement }) => ({
      ...requirement,
      fileIds: attachments.map((file) => file.id),
    })),
    files,
    consultations,
    quotations: quotations.map((quote) => ({
      ...quote,
      total: quote.total.toFixed(2),
      paymentDue: quote.paymentDue.toFixed(2),
      ...(quote.id === latestQuote?.id && { paymentRemaining }),
    })),
    approval: approval
      ? { ...approval, amount: approval.amount.toFixed(2) }
      : null,
    agreement,
    payment: payment
      ? {
          id: payment.id,
          mandatory: payment.mandatory,
          amount: payment.amount.toFixed(2),
          refundedAmount: payment.refundedAmount.toFixed(2),
          currency: payment.currency,
          status: payment.status,
          proofFileId: payment.proofFileId,
          reference: payment.reference,
          sandbox: isSandboxWorkflowPayment(payment),
        }
      : null,
    project:
      project && (!permissions.isClient || project.startDate)
        ? {
            id: project.id,
            workspaceId: projectWorkspaceIdentity(project),
            name: project.name,
            status: project.status,
          }
        : null,
    events,
    ...(internal ? { internal } : {}),
  }
}

export function getWorkflow(userId: string, requestId: string) {
  return readTransaction((tx) => snapshot(tx, userId, requestId))
}
