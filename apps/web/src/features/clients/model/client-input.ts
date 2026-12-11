import {
  CONTACT_PHONE_PATTERN,
  EMAIL_MAX_LENGTH,
} from "../../../lib/validation.ts"

/**
 * Client account rules, identical to the API's `parseClientInput`. Each check
 * returns the message to show, or "" when the API accepts the value.
 */
export function clientNameIssue(value: string) {
  const { length } = value.trim()
  if (length < 2) return "Enter a name with at least 2 characters."
  if (length > 100) return "Enter a name with no more than 100 characters."
  return ""
}

export function clientEmailIssue(value: string) {
  const email = value.trim()
  return email.length <= EMAIL_MAX_LENGTH &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? ""
    : "invalid email address"
}

export function clientContactIssue(value: string) {
  return CONTACT_PHONE_PATTERN.test(value.trim())
    ? ""
    : "Enter 7 to 20 digits. Spaces, dashes, and a leading + are allowed."
}

type ClientProfile = { fullName: string; email: string; contactNumber: string }

/** The trimmed fields that differ from the saved client. */
export function changedClientFields(
  saved: { [Field in keyof ClientProfile]: string | null },
  typed: ClientProfile,
): Partial<ClientProfile> {
  const changed: Partial<ClientProfile> = {}
  for (const field of ["fullName", "email", "contactNumber"] as const)
    if (typed[field] !== (saved[field] ?? ""))
      changed[field] = typed[field].trim()
  return changed
}
