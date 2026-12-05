"use client"
import type { ReactNode } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DateInput } from "@/components/ui/date-input"
import { cn } from "@/lib/utils"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import { type Paging } from "../api/attendance-api"

export function ResourceStatus({
  loading,
  error,
  retry,
}: {
  loading: boolean
  error: string
  retry: () => void
}) {
  if (error)
    return (
      <Alert className="my-4">
        <span>{error}</span>
        <Button
          variant="brandOutline"
          size="sm"
          className="ml-3"
          onClick={retry}
        >
          Retry
        </Button>
      </Alert>
    )
  return loading ? (
    <div
      role="status"
      aria-label="Loading attendance"
      className="my-4 grid gap-2"
    >
      <Skeleton className="h-3 w-2/3" />
      <Skeleton className="h-3 w-1/3" />
    </div>
  ) : null
}

/** Plain table-body empty row shared by attendance directory tables. */
export function AttendanceTableEmpty({
  message,
  colSpan,
}: {
  message: ReactNode
  colSpan: number
}) {
  return (
    <div role="row">
      <div
        role="cell"
        aria-colspan={colSpan}
        className="grid min-h-[150px] place-content-center p-6 text-center text-xs text-[color:var(--portal-muted-foreground,#7183a2)]"
      >
        {message}
      </div>
    </div>
  )
}
export function AttendancePagination({
  data,
  onChange,
  disabled = false,
}: {
  data: Paging
  onChange: (page: number) => void
  disabled?: boolean
}) {
  return (
    <TablePaginationFooter
      {...pageRange(data.page, data.pageSize, data.total)}
      total={data.total}
      page={data.page}
      totalPages={Math.ceil(data.total / data.pageSize)}
      label="Attendance pages"
      disabled={disabled}
      onPageChange={onChange}
    />
  )
}
export function RangeFields({
  from,
  to,
  onChange,
  compact = false,
}: {
  from: string
  to: string
  onChange: (from: string, to: string) => void
  compact?: boolean
}) {
  const dateClass = compact
    ? "h-[34px] w-[128px] text-xs max-[560px]:w-full"
    : "h-[34px] w-[140px] text-xs max-[560px]:w-full"
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-[10px] max-[560px]:w-full",
        compact && "gap-2",
      )}
    >
      <label className="flex min-w-0 items-center gap-2 text-[11px] text-[color:var(--portal-muted-foreground,#738096)] max-[560px]:flex-1">
        <span className={compact ? "sr-only" : undefined}>From</span>
        <DateInput
          aria-label="Attendance from date"
          value={from}
          max={to}
          onChange={(event) => onChange(event.target.value, to)}
          className={dateClass}
        />
      </label>
      <label className="flex min-w-0 items-center gap-2 text-[11px] text-[color:var(--portal-muted-foreground,#738096)] max-[560px]:flex-1">
        <span className={compact ? "sr-only" : undefined}>Through</span>
        <DateInput
          aria-label="Attendance through date"
          value={to}
          min={from}
          onChange={(event) => onChange(from, event.target.value)}
          className={dateClass}
        />
      </label>
    </div>
  )
}
