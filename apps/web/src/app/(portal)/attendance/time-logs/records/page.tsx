import { AttendanceRecordsPage } from "@/features/attendance/pages/attendance-records-page"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ employee?: string; date?: string }>
}) {
  const { employee, date } = await searchParams
  const filter =
    typeof employee === "string" &&
    typeof date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? { employee, date }
      : undefined
  return (
    <AttendanceRecordsPage
      key={filter && JSON.stringify(filter)}
      linkedFilter={filter}
    />
  )
}
