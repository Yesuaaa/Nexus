export type WorkflowState =
  | "PENDING_REVIEW"
  | "CONSULTATION"
  | "QUOTATION_PENDING"
  | "CLIENT_APPROVAL"
  | "AGREEMENT_PAYMENT_PENDING"
  | "READY_FOR_ACTIVATION"
  | "ACTIVE_PROJECT"
  | "DECLINED"
  | "CANCELLED"
  | "REVISION_REQUESTED"
  | "ON_HOLD"

export type WorkflowFile = {
  id: string
  name: string
  mimeType: string
  size: number
  uploaderId: string
  createdAt: string
}

export type WorkflowRequirement = {
  id: string
  title: string
  details: string | null
  mandatory: boolean
  status: "REQUESTED" | "SUBMITTED" | "COMPLETED"
  submission: string | null
  fileId: string | null
  fileIds: string[]
  reviewNote: string | null
  createdAt: string
}

export type WorkflowQuotation = {
  id: string
  createdById?: string
  version: number
  status:
    | "PENDING_INTERNAL"
    | "SENT"
    | "ACCEPTED"
    | "DECLINED"
    | "REVISION_REQUESTED"
    | "SUPERSEDED"
  scope: string
  deliverables: string[]
  lineItems: { description: string; quantity: number; unitPrice: string }[]
  total: string
  currency: string
  timeline: string
  paymentTerms: string
  paymentDue: string
  paymentRemaining?: string
  validUntil: string
  decisionNote: string | null
  createdAt: string
}

export type WorkflowEvent = {
  id: string
  type: string
  summary: string
  entityId: string | null
  createdAt: string
  actor: { id: string; fullName: string | null } | null
}

export type Workflow = {
  request: {
    id: string
    referenceNumber: string | null
    title: string
    serviceName: string
    packageName: string | null
    pricingModel: string | null
    fixedPrice?: { amount: string; currency: string } | null
    goals: string
    requirements: string
    expectedTimeline: string
    client: { id: string; fullName: string | null }
    department: { id: string; name: string } | null
  }
  state: WorkflowState
  previousState: WorkflowState | null
  version: number
  nextAction: string
  consultationRequired: boolean
  consultationComplete?: boolean
  quotationApprovalRequired: boolean
  paymentRequired?: boolean
  checkoutMode?: "xendit-test" | "xendit-live" | "local-simulator" | null
  checkoutLimits?: { min: number; max: number }
  commencementInvoicePayments?: string
  permissions: {
    manage: boolean
    isClient: boolean
    approveQuotation: boolean
    verifyPayment: boolean
  }
  requirements: WorkflowRequirement[]
  files: WorkflowFile[]
  consultations: {
    id: string
    startsAt: string
    endsAt: string
    location: string
    notes: string | null
    status: "SCHEDULED" | "COMPLETED" | "CANCELLED"
  }[]
  quotations: WorkflowQuotation[]
  approval: {
    quotationId: string
    amount: string
    currency: string
    approvedById: string
    approvedAt: string
  } | null
  agreement: {
    id: string
    mandatory: boolean
    status: "PENDING" | "SUBMITTED" | "APPROVED"
    documentFileId: string | null
    signedFileId: string | null
  } | null
  payment: {
    id: string
    mandatory: boolean
    amount: string
    refundedAmount?: string
    currency: string
    status: "PENDING" | "SUBMITTED" | "VERIFIED"
    proofFileId: string | null
    reference: string | null
    sandbox?: boolean
  } | null
  project: {
    id: string
    workspaceId?: string
    name: string
    status: string
  } | null
  events: WorkflowEvent[]
  internal?: {
    teams?: { id: string; name: string; employeeIds: string[] }[]
    staff: {
      id: string
      fullName: string
      position: string | null
      status: string
      /** False when an assigned person left the department or lost their login. */
      eligible?: boolean
      skills: string[]
      activeProjectCount: number
      assigned: boolean
      availability?: {
        onFullDayLeave: boolean
        capacityHours: number | null
        assignedHours: number
        hasUnestimatedAssignments: boolean
      }
    }[]
    approvers: { id: string; fullName: string | null }[]
    quotationApproverId: string | null
    paymentVerifierId: string | null
    events: WorkflowEvent[]
  }
}

