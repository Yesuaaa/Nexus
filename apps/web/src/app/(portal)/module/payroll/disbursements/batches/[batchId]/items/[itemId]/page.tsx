import { PayrollPayoutDetailsPage } from "@/features/payroll/pages/payroll-payout-details-page"

export default async function PayoutDetailsPage({
  params,
}: {
  params: Promise<{ batchId: string; itemId: string }>
}) {
  const ids = await params
  return <PayrollPayoutDetailsPage {...ids} />
}
