import { AuditLogsPage } from "@/features/audit-logs/pages/audit-logs-page"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>
}) {
  const { account } = await searchParams
  return (
    <AuditLogsPage
      endpoint="/api/users/logs"
      title="Administration Logs"
      description="Review account changes from the past 30 days."
      searchPlaceholder="Search actor, account, or action"
      initialSearch={typeof account === "string" ? account.slice(0, 80) : ""}
      sourceLabels={{
        ACCOUNT_MANAGEMENT: "Account Management",
        CLIENT_MANAGEMENT: "Client Management",
        EMPLOYEE_MANAGEMENT: "Employee Management",
      }}
      operationActions={{
        CREATED: "Account created",
        PROFILE_UPDATED: "Profile updated",
        ROLE_CHANGED: "Role changed",
        STATUS_CHANGED: "Status changed",
        PASSWORD_RESET: "Password reset",
        ARCHIVED: "Account archived",
        RESTORED: "Account restored",
        DELETED: "Account deleted",
        ACCESS_CHANGED: "Admin access changed",
        ACCESS_ROLE_CREATED: "Admin access role created",
        ACCESS_ROLE_UPDATED: "Admin access role updated",
      }}
    />
  )
}
