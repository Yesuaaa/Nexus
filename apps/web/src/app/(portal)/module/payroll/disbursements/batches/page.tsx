import { PayrollDisbursementsPage } from "@/features/payroll/pages/payroll-disbursements-page"

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{
    batch?: string | string[]
    payout?: string | string[]
  }>
}) {
  const { batch, payout } = await searchParams
  const initialBatchId =
    typeof batch === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(batch)
      ? batch
      : ""
  const initialPayoutItemId =
    typeof payout === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(payout)
      ? payout
      : ""
  return (
    <PayrollDisbursementsPage
      key={`${initialBatchId}:${initialPayoutItemId}`}
      section="batches"
      initialBatchId={initialBatchId}
      initialPayoutItemId={initialPayoutItemId}
    />
  )
}
