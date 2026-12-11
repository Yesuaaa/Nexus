import { isStrongPassword } from "../../shared/password-policy.js"
import { parseQueryString } from "../../shared/query-helpers.js"
import { parsePage } from "../../shared/query/pagination.js"
import {
  isContactNumber,
  isPlainObject,
  normalizedEmail,
} from "../../shared/validation.js"

function validClientName(value: unknown) {
  if (typeof value !== "string") return false
  const { length } = value.trim()
  return length >= 2 && length <= 100
}

type ClientInput = {
  email?: string
  fullName?: string
  contactNumber?: string
  isActive?: boolean
  password?: string
}

/** Creating needs every field; an edit keeps the saved value of omitted ones. */
export function parseClientInput(
  value: unknown,
  creating: boolean,
): ClientInput | null {
  if (!isPlainObject(value)) return null
  const input = value
  const sent = (field: keyof ClientInput) =>
    creating || input[field] !== undefined
  const email = normalizedEmail(input.email)
  if (
    (sent("email") && !email) ||
    (sent("fullName") && !validClientName(input.fullName)) ||
    (sent("contactNumber") &&
      (typeof input.contactNumber !== "string" ||
        !isContactNumber(input.contactNumber.trim()))) ||
    (input.isActive !== undefined && typeof input.isActive !== "boolean") ||
    (creating && !isStrongPassword(input.password))
  )
    return null
  return {
    ...(sent("email") ? { email } : {}),
    ...(sent("fullName")
      ? { fullName: (input.fullName as string).trim() }
      : {}),
    ...(sent("contactNumber")
      ? { contactNumber: (input.contactNumber as string).trim() }
      : {}),
    isActive: input.isActive ?? (creating ? true : undefined),
    ...(creating ? { password: input.password as string } : {}),
  }
}

export type ClientSort = "fullName" | "email" | "isActive" | "createdAt"
export type ClientFilters = {
  archived: boolean
  page: number
  search: string
  status: "" | "ACTIVE" | "INACTIVE"
  sortBy: ClientSort
  sortOrder: "asc" | "desc"
}

export function parseClientFilters(
  query: Record<string, unknown>,
): ClientFilters | null {
  const page = parsePage(query.page)
  const search = parseQueryString(query.search)
  const status = parseQueryString(query.status)
  const archived = parseQueryString(query.archived)
  const sortBy =
    query.sortBy === undefined ? "createdAt" : parseQueryString(query.sortBy)
  const sortOrder =
    query.sortOrder === undefined ? "desc" : parseQueryString(query.sortOrder)
  if (
    page === null ||
    search === null ||
    search.length > 100 ||
    status === null ||
    archived === null ||
    !["", "true", "false"].includes(archived) ||
    !["", "ACTIVE", "INACTIVE"].includes(status) ||
    sortBy === null ||
    !["fullName", "email", "isActive", "createdAt"].includes(sortBy) ||
    (sortOrder !== "asc" && sortOrder !== "desc")
  )
    return null
  return {
    archived: archived === "true",
    page,
    search,
    status: status as ClientFilters["status"],
    sortBy: sortBy as ClientSort,
    sortOrder,
  }
}
