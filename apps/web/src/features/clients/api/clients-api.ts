import { apiRequest } from "@/features/auth/api/auth-api"
import type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"

export type ClientInput = {
  fullName: string
  email: string
  contactNumber: string
  isActive?: boolean
  password?: string
}

export async function createClient(input: ClientInput): Promise<Client> {
  const result = await apiRequest<{ client: Client }>("/api/clients", {
    method: "POST",
    body: JSON.stringify(input),
  })
  return result.client
}

/** Fields left out keep their saved value. */
export async function updateClient(
  id: string,
  input: Partial<Pick<ClientInput, "fullName" | "email" | "contactNumber">>,
): Promise<Client> {
  const result = await apiRequest<{ client: Client }>(
    `/api/clients/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  )
  return result.client
}

export type Client = {
  id: string
  fullName: string | null
  email: string
  contactNumber: string | null
  isActive: boolean
  createdAt: string
}
export type ClientDetails = Pick<
  Client,
  "id" | "fullName" | "email" | "contactNumber" | "isActive" | "createdAt"
>
export type ClientServiceRequest = {
  id: string
  title: string
  status: ServiceRequestStatus
  createdAt: string
  service: { id: string; name: string }
}
export type ClientProject = {
  id: string
  name: string
  status: "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED"
  startDate: string | null
  createdAt: string
}
export type ClientPage<T> = {
  rows: T[]
  total: number
  page: number
  pageSize: number
}
export type ClientSort = "fullName" | "email" | "isActive" | "createdAt"
export type ClientStatus = "" | "ACTIVE" | "INACTIVE"
export type ClientAccountAction = "status" | "archive" | "restore" | "permanent"

export function changeClientAccount(
  client: Pick<Client, "id" | "isActive">,
  action: ClientAccountAction,
): Promise<void> {
  const url = `/api/clients/${encodeURIComponent(client.id)}`
  if (action === "status")
    return apiRequest(`${url}/status`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !client.isActive }),
    })
  if (action === "restore")
    return apiRequest(`${url}/restore`, { method: "POST" })
  return apiRequest(action === "permanent" ? `${url}/permanent` : url, {
    method: "DELETE",
  })
}
export type ClientList = {
  clients: Client[]
  total: number
  page: number
  pageSize: number
}
export type ClientFilters = {
  archived?: boolean
  page: number
  search: string
  status: ClientStatus
  sortBy: ClientSort
  sortOrder: "asc" | "desc"
}

export function listClients(
  filters: ClientFilters & { signal?: AbortSignal },
): Promise<ClientList> {
  const params = new URLSearchParams({
    page: String(filters.page),
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
  })
  if (filters.search) params.set("search", filters.search)
  if (filters.status) params.set("status", filters.status)
  if (filters.archived) params.set("archived", "true")
  return apiRequest<ClientList>(`/api/clients?${params}`, {
    signal: filters.signal,
  })
}

export async function getClientDetails(
  id: string,
  signal?: AbortSignal,
): Promise<{
  client: ClientDetails
  serviceRequestCount: number
  projectCount: number
}> {
  return apiRequest(`/api/clients/${encodeURIComponent(id)}`, { signal })
}

export async function listClientServiceRequests(
  id: string,
  page: number,
  signal?: AbortSignal,
): Promise<ClientPage<ClientServiceRequest>> {
  const result = await apiRequest<{
    serviceRequests: ClientServiceRequest[]
    total: number
    page: number
    pageSize: number
  }>(`/api/clients/${encodeURIComponent(id)}/service-requests?page=${page}`, {
    signal,
  })
  return { ...result, rows: result.serviceRequests }
}

export async function listClientProjects(
  id: string,
  page: number,
  signal?: AbortSignal,
): Promise<ClientPage<ClientProject>> {
  const result = await apiRequest<{
    projects: ClientProject[]
    total: number
    page: number
    pageSize: number
  }>(`/api/clients/${encodeURIComponent(id)}/projects?page=${page}`, {
    signal,
  })
  return { ...result, rows: result.projects }
}
