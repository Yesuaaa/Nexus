import { PayrollDisbursementsPage } from "@/features/payroll/pages/payroll-disbursements-page"

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string | string[] }>
}) {
  const { batch } = await searchParams
  const initialBatchId = typeof batch === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(batch) ? batch : ""
  return <PayrollDisbursementsPage key={initialBatchId} section="batches" initialBatchId={initialBatchId} />
}
