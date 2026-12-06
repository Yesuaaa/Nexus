import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import type { Account } from "@/features/auth/model/types"

export function DeleteAccountDialog({
  account,
  deleting,
  error,
  permanent,
  directory = "Account Management",
  archiveLabel = "Trash",
  onClose,
  onConfirm,
}: {
  account: Pick<Account, "email">
  directory?: string
  archiveLabel?: string
  deleting: boolean
  error: string
  permanent: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <ConfirmationDialog
      presentation="panel"
      title={
        permanent
          ? "Permanently delete account?"
          : `Move account to ${archiveLabel}?`
      }
      subject={account.email}
      description={
        permanent
          ? `This permanently deletes the account and cannot be undone. Accounts with related historical records must remain in ${archiveLabel}.`
          : `This moves the inactive account from ${directory} to ${archiveLabel}. You can restore it from there.`
      }
      confirmLabel={
        permanent ? "Delete Permanently" : `Move to ${archiveLabel}`
      }
      pendingLabel={permanent ? "Deleting..." : "Moving..."}
      pending={deleting}
      error={error}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}
