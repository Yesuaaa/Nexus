import { redirect } from "next/navigation"

export default async function PayoutDetailsPage({
  params,
}: {
  params: Promise<{ batchId: string; itemId: string }>
}) {
  const { batchId, itemId } = await params
  const query = new URLSearchParams({ batch: batchId, payout: itemId })
  redirect(`/module/payroll/disbursements/batches?${query}`)
}
