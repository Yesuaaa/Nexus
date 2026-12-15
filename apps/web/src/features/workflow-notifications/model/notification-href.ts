import type { Account } from "../../auth/model/types"

/**
 * Admins and Superadmins receive these notifications only as the assigned
 * approver or payment verifier. They cannot open the client conversation, so
 * the link goes to the approvals page. Null for everyone and everything else.
 */
export function approvalNotificationHref(
  { requestId, type }: { requestId: string | null; type: string },
  role: Account["role"],
): string | null {
  return requestId &&
    (role === "ADMIN" || role === "SUPERADMIN") &&
    /^(QUOTATION|APPROVERS|PAYMENT|AGREEMENT)_/.test(type)
    ? `/workflow-approvals?request=${encodeURIComponent(requestId)}`
    : null
}

/**
 * Staff handle client reviews and requests in Project Workspace, where the
 * client's note is shown. Null for clients and for everything else.
 */
export function workspaceNotificationHref(
  { entityId, type }: { entityId: string | null; type: string },
  role: Account["role"],
): string | null {
  if (!entityId || role !== "STAFF") return null
  const tab = /^PROJECT_DELIVERABLE_(CLIENT_APPROVED|REVISION_REQUESTED)$/.test(
    type,
  )
    ? "deliverables"
    : /^PROJECT_(CANCELLATION|CHANGE)_REQUESTED$/.test(type)
      ? "requests"
      : null
  return tab && `/project-workspace/${encodeURIComponent(entityId)}?tab=${tab}`
}
