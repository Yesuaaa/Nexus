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
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error("Choose a nonempty file up to 5 MB.")
  const types: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    txt: "text/plain",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  }
  const mimeType =
    file.type || types[file.name.split(".").at(-1)?.toLowerCase() || ""]
  if (!mimeType || !Object.values(types).includes(mimeType))
    throw new Error(
      "Choose a PDF, Word document, PNG, JPEG, or plain text file.",
    )
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Couldn't read this file."))
    reader.onload = () => {
      const value = reader.result
      if (typeof value !== "string")
        return reject(new Error("Couldn't read this file."))
      resolve(value.slice(value.indexOf(",") + 1))
    }
    reader.readAsDataURL(file)
  })
  const result = await apiRequest<{ file: WorkflowFile }>(`${path(id)}/files`, {
    method: "POST",
    body: JSON.stringify({
      uploadId,
      contextual,
      name: file.name,
      mimeType,
      content,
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
