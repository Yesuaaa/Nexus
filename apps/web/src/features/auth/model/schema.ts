import {
  CONTACT_PHONE_PATTERN,
  NAME_PATTERN,
  PASSWORD_MAX_BYTES,
  isValidEmail,
  normalizeName,
  passwordIssue,
} from "../../../lib/validation.ts"
import type { AuthCopy } from "../content/auth-copy"
import type { AuthMode } from "./types"

export type Field =
  | "firstName"
  | "lastName"
  | "contactNumber"
  | "email"
  | "password"
  | "confirmPassword"
export type AuthFormValues = Record<Field, string>
type FieldErrors = Partial<Record<Field, string>>

export const registrationCodeLength = 6

export const fieldIds: Record<Field, string> = {
  firstName: "first-name",
  lastName: "last-name",
  contactNumber: "contact-number",
  email: "email",
  password: "password",
  confirmPassword: "confirm-password",
}

type FieldInteraction =
  | { type: "focus"; field: Field }
  | { type: "blur"; field: Field; invalid: boolean }

export function visibleFieldAfterInteraction(
  current: Field | null,
  interaction: FieldInteraction,
): Field | null {
  if (interaction.type === "focus") return current
  if (interaction.invalid) return interaction.field
  return current === interaction.field ? null : current
}

/** A contact number as typed, without characters no phone number uses. */
export function typedContactNumber(value: string): string {
  return value.replace(/[^\d+\s-]/g, "")
}

export function newPasswordIssue(password: string, copy: AuthCopy) {
  return passwordIssue(password, {
    short: copy.passwordShort,
    long: copy.passwordLong,
    uppercase: copy.passwordCapital,
    lowercase: copy.passwordLowercase,
    number: copy.passwordNumber,
    special: copy.passwordSpecial,
  })
}

export function validateAuth(
  mode: AuthMode,
  values: AuthFormValues,
  copy: AuthCopy,
): FieldErrors {
  const errors: FieldErrors = {}
  const email = values.email.trim()

  if (mode === "register") {
    // Each part follows the shared person-name rule (as the API checks the
    // joined full name), tested in the NFC form the API stores.
    const firstName = normalizeName(values.firstName)
    const lastName = normalizeName(values.lastName)
    const contact = values.contactNumber.trim()
    for (const [field, name, requiredMessage] of [
      ["firstName", firstName, copy.firstNameRequired],
      ["lastName", lastName, copy.lastNameRequired],
    ] as const) {
      if (!name) errors[field] = requiredMessage
      else if (!NAME_PATTERN.test(name)) errors[field] = copy.nameInvalid
    }
    if (
      !errors.firstName &&
      !errors.lastName &&
      `${firstName} ${lastName}`.length > 100
    )
      errors.lastName = copy.nameCombinedLength

    if (!contact) errors.contactNumber = copy.contactRequired
    else if (!CONTACT_PHONE_PATTERN.test(contact))
      errors.contactNumber = copy.contactInvalid
  }

  if (!email) errors.email = copy.emailRequired
  else if (!isValidEmail(email)) errors.email = copy.emailInvalid

  if (!values.password) errors.password = copy.passwordRequired
  else if (mode === "register") {
    const issue = newPasswordIssue(values.password, copy)
    if (issue) errors.password = issue
  } else if (
    new TextEncoder().encode(values.password).length > PASSWORD_MAX_BYTES
  )
    errors.password = copy.passwordLong

  if (mode === "register") {
    if (!values.confirmPassword) errors.confirmPassword = copy.confirmRequired
    else if (values.confirmPassword !== values.password)
      errors.confirmPassword = copy.passwordMismatch
  }

  return errors
}
