import { LeaveRequestsPage } from "@/features/leave/pages/leave-requests-page"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ request?: string; employee?: string; date?: string }>
}) {
  const { request, employee, date } = await searchParams
  const requestId = typeof request === "string" ? request : undefined
  const filter =
    typeof employee === "string" &&
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? { employee, date }
      : undefined
  return (
    <LeaveRequestsPage
      key={requestId ?? (filter && JSON.stringify(filter))}
      linkedId={requestId}
      linkedFilter={filter}
    />
  )
}
