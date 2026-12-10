"use client"

import { AnimatedTableBody } from "./animated-table-body"
import { dataTableFrame, dataTableHeading } from "./responsive-data-table"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

export type ClientRowTableColumn = {
  className: string
  label: string
}

export function ClientRowTable<T extends { id: string }>({
  items,
  viewKey,
  quickKey = "",
  caption,
  ariaLabel,
  columns,
  rowClassName = "h-[66px] align-middle",
  emptyContent,
  error,
  onRetry,
  ariaBusy = false,
  onRowsSettled,
  renderRow,
  variant = "default",
}: {
  items: T[]
  viewKey: string
  quickKey?: string
  caption: string
  ariaLabel: string
  columns: ClientRowTableColumn[]
  rowClassName?: string
  emptyContent: ReactNode
  error?: ReactNode
  onRetry?: () => void
  ariaBusy?: boolean
  onRowsSettled?: () => void
  renderRow: (item: T) => ReactNode
  variant?: "default" | "flat"
}) {
  const showingState = items.length === 0 || Boolean(error)

  return (
    <div className="min-w-0 max-w-full">
      <div
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        className={cn(
          "@container overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring",
          showingState
            ? dataTableFrame
            : variant === "flat"
              ? "border-y border-[color:var(--portal-border,#e8ebef)]"
              : "rounded-xl bg-[var(--portal-skeleton,#e7edf3)] p-1.5",
        )}
      >
        <table
          className={
            showingState || variant === "flat"
              ? `w-full ${variant === "flat" ? "min-w-[760px]" : "min-w-[1120px]"} table-fixed text-left text-xs text-foreground`
              : "w-full min-w-[1120px] table-fixed border-separate border-spacing-y-2 text-left text-xs text-foreground"
          }
          aria-busy={ariaBusy}
        >
          <caption className="sr-only">{caption}</caption>
          <colgroup>
            {columns.map((column) => (
              <col key={column.label} className={column.className} />
            ))}
          </colgroup>
          <thead
            className={cn(
              dataTableHeading,
              "h-10 [&_th]:px-4 [&_th]:py-2.5 [&_th]:font-semibold [&_th]:whitespace-nowrap",
              !showingState &&
                "text-[color:var(--portal-secondary-text,#52627a)]",
            )}
          >
            <tr>
              {columns.map((column) => (
                <th
                  key={column.label}
                  scope="col"
                  className={
                    variant === "flat" && column.label === "Actions"
                      ? "text-right"
                      : undefined
                  }
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <AnimatedTableBody
            animateRows={!error}
            items={items}
            viewKey={viewKey}
            quickKey={quickKey}
            columns={columns.length}
            rowClassName={rowClassName}
            emptyContent={emptyContent}
            error={error}
            onRetry={onRetry}
            onRowsSettled={onRowsSettled}
            stateClassName="sticky left-0 max-w-[100cqw]"
            renderRow={renderRow}
          />
        </table>
      </div>
    </div>
  )
}
