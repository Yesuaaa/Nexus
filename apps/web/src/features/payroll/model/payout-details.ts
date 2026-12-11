const batchesPath = "/module/payroll/disbursements/batches"

export function payoutBatchHref(batchId: string) {
  return `${batchesPath}?batch=${encodeURIComponent(batchId)}`
}
