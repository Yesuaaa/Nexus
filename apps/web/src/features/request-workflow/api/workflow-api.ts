import { prepareDocumentUpload } from "@/lib/file-base64"
import {
  apiRequest,
  apiStreamRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import type { Workflow, WorkflowAction, WorkflowFile } from "../model/workflow"

const path = (id: string) => `/api/request-workflows/${encodeURIComponent(id)}`

export function getWorkflow(id: string, signal?: AbortSignal) {
  return apiRequest<Workflow>(path(id), { signal })
}

export function startXenditCheckout(id: string) {
  return apiRequest<
    | { status: "checkout"; checkoutUrl: string }
    | { status: "verified" | "confirming" }
  >(`${path(id)}/xendit/checkout`, { method: "POST" })
}

export function checkXenditPayment(id: string, signal?: AbortSignal) {
  return apiRequest<{ verified: boolean }>(`${path(id)}/xendit/check`, {
    method: "POST",
    signal,
  })
}

export function performWorkflowAction(
  id: string,
  action: WorkflowAction & { actionId: string; expectedVersion: number },
) {
  return apiRequest<Workflow>(`${path(id)}/actions`, {
    method: "POST",
    body: JSON.stringify(action),
  })
}

export async function uploadWorkflowFile(
  id: string,
  file: File,
  uploadId: string,
  contextual = false,
) {
  const attachment = await prepareDocumentUpload(file)
  const result = await apiRequest<{ file: WorkflowFile }>(`${path(id)}/files`, {
    method: "POST",
    body: JSON.stringify({
      uploadId,
      contextual,
      ...attachment,
    }),
  })
  return result.file
}

export async function downloadWorkflowFile(
  requestId: string,
  file: Pick<WorkflowFile, "id" | "name">,
) {
  return downloadAuthenticatedFile(
    `${path(requestId)}/files/${encodeURIComponent(file.id)}`,
    file.name,
  )
}

export async function createWorkflowFilePreviewUrl(
  requestId: string,
  fileId: string,
) {
  const response = await apiStreamRequest(
    `${path(requestId)}/files/${encodeURIComponent(fileId)}`,
  )
  return URL.createObjectURL(await response.blob())
}

export type ClientOutstandingAction = {
  id: string
  requestId: string | null
  destination?: string
  reference: string | null
  service: string
  title: string
  reason: string
  deadline?: string
}
export function listClientOutstandingActions(
  page: number,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ page: String(page) })
  return apiRequest<{
    actions: ClientOutstandingAction[]
    total: number
    page: number
    pageSize: number
  }>("/api/request-workflows/outstanding-actions?" + params, { signal })
}
