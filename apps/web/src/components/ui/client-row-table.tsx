"use client"

import { AnimatedTableBody } from "./animated-table-body"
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
  const empty = items.length === 0 && !error

  return (
    <div className="min-w-0 max-w-full">
      <div
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        className={
          variant === "flat"
            ? "overflow-x-auto border-y border-[color:var(--portal-border,#e8ebef)] focus-visible:outline-2 focus-visible:outline-ring"
            : empty
              ? "overflow-x-auto rounded-lg border border-[color:var(--portal-border,#e8ebef)] bg-background focus-visible:outline-2 focus-visible:outline-ring"
              : "overflow-x-auto rounded-xl bg-[var(--portal-skeleton,#e7edf3)] p-1.5 focus-visible:outline-2 focus-visible:outline-ring"
        }
      >
        <table
          className={
            empty || variant === "flat"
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
          <thead className="h-10 border-b border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-skeleton,#e8eef2)] text-[color:var(--portal-secondary-text,#52627a)] [&_th]:px-4 [&_th]:py-2.5 [&_th]:font-semibold [&_th]:whitespace-nowrap">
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
            items={items}
            viewKey={viewKey}
            quickKey={quickKey}
            columns={columns.length}
            rowClassName={rowClassName}
            emptyContent={emptyContent}
            error={error}
            onRetry={onRetry}
            onRowsSettled={onRowsSettled}
            renderRow={renderRow}
          />
        </table>
      </div>
    </div>
  )
}
