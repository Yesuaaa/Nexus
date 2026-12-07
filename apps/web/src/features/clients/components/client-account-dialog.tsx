import { useState } from "react"
import { AccountStatusDialog } from "@/features/accounts/components/account-status-dialog"
import { DeleteAccountDialog } from "@/features/accounts/components/delete-account-dialog"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import {
  changeClientAccount,
  type Client,
  type ClientAccountAction,
} from "../api/clients-api"

export function ClientAccountDialog({
  action,
  client,
  onClose,
  onSaved,
}: {
  action: ClientAccountAction
  client: Client
  onClose: () => void
  onSaved: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const successTitle = {
    status: client.isActive ? "Client deactivated" : "Client reactivated",
    archive: "Client moved to Archive",
    restore: "Client restored",
    permanent: "Client permanently deleted",
  }[action]

  async function save() {
    if (pending) return
    setPending(true)
    setError("")
    try {
      await changeClientAccount(client, action)
      onSaved()
      onClose()
      sileo.success({ title: successTitle })
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't update the client account."))
    } finally {
      setPending(false)
    }
  }

  const dialogProps = {
    account: client,
    directory: "Client Management",
    error,
    onClose,
    onConfirm: save,
  }
  return action === "status" || action === "restore" ? (
    <AccountStatusDialog
      {...dialogProps}
      saving={pending}
      restoring={action === "restore"}
    />
  ) : (
    <DeleteAccountDialog
      {...dialogProps}
      deleting={pending}
      permanent={action === "permanent"}
      archiveLabel="Archive"
    />
  )
}
