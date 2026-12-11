import { useId, type ReactNode } from "react"
import { ArrowRight, type LucideIcon } from "lucide-react"
import Link from "next/link"
import {
  dashboardCard,
  dashboardCardHeader,
  dashboardCardTitle,
  focusRing,
} from "@/components/layout/styles"
import { Skeleton } from "@/components/ui/skeleton"
import { ProgressMeter } from "@/components/ui/stat-strip"
import { KpiIcon } from "@/components/ui/kpi-cards"
import { cn } from "@/lib/utils"

/**
 * Shared building blocks for overview pages: titled panels and lists used
 * by Attendance, plus figures, unboxed sections, and inline table bars.
 */

/** A titled card for an overview page's secondary stats. */
export function OverviewPanel({
  title,
  accessibleLabel,
  description,
  inlineDescription = false,
  action,
  titleClassName,
  variant = "default",
  className,
  children,
}: {
  title: string
  accessibleLabel?: string
  description?: string
  inlineDescription?: boolean
  action?: ReactNode
  titleClassName?: string
  variant?: "default" | "table" | "compact" | "highlight" | "dashboard"
  className?: string
  children: ReactNode
}) {
  const headingId = useId()
  const dashboard = variant === "dashboard"
  return (
    <section
      aria-labelledby={accessibleLabel ? undefined : headingId}
      aria-label={accessibleLabel}
      className={cn(
        "portal-content-card",
        dashboard
          ? dashboardCard
          : cn(
              "min-w-0 border",
              variant === "table"
                ? "overflow-hidden rounded-lg border-[color:var(--portal-border,#e8ebef)] bg-background"
                : "rounded-xl border-[color:var(--portal-border,#eceef1)] p-5 max-[560px]:p-4",
            ),
        variant === "compact" &&
          "bg-background p-4 shadow-[0_1px_3px_rgb(30_55_80_/_4%)]",
        variant === "highlight" &&
          "border-[color:var(--portal-border,#cfdbed)] bg-[var(--portal-elevated,#f2f6fc)] p-4 shadow-[0_2px_8px_rgb(30_55_80_/_5%)]",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-wrap justify-between gap-3",
          inlineDescription && "flex-wrap items-baseline",
          variant === "table"
            ? "min-h-[39px] items-center border-b border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-skeleton,#e8eef2)] px-4"
            : !inlineDescription && "items-start",
          dashboard && cn(dashboardCardHeader, "items-center"),
        )}
      >
        <div
          className={cn(
            "min-w-0 max-w-full flex-[1_1_180px]",
            inlineDescription &&
              "flex flex-wrap items-baseline gap-x-3 gap-y-1",
          )}
        >
          <h2
            id={headingId}
            className={cn(
              "m-0 min-w-0 max-w-full font-semibold [overflow-wrap:anywhere]",
              variant === "table"
                ? "text-xs text-foreground"
                : "text-sm text-[color:var(--portal-foreground,#101d35)]",
              dashboard && dashboardCardTitle,
              titleClassName,
            )}
          >
            {title}
          </h2>
          {description && (
            <p
              className={cn(
                "mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]",
                inlineDescription ? "mt-0" : "mt-0.5",
              )}
            >
              {description}
            </p>
          )}
        </div>
        {action && (
          <div className="flex min-w-0 max-w-full flex-wrap gap-2 [&>*]:max-w-full [&>a]:whitespace-normal [&>button]:whitespace-normal">
            {action}
          </div>
        )}
      </div>
      <div
        className={cn(
          variant === "table" && "p-4",
          variant === "default" && "mt-4",
          (variant === "compact" || variant === "highlight") && "mt-3",
        )}
      >
        {children}
      </div>
    </section>
  )
}

function ListRowsSkeleton({ meters = true }: { meters?: boolean }) {
  return (
    <div className="grid gap-4" aria-hidden="true">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="grid gap-2">
          <Skeleton className="h-3 w-2/5" />
          {meters && <Skeleton className="h-1.5 w-full" />}
        </div>
      ))}
    </div>
  )
}

function EmptyText({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
      {children}
    </p>
  )
}

export type BreakdownRow = {
  id: string
  label: string
  value: number
  colorClass?: string
}

/**
 * Ranked rows with a proportional meter. Without `total` bars are relative
 * to the largest row; with it, each bar is a share of the total and the
 * percentage is shown beside the value.
 */
