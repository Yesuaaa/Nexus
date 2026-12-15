import * as React from "react"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"
import { TableSortButton } from "./table-sort-button"

export const dataTableFrame =
  "portal-table-frame rounded-lg border border-[color:var(--portal-border,#e8ebef)] bg-background"
export const dataTableHeading =
  "border-b border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-skeleton,#e8eef2)] text-xs font-semibold text-foreground"
export const managementTableGridClass =
  "grid items-center gap-x-5 gap-y-3 @max-[1025px]:gap-y-2"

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
  /** Show compact sorting at the same container breakpoint as the card rows. */
  compactSortClassName?: string
}

const headerRowClass = cn("min-h-[39px] rounded-t-[7px] px-4", dataTableHeading)

type SortButtonProps = React.ComponentProps<typeof TableSortButton>

function sortButtons(children: React.ReactNode): SortButtonProps[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (
      React.isValidElement<SortButtonProps>(child) &&
      child.type === TableSortButton
    )
      return [child.props]
    if (React.isValidElement<{ children?: React.ReactNode }>(child))
      return sortButtons(child.props.children)
    return []
  })
}

const ResponsiveDataTableHeader = React.forwardRef<
  HTMLDivElement,
  ResponsiveDataTableHeaderProps
>(
  (
    { className, rowClassName, compactSortClassName, children, ...props },
    ref,
  ) => {
    const options = compactSortClassName ? sortButtons(children) : []
    const activeIndex = Math.max(
      0,
      options.findIndex(({ direction }) => direction),
    )
    const active = options[activeIndex]
    return (
      <>
        {active && (
          <div role="rowgroup" className={compactSortClassName}>
            <div role="row">
              <div
                role="cell"
                className="flex min-w-0 items-end gap-3 border-b border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-skeleton,#e8eef2)] px-3 py-2 text-xs"
              >
                <label className="grid min-w-0 max-w-[160px] flex-1 gap-1 text-[color:var(--portal-muted-foreground,#65718a)]">
                  <span className="text-[10px] font-semibold">Sort by</span>
                  <select
                    aria-label="Sort column"
                    value={activeIndex}
                    onChange={(event) =>
                      options[Number(event.target.value)]?.onClick()
                    }
                    className={cn(
                      "h-9 w-full min-w-0 rounded-md border border-[color:var(--portal-control-border,#d6dfec)] bg-background px-2 text-[11px] font-semibold text-foreground",
                      focusRing,
                    )}
                  >
                    {options.map(({ label }, index) => (
                      <option key={label} value={index}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <TableSortButton
                  label={
                    active.direction === "desc" ? "Descending" : "Ascending"
                  }
                  direction={active.direction}
                  onClick={active.onClick}
                  ariaLabel={`Sort by ${active.label}, switch to ${active.direction === "desc" ? "ascending" : "descending"}`}
                  className="min-h-9 shrink-0 px-1 text-[11px] whitespace-nowrap text-foreground"
                />
              </div>
            </div>
          </div>
        )}
        <div ref={ref} role="rowgroup" className={className} {...props}>
          <div role="row" className={cn(headerRowClass, rowClassName)}>
            {children}
          </div>
        </div>
      </>
    )
  },
)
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
        "border-b border-[color:var(--portal-border,#edf0f3)] px-4 py-3 last:border-b-0 @max-[1025px]:px-3 @max-[1025px]:py-2.5",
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
  <span
    ref={ref}
    role="columnheader"
    className={cn("min-w-0", className)}
    {...props}
  />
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
