/**
 * Pure rules for the profile page's personal details.
 *
 * Imported by unit tests under `node --test`, so avoid `@/` path aliases here.
 */

import {
  CONTACT_PHONE_PATTERN,
  NAME_PATTERN,
  normalizeName,
} from "../../../lib/validation.ts"

/**
 * What is wrong with the full name typed on the profile page, or "" when it
 * can be saved. Same rule as registration, Employee Management and the API.
 * A saved name that predates the rule can be kept unchanged, as the API
 * allows, so contact details can still be updated.
 */
export function profileNameIssue(value: string, saved: string): string {
  const name = normalizeName(value)
  if (name.length < 2) return "Enter at least 2 characters."
  if (name.length > 100) return "Enter no more than 100 characters."
  if (name !== normalizeName(saved) && !NAME_PATTERN.test(name))
    return "Letters, spaces, hyphens, apostrophes and periods only."
  return ""
}

/**
 * What is wrong with the contact number, or "" when it can be saved. Same rule
 * as registration and the API; it may be left empty.
 */
export function profileContactIssue(value: string): string {
  const contact = value.trim()
  return contact && !CONTACT_PHONE_PATTERN.test(contact)
    ? "Enter a valid contact number, such as 09123456789 or +63 912 345 6789."
    : ""
}
