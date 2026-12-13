import type { ProjectStatus } from "@/features/project-management/model/project-contracts"
import type {
  ProjectDeliverable,
  ProjectTask,
  ProjectWorkspaceWorkstream,
} from "../api/project-workspace-api"

/** Completed and cancelled projects are read-only in every tab. */
export const isProjectEnded = (status: ProjectStatus) =>
  status === "COMPLETED" || status === "CANCELLED"

export const canEditProjectPlan = (stream: ProjectWorkspaceWorkstream) =>
  !isProjectEnded(stream.status) &&
  Boolean(stream.isDepartmentHead || stream.isTeamLead)

/** Files can be submitted only while a project is running. */
export const acceptsSubmissions = (status: ProjectStatus) =>
  ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(status)

/** Staff owe a file: none yet, one rejected, or one the client sent back. */
export const awaitsSubmission = ({
  deliveryStatus,
  clientReview,
}: Pick<ProjectDeliverable, "deliveryStatus" | "clientReview">) =>
  deliveryStatus === "NOT_SUBMITTED" ||
  deliveryStatus === "REJECTED" ||
  (deliveryStatus === "SENT_TO_CLIENT" &&
    clientReview?.status === "REVISION_REQUESTED")

const expectedExtensions: Record<string, RegExp> = {
  PDF: /\.pdf$/iu,
  "Word document": /\.docx?$/iu,
  Image: /\.(png|jpe?g)$/iu,
  "Plain text": /\.txt$/iu,
}

/** Older deliverables may hold free text here, which cannot be compared. */
export const isExpectedFile = (
  expectedFileType: string | null,
  fileName: string,
) => expectedExtensions[expectedFileType ?? ""]?.test(fileName) ?? true

/**
 * The client's note on the version they have now, or the request staff are
 * still working on while its replacement is prepared and reviewed.
 */
export function currentClientFeedback({
  deliveryStatus,
  clientReview,
  submissions,
}: Pick<
  ProjectDeliverable,
  "deliveryStatus" | "clientReview" | "submissions"
>) {
  if (deliveryStatus === "SENT_TO_CLIENT") return clientReview?.note ?? null
  return (
    submissions?.find((submission) => submission.clientReview)?.clientReview
      ?.note ?? null
  )
}

/** Staffing follows the API, which pauses team changes while on hold. */
export const canChangeTeam = (status: ProjectStatus) =>
  ["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW"].includes(status)

/**
 * Why a workspace cannot be completed yet, or null when it can. Cancelled
 * services do not count, as long as another service is still running.
 */
export function completionBlocker(workstreams: ProjectWorkspaceWorkstream[]) {
  const remaining = workstreams.filter(({ status }) => status !== "CANCELLED")
  const running = remaining.filter(({ status }) => acceptsSubmissions(status))
  if (remaining.some(({ status }) => status === "PLANNED"))
    return "Start every service before completing the workspace."
  if (!running.length)
    return "This workspace has no active services to complete."
  if (
    running.some(
      ({ plan }) =>
        !plan ||
        plan.phases.some((phase) =>
          phase.tasks.some((task) => task.status !== "DONE"),
        ),
    )
  )
    return "Finish every project task first."
  if (
    running.some((stream) =>
      stream.milestones?.some(
        (deliverable) => deliverable.deliveryStatus !== "SENT_TO_CLIENT",
      ),
    )
  )
    return "Send every deliverable to the client first."
  if (running.some((stream) => stream.milestones?.some(awaitsSubmission)))
    return "Send the client the revisions they asked for first."
  const unpaid = running.find(
    ({ completionPaymentStatus }) =>
      completionPaymentStatus === "BALANCE_DUE" ||
      completionPaymentStatus === "INVOICE_BALANCE_DUE" ||
      completionPaymentStatus === "AMOUNT_UNKNOWN" ||
      completionPaymentStatus === "DRAFT_INVOICES",
  )
  if (unpaid)
    return unpaid.completionPaymentStatus === "BALANCE_DUE"
      ? `${unpaid.name} must be paid in full first.`
      : unpaid.completionPaymentStatus === "INVOICE_BALANCE_DUE"
        ? `Reconcile outstanding issued invoices for ${unpaid.name} first.`
        : unpaid.completionPaymentStatus === "DRAFT_INVOICES"
          ? `Issue or cancel draft invoices for ${unpaid.name} first.`
          : `Confirm the agreed price or issue an invoice for ${unpaid.name} first.`
  if (
    running.some((stream) =>
      stream.milestones?.some(
        ({ clientReview }) => clientReview?.status !== "APPROVED",
      ),
    )
  )
    return "The client must accept every deliverable first."
  return null
}

/** Client requests the department head still needs to answer. */
export function openClientItems(workstreams: ProjectWorkspaceWorkstream[]) {
  const running = workstreams.filter(({ status }) => acceptsSubmissions(status))
  const requests = running.flatMap((stream) =>
    (stream.changeRequests ?? []).filter(({ status }) => status === "PENDING"),
  )
  return {
    changes: requests.filter(({ kind }) => kind === "CHANGE").length,
    cancellations: requests.filter(({ kind }) => kind === "CANCELLATION")
      .length,
  }
}

/**
 * Applies only what the person changed since they opened the task, so a newer
 * status or assignment saved elsewhere is not put back to its old value.
 */
export const mergeTaskEdits = (
  latest: ProjectTask,
  opened: ProjectTask,
  draft: ProjectTask,
): ProjectTask => ({
  ...latest,
  ...(draft.title !== opened.title && { title: draft.title }),
  ...(draft.role !== opened.role && { role: draft.role }),
  ...(draft.status !== opened.status && { status: draft.status }),
  ...((draft.employeeId ?? null) !== (opened.employeeId ?? null) && {
    employeeId: draft.employeeId,
  }),
  ...((draft.dueDate ?? null) !== (opened.dueDate ?? null) && {
    dueDate: draft.dueDate,
  }),
})
