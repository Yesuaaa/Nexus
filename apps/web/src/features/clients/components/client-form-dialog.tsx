"use client"

import { PasswordInput } from "@/components/ui/password-input"

import { FormInput } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"

import { Form } from "@/components/ui/form"

import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { RequiredMark } from "@/components/ui/required-mark"
import { focusRing } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { Modal, ModalFooter, ModalHeader } from "@/components/ui/modal"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { saveClient, type Client } from "../api/clients-api"
import {
  PASSWORD_MIN_LENGTH,
  passwordIssue,
  passwordPolicyHint,
} from "@/lib/validation"
import { errorMessage } from "@/lib/error-message"

const clientNamePattern = /^(?=.*\p{L})[\p{L}\p{M} ]+$/u
const clientEmailPattern =
  /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+(?:com|ph|org|test)$/i

function isValidClientEmail(value: string) {
  return (
    value.length <= 254 &&
    value.split("@")[0].length <= 64 &&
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

const inputClass = `h-10 w-full min-w-0 rounded-lg border-[#d6dfec] bg-background px-[11px] text-sm text-foreground placeholder:text-[#9aa8bb] ${focusRing}`

export function ClientFormDialog({
  client,
  onClose,
  onSaved,
}: {
  client: Client | null
  onClose: () => void
  onSaved: (client: Client) => void
}) {
  const [fullName, setFullName] = useState(client?.fullName ?? "")
  const [email, setEmail] = useState(client?.email ?? "")
  const [contactNumber, setContactNumber] = useState(
    client?.contactNumber ?? "",
  )
  const [password, setPassword] = useState("")
  const [isActive, setIsActive] = useState(client?.isActive ?? true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const emailError =
    email.length > 0 && !isValidClientEmail(email)
      ? "invalid email address"
      : ""
  const nameError = fullName.length > 0 ? clientNameIssue(fullName) : ""
  const contactError =
    contactNumber.length > 0 ? clientContactIssue(contactNumber) : ""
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
        isActive,
        ...(!client ? { password } : {}),
      })
      onSaved(saved)
    } catch (reason) {
      setError(
        errorMessage(reason, "Could not save the client. Please try again."),
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal
      onClose={onClose}
      busy={pending}
      closeOnEscape={false}
      size="lg"
      elevated
    >
      <ModalHeader
        title={client ? "Edit Client" : "Create Client"}
        description={
          client
            ? "Update the client's contact details and account status."
            : "Add a client account and set their initial login password."
        }
        closeLabel="Close client form"
        closeDisabled={pending}
      />
      <Form onSubmit={submit}>
        <fieldset
          disabled={pending}
          className="m-0 grid min-w-0 gap-4 border-0 p-5 disabled:opacity-60 sm:grid-cols-2 sm:p-6"
        >
          {error && <Alert className="sm:col-span-2">{error}</Alert>}
          <label className={fieldClass} htmlFor="client-name">
            <RequiredLabel>Full Name</RequiredLabel>
            <FormInput
              autoFocus
              id="client-name"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "client-name-error" : undefined}
              value={fullName}
              onChange={(event) => {
                event.currentTarget.setCustomValidity(
                  event.target.value ? clientNameIssue(event.target.value) : "",
                )
                setFullName(event.target.value)
              }}
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
            />
            {nameError && (
              <span
                id="client-name-error"
                role="status"
                className="text-[11px] leading-5 font-normal text-[#bc3649]"
              >
                {nameError}
              </span>
            )}
          </label>
          <label className={fieldClass} htmlFor="client-email">
            <RequiredLabel>Email Address</RequiredLabel>
            <FormInput
              id="client-email"
              type="email"
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "client-email-error" : undefined}
              value={email}
              onChange={(event) => {
                event.currentTarget.setCustomValidity(
                  isValidClientEmail(event.target.value)
                    ? ""
                    : "invalid email address",
                )
                setEmail(event.target.value)
              }}
              required
              maxLength={254}
              autoComplete="email"
            />
            {emailError && (
              <span
                id="client-email-error"
                role="status"
                className="text-[11px] leading-5 font-normal text-[#bc3649]"
              >
                {emailError}
              </span>
            )}
          </label>
          <label className={fieldClass} htmlFor="client-contact">
            <RequiredLabel>Contact Number</RequiredLabel>
            <FormInput
              id="client-contact"
              type="tel"
              inputMode="numeric"
              pattern="0[89][0-9]{9}"
              title="Enter exactly 11 digits starting with 09 or 08"
              aria-invalid={Boolean(contactError)}
              aria-describedby={
                contactError ? "client-contact-error" : undefined
              }
              value={contactNumber}
              onChange={(event) => {
                event.currentTarget.setCustomValidity(
                  event.target.value
                    ? clientContactIssue(event.target.value)
                    : "",
                )
                setContactNumber(event.target.value)
              }}
              required
              minLength={11}
              maxLength={11}
              autoComplete="tel"
            />
            {contactError && (
              <span
                id="client-contact-error"
                role="status"
                className="text-[11px] leading-5 font-normal text-[#bc3649]"
              >
                {contactError}
              </span>
            )}
          </label>
          <div className={fieldClass}>
            <label className="text-xs font-semibold" htmlFor="client-status">
              <RequiredLabel>Account Status</RequiredLabel>
            </label>
            <Select
              value={isActive ? "active" : "inactive"}
              onValueChange={(value) => setIsActive(value === "active")}
              disabled={pending}
            >
              <SelectTrigger id="client-status" className={inputClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[120]">
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <p className="m-0 text-[11px] text-[#738096]">
              Inactive clients cannot sign in.
            </p>
          </div>
          {!client && (
            <div className="grid min-w-0 gap-y-[7px] pb-4 sm:col-span-2">
              <label
                className="text-xs font-semibold"
                htmlFor="client-password"
              >
                <RequiredLabel>Initial Password</RequiredLabel>
              </label>
              <PasswordInput
                id="client-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={PASSWORD_MIN_LENGTH}
                maxLength={256}
                autoComplete="new-password"
                aria-describedby="client-password-hint"
              />
              <p
                id="client-password-hint"
                className="m-0 text-[11px] text-[#738096]"
              >
                {passwordPolicyHint} Share this password securely with the
                client.
              </p>
            </div>
          )}
        </fieldset>
        <ModalFooter>
          <Button
            type="button"
            variant="brandOutline"
            size="modal"
            className="cursor-pointer shadow-none"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={pending}
            variant="brand"
            size="modal"
            className="cursor-pointer shadow-none"
          >
            {pending ? "Saving…" : client ? "Save Changes" : "Create Client"}
          </Button>
        </ModalFooter>
      </Form>
    </Modal>
  )
}
