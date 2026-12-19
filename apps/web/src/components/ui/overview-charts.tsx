import { HoverTooltip } from "./hover-tooltip"

/**
 * A thin 100% bar for a part-to-whole split (e.g. employee status), with an
 * inline legend that carries each part's label, count, and share, so the
 * color never stands alone.
 */
export type ChartSegment = {
  id: string
  label: string
  value: number
  color: string
}

function share(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0
}

export function CompositionBar({
  segments,
  label,
}: {
  segments: ChartSegment[]
  label: string
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const visible = segments.filter((segment) => segment.value > 0)
  return (
    <div>
      <div
        role="img"
        aria-label={`${label}: ${segments
          .map((s) => `${s.label} ${s.value} (${share(s.value, total)}%)`)
          .join(", ")}`}
        className="flex h-2 w-full gap-[2px]"
      >
        {total === 0 ? (
          <span className="h-full w-full rounded-full bg-[var(--portal-skeleton,#e8ecf1)]" />
        ) : (
          visible.map((segment) => (
            <span
              key={segment.id}
              title={`${segment.label}: ${segment.value} (${share(segment.value, total)}%)`}
              className="h-full min-w-[3px] basis-0 first:rounded-l-full last:rounded-r-full"
              style={{
                flexGrow: segment.value,
                backgroundColor: segment.color,
              }}
            />
          ))
        )}
      </div>
      <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-x-6 gap-y-1.5 p-0 text-xs">
        {segments.map((segment) => (
          <li key={segment.id} className="flex items-center gap-1.5">
            <span
              className="size-2 flex-none rounded-[2px]"
              style={{ backgroundColor: segment.color }}
              aria-hidden="true"
            />
            <span className="text-[color:var(--portal-secondary-text,#3b4658)]">
              {segment.label}
            </span>
            <span className="font-medium text-[color:var(--portal-foreground,#182235)] tabular-nums">
              {segment.value}
            </span>
            <span className="text-[color:var(--portal-muted-foreground,#8a94a6)] tabular-nums">
              {share(segment.value, total)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A compact grouped or stacked bar chart. */
export function MonthlyComparison({
  rows,
  series,
  colors: seriesColors,
  stacked = false,
  variant = "default",
  formatValue,
  formatAxis,
}: {
  rows: {
    label: string
    first: number
    second: number
    third?: number
    fourth?: number
  }[]
  series: readonly (string | undefined)[]
  colors?: readonly string[]
  stacked?: boolean
  variant?: "default" | "finance"
  formatValue?: (value: number) => string
  formatAxis?: (value: number) => string
}) {
  const singleSeries = !series[1]
  const labelStep = singleSeries || formatValue ? Math.ceil(rows.length / 7) : 1
  const rowValues = (row: (typeof rows)[number]) =>
    [row.first, row.second, row.third ?? 0, row.fourth ?? 0].slice(
      0,
      series.length,
    )
  const values = rows.flatMap((row) =>
    stacked
      ? [rowValues(row).reduce((sum, value) => sum + value, 0)]
      : rowValues(row),
  )
  const low = Math.min(0, ...values)
  const high = Math.max(1, ...values)
  const finance = variant === "finance"
  const size = 10 ** Math.floor(Math.log10((high - low) / 4))
  const interval =
    ([1, 2, 2.5, 5, 10].find((unit) => unit * size >= (high - low) / 4) ?? 10) *
    size
  const min = finance ? Math.floor(low / interval) * interval : low
  const max = finance ? Math.ceil(high / interval) * interval : high
  const steps = finance ? Math.round((max - min) / interval) : 2
  const scale = max - min
  const colors = seriesColors ?? [
    finance
      ? "bg-[var(--portal-chart-series,#4266e8)]"
      : "bg-[var(--portal-brand,#284f9e)]",
    "bg-[var(--portal-chart-secondary,#a7bcdf)]",
    "bg-[var(--portal-chart-success,#2da78c)]",
  ]
  const axisFormat = new Intl.NumberFormat("en-PH", {
    notation: "compact",
    maximumFractionDigits: 1,
  })

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((label, index) =>
          label ? (
            <span key={label} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2 rounded-sm ${colors[index]}`}
              />
              {label}
            </span>
          ) : null,
        )}
      </div>
      <div
        className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 ${finance ? "h-44" : "h-40"}`}
        role={formatValue ? "group" : "img"}
        aria-label={
          formatValue
            ? series.filter(Boolean).join(" and ")
            : rows
                .map((row) =>
                  singleSeries
                    ? `${row.label}: ${series[0]} ${row.first}`
                    : `${row.label}: ${series[0]} ${row.first}, ${series[1]} ${row.second}`,
                )
                .join("; ")
        }
      >
        <div
          aria-hidden="true"
          className="flex flex-col justify-between pb-5 text-right text-[10px] leading-none text-muted-foreground tabular-nums"
        >
          {Array.from({ length: steps + 1 }, (_, index) => (
            <span key={index}>
              {formatAxis
                ? formatAxis(max - (index / steps) * scale)
                : axisFormat.format(max - (index / steps) * scale)}
            </span>
          ))}
        </div>
        <div
          aria-hidden={formatValue ? undefined : true}
          className={`relative flex min-w-0 ${singleSeries ? "gap-0" : "gap-1"}`}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
            {Array.from({ length: steps + 1 }, (_, index) => (
              <span
                key={index}
                className="border-t border-dashed border-border last:border-solid"
              />
            ))}
          </div>
          {low < 0 && (
            <span className="absolute inset-x-0 top-0 bottom-5">
              <span
                className="absolute inset-x-0 border-t border-border"
                style={{ bottom: `${(-min / scale) * 100}%` }}
              />
            </span>
          )}
          {rows.map((row, rowIndex) => {
            const values = rowValues(row)
            const valueLabel = formatValue
              ? `${row.label}, ${values.map((value, index) => `${series[index]} ${formatValue(value)}`).join(", ")}`
              : undefined
            return (
              <div
                key={row.label}
                role={formatValue ? "img" : undefined}
                aria-label={valueLabel}
                tabIndex={formatValue ? 0 : undefined}
                className="relative flex min-w-0 flex-1 flex-col focus-visible:outline-2 focus-visible:outline-offset-1"
              >
                <div className="relative flex flex-1 justify-center gap-0.5">
                  {values.map((value, index) => (
                    <div
                      key={index}
                      className={`relative max-w-3.5 ${stacked ? "absolute inset-y-0 w-2/3" : singleSeries ? "w-2/3" : "w-1/3"}`}
                    >
                      <span
                        className={`absolute inset-x-0 ${stacked ? "" : "rounded-sm"} ${colors[index]}`}
                        style={{
                          bottom: `${(((stacked ? values.slice(0, index).reduce((sum, amount) => sum + amount, 0) : Math.min(value, 0)) - min) / scale) * 100}%`,
                          height: `${(Math.abs(value) / scale) * 100}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
                {valueLabel && (
                  <HoverTooltip interactive>{valueLabel}</HoverTooltip>
                )}
                {singleSeries || formatValue ? (
                  <span
                    className="relative h-5 text-[10px] whitespace-nowrap text-muted-foreground"
                    title={row.label}
                  >
                    {(rowIndex % labelStep === 0 ||
                      rowIndex === rows.length - 1) && (
                      <span
                        className={`absolute top-1 ${rowIndex === 0 ? "left-0" : rowIndex === rows.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
                      >
                        {row.label}
                      </span>
                    )}
                  </span>
                ) : (
                  <span
                    title={row.label}
                    className="h-5 truncate pt-1 text-center text-[10px] text-muted-foreground"
                  >
                    {row.label}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
