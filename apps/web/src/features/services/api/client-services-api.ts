import { apiRequest } from "@/features/auth/api/auth-api"
import {
  getWorkflow,
  performWorkflowAction,
} from "@/features/request-workflow/api/workflow-api"
import type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"

export async function cancelClientServiceRequest(
  request: ServiceRequestSummary,
) {
  if (request.acceptedDepartmentId) {
    const workflow = await getWorkflow(request.id)
    return performWorkflowAction(request.id, {
      type: "CANCEL",
      note: "Cancelled by the client from Service Requests.",
      actionId: crypto.randomUUID(),
      expectedVersion: workflow.version,
    })
  }
  return apiRequest(
    `/api/client/service-requests/${encodeURIComponent(request.id)}/cancel`,
    { method: "POST" },
  )
}
import type {
  Service,
  ServiceSpecialist,
  ServiceRequestReceipt,
  PricingModel,
  BillingInterval,
} from "./services-api"
import type { ProjectRequirementsDraft } from "../model/project-requirements"

export type { ServiceRequestStatus } from "@/features/service-operations/model/service-request-contracts"
export interface ServiceRequestSummary {
  id: string
  referenceNumber: string | null
  title: string
  description: string | null
  status: ServiceRequestStatus
  acceptedDepartmentId?: string | null
  packageName: string | null
  preferredSpecialistName: string | null
  projectGoals: string
  projectRequirements: string
  expectedTimeline: string
  additionalDetails: string | null
  pricingModel: PricingModel | null
  quotedPrice: string | null
  currency: string | null
  billingInterval: BillingInterval | null
  service: { id: string; name: string }
  package: { id: string; name: string } | null
  project?: { id: string } | null
  preferredSpecialist: {
    id: string
    fullName: string
    position: string | null
  } | null
  createdAt: string
  updatedAt: string
}
export interface ClientRequestsResponse {
  requests: ServiceRequestSummary[]
  total: number
  page: number
  pageSize: number
  summary: {
    total: number
    pending: number
    inProgress: number
    underConsultation?: number
    activated?: number
    completed: number
    cancelled: number
  }
}
export type ClientService = Service & { bookingAvailable: boolean }
export const bookingUnavailableMessage = "Booking is temporarily unavailable"

export async function listClientServices(): Promise<ClientService[]> {
  const result = await apiRequest<{ services: ClientService[] }>(
    "/api/client/services",
  )
  return result.services
}
export async function getClientService(id: string): Promise<ClientService> {
  const result = await apiRequest<{ service: ClientService }>(
    `/api/client/services/${encodeURIComponent(id)}`,
  )
  return result.service
}
export async function getClientServiceSpecialists(
  serviceId: string,
  signal?: AbortSignal,
): Promise<ServiceSpecialist[]> {
  const result = await apiRequest<{ specialists: ServiceSpecialist[] }>(
    `/api/client/services/${encodeURIComponent(serviceId)}/specialists`,
    { signal },
  )
  return result.specialists
}
export async function submitClientServiceRequest(
  data: ProjectRequirementsDraft & {
    serviceId: string
    packageId: string | null
    preferredSpecialistId: string | null
    submissionKey: string
  },
): Promise<ServiceRequestReceipt> {
  const result = await apiRequest<{ serviceRequest: ServiceRequestReceipt }>(
    "/api/client/service-requests",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  )
  return result.serviceRequest
}
export async function listMyServiceRequests(filters: {
  signal?: AbortSignal
  page: number
  search?: string
  status?: ServiceRequestStatus | ""
  sortOrder?: "asc" | "desc"
}): Promise<ClientRequestsResponse> {
  const params = new URLSearchParams({ page: String(filters.page) })
  if (filters.search) params.set("search", filters.search)
  if (filters.status) params.set("status", filters.status)
  if (filters.sortOrder) params.set("sortOrder", filters.sortOrder)
  return apiRequest<ClientRequestsResponse>(
    `/api/client/service-requests?${params}`,
    { signal: filters.signal },
  )
}
