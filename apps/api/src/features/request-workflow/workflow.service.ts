import { financialApproverScope } from "../auth/auth.permissions.js"
import {
  canSubmitAgreement,
  closedRequestStatuses,
  financialWorkflowStates,
  isPublishedSentQuotation,
  terminalWorkflowStates as terminal,
} from "./workflow.eligibility.js"
import { createHash, randomUUID } from "node:crypto"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import {
  Prisma,
  type RequestWorkflowState,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { bookingTeams, requireBookingStaff } from "./workflow-staffing.js"
import {
  appendEvent,
  lockRequest,
  workflowAccess,
  type WorkflowTx,
} from "./workflow.access.js"
import { snapshot } from "./workflow.snapshot.js"
import { workflowCheckoutMode } from "./workflow-simulator.js"
import {
  workflowAuditChanges,
  workflowAuditSnapshot,
} from "./workflow-audit.js"
import {
  amount,
  cents,
  fail,
  parseAction,
  type WorkflowCommand,
} from "./workflow.validation.js"
import { requireXenditCardAmount, xenditCardLimits } from "./xendit-client.js"
import {
  recordedInvoiceCollections,
  requireBookingCollectionCapacity,
} from "../billing/booking-collections.js"
import { requireQuotationInvoiceCurrency } from "../billing/invoice-currency.js"
import {
  commencementSatisfied,
  refreshReadiness,
} from "./workflow-readiness.js"
import { requireCancellablePayments } from "./workflow-cancellation.js"
import { bookedFixedPrice } from "./workflow-pricing.js"
import { requireAvailableAppointmentTime } from "../projects/appointment-schedule.js"

const consultationStates: readonly RequestWorkflowState[] = [
  "CONSULTATION",
  "QUOTATION_PENDING",
  "CLIENT_APPROVAL",
  "REVISION_REQUESTED",
]

async function requireConsultationComplete(
  tx: WorkflowTx,
  requestId: string,
  consultationRequired: boolean,
) {
  if (
    await tx.workflowRequirement.count({
      where: { requestId, mandatory: true, status: { not: "COMPLETED" } },
    })
  )
    fail("Complete all mandatory requirements before sending a quotation", 409)
  if (
    consultationRequired &&
    !(await tx.workflowConsultation.count({
      where: { requestId, status: "COMPLETED" },
    })) &&
    !(await tx.conversationMeetingBooking.count({
      where: {
        bookingId: requestId,
        meeting: {
          OR: [
            { status: "COMPLETED" },
            { status: "SCHEDULED", endsAt: { lte: new Date() } },
          ],
        },
      },
    }))
  )
    fail("Complete the required consultation before sending a quotation", 409)
}

async function runAction(
  tx: WorkflowTx,
  userId: string,
  requestId: string,
  command: WorkflowCommand,
) {
  const { request, permissions } = await workflowAccess(tx, userId, requestId)
  const workflow = request.workflow
  if (!workflow) fail("Accept this request for consultation first", 409)
  const state = workflow.state
  const requireManager = () => {
    if (!permissions.manage)
      fail("Only the assigned department head can perform this action", 403)
  }
  const requireClient = () => {
    if (!permissions.isClient)
      fail("Only the owning client can perform this action", 403)
  }
  const requireStage = (...states: RequestWorkflowState[]) => {
    if (!states.includes(state))
      fail("This action is not available at the current workflow stage", 409)
  }
  const setState = (nextState: RequestWorkflowState) =>
    tx.requestWorkflow.update({
      where: { requestId },
      data: { state: nextState },
    })
  const event = (
    type: string,
    summary: string,
    entityId: string | null = null,
    internal = false,
  ) => appendEvent(tx, requestId, userId, type, summary, entityId, internal)
  async function file(fileId: string, own = false) {
    const record = await tx.workflowFile.findFirst({
      where: { id: fileId, requestId, ...(own ? { uploaderId: userId } : {}) },
      select: { id: true },
    })
    if (!record)
      fail(
        "Select a file uploaded to this request by the appropriate account",
        404,
      )
    return record.id
  }
  if (
    terminal.some((value) => value === state) &&
    !(state === "ACTIVE_PROJECT" && command.type === "STAFF_PROJECT")
  )
    fail(
      "This workflow has ended or the project has already been activated",
      409,
    )
  if (
    state === "ON_HOLD" &&
    !["RESUME", "CANCEL", "INTERNAL_NOTE", "ASSIGN_APPROVERS"].includes(
      command.type,
    )
  )
    fail("Resume this workflow before making changes", 409)
  // Neither a manager nor an approver can process an inactive client's decision.
  if (
    !request.client.isActive ||
    request.client.accountDeletedAt ||
    request.client.role !== "USER"
  )
    fail("The client account is unavailable", 409)
  const head = request.acceptedDepartment?.head
  if (!head?.isActive || head.accountDeletedAt || head.role !== "STAFF")
    fail("An active department head must be assigned before continuing", 409)
  if (closedRequestStatuses.some((status) => status === request.status))
    fail("This service request is closed", 409)

  switch (command.type) {
    case "REQUEST_CONSULTATION_RESCHEDULE": {
      if (!permissions.isClient)
        fail("Only the client can request a reschedule", 403)
      requireStage(
        "CONSULTATION",
        "QUOTATION_PENDING",
        "CLIENT_APPROVAL",
        "REVISION_REQUESTED",
      )
      const consultation = await tx.workflowConsultation.findFirst({
        where: { id: command.consultationId, requestId, status: "SCHEDULED" },
      })
      if (!consultation) fail("This consultation is no longer scheduled", 409)
      if (new Date(command.startsAt).getTime() <= Date.now())
        fail("Choose a future consultation time")
      const latest = await tx.workflowEvent.findFirst({
        where: {
          requestId,
          entityId: consultation.id,
          type: {
            in: [
              "CONSULTATION_RESCHEDULE_REQUESTED",
              "CONSULTATION_RESCHEDULE_CONFIRMED",
              "CONSULTATION_RESCHEDULE_DECLINED",
            ],
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      if (latest?.type === "CONSULTATION_RESCHEDULE_REQUESTED")
        fail("A reschedule request is already awaiting a response", 409)
      await event(
        "CONSULTATION_RESCHEDULE_REQUESTED",
        `Client requested a consultation reschedule to ${command.startsAt}. ${command.note} The existing schedule remains in place until the department confirms a replacement.`,
        consultation.id,
      )
      break
    }
    case "RESPOND_CONSULTATION_RESCHEDULE": {
      requireManager()
      requireStage(
        "CONSULTATION",
        "QUOTATION_PENDING",
        "CLIENT_APPROVAL",
        "REVISION_REQUESTED",
      )
      const consultation = await tx.workflowConsultation.findFirst({
        where: { id: command.consultationId, requestId, status: "SCHEDULED" },
      })
      if (!consultation) fail("This consultation is no longer scheduled", 409)
      const latest = await tx.workflowEvent.findFirst({
        where: {
          requestId,
          entityId: consultation.id,
          type: {
            in: [
              "CONSULTATION_RESCHEDULE_REQUESTED",
              "CONSULTATION_RESCHEDULE_CONFIRMED",
              "CONSULTATION_RESCHEDULE_DECLINED",
            ],
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      if (
        latest?.type !== "CONSULTATION_RESCHEDULE_REQUESTED" ||
        latest.id !== command.requestEventId
      )
        fail("This reschedule request has already been handled or changed", 409)
      if (command.approve) {
        const startsAt = new Date(command.startsAt),
          endsAt = new Date(command.endsAt)
        if (
          startsAt <= new Date() ||
          endsAt <= startsAt ||
          endsAt.getTime() - startsAt.getTime() > 8 * 60 * 60 * 1000
        )
          fail("Schedule a future consultation lasting at most eight hours")
        await requireAvailableAppointmentTime(tx, {
          clientId: request.clientId,
          headId: userId,
          conversationId: request.conversationId,
          startsAt,
          endsAt,
          exclude: { type: "consultation", id: consultation.id },
        })
        await tx.workflowConsultation.update({
          where: { id: consultation.id },
          data: { startsAt, endsAt, location: command.location },
        })
      } else if (!command.note.trim())
        fail("Provide a reason for declining the reschedule")
      await event(
        command.approve
          ? "CONSULTATION_RESCHEDULE_CONFIRMED"
          : "CONSULTATION_RESCHEDULE_DECLINED",
        command.approve
          ? `The department confirmed a replacement consultation for ${command.startsAt}. ${command.note}`
          : `The department declined the reschedule request. ${command.note} The current schedule remains unchanged.`,
        consultation.id,
      )
      break
    }
    case "REQUEST_REQUIREMENT": {
      requireManager()
      requireStage(
        ...consultationStates,
        "AGREEMENT_PAYMENT_PENDING",
        "READY_FOR_ACTIVATION",
      )
      const requirement = await tx.workflowRequirement.create({
        data: {
          requestId,
          title: command.title,
          details: command.details || null,
          mandatory: command.mandatory,
        },
      })
      if (consultationStates.includes(state)) {
        // New consultation requirements invalidate every outstanding proposal.
        await tx.workflowQuotation.updateMany({
          where: { requestId, status: { in: ["SENT", "PENDING_INTERNAL"] } },
          data: { status: "SUPERSEDED" },
        })
        await setState("CONSULTATION")
      }
      await event(
        "REQUIREMENT_REQUESTED",
        `Additional information requested: ${command.title}`,
        requirement.id,
      )
      break
    }
    case "SUBMIT_REQUIREMENT": {
      requireClient()
      const requirement = await tx.workflowRequirement.findFirst({
        where: { id: command.requirementId, requestId },
      })
      if (!requirement) fail("Requirement not found", 404)
      if (requirement.status === "COMPLETED")
        fail("This requirement is already complete", 409)
      if (requirement.status === "SUBMITTED")
        fail("This response is awaiting department review", 409)
      // Only a requested requirement gets here, so any earlier response on it
      // was rejected. The new response replaces it: the client resends the
      // earlier files it wants to keep, and dropped files stop counting toward
      // the limit while staying in the request's file history.
      const fileIds = [
        ...new Set(command.fileIds ?? (command.fileId ? [command.fileId] : [])),
      ]
      if (fileIds.length > 5) fail("Attach up to 5 files per response")
      for (const fileId of fileIds) await file(fileId, true)
      await tx.workflowRequirement.update({
        where: { id: requirement.id },
        data: {
          submission: command.submission || null,
          fileId: fileIds[0] ?? null,
          attachments: { set: fileIds.map((id) => ({ id })) },
          status: "SUBMITTED",
          reviewNote: null,
        },
      })
      await event(
        "REQUIREMENT_SUBMITTED",
        `Submitted for review: ${requirement.title}`,
        requirement.id,
      )
      break
    }
    case "REVIEW_REQUIREMENT": {
      requireManager()
      const requirement = await tx.workflowRequirement.findFirst({
        where: { id: command.requirementId, requestId, status: "SUBMITTED" },
      })
      if (!requirement) fail("No pending submission to review", 409)
      await tx.workflowRequirement.update({
        where: { id: requirement.id },
        data: {
          status: command.approve ? "COMPLETED" : "REQUESTED",
          reviewNote: command.note || null,
        },
      })
      await event(
        "REQUIREMENT_REVIEWED",
        `${command.approve ? "Completed" : "Changes requested"}: ${requirement.title}${command.note ? `. ${command.note}` : ""}`,
        requirement.id,
      )
      break
    }
    case "SCHEDULE_CONSULTATION": {
      requireManager()
      requireStage(...consultationStates)
      const startsAt = new Date(command.startsAt),
        endsAt = new Date(command.endsAt)
      if (
        startsAt <= new Date() ||
        endsAt <= startsAt ||
        endsAt.getTime() - startsAt.getTime() > 8 * 60 * 60 * 1000
      )
        fail("Schedule a future consultation lasting at most eight hours")
      await requireAvailableAppointmentTime(tx, {
        clientId: request.clientId,
        headId: userId,
        conversationId: request.conversationId,
        startsAt,
        endsAt,
      })
      const consultation = await tx.workflowConsultation.create({
        data: {
          requestId,
          startsAt,
          endsAt,
          location: command.location,
          notes: command.notes || null,
        },
      })
      await event(
        "CONSULTATION_SCHEDULED",
        "A consultation has been scheduled.",
        consultation.id,
      )
      break
    }
    case "COMPLETE_CONSULTATION":
    case "CANCEL_CONSULTATION": {
      requireManager()
      requireStage(...consultationStates)
      const consultation = await tx.workflowConsultation.findFirst({
        where: { id: command.consultationId, requestId, status: "SCHEDULED" },
      })
      if (!consultation) fail("Scheduled consultation not found", 409)
      const completed = command.type === "COMPLETE_CONSULTATION"
      if (completed && consultation.startsAt > new Date())
        fail("A future consultation cannot be marked complete", 409)
      await tx.workflowConsultation.update({
        where: { id: consultation.id },
        data: { status: completed ? "COMPLETED" : "CANCELLED" },
      })
      await event(
        completed ? "CONSULTATION_COMPLETED" : "CONSULTATION_CANCELLED",
        completed
          ? "Consultation completed."
          : "Consultation cancelled. The department head can schedule another session.",
        consultation.id,
      )
      break
    }
    case "PREPARE_QUOTATION":
      requireManager()
      requireStage("CONSULTATION", "REVISION_REQUESTED", "QUOTATION_PENDING")
      await requireConsultationComplete(
        tx,
        requestId,
        workflow.consultationRequired,
      )
      await setState("QUOTATION_PENDING")
      await event(
        "QUOTATION_PREPARATION",
        "Consultation requirements are complete. A quotation is being prepared.",
      )
      break
    case "FIXED_QUOTATION":
    case "CREATE_QUOTATION": {
      requireManager()
      requireStage(...consultationStates)
      if (await tx.workflowApproval.count({ where: { requestId } }))
        fail("The accepted quotation is immutable", 409)
      await requireConsultationComplete(
        tx,
        requestId,
        workflow.consultationRequired,
      )
      const fixedPrice = bookedFixedPrice(request)
      let input
      if (command.type === "FIXED_QUOTATION") {
        if (!fixedPrice)
          fail(
            "Only a fixed-price booking with a captured price can use package pricing",
            409,
          )
        input = {
          scope:
            request.projectRequirements || request.description || request.title,
          deliverables: [request.packageName || request.title],
          lineItems: [
            {
              description: request.packageName || request.title,
              quantity: 1,
              unitPrice: fixedPrice.amount,
            },
          ],
          currency: fixedPrice.currency,
          timeline:
            request.expectedTimeline ||
            "To be coordinated after project activation",
          paymentTerms: "Full payment before project activation.",
          paymentDue: workflow.paymentRequired ? fixedPrice.amount : "0.00",
          validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        }
      } else input = { ...command, validUntil: new Date(command.validUntil) }
      if (
        input.validUntil <= new Date() ||
        input.validUntil.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000
      )
        fail("Quotation validity must be within the next year")
      const total = amount(
        input.lineItems.reduce(
          (sum, item) => sum + cents(item.unitPrice) * BigInt(item.quantity),
          0n,
        ),
      )
      if (
        fixedPrice &&
        (total !== fixedPrice.amount || input.currency !== fixedPrice.currency)
      )
        fail("The quotation must match the booked fixed price and currency.")
      if (
        cents(input.paymentDue) > cents(total) ||
        (workflow.paymentRequired && cents(input.paymentDue) === 0n)
      )
        fail(
          "The commencement payment must be positive when required and cannot exceed the quotation total",
        )
      if (workflow.paymentRequired) {
        const collected = await recordedInvoiceCollections(
          tx,
          requestId,
          input.currency,
        )
        const remaining = new Prisma.Decimal(input.paymentDue).minus(collected)
        if (remaining.gt(0)) {
          if (input.currency !== "PHP")
            fail(
              "Record the required commencement payment against an invoice in the booking currency before sending this quotation.",
            )
          requireXenditCardAmount(remaining.toNumber())
        }
      }
      if (workflow.quotationApprovalRequired && !workflow.quotationApproverId)
        fail("Assign an authorized quotation approver first", 409)
      const latest = await tx.workflowQuotation.findFirst({
        where: { requestId },
        orderBy: { version: "desc" },
        select: { version: true },
      })
      await tx.workflowQuotation.updateMany({
        where: { requestId, status: { in: ["SENT", "PENDING_INTERNAL"] } },
        data: { status: "SUPERSEDED" },
      })
      const pending = workflow.quotationApprovalRequired
      const quote = await tx.workflowQuotation.create({
        data: {
          requestId,
          version: (latest?.version ?? 0) + 1,
          status: pending ? "PENDING_INTERNAL" : "SENT",
          scope: input.scope,
          deliverables: input.deliverables,
          lineItems: input.lineItems,
          total,
          currency: input.currency,
          timeline: input.timeline,
          paymentTerms: input.paymentTerms,
          paymentDue: input.paymentDue,
          validUntil: input.validUntil,
          createdById: userId,
          publishedAt: pending ? null : new Date(),
        },
      })
      await setState(pending ? "QUOTATION_PENDING" : "CLIENT_APPROVAL")
      await event(
        pending ? "QUOTATION_INTERNAL_REVIEW" : "QUOTATION_SENT",
        pending
          ? `Quotation v${quote.version} requires the assigned approver's review.`
          : `Quotation v${quote.version} is ready for the client's formal decision.`,
        quote.id,
        pending,
      )
      break
    }
    case "APPROVE_QUOTATION": {
      if (!permissions.approveQuotation)
        fail(
          "Only the explicitly assigned quotation approver can approve this quotation",
          403,
        )
      requireStage("QUOTATION_PENDING")
      const latest = await tx.workflowQuotation.findFirst({
        where: { requestId },
        orderBy: { version: "desc" },
      })
      if (
        !latest ||
        latest.id !== command.quotationId ||
        latest.status !== "PENDING_INTERNAL"
      )
        fail("Only the latest pending quotation can be approved", 409)
      if (latest.validUntil <= new Date())
        fail("This quotation has expired", 409)
      await tx.workflowQuotation.update({
        where: { id: latest.id },
        data: {
          status: "SENT",
          internallyApprovedById: userId,
          internallyApprovedAt: new Date(),
          publishedAt: new Date(),
        },
      })
      await setState("CLIENT_APPROVAL")
      await event(
        "QUOTATION_SENT",
        `Quotation v${latest.version} is ready for the client's formal decision.`,
        latest.id,
      )
      await event(
        "QUOTATION_INTERNAL_APPROVED",
        `Quotation v${latest.version} received internal approval.`,
        latest.id,
        true,
      )
      break
    }
    case "RETURN_QUOTATION": {
      if (!permissions.approveQuotation)
        fail(
          "Only the explicitly assigned quotation approver can return this quotation",
          403,
        )
      requireStage("QUOTATION_PENDING")
      const latest = await tx.workflowQuotation.findFirst({
        where: { requestId },
        orderBy: { version: "desc" },
      })
      if (
        !latest ||
        latest.id !== command.quotationId ||
        latest.status !== "PENDING_INTERNAL"
      )
        fail("Only the latest pending quotation can be returned", 409)
      // The quotation was never published, so the client sees neither this
      // version nor the note. The stage stays with the department head.
      await tx.workflowQuotation.update({
        where: { id: latest.id },
        data: { status: "REVISION_REQUESTED", decisionNote: command.note },
      })
      await event(
        "QUOTATION_RETURNED",
        `Quotation v${latest.version} was returned by the approver. ${command.note}`,
        latest.id,
        true,
      )
      break
    }
    case "RESPOND_QUOTATION": {
      requireClient()
      requireStage("CLIENT_APPROVAL")
      const quote = await tx.workflowQuotation.findFirst({
        where: { requestId },
        orderBy: { version: "desc" },
      })
      if (
        !quote ||
        quote.id !== command.quotationId ||
        !isPublishedSentQuotation(quote)
      )
        fail("Only the latest valid quotation can receive a decision", 409)
      if (quote.validUntil <= new Date())
        fail(
          "This quotation has expired. Ask the department head for a new version.",
          409,
        )
      if (workflow.quotationApprovalRequired && !quote.internallyApprovedAt)
        fail("Internal quotation approval is required", 409)
      await requireConsultationComplete(
        tx,
        requestId,
        workflow.consultationRequired,
      )
      if (command.decision === "DECLINE")
        await requireCancellablePayments(tx, [requestId])
      let paymentDue = quote.paymentDue
      if (command.decision === "ACCEPT") {
        await requireQuotationInvoiceCurrency(tx, requestId, quote.currency)
        if (workflow.paymentRequired) {
          const collected = await recordedInvoiceCollections(
            tx,
            requestId,
            quote.currency,
          )
          paymentDue = Prisma.Decimal.max(0, paymentDue.minus(collected))
          if (paymentDue.gt(0)) {
            if (quote.currency !== "PHP")
              fail(
                "Have Billing record the remaining commencement payment against an invoice in the booking currency before accepting.",
                409,
              )
            if (paymentDue.lt(xenditCardLimits.min))
              fail(
                "The remaining commencement payment is below the card minimum. Have Billing record the balance against an invoice before accepting.",
                409,
              )
            requireXenditCardAmount(paymentDue.toNumber(), 409)
            if (!(await workflowCheckoutMode(tx, request.clientId)))
              fail(
                "Payment checkout is unavailable. Try again before accepting.",
                409,
              )
          }
        }
        await requireBookingCollectionCapacity(
          tx,
          requestId,
          quote.currency,
          quote.total,
          workflow.paymentRequired ? paymentDue : undefined,
        )
      }
      const status =
        command.decision === "ACCEPT"
          ? "ACCEPTED"
          : command.decision === "DECLINE"
            ? "DECLINED"
            : "REVISION_REQUESTED"
      await tx.workflowQuotation.update({
        where: { id: quote.id },
        data: { status, decisionNote: command.note || null },
      })
      if (command.decision !== "ACCEPT") {
        await setState(
          command.decision === "DECLINE" ? "DECLINED" : "REVISION_REQUESTED",
        )
        if (command.decision === "DECLINE")
          await tx.serviceRequest.update({
            where: { id: requestId },
            data: { status: "CANCELLED" },
          })
        await event(
          `QUOTATION_${status}`,
          `The client ${command.decision === "DECLINE" ? "declined" : "requested revisions to"} quotation v${quote.version}.${command.note ? ` ${command.note}` : ""}`,
          quote.id,
        )
        break
      }
      // Formal acceptance, immutable approval, payment checklist and draft project
      // are committed atomically; ordinary messages cannot reach this operation.
      const approval = await tx.workflowApproval.create({
        data: {
          requestId,
          quotationId: quote.id,
          amount: quote.total,
          currency: quote.currency,
          approvedById: userId,
        },
      })
      const agreement = await tx.workflowAgreement.create({
        data: {
          requestId,
          mandatory: workflow.agreementRequired,
          status: "APPROVED",
          reviewedById: userId,
          reviewedAt: approval.approvedAt,
        },
      })
      const payment = await tx.workflowPayment.create({
        data: {
          requestId,
          mandatory: workflow.paymentRequired && paymentDue.gt(0),
          amount: paymentDue,
          currency: quote.currency,
        },
      })
      await tx.project.create({
        data: {
          requestId,
          quotationId: quote.id,
          clientId: request.clientId,
          name: request.title,
          description: quote.scope,
          status: "PLANNED",
          milestones: {
            create: quote.deliverables.map((title, index) => ({
              title,
              displayOrder: index,
            })),
          },
        },
      })
      await tx.serviceRequest.update({
        where: { id: requestId },
        data: {
          agreedPrice: quote.total,
          // The currency belongs to the price shown at submission, if there was one.
          ...(request.quotedPrice === null ? { currency: quote.currency } : {}),
        },
      })
      await setState("AGREEMENT_PAYMENT_PENDING")
      await event(
        "APPROVAL_CONFIRMED",
        `The client formally accepted quotation v${quote.version} for ${quote.currency} ${quote.total.toFixed(2)}. This acceptance confirms the service agreement. Complete any required payment before activation.`,
        approval.id,
      )
      await event(
        "AGREEMENT_CONFIRMED",
        "The service agreement is confirmed by the client's formal quotation acceptance. No separate signed agreement is required.",
        agreement.id,
      )
      await event(
        "PAYMENT_CREATED",
        workflow.paymentRequired
          ? payment.mandatory
            ? "Complete the remaining commencement payment before activation."
            : "Recorded invoice payments cover the commencement requirement."
          : "No mandatory commencement payment is required.",
        payment.id,
      )
      break
    }
    case "ATTACH_AGREEMENT": {
      if (!permissions.manage && !permissions.verifyPayment)
        fail("Agreement management requires an assigned authorization", 403)
      requireStage(...financialWorkflowStates)
      const agreement = await tx.workflowAgreement.findUnique({
        where: { requestId },
      })
      if (!agreement || agreement.status !== "PENDING")
        fail("The agreement is already submitted or approved", 409)
      const documentFileId = await file(command.fileId, true)
      await tx.workflowFile.update({
        where: { id: documentFileId },
        data: { clientVisible: true },
      })
      await tx.workflowAgreement.update({
        where: { requestId },
        data: { documentFileId },
      })
      await event(
        "AGREEMENT_ATTACHED",
        "The agreement document is ready for the client's signature.",
        agreement.id,
      )
      break
    }
    case "SIGN_AGREEMENT": {
      requireClient()
      requireStage(...financialWorkflowStates)
      const agreement = await tx.workflowAgreement.findUnique({
        where: { requestId },
      })
      if (!agreement || !canSubmitAgreement(agreement))
        fail(
          "An agreement document must be available before submitting the signed copy",
          409,
        )
      await tx.workflowAgreement.update({
        where: { requestId },
        data: {
          signedFileId: await file(command.fileId, true),
          status: "SUBMITTED",
        },
      })
      await event(
        "AGREEMENT_SUBMITTED",
        "The client submitted the signed agreement for review.",
        agreement.id,
      )
      break
    }
    case "REVIEW_AGREEMENT": {
      requireManager()
      requireStage(...financialWorkflowStates)
      const agreement = await tx.workflowAgreement.findUnique({
        where: { requestId },
      })
      if (!agreement || agreement.status !== "SUBMITTED")
        fail("No signed agreement is awaiting review", 409)
      await tx.workflowAgreement.update({
        where: { requestId },
        data: {
          status: command.approve ? "APPROVED" : "PENDING",
          reviewedById: userId,
          reviewedAt: new Date(),
        },
      })
      await event(
        "AGREEMENT_REVIEWED",
        `${command.approve ? "Agreement approved." : "A revised signed agreement is required."}${command.note ? ` ${command.note}` : ""}`,
        agreement.id,
      )
      break
    }
    case "COMPLETE_SANDBOX_PAYMENT": {
      requireClient()
      requireStage(...financialWorkflowStates)
      const payment = await tx.workflowPayment.findUnique({
        where: { requestId },
      })
      if (
        !payment ||
        !payment.mandatory ||
        payment.currency !== "PHP" ||
        payment.status !== "PENDING" ||
        payment.amount.lte(0) ||
        payment.xenditCheckoutId
      )
        fail("No outstanding payment is available for sandbox checkout", 409)
      const transactionId = randomUUID()
      const reference = `XENDIT-SANDBOX-${transactionId.toUpperCase()}`
      const verifiedAt = new Date()
      const data = Buffer.from(
        [
          "Nexus sandbox checkout receipt",
          "Provider: Xendit prototype (simulated)",
          "Status: Automatically verified",
          `Reference: ${reference}`,
          `Booking: ${request.referenceNumber || requestId}`,
          `Amount: ${payment.currency} ${payment.amount.toFixed(2)}`,
          "Card: **** 0002",
          `Verified at: ${verifiedAt.toISOString()}`,
          "Test payment only. No money was charged.",
        ].join("\n"),
      )
      const receipt = await tx.workflowFile.create({
        data: {
          requestId,
          uploaderId: userId,
          uploadId: transactionId,
          name: `${reference.toLowerCase()}.txt`,
          mimeType: "text/plain",
          size: data.length,
          sha256: createHash("sha256").update(data).digest("hex"),
          clientVisible: true,
          data,
        },
      })
      await tx.workflowPayment.update({
        where: { requestId },
        data: {
          proofFileId: receipt.id,
          reference,
          status: "VERIFIED",
          isTest: true,
          verifiedById: null,
          verifiedAt,
        },
      })
      await appendEvent(
        tx,
        requestId,
        null,
        "PAYMENT_VERIFIED",
        "Sandbox card payment succeeded and was automatically verified. No money was charged.",
        payment.id,
      )
      break
    }
    case "SUBMIT_PAYMENT":
    case "VERIFY_PAYMENT":
      return fail("Use Xendit checkout for commencement payment.", 410)
    case "ASSIGN_APPROVERS": {
      requireManager()
      const ids = [
        ...new Set(
          [command.quotationApproverId, command.paymentVerifierId].filter(
            (id): id is string => typeof id === "string",
          ),
        ),
      ]
      const count = await tx.user.count({
        where: {
          id: { in: ids },
          ...financialApproverScope,
          isActive: true,
          accountDeletedAt: null,
        },
      })
      if (count !== ids.length)
        fail("Select active authorized approver accounts")
      if (
        workflow.quotationApprovalRequired &&
        !command.quotationApproverId &&
        (await tx.workflowQuotation.count({
          where: { requestId, status: "PENDING_INTERNAL" },
        }))
      )
        fail("A pending quotation must retain an assigned approver", 409)
      await tx.requestWorkflow.update({
        where: { requestId },
        data: {
          quotationApproverId: command.quotationApproverId,
          ...(command.paymentVerifierId !== undefined && {
            paymentVerifierId: command.paymentVerifierId,
          }),
        },
      })
      const approver = command.quotationApproverId
        ? await tx.user.findUniqueOrThrow({
            where: { id: command.quotationApproverId },
            select: { fullName: true, email: true },
          })
        : null
      await event(
        "APPROVERS_ASSIGNED",
        `Quotation approver assignment updated: ${approver ? approver.fullName || approver.email : "unassigned"}.`,
        null,
        true,
      )
      break
    }
    case "STAFF_PROJECT": {
      requireManager()
      requireStage(
        "AGREEMENT_PAYMENT_PENDING",
        "READY_FOR_ACTIVATION",
        "ACTIVE_PROJECT",
      )
      const draft = await tx.project.findUnique({
        where: { requestId },
        select: { id: true },
      })
      await lockRows(tx, "Project", draft?.id)
      const project = await tx.project.findUnique({ where: { requestId } })
      if (
        !project ||
        !["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW"].includes(project.status)
      )
        fail("No planned or active project is available", 409)
      const teamIds = command.teamIds ?? []
      const teams =
        teamIds.length && request.acceptedDepartmentId
          ? await bookingTeams(tx, request.acceptedDepartmentId, teamIds)
          : []
      if (
        teams.length !== teamIds.length ||
        teams.some((team) => !team.employees.length)
      )
        fail("Select nonempty teams from the responsible department", 409)
      const selectedIds = new Set([
        ...command.employeeIds,
        ...teams.flatMap((team) => team.employees.map(({ id }) => id)),
      ])
      if (selectedIds.size > 30) fail("Select at most 30 department staff", 409)
      if (
        command.expectedEmployeeIds &&
        (command.expectedEmployeeIds.length !== selectedIds.size ||
          command.expectedEmployeeIds.some((id) => !selectedIds.has(id)))
      )
        fail(
          "Team membership changed. Review the current staff and try again.",
          409,
        )
      const eligible = await requireBookingStaff(
        tx,
        request.acceptedDepartmentId,
        [...selectedIds],
      )
      const previous = await tx.projectStaff.findMany({
        where: { projectId: project.id },
        select: { employeeId: true, employee: { select: { fullName: true } } },
      })
      const previousIds = new Set(previous.map(({ employeeId }) => employeeId))
      const added = eligible.filter(({ id }) => !previousIds.has(id))
      const removed = previous.filter(
        ({ employeeId }) => !selectedIds.has(employeeId),
      )
      await tx.projectStaff.deleteMany({
        where: {
          projectId: project.id,
          employeeId: { notIn: eligible.map((employee) => employee.id) },
        },
      })
      await tx.projectStaff.createMany({
        skipDuplicates: true,
        data: eligible.map((employee) => ({
          projectId: project.id,
          employeeId: employee.id,
          approvedById: userId,
        })),
      })
      const changes = []
      if (added.length)
        changes.push(
          `The department head added ${added.map(({ fullName }) => fullName).join(", ")} to the project team.`,
        )
      if (removed.length)
        changes.push(
          `The department head removed ${removed.map(({ employee }) => employee.fullName).join(", ")} from the project team.`,
        )
      await event(
        "STAFFING_APPROVED",
        changes.join(" ") || "The department head confirmed the project team.",
        project.id,
        true,
      )
      break
    }
    case "ACTIVATE_PROJECT": {
      requireManager()
      requireStage("READY_FOR_ACTIVATION")
      await requireConsultationComplete(
        tx,
        requestId,
        workflow.consultationRequired,
      )
      const draft = await tx.project.findUnique({
        where: { requestId },
        select: { id: true },
      })
      await lockRows(tx, "Project", draft?.id)
      const [approval, payment, project] = await Promise.all([
        tx.workflowApproval.findUnique({ where: { requestId } }),
        tx.workflowPayment.findUnique({ where: { requestId } }),
        tx.project.findUnique({
          where: { requestId },
          include: { staff: { select: { employeeId: true } } },
        }),
      ])
      if (!approval || !project || project.quotationId !== approval.quotationId)
        fail(
          "A formally accepted quotation and matching draft project are required",
          409,
        )
      if (
        workflow.paymentRequired &&
        !(await commencementSatisfied(
          tx,
          requestId,
          approval.quotationId,
          payment,
        ))
      )
        fail("The required commencement payment must be verified", 409)
      const now = new Date()
      await requireBookingStaff(
        tx,
        request.acceptedDepartmentId,
        project.staff.map(({ employeeId }) => employeeId),
        now,
      )
      const activated = await tx.project.updateMany({
        where: { id: project.id, status: "PLANNED" },
        data: {
          status: "IN_PROGRESS",
          startDate: now,
          ...(command.projectName ? { name: command.projectName } : {}),
        },
      })
      if (activated.count !== 1)
        fail("This project has already been activated", 409)
      await tx.serviceRequest.update({
        where: { id: requestId },
        data: { status: "ACTIVATED" },
      })
      await setState("ACTIVE_PROJECT")
      await event(
        "PROJECT_ACTIVATED",
        "Your project is active. Open the project workspace to view deliverables and progress.",
        project.id,
      )
      break
    }
    case "HOLD":
      requireManager()
      if (state === "ON_HOLD") fail("This workflow is already on hold", 409)
      await tx.requestWorkflow.update({
        where: { requestId },
        data: { previousState: state, state: "ON_HOLD" },
      })
      await event(
        "WORKFLOW_ON_HOLD",
        `Workflow placed on hold. ${command.note}`,
      )
      break
    case "RESUME":
      requireManager()
      requireStage("ON_HOLD")
      await tx.requestWorkflow.update({
        where: { requestId },
        data: {
          state: workflow.previousState ?? "CONSULTATION",
          previousState: null,
        },
      })
      await event(
        "WORKFLOW_RESUMED",
        `The department head resumed this workflow.${command.note ? ` ${command.note}` : ""}`,
      )
      break
    case "CANCEL":
      if (!permissions.isClient && !permissions.manage)
        fail("Only a participant can cancel this workflow", 403)
      await requireCancellablePayments(tx, [requestId])
      await setState("CANCELLED")
      await tx.serviceRequest.update({
        where: { id: requestId },
        data: { status: "CANCELLED" },
      })
      await tx.project.updateMany({
        where: { requestId, status: "PLANNED" },
        data: { status: "CANCELLED" },
      })
      await event("WORKFLOW_CANCELLED", `Workflow cancelled. ${command.note}`)
      break
    case "INTERNAL_NOTE":
      requireManager()
      await event("INTERNAL_NOTE", command.note, null, true)
      break
  }
  await refreshReadiness(tx, requestId, userId)
}

export async function actOnWorkflow(
  userId: string,
  requestId: string,
  input: unknown,
) {
  const { actionId, expectedVersion, command } = parseAction(input)
  const payloadHash = createHash("sha256")
    .update(JSON.stringify(command))
    .digest("hex")
  return getPrisma()!.$transaction(
    async (tx) => {
      await lockRequest(tx, requestId)
      const { request } = await workflowAccess(tx, userId, requestId)
      if (command.type === "COMPLETE_SANDBOX_PAYMENT") {
        const mode = await workflowCheckoutMode(tx, request.clientId)
        if (mode === "xendit-test" || mode === "xendit-live")
          fail("Use Xendit checkout for commencement payment.", 410)
        if (mode !== "local-simulator")
          fail("Sandbox checkout is disabled", 422)
      }
      const existing = await tx.workflowActionReceipt.findUnique({
        where: {
          requestId_actorId_actionId: { requestId, actorId: userId, actionId },
        },
      })
      if (existing) {
        if (existing.payloadHash !== payloadHash)
          fail("This action ID was already used for different input", 409)
        return snapshot(tx, userId, requestId)
      }
      if (!request.workflow || request.workflow.version !== expectedVersion)
        fail(
          "The workflow changed. Review the latest state and try again.",
          409,
        )
      const before = await workflowAuditSnapshot(tx, requestId, command)
      await runAction(tx, userId, requestId, command)
      const after = await workflowAuditSnapshot(tx, requestId, command)
      await tx.requestWorkflow.update({
        where: { requestId },
        data: { version: { increment: 1 } },
      })
      await tx.serviceRequest.update({
        where: { id: requestId },
        data: { updatedAt: new Date() },
      })
      await tx.workflowActionReceipt.create({
        data: { requestId, actorId: userId, actionId, payloadHash },
      })
      await writeServiceLog(
        tx,
        "WORKFLOW_ACTION_COMPLETED",
        requestId,
        requestId,
        userId,
        command.type,
        {
          targetLabel: `${request.service.name} (${request.referenceNumber ?? requestId})`,
          changes: workflowAuditChanges(command, before, after),
        },
      )
      return snapshot(tx, userId, requestId)
    },
    { timeout: 20_000 },
  )
}
