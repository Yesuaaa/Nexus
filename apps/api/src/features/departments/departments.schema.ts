import { isJobTitle } from "../../shared/validation.js"

export const departmentColors = [
  "blue",
  "violet",
  "pink",
  "orange",
  "teal",
  "amber",
  "slate",
  "green",
  "red",
  "brown",
  "cyan",
] as const

export type DepartmentColor = (typeof departmentColors)[number]

const LETTERS_AND_SPACES_RE = /^[\p{L} ]+$/u
const LETTERS_ONLY_CODE_RE = /^[A-Z]+$/
const DESCRIPTION_ALLOWED_RE = /^[\p{L} .,\r\n]+$/u
const HAS_LETTER_RE = /\p{L}/u
const DESCRIPTION_MAX_LENGTH = 500

function isValidDescription(value: string): boolean {
  return (
    value.length <= DESCRIPTION_MAX_LENGTH &&
    HAS_LETTER_RE.test(value) &&
    DESCRIPTION_ALLOWED_RE.test(value)
  )
}

/** The stored department or team an update is compared with. */
export interface StoredDescription {
  description: string | null
}

/**
 * Edit forms re-send the stored description with every rename, and older
 * descriptions may contain numbers or symbols. An update whose trimmed
 * description equals the stored one is therefore not a description change:
 * it is left out of the update instead of being validated again.
 */
function changedDescription(
  description: string | null | undefined,
  stored: StoredDescription | null | undefined,
): string | null | undefined {
  if (description === undefined || !stored) return description
  return description === (stored.description?.trim() || null)
    ? undefined
    : description
}

function isDepartmentColor(value: unknown): value is DepartmentColor {
  return departmentColors.some((color) => color === value)
}

export interface DepartmentInput {
  name: string
  color: DepartmentColor
  code: string | null
  description: string | null
  headId: string | null
}

export interface TeamInput {
  name: string
  description: string | null
  leadId: string | null
  memberIds?: string[]
}

export function validateDepartmentCreateInput(
  body: unknown,
):
  { value: DepartmentInput; error?: never } | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >
  const name = typeof input.name === "string" ? input.name.trim() : ""
  const color = input.color === undefined ? "blue" : input.color
  const code =
    typeof input.code === "string" ? input.code.trim().toUpperCase() : null
  const description =
    typeof input.description === "string" ? input.description.trim() : null
  const headId =
    typeof input.headId === "string" && input.headId.trim()
      ? input.headId.trim()
      : null

  if (!name || name.length < 2 || name.length > 80) {
    return { error: "Department name must be between 2 and 80 characters" }
  }
  if (!LETTERS_AND_SPACES_RE.test(name)) {
    return {
      error:
        "Department name must contain letters and spaces only (no numbers or symbols)",
    }
  }
  if (!isDepartmentColor(color)) {
    return { error: "Invalid department color" }
  }
  if (code && (code.length < 2 || code.length > 20)) {
    return { error: "Department code must be between 2 and 20 characters" }
  }
  if (code && !LETTERS_ONLY_CODE_RE.test(code)) {
    return {
      error:
        "Department code must contain letters only (no numbers or symbols)",
    }
  }
  if (description && description.length > DESCRIPTION_MAX_LENGTH) {
    return {
      error: `Department description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer`,
    }
  }
  if (description && !isValidDescription(description)) {
    return {
      error: "Department description cannot contain numbers or symbols",
    }
  }

  return {
    value: {
      name,
      color,
      code: code || null,
      description: description || null,
      headId,
    },
  }
}

export function validateDepartmentUpdateInput(
  body: unknown,
  stored?: StoredDescription | null,
):
  | {
      value: {
        name?: string
        color?: DepartmentColor
        code?: string | null
        description?: string | null
        headId?: string | null
      }
      error?: never
    }
  | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >
  const name = typeof input.name === "string" ? input.name.trim() : undefined
  const color = input.color
  const code =
    input.code !== undefined
      ? typeof input.code === "string" && input.code.trim()
        ? input.code.trim().toUpperCase()
        : null
      : undefined
  const description = changedDescription(
    input.description !== undefined
      ? typeof input.description === "string" && input.description.trim()
        ? input.description.trim()
        : null
      : undefined,
    stored,
  )
  const headId =
    input.headId !== undefined
      ? typeof input.headId === "string" && input.headId.trim()
        ? input.headId.trim()
        : null
      : undefined

  if (name !== undefined && (name.length < 2 || name.length > 80)) {
    return { error: "Department name must be between 2 and 80 characters" }
  }
  if (name !== undefined && !LETTERS_AND_SPACES_RE.test(name)) {
    return {
      error:
        "Department name must contain letters and spaces only (no numbers or symbols)",
    }
  }
  if (color !== undefined && !isDepartmentColor(color)) {
    return { error: "Invalid department color" }
  }
  if (
    code !== undefined &&
    code !== null &&
    (code.length < 2 || code.length > 20)
  ) {
    return { error: "Department code must be between 2 and 20 characters" }
  }
  if (code !== undefined && code !== null && !LETTERS_ONLY_CODE_RE.test(code)) {
    return {
      error:
        "Department code must contain letters only (no numbers or symbols)",
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    description.length > DESCRIPTION_MAX_LENGTH
  ) {
    return {
      error: `Department description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer`,
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    !isValidDescription(description)
  ) {
    return {
      error: "Department description cannot contain numbers or symbols",
    }
  }

  return { value: { name, color, code, description, headId } }
}

export function validateMemberAssignmentInput(body: unknown):
  | {
      value: { employeeIds?: string[]; userIds?: string[] }
      error?: never
    }
  | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >
  const employeeIds = input.employeeIds
  const userIds = input.userIds

  if (
    (employeeIds === undefined && userIds === undefined) ||
    (employeeIds !== undefined &&
      (!Array.isArray(employeeIds) ||
        employeeIds.length === 0 ||
        employeeIds.length > 1000 ||
        !employeeIds.every(
          (employeeId) =>
            typeof employeeId === "string" &&
            employeeId.length > 0 &&
            employeeId.length <= 80,
        ))) ||
    (userIds !== undefined &&
      (!Array.isArray(userIds) ||
        userIds.length === 0 ||
        userIds.length > 1000 ||
        !userIds.every(
          (userId) =>
            typeof userId === "string" &&
            userId.length > 0 &&
            userId.length <= 80,
        )))
  ) {
    return { error: "Provide a list of employee IDs to assign" }
  }

  return {
    value: {
      employeeIds: employeeIds as string[] | undefined,
      userIds: userIds as string[] | undefined,
    },
  }
}

