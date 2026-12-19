import { apiRequest } from "@/features/auth/api/auth-api"

export const bankFormatsPath = "/api/payroll/disbursements/bank-formats"
export const bankBatchesPath = (id: string) =>
  `/api/payroll/disbursements/${id}/bank-batches`
export const genericBankFormat = "Generic CSV — Not Bank Certified"

export type Column = {
  field: string
  header: string
  required: boolean
  maxLength?: number
  value?: string
}
export type FormatDraft = {
  institution: string
  name: string
  description: string
  currency: string
  configuration: {
    delimiter: string
    header: boolean
    bom: boolean
    lineEnding: string
    dateFormat: string
    amountFormat: string
    columns: Column[]
  }
}
export type FormatVersion = FormatDraft & {
  id: string
  profileId: string
  version: number
  active: boolean
  createdAt: string
  createdBy: string
  activatedAt: string | null
  activatedBy: string | null
}
export type BankFormat = {
  id: string
  retiredAt: string | null
  versions: FormatVersion[]
}
export type BankFile = {
  id: string
  fileName: string
  size: number
  checksum: string
  instructionCount: number
  total: string
  currency: string
  createdAt: string
  createdBy: string
  version: Pick<
    FormatVersion,
    "id" | "profileId" | "name" | "institution" | "version"
  >
}
export type PreparedBankBatch = {
  id: string
  preparedAt: string
  _count: { instructions: number }
  exports: BankFile[]
}
export type BankFileReview = {
  institution: string
  name: string
  version: number
  currency: string
  count: number
  exports: number
  total: string
  valid: boolean
  columns: string[]
  results: {
    id: string
    amount: string
    masked: string
    issues: string[]
    cells: string[]
  }[]
}

export function postBankFile<T>(url: string, body?: object) {
  return apiRequest<T>(url, {
    method: "POST",
    body: JSON.stringify(body ?? {}),
  })
}
