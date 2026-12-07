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
import { saveClient, type Client } from "../api/clients-api"
import { PASSWORD_MIN_LENGTH, passwordIssue } from "@/lib/validation"
import { errorMessage } from "@/lib/error-message"

const clientNamePattern = /^(?=.*\p{L})[\p{L}\p{M} ]+$/u
const clientEmailPattern =
  /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+(?:com|ph|org|test)$/i

function isValidClientEmail(value: string) {
  const localPart = value.split("@")[0]
  return (
    value.length <= 254 &&
    localPart.length <= 64 &&
    // Client addresses must include a letter or number before the @ symbol.
    /[A-Za-z0-9]/.test(localPart) &&
    clientEmailPattern.test(value)
  )
}

const clientContactPattern = /^0[89][0-9]{9}$/

function clientNameIssue(value: string) {
  if (!clientNamePattern.test(value.trim()))
    return "Use letters and spaces only. Include at least one letter."
  if (value.trim().length < 2) return "Enter a name with at least 2 characters."
  return ""
}

function clientContactIssue(value: string) {
  if (!/^[0-9]+$/.test(value))
    return "Use digits only. Letters, spaces, and special characters are not allowed."
  if (!clientContactPattern.test(value))
    return "Enter exactly 11 digits starting with 09 or 08."
  return ""
}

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
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending) return
    const nameError = clientNameIssue(fullName)
    const contactError = clientContactIssue(contactNumber)
    if (nameError || contactError) {
      setError(nameError || contactError)
      return
    }
    if (!isValidClientEmail(email)) {
      setError("invalid email address")
      return
    }
    const passwordError = client ? null : passwordIssue(password)
    if (passwordError) {
      setError(passwordError)
      return
    }
    setPending(true)
    setError("")
    try {
      const saved = await saveClient(client?.id ?? null, {
        fullName: fullName.trim(),
        email: email.trim(),
        contactNumber: contactNumber.trim(),
        ...(!client ? { password, isActive: true } : {}),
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
              event.target.value ? clientNameIssue(event.target.value) : "",
            )
            setFullName(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required
          minLength={2}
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
          type="email"
          value={email}
          onChange={(event) => {
            event.currentTarget.setCustomValidity(
              isValidClientEmail(event.target.value)
                ? ""
                : "invalid email address",
            )
            setEmail(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required
          maxLength={254}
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
          inputMode="numeric"
          pattern="0[89][0-9]{9}"
          title="Enter exactly 11 digits starting with 09 or 08"
          value={contactNumber}
          onChange={(event) => {
            event.currentTarget.setCustomValidity(
              event.target.value ? clientContactIssue(event.target.value) : "",
            )
            setContactNumber(event.target.value)
            if (event.target.value) event.currentTarget.checkValidity()
          }}
          required
          minLength={11}
          maxLength={11}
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
