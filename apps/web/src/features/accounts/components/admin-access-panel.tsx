"use client"

import { useEffect, useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { ApiError } from "@/features/auth/api/auth-api"
import type { Account } from "@/features/auth/model/types"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import {
  getAdminAccess,
  saveAdminAccess,
  type AdminAccess,
} from "../api/accounts-api"
import { AdminPermissionEditor } from "./admin-permission-editor"

export function AdminAccessPanel({
  account,
  onClose,
}: {
  account: Pick<Account, "id" | "fullName" | "email">
  onClose: () => void
}) {
  const [saved, setSaved] = useState<AdminAccess | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()
    void getAdminAccess(account.id, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setSaved(result)
        setSelected(result.access)
      },
      (failure: unknown) => {
        if (!controller.signal.aborted)
          setError(errorMessage(failure, "Couldn't load page permissions."))
      },
    )
    return () => controller.abort()
  }, [account.id, attempt])

  function reload() {
    setSaved(null)
    setError("")
    setAttempt((current) => current + 1)
  }

  const changed = Boolean(saved && saved.access.join() !== selected.join())

  const panel = useSidePanel(onClose)
  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
      dismissible={false}
    >
      <SidePanelHeader
        title="Access Control"
        description={account.fullName || account.email}
        closeDisabled={pending}
      />
      <Form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!saved || !changed || pending) return
          setError("")
          setPending(true)
          try {
            await saveAdminAccess(account.id, selected, saved.access)
            sileo.success({ title: "Admin access updated" })
            onClose()
          } catch (failure) {
            if (failure instanceof ApiError && failure.status === 409)
              setSaved(null)
            setError(errorMessage(failure, "Couldn't save page permissions."))
          } finally {
            setPending(false)
          }
        }}
      >
        <SidePanelBody>
          {error && <Alert>{error}</Alert>}
          {!saved &&
            (error ? (
              <Button type="button" variant="outline" onClick={reload}>
                Reload permissions
              </Button>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                Loading page permissions…
              </p>
            ))}
          {saved && (
            <AdminPermissionEditor
              catalog={saved}
              access={selected}
              disabled={pending}
              onChange={setSelected}
            />
          )}
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => panel.close()}
          >
            Cancel
          </SidePanelButton>
          <SidePanelButton type="submit" disabled={pending || !changed}>
            {pending ? "Saving…" : "Save access"}
          </SidePanelButton>
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}
