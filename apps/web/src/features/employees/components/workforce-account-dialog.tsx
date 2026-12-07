import { useState } from "react"
import {
  changeAccountStatus,
  moveAccountToTrash,
  permanentlyDeleteAccount,
  restoreAccount,
} from "@/features/accounts/api/accounts-api"
import { AccountStatusDialog } from "@/features/accounts/components/account-status-dialog"
import { DeleteAccountDialog } from "@/features/accounts/components/delete-account-dialog"
import type { Account } from "@/features/auth/model/types"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import type { WorkforceAccountAction } from "./employee-row-actions"

export function WorkforceAccountDialog({
  account,
  action,
  onClose,
  onSaved,
}: {
  account: Account
  action: WorkforceAccountAction
  onClose: () => void
  onSaved: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const archived = Boolean(account.accountDeletedAt)

  async function save() {
    if (pending) return
    setPending(true)
    setError("")
    try {
      if (action === "account-status") {
        if (archived) await restoreAccount(account.id)
        else await changeAccountStatus(account.id, !account.isActive)
      } else if (archived) await permanentlyDeleteAccount(account.id)
      else await moveAccountToTrash(account.id)
      onSaved()
      onClose()
      sileo.success({ title: "Account updated" })
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't update the account."))
    } finally {
      setPending(false)
    }
  }

  if (action === "account-status")
    return (
      <AccountStatusDialog
        account={account}
        directory="Employee Management"
        saving={pending}
        error={error}
        onClose={onClose}
        onConfirm={() => void save()}
      />
    )
  return (
    <DeleteAccountDialog
      account={account}
      directory="Employee Management"
      archiveLabel="Archive"
      deleting={pending}
      error={error}
      permanent={archived}
      onClose={onClose}
      onConfirm={() => void save()}
    />
  )
}