export function validateTeamCreateInput(
  body: unknown,
): { value: TeamInput; error?: never } | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >
  const name = typeof input.name === "string" ? input.name.trim() : ""
  const description =
    typeof input.description === "string" ? input.description.trim() : null
  const leadId =
    typeof input.leadId === "string" && input.leadId.trim()
      ? input.leadId.trim()
      : null
  const rawMemberIds = input.memberIds
  const memberIds =
    rawMemberIds === undefined
      ? undefined
      : Array.isArray(rawMemberIds)
        ? rawMemberIds
        : null

  if (!name || name.length < 2 || name.length > 80) {
    return { error: "Team name must be between 2 and 80 characters" }
  }
  if (!LETTERS_AND_SPACES_RE.test(name)) {
    return {
      error:
        "Team name must contain letters and spaces only (no numbers or symbols)",
    }
  }
  if (description && description.length > DESCRIPTION_MAX_LENGTH) {
    return {
      error: `Team description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer`,
    }
  }
  if (description && !isValidDescription(description)) {
    return {
      error: "Team description cannot contain numbers or symbols",
    }
  }

  if (
    memberIds === null ||
    (memberIds !== undefined &&
      (memberIds.length === 0 ||
        memberIds.length > 1000 ||
        !memberIds.every(
          (memberId) =>
            typeof memberId === "string" &&
            memberId.length > 0 &&
            memberId.length <= 80,
        ) ||
        new Set(memberIds).size !== memberIds.length))
  ) {
    return { error: "Provide at least one unique team member ID" }
  }

  return {
    value: {
      name,
      description: description || null,
      leadId,
      memberIds: memberIds as string[] | undefined,
    },
  }
}

export function validateTeamUpdateInput(
  body: unknown,
  stored?: StoredDescription | null,
):
  | {
      value: {
        name?: string
        description?: string | null
        leadId?: string | null
      }
      error?: never
    }
  | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >
  const name = typeof input.name === "string" ? input.name.trim() : undefined
  const description = changedDescription(
    input.description !== undefined
      ? typeof input.description === "string" && input.description.trim()
        ? input.description.trim()
        : null
      : undefined,
    stored,
  )
  const leadId =
    input.leadId !== undefined
      ? typeof input.leadId === "string" && input.leadId.trim()
        ? input.leadId.trim()
        : null
      : undefined

  if (name !== undefined && (name.length < 2 || name.length > 80)) {
    return { error: "Team name must be between 2 and 80 characters" }
  }
  if (name !== undefined && !LETTERS_AND_SPACES_RE.test(name)) {
    return {
      error:
        "Team name must contain letters and spaces only (no numbers or symbols)",
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    description.length > DESCRIPTION_MAX_LENGTH
  ) {
    return {
      error: `Team description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer`,
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    !isValidDescription(description)
  ) {
    return {
      error: "Team description cannot contain numbers or symbols",
    }
  }

  return { value: { name, description, leadId } }
}

export function validateDepartmentMemberUpdateInput(body: unknown):
  | {
      value: {
        position?: string | null
        teamId?: string | null
      }
      error?: never
    }
  | { value?: never; error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >

  let position: string | null | undefined = undefined
  if (input.position !== undefined) {
    if (input.position === null) {
      position = null
    } else if (typeof input.position === "string") {
      const trimmed = input.position.trim()
      if (!trimmed) {
        position = null
      } else if (trimmed.length < 2 || trimmed.length > 100) {
        return { error: "Position must be between 2 and 100 characters" }
      } else if (!isJobTitle(trimmed)) {
        // Same job-title rule as Employee Management, so a member saved there
        // as "UI/UX Designer" can still have their team changed here.
        return {
          error:
            "Position must include a letter and use only letters, numbers, spaces, and . , : ' & / ( ) + # _ - – —",
        }
      } else {
        position = trimmed
      }
    } else {
      return { error: "Invalid position value" }
    }
  }

  let teamId: string | null | undefined = undefined
  if (input.teamId !== undefined) {
    if (input.teamId === null) {
      teamId = null
    } else if (typeof input.teamId === "string") {
      teamId = input.teamId.trim() ? input.teamId.trim() : null
    } else {
      return { error: "Invalid team ID" }
    }
  }

  return { value: { position, teamId } }
}
