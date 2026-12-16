import { apiRequest } from "@/features/auth/api/auth-api"
import type { Account } from "@/features/auth/model/types"

export type PageAccessAction = "read" | "create" | "edit" | "delete"
export type AdminAccessPage = {
  id: string
  group: string
  label: string
  actions: PageAccessAction[]
}
export type AdminAccessCatalog = {
  pages: AdminAccessPage[]
  presets: { id: string; label: string; access: string[] }[]
}
export type AdminAccess = AdminAccessCatalog & {
  access: string[]
  employeeId: string | null
}

export function getAdminAccessCatalog(signal?: AbortSignal) {
  return apiRequest<AdminAccessCatalog>("/api/users/access-catalog", { signal })
}

export function getAdminAccess(id: string, signal?: AbortSignal) {
  return apiRequest<AdminAccess>(
    `/api/users/${encodeURIComponent(id)}/access`,
    { signal },
  )
}

export function saveAdminAccess(
  id: string,
  access: string[],
  previousAccess: string[],
) {
  return apiRequest<{ access: string[] }>(
    `/api/users/${encodeURIComponent(id)}/access`,
    {
      method: "PATCH",
      body: JSON.stringify({ access, previousAccess }),
    },
  )
}

export function getManagedAccount(id: string) {
  return apiRequest<{ user: Account }>(`/api/users/${encodeURIComponent(id)}`)
}

export type AccountList = {
  users: Account[]
  total: number
  page: number
  pageSize: number
}

export type AccountRole = Account["role"]
export type AccountSortKey =
  "member" | "role" | "status" | "department" | "createdAt" | "deletedAt"
export type AccountSortDirection = "asc" | "desc"

export type NewAccount = {
  email: string
  fullName: string
  contactNumber?: string
  position?: string
  password: string
  role: AccountRole
  departmentId?: string
  teamId?: string
}

export function listAccounts({
  search = "",
  role = "",
  page = 1,
  sort = "createdAt",
  direction = "desc",
  deleted = false,
  signal,
}: {
  search?: string
  /** An `AccountRole`, or "" for every role. */
  role?: string
  page?: number
  sort?: AccountSortKey
  direction?: AccountSortDirection
  /** List accounts in Trash instead of active ones. */
  deleted?: boolean
  signal?: AbortSignal
} = {}) {
  const params = new URLSearchParams({ page: String(page) })
  if (search) params.set("search", search)
  if (role) params.set("role", role)
  if (sort !== "createdAt") params.set("sort", sort)
  if (direction !== "desc") params.set("direction", direction)
  if (deleted) params.set("deleted", "true")
  return apiRequest<AccountList>(`/api/users?${params}`, { signal })
}

export function createAccount(data: NewAccount) {
  return apiRequest<{ user: Account }>("/api/users", {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export function changeAccountRole(id: string, role: AccountRole) {
  return apiRequest<{ user: Account }>(
    `/api/users/${encodeURIComponent(id)}/role`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    },
  )
}

/** Send only what changed; the API keeps the fields that are left out. */
export function updateAccount(
  id: string,
  data: {
    fullName?: string
    email?: string
    contactNumber?: string
    role?: AccountRole
  },
) {
  return apiRequest<{ user: Account }>(`/api/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
}

export function changeAccountStatus(id: string, isActive: boolean) {
  return apiRequest<{ user: Account }>(
    `/api/users/${encodeURIComponent(id)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  )
}

export function changeAccountPassword(id: string, newPassword: string) {
  return apiRequest<void>(`/api/users/${encodeURIComponent(id)}/password`, {
    method: "POST",
    body: JSON.stringify({ newPassword }),
  })
}

export async function moveAccountToTrash(id: string): Promise<void> {
  await apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  })
}

export function restoreAccount(id: string) {
  return apiRequest<{ user: Account }>(
    `/api/users/${encodeURIComponent(id)}/restore`,
    { method: "POST" },
  )
}

export async function permanentlyDeleteAccount(id: string): Promise<void> {
  await apiRequest(`/api/users/${encodeURIComponent(id)}/permanent`, {
    method: "DELETE",
  })
}
