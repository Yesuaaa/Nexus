import * as React from "react"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"

export const dataTableFrame =
  "portal-table-frame rounded-lg border border-[color:var(--portal-border,#e8ebef)] bg-background"
export const dataTableHeading =
  "border-b border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-skeleton,#e8eef2)] text-xs font-semibold text-foreground"
export const managementTableGridClass = "grid items-center gap-x-5 gap-y-3"

type ResponsiveDataTableProps = Omit<
  React.ComponentPropsWithoutRef<"div">,
  "role" | "aria-label"
> & {
  label: string
}

const ResponsiveDataTable = React.forwardRef<
  HTMLDivElement,
  ResponsiveDataTableProps
>(({ label, className, ...props }, ref) => (
  <div
    ref={ref}
    role="table"
    aria-label={label}
    className={cn(
      "@container min-w-0 overflow-x-clip",
      dataTableFrame,
      className,
    )}
    {...props}
  />
))
ResponsiveDataTable.displayName = "ResponsiveDataTable"

type ResponsiveDataTableHeaderProps = Omit<
  React.ComponentPropsWithoutRef<"div">,
  "role"
> & {
  /** Merged over the standard header-row look (tinted bar, small bold text). */
  rowClassName?: string
}

const headerRowClass = cn("min-h-[39px] rounded-t-[7px] px-4", dataTableHeading)

const ResponsiveDataTableHeader = React.forwardRef<
  HTMLDivElement,
  ResponsiveDataTableHeaderProps
>(({ className, rowClassName, children, ...props }, ref) => (
  <div ref={ref} role="rowgroup" className={className} {...props}>
    <div role="row" className={cn(headerRowClass, rowClassName)}>
      {children}
    </div>
  </div>
))
ResponsiveDataTableHeader.displayName = "ResponsiveDataTableHeader"

const ResponsiveDataTableBody = React.forwardRef<
  HTMLDivElement,
  Omit<React.ComponentPropsWithoutRef<"div">, "role">
>(({ className, ...props }, ref) => (
  <div ref={ref} role="rowgroup" className={className} {...props} />
))
ResponsiveDataTableBody.displayName = "ResponsiveDataTableBody"

const ResponsiveDataTableRow = React.forwardRef<
  HTMLDivElement,
  Omit<React.ComponentPropsWithoutRef<"div">, "role"> & {
    variant?: "directory" | "compact"
  }
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="row"
    className={cn(
      variant === "directory" &&
        "border-b border-[color:var(--portal-border,#edf0f3)] px-4 py-3 last:border-b-0",
      variant === "compact" &&
        "border-b border-[color:var(--portal-border,#edf0f3)] px-4 py-1.5 last:border-b-0",
      className,
    )}
    {...props}
  />
))
ResponsiveDataTableRow.displayName = "ResponsiveDataTableRow"

const ResponsiveDataTableColumnHeader = React.forwardRef<
  HTMLSpanElement,
  Omit<React.ComponentPropsWithoutRef<"span">, "role">
>(({ className, ...props }, ref) => (
  <span ref={ref} role="columnheader" className={className} {...props} />
))
ResponsiveDataTableColumnHeader.displayName = "ResponsiveDataTableColumnHeader"

const ResponsiveDataTableCell = React.forwardRef<
  HTMLDivElement,
  Omit<React.ComponentPropsWithoutRef<"div">, "role">
>(({ className, ...props }, ref) => (
  <div ref={ref} role="cell" className={className} {...props} />
))
ResponsiveDataTableCell.displayName = "ResponsiveDataTableCell"

type DataTableEmptyStateProps = {
  children?: React.ReactNode
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
  announce?: boolean
  headingLevel?: 2 | 3
}

function DataTableEmptyState({
  children,
  title,
  description,
  action,
  className,
  announce = true,
  headingLevel,
}: DataTableEmptyStateProps) {
  const Heading = headingLevel === 2 ? "h2" : headingLevel === 3 ? "h3" : "p"
  return (
    <div
      role={announce ? "status" : undefined}
      aria-live={announce ? "polite" : undefined}
      className={cn(
        "grid min-h-[170px] place-content-center p-6 text-center text-xs text-[color:var(--portal-muted-foreground,#7183a2)]",
        className,
      )}
    >
      <div>
        {title && <Heading className="m-0 font-normal">{title}</Heading>}
        {description && (
          <p className={cn("m-0", title && "mt-1")}>{description}</p>
        )}
        {children}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  )
}

/** The same load-error message for a full-width row or a card. */
function DataTableErrorState({
  message,
  onRetry,
  className,
  announce = true,
}: {
  message: React.ReactNode
  onRetry?: () => void
  className?: string
  announce?: boolean
}) {
  return (
    <div
      className={cn(
        "grid min-h-[150px] place-content-center gap-3 p-6 text-center text-xs text-[color:var(--portal-muted-foreground,#65718a)]",
        className,
      )}
    >
      <div
        role={announce ? "alert" : undefined}
        className="grid justify-items-center gap-3"
      >
        <p className="m-0">{message}</p>
        {onRetry && (
          <button
            type="button"
            className={cn(
              "cursor-pointer rounded border-0 bg-transparent p-0 font-bold text-[color:var(--portal-selected-text,#244993)]",
              focusRing,
            )}
            onClick={onRetry}
          >
            Try again
          </button>
        )}
      </div>
    </div>
  )
}

/** Full-width empty state that keeps the table header visible. */
function DataTableEmptyRow({
  colSpan,
  ...props
}: DataTableEmptyStateProps & {
  colSpan: number
}) {
  return (
    <ResponsiveDataTableRow>
      <ResponsiveDataTableCell aria-colspan={colSpan}>
        <DataTableEmptyState {...props} />
      </ResponsiveDataTableCell>
    </ResponsiveDataTableRow>
  )
}

/** Full-width row shown when a table's data failed to load. */
function DataTableErrorRow({
  message,
  onRetry,
  colSpan,
  className,
}: {
  message: React.ReactNode
  onRetry: () => void
  /** Number of columns the message spans (sets aria-colspan). */
  colSpan: number
  className?: string
}) {
  return (
    <ResponsiveDataTableRow>
      <ResponsiveDataTableCell aria-colspan={colSpan}>
        <DataTableErrorState
          message={message}
          onRetry={onRetry}
          className={className}
        />
      </ResponsiveDataTableCell>
    </ResponsiveDataTableRow>
  )
}

export {
  DataTableEmptyRow,
  DataTableEmptyState,
  DataTableErrorRow,
  DataTableErrorState,
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
}