export function BreakdownList({
  rows,
  loading,
  unit,
  empty,
  total,
  colorClass = "bg-[var(--portal-brand,#284f9e)]",
}: {
  rows: BreakdownRow[]
  loading: boolean
  /** Plural noun read after each value, e.g. "employees". */
  unit: string
  empty: ReactNode
  total?: number
  colorClass?: string
}) {
  if (loading) return <ListRowsSkeleton />
  if (rows.length === 0) return <EmptyText>{empty}</EmptyText>
  const max = total ?? Math.max(...rows.map((row) => row.value))
  return (
    <ul className="m-0 grid list-none gap-3.5 p-0">
      {rows.map((row) => {
        const share =
          total && total > 0 ? Math.round((row.value / total) * 100) : null
        return (
          <li key={row.id} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate font-medium text-[color:var(--portal-foreground,#182235)]">
                {row.label}
              </span>
              <span className="shrink-0 text-[color:var(--portal-muted-foreground,#65718a)] tabular-nums">
                {row.value.toLocaleString("en-US")}
                <span className="sr-only"> {unit}</span>
                {share !== null && (
                  <span className="ml-1.5 text-[color:var(--portal-muted-foreground,#65718a)]">
                    {share}%
                  </span>
                )}
              </span>
            </div>
            <ProgressMeter
              value={row.value}
              max={max}
              label={`${row.label}: ${row.value} ${unit}`}
              colorClass={row.colorClass ?? colorClass}
            />
          </li>
        )
      })}
    </ul>
  )
}

export type ItemRow = {
  id: string
  label: string
  note?: string
  href?: string
  tone?: "warning" | "danger" | "muted"
}

const noteTones = {
  warning: "text-[color:var(--portal-warning,#a45b12)]",
  danger: "text-[color:var(--portal-danger,#b4234d)]",
  muted: "text-[color:var(--portal-muted-foreground,#65718a)]",
}

/** Named items with a short status note, e.g. departments needing a head. */
export function ItemList({
  rows,
  loading,
  empty,
  emptyTone = "muted",
  limit = 8,
}: {
  rows: ItemRow[]
  loading: boolean
  empty: ReactNode
  emptyTone?: "success" | "muted"
  limit?: number
}) {
  if (loading) return <ListRowsSkeleton meters={false} />
  if (rows.length === 0)
    return (
      <p
        className={cn(
          "m-0 text-xs leading-5",
          emptyTone === "success"
            ? "text-[color:var(--portal-success,#25745b)]"
            : "text-[color:var(--portal-muted-foreground,#65718a)]",
        )}
      >
        {empty}
      </p>
    )
  const shown = rows.slice(0, limit)
  return (
    <>
      <ul className="m-0 grid list-none gap-2.5 p-0">
        {shown.map((row) => (
          <li
            key={row.id}
            className="flex min-w-0 items-center justify-between gap-3 text-xs"
          >
            {row.href ? (
              <Link
                href={row.href}
                className={cn(
                  "flex min-h-8 min-w-0 flex-1 items-center justify-between gap-3 rounded-md font-medium text-[color:var(--portal-selected-text,#203f8c)] underline-offset-2 hover:underline",
                  focusRing,
                )}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {row.label}
                </span>
                <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <span className="min-w-0 truncate font-medium text-[color:var(--portal-foreground,#182235)]">
                {row.label}
              </span>
            )}
            {row.note && (
              <span className={cn("shrink-0", noteTones[row.tone ?? "muted"])}>
                {row.note}
              </span>
            )}
          </li>
        ))}
      </ul>
      {rows.length > shown.length && (
        <p className="mt-3 mb-0 text-[11px] text-[color:var(--portal-muted-foreground,#65718a)]">
          +{rows.length - shown.length} more
        </p>
      )}
    </>
  )
}

export type MiniStat = {
  label: string
  value: string
  hint?: string
  emphasis?: "attention"
}

/** A quiet row of secondary figures under the KPI strip. */
export function MiniStats({
  items,
  loading,
  label,
  columns = 4,
  variant = "boxed",
  wrapValues = false,
}: {
  items: MiniStat[]
  loading: boolean
  label: string
  columns?: 2 | 4
  variant?: "boxed" | "plain"
  wrapValues?: boolean
}) {
  const boxed = variant === "boxed"
  return (
    <dl
      aria-label={label}
      aria-busy={loading}
      className={cn(
        "m-0 grid",
        boxed &&
          "gap-px overflow-hidden rounded-xl border border-[color:var(--portal-border,#eceef1)] bg-[var(--portal-skeleton,#eceef1)]",
        !boxed && "gap-x-6 gap-y-3",
        columns === 2
          ? "grid-cols-2 max-[480px]:grid-cols-1"
          : "grid-cols-4 max-[1050px]:grid-cols-2 max-[480px]:grid-cols-1",
      )}
    >
      {items.map((item) => {
        const attention = item.emphasis === "attention"
        return (
          <div
            key={item.label}
            className={cn(
              boxed ? "min-w-0 px-4 py-3" : "min-w-0",
              boxed &&
                (attention
                  ? "bg-[var(--portal-warning-surface,#fffaf0)]"
                  : "portal-content-card bg-background"),
            )}
          >
            <dt
              className={cn(
                "truncate text-[11px]",
                attention
                  ? "text-[color:var(--portal-warning,#805316)]"
                  : "text-[color:var(--portal-muted-foreground,#65718a)]",
              )}
            >
              {item.label}
            </dt>
            <dd
              className={cn(
                "m-0 mt-1 text-base font-semibold tabular-nums",
                wrapValues ? "[overflow-wrap:anywhere]" : "truncate",
                attention
                  ? "text-[color:var(--portal-warning,#805316)]"
                  : "text-[color:var(--portal-foreground,#101d35)]",
              )}
            >
              {loading ? <Skeleton className="mt-1 h-4 w-12" /> : item.value}
            </dd>
            {item.hint && !loading && (
              <dd className="m-0 mt-0.5 truncate text-[11px] text-[color:var(--portal-muted-foreground,#65718a)]">
                {item.hint}
              </dd>
            )}
          </div>
        )
      })}
    </dl>
  )
}

export type Figure = {
  label: string
  value: string
  icon?: LucideIcon
  description?: string
  /** Short qualifier under the value, e.g. "2 without a head". */
  note?: string
  /** Colors the value and note (e.g. something needs action). */
  tone?: "warning" | "danger" | "success" | "info"
}

const figureTones = {
  warning: "text-[color:var(--portal-warning,#a45b12)]",
  danger: "text-[color:var(--portal-danger,#b4234d)]",
  success: "text-[color:var(--portal-success,#19703a)]",
  info: "text-[color:var(--portal-selected-text,#3159b5)]",
}

/**
 * Four key numbers in one contained grid under the page header: equal
 * columns divided by hairlines, one row at every width. On phones the
 * numbers shrink a step and notes are hidden (the value's tone still flags
 * anything that needs action).
 */
export function FiguresRow({
  items,
  loading,
  label,
  variant = "strip",
  columns = 4,
  iconPosition = "value",
  tileSurface = "card",
  valueWeight,
}: {
  /** Designed for a compact three- or four-figure summary. */
  items: [Figure, Figure, Figure] | [Figure, Figure, Figure, Figure]
  loading: boolean
  label: string
  variant?: "strip" | "tiles"
  columns?: 2 | 4
  iconPosition?: "value" | "label"
  tileSurface?: "card" | "background"
  valueWeight?: "normal" | "medium" | "semibold"
}) {
  const tiles = variant === "tiles"
  return (
    <dl
      aria-label={label}
      aria-busy={loading}
      className={cn(
        "m-0 grid",
        tiles
          ? "gap-3"
          : "portal-content-card mt-5 divide-x divide-[color:var(--portal-border,#eceef1)] overflow-hidden rounded-xl border border-[color:var(--portal-border,#eceef1)] max-[560px]:mt-4",
        tiles
          ? columns === 2
            ? "grid-cols-2"
            : "grid-cols-2 sm:grid-cols-4"
          : items.length === 3
            ? "grid-cols-3 max-[560px]:grid-cols-1 max-[560px]:divide-x-0 max-[560px]:divide-y"
            : "grid-cols-4",
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0 px-4 py-3.5 max-[560px]:px-2.5 max-[560px]:py-3",
            tiles &&
              "portal-content-card flex flex-col gap-1.5 rounded-xl border border-border",
            tiles && (tileSurface === "card" ? "bg-card" : "bg-background"),
            tiles &&
              item.icon &&
              iconPosition === "value" &&
              "grid grid-cols-[minmax(0,1fr)_auto] items-start",
          )}
        >
          <dt
            className={cn(
              "text-xs text-[color:var(--portal-muted-foreground,#738096)] max-[560px]:text-[11px]",
              tiles ? "break-words" : "truncate",
              tiles && iconPosition === "value" && "order-last",
              tiles && item.icon && iconPosition === "value" && "col-span-2",
              tiles &&
                item.icon &&
                iconPosition === "label" &&
                "flex min-w-0 items-center gap-2.5",
            )}
          >
            {tiles && item.icon && iconPosition === "label" && (
              <KpiIcon icon={item.icon} />
            )}
            {item.label}
          </dt>
          <dd className="m-0 mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {loading ? (
              <Skeleton className="mt-1 h-6 w-12" />
            ) : (
              <>
                <span
                  className={cn(
                    "text-2xl leading-tight tracking-[-0.02em] text-[color:var(--portal-foreground,#101d35)] tabular-nums max-[560px]:text-xl",
                    valueWeight === "normal"
                      ? "font-normal"
                      : valueWeight === "medium" || (!valueWeight && tiles)
                        ? "font-medium"
                        : "font-semibold",
                    tiles && "wrap-break-word",
                    tiles && columns !== 2 && "sm:text-3xl",
                    item.tone && figureTones[item.tone],
                  )}
                >
                  {item.value}
                </span>
                {item.note && (
                  <span
                    className={cn(
                      "min-w-0 text-[11px] leading-tight text-[color:var(--portal-muted-foreground,#8a94a6)] max-[560px]:hidden",
                      item.tone && figureTones[item.tone],
                    )}
                  >
                    {item.note}
                  </span>
                )}
              </>
            )}
          </dd>
          {tiles && item.icon && iconPosition === "value" && (
            <KpiIcon icon={item.icon} />
          )}
          {tiles && !loading && item.description && (
            <dd
              className={cn(
                "m-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#738096)]",
                iconPosition === "value" && "order-last",
                item.icon && iconPosition === "value" && "col-span-2",
              )}
            >
              {item.description}
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}

/** An unboxed section: a small heading, an optional aside, the content. */
export function Section({
  title,
  aside,
  description,
  className,
  children,
}: {
  title: string
  aside?: ReactNode
  description?: ReactNode
  className?: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={cn("min-w-0", className)}>
      <div className="mb-2.5 flex min-w-0 flex-wrap items-baseline justify-between gap-3">
        <h2
          id={headingId}
          className="m-0 min-w-0 max-w-full text-sm font-semibold text-[color:var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]"
        >
          {title}
        </h2>
        {aside && (
          <span className="text-xs text-[color:var(--portal-muted-foreground,#8a94a6)]">
            {aside}
          </span>
        )}
      </div>
      {description && (
        <p className="mt-0.5 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
          {description}
        </p>
      )}
      {description ? <div className="mt-4">{children}</div> : children}
    </section>
  )
}

/** Thin proportional bar for a table cell; the number sits beside it. */
export function InlineBar({
  value,
  max,
  label,
  className,
  tone = "brand",
}: {
  value: number
  max: number
  label: string
  className?: string
  tone?: "brand" | "secondary" | "warning" | "danger"
}) {
  const percent = max > 0 ? Math.min((value / max) * 100, 100) : 0
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "block h-1 w-full overflow-hidden rounded-full bg-[var(--portal-skeleton,#e8ecf1)]",
        className,
      )}
    >
      <span
        className={cn(
          "block h-full rounded-full",
          {
            brand: "bg-[var(--portal-brand,#284f9e)]",
            secondary: "bg-[var(--portal-chart-secondary,#789bda)]",
            warning: "bg-amber-500",
            danger: "bg-rose-500",
          }[tone],
        )}
        style={{ width: `${percent}%` }}
      />
    </span>
  )
}

/** Placeholder rows while a table or list loads. */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3 py-2" aria-hidden="true">
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className="h-4 w-full" />
      ))}
    </div>
  )
}

export const tableClass = "w-full border-collapse text-xs"
export const paddedTableClass = `${tableClass} [&_th]:px-4 [&_th]:py-3 [&_td]:px-4 [&_td]:py-3`
export const headCellClass =
  "border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 text-left text-[11px] font-medium text-muted-foreground"
export const cellClass =
  "border-b border-[color:var(--portal-border,#f0f2f5)] py-2.5"
