import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import type { Account } from "@/features/auth/model/types"

export function AccountStatusDialog({
  account,
  saving,
  error,
  directory = "Account Management",
  restoring = Boolean(account.accountDeletedAt),
  onClose,
  onConfirm,
}: {
  account: Pick<Account, "email" | "isActive"> & {
    accountDeletedAt?: Account["accountDeletedAt"]
  }
  directory?: string
  restoring?: boolean
  saving: boolean
  error: string
  onClose: () => void
  onConfirm: () => void
}) {
  const action = restoring
    ? "Restore"
    : account.isActive
      ? "Deactivate"
      : "Reactivate"

  return (
    <ConfirmationDialog
      presentation="panel"
      title={`${action} account?`}
      subject={account.email}
      description={
        restoring
          ? `This account will return to ${directory} as inactive. Reactivate it separately to allow sign-in.`
          : account.isActive
            ? "This account will be signed out and unable to sign in. You can reactivate it later."
            : "This account will be able to sign in again with its existing password and role."
      }
      confirmLabel={`${action} account`}
      pendingLabel={restoring ? "Restoring..." : "Saving..."}
      pending={saving}
      destructive={!restoring && account.isActive}
      error={error}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}