export type WorkflowAction =
  | {
      type: "RESPOND_CONSULTATION_RESCHEDULE"
      consultationId: string
      requestEventId: string
      approve: boolean
      startsAt: string
      endsAt: string
      location: string
      note: string
    }
  | {
      type: "REQUEST_CONSULTATION_RESCHEDULE"
      consultationId: string
      startsAt: string
      note: string
    }
  | {
      type: "REQUEST_REQUIREMENT"
      title: string
      details: string
      mandatory: boolean
    }
  | {
      type: "SUBMIT_REQUIREMENT"
      requirementId: string
      submission: string
      fileId?: string
      fileIds?: string[]
    }
  | {
      type: "REVIEW_REQUIREMENT"
      requirementId: string
      approve: boolean
      note: string
    }
  | {
      type: "SCHEDULE_CONSULTATION"
      startsAt: string
      endsAt: string
      location: string
      notes: string
    }
  | { type: "COMPLETE_CONSULTATION"; consultationId: string }
  | { type: "CANCEL_CONSULTATION"; consultationId: string }
  | { type: "PREPARE_QUOTATION" }
  | {
      type: "CREATE_QUOTATION"
      scope: string
      deliverables: string[]
      lineItems: { description: string; quantity: number; unitPrice: string }[]
      currency: string
      timeline: string
      paymentTerms: string
      paymentDue: string
      validUntil: string
    }
  | { type: "FIXED_QUOTATION" }
  | { type: "APPROVE_QUOTATION"; quotationId: string }
  | { type: "RETURN_QUOTATION"; quotationId: string; note: string }
  | {
      type: "RESPOND_QUOTATION"
      quotationId: string
      decision: "ACCEPT" | "DECLINE" | "REVISE"
      note: string
    }
  | { type: "ATTACH_AGREEMENT"; fileId: string }
  | { type: "SIGN_AGREEMENT"; fileId: string }
  | { type: "REVIEW_AGREEMENT"; approve: boolean; note: string }
  | { type: "COMPLETE_SANDBOX_PAYMENT" }
  | {
      type: "ASSIGN_APPROVERS"
      quotationApproverId: string | null
      paymentVerifierId?: string | null
    }
  | {
      type: "STAFF_PROJECT"
      employeeIds: string[]
      teamIds?: string[]
      expectedEmployeeIds?: string[]
    }
  | { type: "ACTIVATE_PROJECT"; projectName?: string }
  | { type: "HOLD" | "RESUME" | "CANCEL"; note: string }
  | { type: "INTERNAL_NOTE"; note: string }

export function paymentRefundLabel(payment: {
  amount: string
  refundedAmount?: string
}) {
  const refunded = Number(payment.refundedAmount ?? 0)
  if (refunded <= 0) return null
  return refunded >= Number(payment.amount) ? "Refunded" : "Partially refunded"
}

/**
 * True when the assigned approver, not the client, asked for the changes. Only
 * staff receive the internal event that tells the two apart.
 */
export function isReturnedByApprover(
  workflow: Pick<Workflow, "internal">,
  quotation: Pick<WorkflowQuotation, "id" | "status">,
) {
  return (
    quotation.status === "REVISION_REQUESTED" &&
    Boolean(
      workflow.internal?.events.some(
        (event) =>
          event.type === "QUOTATION_RETURNED" &&
          event.entityId === quotation.id,
      ),
    )
  )
}

export function canRespondToQuotation(
  workflow: Workflow,
  quotation: WorkflowQuotation,
  now: number,
) {
  return (
    workflow.permissions.isClient &&
    quotation.id === workflow.quotations.at(-1)?.id &&
    Date.parse(quotation.validUntil) > now &&
    quotation.status === "SENT" &&
    workflow.state === "CLIENT_APPROVAL"
  )
}
