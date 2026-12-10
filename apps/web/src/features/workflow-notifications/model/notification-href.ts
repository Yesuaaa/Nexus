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
