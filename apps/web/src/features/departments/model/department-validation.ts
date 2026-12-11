/**
 * Pure validation helpers for Admin: Department Management forms.
 *
 * Imported by unit tests under `node --test`, so avoid `@/` path aliases here.
 */

import { JOB_TITLE_PATTERN } from "../../../lib/validation.ts"

export const DEPARTMENT_LETTERS_SPACES_PATTERN = /^[\p{L} ]+$/u
export const DEPARTMENT_CODE_PATTERN = /^[A-Z]+$/
export const DEPARTMENT_DESCRIPTION_PATTERN = /^[\p{L} .,\r\n]+$/u
const HAS_LETTER_PATTERN = /\p{L}/u

export const DEPARTMENT_DESCRIPTION_MAX_LENGTH = 500

export type DepartmentDraft = {
  name: string
  code: string
  description: string
}

export type DepartmentField = keyof DepartmentDraft
export type DepartmentFieldErrors = Partial<Record<DepartmentField, string>>

export type TeamDraft = {
  name: string
  description: string
}

export type TeamField = keyof TeamDraft
export type TeamFieldErrors = Partial<Record<TeamField, string>>

function isValidDescriptionText(value: string): boolean {
  return (
    value.length <= DEPARTMENT_DESCRIPTION_MAX_LENGTH &&
    HAS_LETTER_PATTERN.test(value) &&
    DEPARTMENT_DESCRIPTION_PATTERN.test(value)
  )
}

/**
 * Edit forms save only what changed, and older names, codes and descriptions
 * may contain numbers or symbols. Only a value that differs from the stored
 * one (both trimmed) is checked; pass the stored values when editing an
 * existing department or team.
 */
function descriptionToValidate(
  description: string,
  storedDescription: string | null | undefined,
): string {
  const next = description.trim()
  if (storedDescription === undefined) return next
  return next === (storedDescription ?? "").trim() ? "" : next
}

export function validateDepartmentDraft(
  draft: DepartmentDraft,
  storedDescription?: string | null,
  stored: { name?: string; code?: string | null } = {},
): DepartmentFieldErrors {
  const errors: DepartmentFieldErrors = {}
  const name = draft.name.trim()
  const code = draft.code.trim().toUpperCase()
  const description = descriptionToValidate(
    draft.description,
    storedDescription,
  )

  if (!name) {
    errors.name = "Please enter a department name"
  } else if (name === stored.name?.trim()) {
    // Unchanged, so it is not saved again.
  } else if (name.length < 2 || name.length > 80) {
    errors.name = "Department name must be between 2 and 80 characters"
  } else if (!DEPARTMENT_LETTERS_SPACES_PATTERN.test(name)) {
    errors.name =
      "Department name must contain letters and spaces only (no numbers or symbols)"
  }

  if (code && code !== stored.code?.trim().toUpperCase()) {
    if (code.length < 2 || code.length > 20) {
      errors.code = "Department code must be between 2 and 20 characters"
    } else if (!DEPARTMENT_CODE_PATTERN.test(code)) {
      errors.code =
        "Department code must contain letters only (no numbers or symbols)"
    }
  }

  if (description) {
    if (description.length > DEPARTMENT_DESCRIPTION_MAX_LENGTH) {
      errors.description = `Department description must be ${DEPARTMENT_DESCRIPTION_MAX_LENGTH} characters or fewer`
    } else if (!isValidDescriptionText(description)) {
      errors.description =
        "Department description cannot contain numbers or symbols"
    }
  }

  return errors
}

export function validateMemberPosition(value: string): string | undefined {
  const position = value.trim()
  if (!position) return undefined

  const lower = position.toLowerCase()
  if (lower === "dept head" || lower === "department head") {
    return "Only the assigned Department Head can have the title 'Department Head'. For regular members, please specify their job title (e.g. Specialist, Analyst, Coordinator)."
  }
  if (position.length < 2 || position.length > 100) {
    return "Position must be between 2 and 100 characters"
  }
  // Same job-title rule as Employee Management.
  if (!JOB_TITLE_PATTERN.test(position)) {
    return "Position must include a letter and use only letters, numbers, spaces, and standard punctuation"
  }
  return undefined
}

export function validateTeamDraft(
  draft: TeamDraft,
  storedDescription?: string | null,
  storedName?: string,
): TeamFieldErrors {
  const errors: TeamFieldErrors = {}
  const name = draft.name.trim()
  const description = descriptionToValidate(
    draft.description,
    storedDescription,
  )

  if (!name) {
    errors.name = "Please enter a team name"
  } else if (name === storedName?.trim()) {
    // Unchanged, so it is not saved again.
  } else if (name.length < 2 || name.length > 80) {
    errors.name = "Team name must be between 2 and 80 characters"
  } else if (!DEPARTMENT_LETTERS_SPACES_PATTERN.test(name)) {
    errors.name =
      "Team name must contain letters and spaces only (no numbers or symbols)"
  }

  if (description) {
    if (description.length > DEPARTMENT_DESCRIPTION_MAX_LENGTH) {
      errors.description = `Team description must be ${DEPARTMENT_DESCRIPTION_MAX_LENGTH} characters or fewer`
    } else if (!isValidDescriptionText(description)) {
      errors.description = "Team description cannot contain numbers or symbols"
    }
  }

  return errors
}
