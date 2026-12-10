/**
 * Pure rules for the profile page's personal details.
 *
 * Imported by unit tests under `node --test`, so avoid `@/` path aliases here.
 */

import { NAME_PATTERN, normalizeName } from "../../../lib/validation.ts"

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
