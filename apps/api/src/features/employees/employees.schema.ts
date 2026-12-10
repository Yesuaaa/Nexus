import {
  EmploymentType,
  EmployeeStatus,
} from "../../generated/prisma/client.js"
import {
  isEmployeeMobileNumber,
  isJobTitle,
  isPersonName,
  isPlainObject,
  normalizePersonName,
  normalizedEmail,
} from "../../shared/validation.js"

const positionCharactersError =
  "Position must include a letter and use only letters, numbers, spaces, and . , : ' & / ( ) + # _ - – —"

export type EmployeeInput = {
  employeeId?: string
  fullName?: string
  email?: string | null
  contactNumber?: string | null
  position?: string | null
  employmentType?: EmploymentType
  status?: EmployeeStatus
  startDate?: Date | null
  departmentId?: string | null
  teamId?: string | null
  replacementHeadEmployeeId?: string
}

const requiredAssignmentFields = [
  "startDate",
  "departmentId",
  "teamId",
] as const

export function validateEmployeeInput(
  input: unknown,
  partial: boolean,
): { value: EmployeeInput } | { error: string } {
  if (!isPlainObject(input)) {
    return { error: "Provide a valid employee record" }
  }

  const body = input
  if (Object.prototype.hasOwnProperty.call(body, "userId")) {
    return {
      error: "Account associations are managed outside Employee Management",
    }
  }
  const value: EmployeeInput = {}

  if (body.employeeId !== undefined || !partial) {
    if (
      typeof body.employeeId !== "string" ||
      body.employeeId.trim().length < 2 ||
      body.employeeId.trim().length > 40 ||
      !/^EXP-[A-Za-z0-9_-]+$/.test(body.employeeId.trim())
    ) {
      return {
        error:
          "Employee ID must start with EXP- and contain up to 40 characters using letters, numbers, underscores, or hyphens",
      }
    }
    value.employeeId = body.employeeId.trim()
  }

  if (body.fullName !== undefined || !partial) {
    const fullName =
      typeof body.fullName === "string"
        ? normalizePersonName(body.fullName)
        : ""
    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      !isPersonName(fullName)
    ) {
      return {
        error:
          "Full name must be 2 to 100 characters using letters, spaces, hyphens, apostrophes, or periods",
      }
    }
    value.fullName = fullName
  }

  if (body.email !== undefined || !partial) {
    if (typeof body.email !== "string" || !body.email.trim()) {
      return { error: "Email is required" }
    }
    const email = normalizedEmail(body.email)
    if (!email) return { error: "Provide a valid email address" }
    value.email = email
  }

  if (body.contactNumber !== undefined || !partial) {
    if (typeof body.contactNumber !== "string" || !body.contactNumber.trim()) {
      return { error: "Contact number is required" }
    } else if (!isEmployeeMobileNumber(body.contactNumber.trim())) {
      return { error: "Provide 11 digits starting with 09 or 08" }
    } else value.contactNumber = body.contactNumber.trim()
  }

  if (body.position !== undefined || !partial) {
    if (typeof body.position !== "string" || !body.position.trim()) {
      return { error: "Position is required" }
    } else if (body.position.trim().length < 2) {
      return { error: "Position must be at least 2 characters" }
    } else if (body.position.trim().length > 100) {
      return { error: "Position must be 100 characters or fewer" }
    } else if (!isJobTitle(body.position.trim())) {
      return { error: positionCharactersError }
    } else value.position = body.position.trim()
  }

  if (body.employmentType !== undefined || !partial) {
    if (
      typeof body.employmentType !== "string" ||
      !Object.values(EmploymentType).includes(
        body.employmentType as EmploymentType,
      )
    ) {
      return { error: "Invalid employment type" }
    }
    value.employmentType = body.employmentType as EmploymentType
  }

  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !Object.values(EmployeeStatus).includes(body.status as EmployeeStatus)
    ) {
      return { error: "Invalid employment status" }
    }
    value.status = body.status as EmployeeStatus
  }

  if (body.replacementHeadEmployeeId !== undefined) {
    if (
      typeof body.replacementHeadEmployeeId !== "string" ||
      !body.replacementHeadEmployeeId.trim() ||
      body.replacementHeadEmployeeId.trim().length > 80
    ) {
      return { error: "Provide a valid temporary Department Head" }
    }
    value.replacementHeadEmployeeId = body.replacementHeadEmployeeId.trim()
  }

  for (const field of requiredAssignmentFields) {
    if (body[field] === undefined) {
      if (!partial) {
        return {
          error:
            field === "startDate"
              ? "Start date is required"
              : field === "departmentId"
                ? "Select a department"
                : "Choose a team or No team",
        }
      }
      continue
    }
    if (field === "teamId" && body.teamId === null) {
      value.teamId = null
      continue
    }
    if (body[field] === null || body[field] === "") {
      return {
        error:
          field === "startDate"
            ? "Start date is required"
            : field === "departmentId"
              ? "Select a department"
              : "Choose a team or No team",
      }
    }

    if (field === "startDate") {
      if (typeof body.startDate !== "string") {
        return { error: "Provide a valid start date" }
      }
      const parsed = new Date(body.startDate)
      if (
        Number.isNaN(parsed.getTime()) ||
        !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(body.startDate) ||
        parsed.toISOString().slice(0, 10) !== body.startDate.slice(0, 10)
      ) {
        return { error: "Provide a valid start date" }
      }
      value.startDate = parsed
      continue
    }

    if (field === "departmentId" || field === "teamId") {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return { error: `Provide a valid ${field}` }
      }
      value[field] = body[field].trim()
    }
  }

  return { value }
}
