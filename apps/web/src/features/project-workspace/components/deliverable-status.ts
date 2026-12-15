import { pillToneClass, type PillTone } from "@/components/ui/pill"
import type { ProjectDeliverableStatus } from "@/features/project-management/model/project-contracts"
import type { ProjectDeliverable } from "../api/project-workspace-api"

type DisplayStatus =
  | ProjectDeliverableStatus
  | "CLIENT_APPROVED"
  | "REVISION_REQUESTED"
  | "ESCALATED"

export function deliverableDisplayStatus(
  deliverable: ProjectDeliverable,
): DisplayStatus {
  if (
    deliverable.deliveryStatus === "IN_REVIEW" &&
    deliverable.submissions?.some(
      ({ status, workflowFile }) =>
        status === "ESCALATED" &&
        workflowFile.id === deliverable.workflowFileId,
    )
  )
    return "ESCALATED"
  if (deliverable.deliveryStatus === "SENT_TO_CLIENT") {
    if (deliverable.clientReview?.status === "APPROVED")
      return "CLIENT_APPROVED"
    if (deliverable.clientReview?.status === "REVISION_REQUESTED")
      return "REVISION_REQUESTED"
  }
  return deliverable.deliveryStatus
}

export function deliverableStatusLabel(status: DisplayStatus) {
  switch (status) {
    case "CLIENT_APPROVED":
      return "Client approved"
    case "REVISION_REQUESTED":
      return "Revision requested"
    case "IN_REVIEW":
      return "Attached"
    case "ESCALATED":
      return "Head review"
    case "REJECTED":
      return "Rejected"
    case "APPROVED":
      return "Approved"
    case "SENT_TO_CLIENT":
      return "Sent to client"
    default:
      return "Not submitted"
  }
}

export function deliverableStatusTone(status: DisplayStatus): PillTone {
  switch (status) {
    case "IN_REVIEW":
    case "ESCALATED":
    case "REVISION_REQUESTED":
      return "warning"
    case "REJECTED":
      return "danger"
    case "APPROVED":
    case "CLIENT_APPROVED":
      return "success"
    case "SENT_TO_CLIENT":
      return "info"
    default:
      return "neutral"
  }
}

/** Tone colours for a deliverable status badge that isn't a Pill. */
export function deliverableStatusClass(status: DisplayStatus) {
  return pillToneClass(deliverableStatusTone(status))
}
