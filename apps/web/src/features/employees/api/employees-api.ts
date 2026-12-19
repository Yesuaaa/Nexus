import { apiRequest } from "@/features/auth/api/auth-api"
import type { DepartmentColor } from "@/features/departments/model/department-color"

export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN"
export type EmploymentStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE"
export type EmployeeAccountRole = "ADMIN" | "STAFF"

export type Employee = {
  id: string
  employeeId: string
  /** Null, like `accountId`, for an HR record without a login account. */
  accountRole?: EmployeeAccountRole | null
  accountDeletedAt?: string | null
  accountId?: string | null
  hasEmployeeRecord?: boolean
  fullName: string
  imageUrl?: string | null
  email: string | null
  contactNumber: string | null
  position: string | null
  employmentType: EmploymentType | null
  status: EmploymentStatus | null
  startDate: string | null
  departmentId: string | null
  teamId: string | null
  department: {
    id: string
    name: string
    code: string | null
    color: DepartmentColor
  } | null
  team: { id: string; name: string } | null
  hasAccount: boolean
  accountIsActive: boolean | null
  createdAt: string
  updatedAt: string
}

export type EmployeeInput = {
  employeeId?: string
  fullName?: string
  email?: string | null
  contactNumber?: string | null
  position?: string | null
  employmentType?: EmploymentType
  status?: EmploymentStatus
  startDate?: string | null
  departmentId?: string | null
  teamId?: string | null
  replacementHeadEmployeeId?: string
  password?: string
  accountRole?: EmployeeAccountRole | "USER"
  /** `updatedAt` of the copy being edited; a newer record refuses the save. */
  expectedUpdatedAt?: string
}

export type EmployeeStatusOptions = {
  isDepartmentHead: boolean
  replacementCandidates: {
    id: string
    employeeId: string
    fullName: string
    email: string | null
    startDate: string | null
  }[]
  recommendedReplacementEmployeeId: string | null
  willRestoreOriginalHead: boolean
}

export type EmployeeList = {
  employees: Employee[]
  total: number
  page: number
  pageSize: number
}

export async function listEmployees(filters: {
  signal?: AbortSignal
  search?: string
  departmentId?: string
  employmentType?: EmploymentType | ""
  status?: EmploymentStatus | ""
  page: number
  /** Rows per page, up to 100; the API's default is 10. */
  pageSize?: number
  archived?: boolean
}): Promise<EmployeeList> {
  const params = new URLSearchParams({ page: String(filters.page) })
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize))
  if (filters.archived) params.set("archived", "true")
  if (filters.search) params.set("search", filters.search)
  if (filters.departmentId) params.set("departmentId", filters.departmentId)
  if (filters.employmentType)
    params.set("employmentType", filters.employmentType)
  if (filters.status) params.set("status", filters.status)
  return apiRequest<EmployeeList>(`/api/employees?${params}`, {
    signal: filters.signal,
  })
}

export async function getEmployee(
  id: string,
  signal?: AbortSignal,
): Promise<Employee> {
  const result = await apiRequest<{ employee: Employee }>(
    `/api/employees/${encodeURIComponent(id)}`,
    { signal },
  )
  return result.employee
}

/** The teams of a department, readable without department details access. */
export async function listTeamOptions(
  departmentId: string,
  signal?: AbortSignal,
): Promise<{ id: string; name: string }[]> {
  const params = new URLSearchParams({ departmentId })
  const result = await apiRequest<{ teams: { id: string; name: string }[] }>(
    `/api/employees/team-options?${params}`,
    { signal },
  )
  return result.teams
}

export async function getEmployeeStatusOptions(
  id: string,
  signal?: AbortSignal,
): Promise<EmployeeStatusOptions> {
  return apiRequest<EmployeeStatusOptions>(
    `/api/employees/${encodeURIComponent(id)}/status-options`,
    { signal },
  )
}

export async function createEmployee(
  input: EmployeeInput &
    (
      | { accountRole: "ADMIN"; adminPageAccess?: string[] }
      | { accountRole?: "STAFF"; adminPageAccess?: never }
    ),
): Promise<Employee> {
  const result = await apiRequest<{ employee: Employee }>("/api/employees", {
    method: "POST",
    body: JSON.stringify(input),
  })
  return result.employee
}

export async function updateEmployee(
  id: string,
  input: EmployeeInput,
): Promise<Employee> {
  const result = await apiRequest<{ employee: Employee }>(
    `/api/employees/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify(input) },
  )
  return result.employee
}

export async function deactivateEmployeeLogin(id: string): Promise<void> {
  return setEmployeeLoginStatus(id, false)
}

export async function changeEmployeePassword(
  id: string,
  newPassword: string,
): Promise<void> {
  await apiRequest(
    `/api/employees/${encodeURIComponent(id)}/account/password`,
    {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    },
  )
}

export async function setEmployeeLoginStatus(
  id: string,
  isActive: boolean,
): Promise<void> {
  await apiRequest(`/api/employees/${encodeURIComponent(id)}/account/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  })
}

export async function createEmployeeLogin(
  id: string,
  password: string,
): Promise<Employee> {
  const result = await apiRequest<{ employee: Employee }>(
    `/api/employees/${encodeURIComponent(id)}/account`,
    { method: "POST", body: JSON.stringify({ password }) },
  )
  return result.employee
}

export async function deleteEmployeeLogin(id: string): Promise<void> {
  await apiRequest(`/api/employees/${encodeURIComponent(id)}/account`, {
    method: "DELETE",
  })
}

export async function createEmployeeProfile(
  accountId: string,
  input: EmployeeInput,
): Promise<Employee> {
  const result = await apiRequest<{ employee: Employee }>(
    `/api/employees/accounts/${encodeURIComponent(accountId)}/profile`,
    { method: "POST", body: JSON.stringify(input) },
  )
  return result.employee
}

export function permanentlyDeleteEmployeeLogin(id: string): Promise<void> {
  return apiRequest(
    `/api/employees/${encodeURIComponent(id)}/account/permanent`,
    { method: "DELETE" },
  )
}

export function restoreEmployeeLogin(id: string): Promise<void> {
  return apiRequest(
    `/api/employees/${encodeURIComponent(id)}/account/restore`,
    { method: "POST" },
  )
}
