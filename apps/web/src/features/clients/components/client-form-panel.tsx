"use client"

import { PasswordRequirements } from "@/components/ui/password-requirements"
import { PasswordInput } from "@/components/ui/password-input"

import { FormInput } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"

import { Form } from "@/components/ui/form"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { RequiredMark } from "@/components/ui/required-mark"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { ChangePasswordForm } from "@/features/accounts/components/change-password-form"
import { createClient, updateClient, type Client } from "../api/clients-api"
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordIssue,
} from "@/lib/validation"
import {
  changedClientFields,
  clientContactIssue,
  clientEmailIssue,
  clientNameIssue,
} from "../model/client-input"
import { errorMessage } from "@/lib/error-message"

const fieldClass = `${formFieldClass} content-start pb-4`
function RequiredLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-4 items-center gap-1 leading-4">
      {children}
      <RequiredMark />
    </span>
  )
}

export function ClientFormPanel({
  client,
  canChangePassword,
  onClose,
  onSaved,
}: {
  client: Client | null
  canChangePassword: boolean
  onClose: () => void
  onSaved: (client: Client) => void
}) {
  const [fullName, setFullName] = useState(client?.fullName ?? "")
  const [email, setEmail] = useState(client?.email ?? "")
  const [contactNumber, setContactNumber] = useState(
    client?.contactNumber ?? "",
  )
  const [password, setPassword] = useState("")
  const panel = useSidePanel(onClose)
  const [changingPassword, setChangingPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  // A value the person did not touch never blocks saving the rest of the form.
  const issues = {
    fullName: (value: string) =>
      client && value === (client.fullName ?? "") ? "" : clientNameIssue(value),
    email: (value: string) =>
      client && value === client.email ? "" : clientEmailIssue(value),
    contactNumber: (value: string) =>
      client && value === (client.contactNumber ?? "")
        ? ""
        : clientContactIssue(value),
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending) return
    const issue =
      issues.fullName(fullName) ||
      issues.contactNumber(contactNumber) ||
      issues.email(email) ||
      (client ? "" : (passwordIssue(password) ?? ""))
    if (issue) {
      setError(issue)
      return
    }
    setPending(true)
    setError("")
    try {
      const typed = { fullName, email, contactNumber }
      const saved = client
        ? await updateClient(client.id, changedClientFields(client, typed))
        : await createClient({
            fullName: fullName.trim(),
            email: email.trim(),
            contactNumber: contactNumber.trim(),
            password,
            isActive: true,
          })
      panel.close(() => onSaved(saved))
    } catch (reason) {
      setError(
        errorMessage(reason, "Could not save the client. Please try again."),
      )
    } finally {
      setPending(false)
    }
  }
  const fields = (
    <fieldset
      disabled={pending}
      className="m-0 grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 border-0 p-0 disabled:opacity-60"
    >
      {error && <Alert className="col-span-2">{error}</Alert>}
      <label className={`${fieldClass} order-1`} htmlFor="client-name">
        <RequiredLabel>Full Name</RequiredLabel>
        <FormInput
          className="bg-[var(--portal-control-disabled,#f1f5f8)]"
          autoFocus
          id="client-name"
          value={fullName}
          onChange={(event) => {
            event.currentTarget.setCustomValidity(
              event.target.value ? issues.fullName(event.target.value) : "",
            )
            setFullName(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required={!client || Boolean(client.fullName)}
          maxLength={100}
          autoComplete="name"
        />
      </label>
      <label
        className={`${fieldClass} ${client ? "order-2" : "order-3 col-span-2"}`}
        htmlFor="client-email"
      >
        <RequiredLabel>Email Address</RequiredLabel>
        <FormInput
          className="bg-[var(--portal-control-disabled,#f1f5f8)]"
          id="client-email"
          // Not type="email": browsers reject some addresses the API accepts.
          type="text"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            event.currentTarget.setCustomValidity(
              event.target.value ? issues.email(event.target.value) : "",
            )
            setEmail(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required
          maxLength={EMAIL_MAX_LENGTH}
          autoComplete="email"
        />
      </label>
      <label
        className={`${fieldClass} ${client ? "order-3" : "order-2"}`}
        htmlFor="client-contact"
      >
        <RequiredLabel>Contact Number</RequiredLabel>
        <FormInput
          className="bg-[var(--portal-control-disabled,#f1f5f8)]"
          id="client-contact"
          type="tel"
          value={contactNumber}
          onChange={(event) => {
            event.currentTarget.setCustomValidity(
              event.target.value
                ? issues.contactNumber(event.target.value)
                : "",
            )
            setContactNumber(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required={!client || Boolean(client.contactNumber)}
          maxLength={21}
          autoComplete="tel"
        />
      </label>
      {client && canChangePassword && (
        <div className={`${fieldClass} order-4`}>
          <span>Password</span>
          <SidePanelButton
            variant="secondary"
            className="h-9 w-full"
            disabled={pending}
            onClick={() => setChangingPassword(true)}
          >
            Change password
          </SidePanelButton>
        </div>
      )}
      {!client && (
        <div className="grid min-w-0 order-4 col-span-2 gap-y-[7px] pb-4">
          <label className="text-xs font-semibold" htmlFor="client-password">
            <RequiredLabel>Initial Password</RequiredLabel>
          </label>
          <PasswordInput
            className="bg-[var(--portal-control-disabled,#f1f5f8)]"
            id="client-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={256}
            autoComplete="new-password"
            aria-describedby="client-password-hint"
          />
          <PasswordRequirements password={password} id="client-password-hint" />
          <p className="m-0 text-xs text-muted-foreground">
            Share this password securely with the client.
          </p>
        </div>
      )}
    </fieldset>
  )
  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
      dismissible={false}
    >
      {client && changingPassword ? (
        <ChangePasswordForm
          account={client}
          onClose={() => setChangingPassword(false)}
        />
      ) : (
        <>
          <SidePanelHeader
            title={client ? "Edit Client" : "Create Client"}
            description={
              client
                ? client.fullName || client.email
                : "Add a client account and set their initial login password."
            }
            closeLabel="Close client form"
            closeDisabled={pending}
          />
          <Form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <SidePanelBody>{fields}</SidePanelBody>
            <SidePanelFooter className="bg-[var(--portal-control-disabled,#f1f5f8)]">
              <SidePanelButton
                variant="secondary"
                onClick={() => panel.close()}
                disabled={pending}
              >
                Cancel
              </SidePanelButton>
              <SidePanelButton type="submit" disabled={pending}>
                {pending
                  ? "Saving..."
                  : client
                    ? "Save Changes"
                    : "Create Client"}
              </SidePanelButton>
            </SidePanelFooter>
          </Form>
        </>
      )}
    </SidePanel>
  )
}
