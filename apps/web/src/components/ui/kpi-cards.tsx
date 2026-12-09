import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { CountUp } from "@/components/ui/count-up"

export type KpiMetric = {
  label: string
  value: number
  formattedValue?: ReactNode
  description: string
  icon: LucideIcon
  iconClassName: string
  chartValues?: number[]
  chartLabel?: string
  chartColor?: string
  chart?: ReactNode
  trend?: ReactNode
}

export type KpiCardVariant =
  "default" | "blue" | "compact" | "strip" | "grouped"

export function KpiIcon({
  icon: Icon,
  variant = "compact",
  iconClassName,
}: {
  icon: LucideIcon
  variant?: "compact" | "blue"
  iconClassName?: string
}) {
  const isBlue = variant === "blue"
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center",
        isBlue
          ? "size-10 rounded-xl border-2 border-current bg-[rgb(22_48_105_/_10%)]"
          : "size-8 rounded-lg bg-[var(--portal-selected,#edf3fc)]",
      )}
    >
      <Icon
        className={
          isBlue
            ? "text-white"
            : (iconClassName ??
              "text-[color:var(--portal-selected-text,#274b9d)]")
        }
        size={17}
        strokeWidth={1.8}
      />
    </span>
  )
}

function MiniGraph({
  values,
  label,
  color,
  inline = false,
}: {
  values: number[]
  label: string
  color: string
  inline?: boolean
}) {
  const series = values.length > 1 ? values : [values[0] ?? 0, values[0] ?? 0]
  const width = 240
  const top = 4
  const bottom = 38
  const maxValue = Math.max(...series, 1)
  const minValue = Math.min(...series, 0)
  const zero = bottom + (minValue / (maxValue - minValue)) * (bottom - top)
  const points = series.map((value, index) => ({
    x: (index / (series.length - 1)) * width,
    y: bottom - ((value - minValue) / (maxValue - minValue)) * (bottom - top),
  }))
  const linePath = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`,
    )
    .join(" ")
  const lastPoint = points[points.length - 1]
  const areaPath = `${linePath} L ${lastPoint.x.toFixed(2)} ${zero} L 0 ${zero} Z`

  return (
    <svg
      className={cn("w-full overflow-visible", inline ? "h-8" : "mt-3 h-10")}
      viewBox={`0 0 ${width} 42`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <path d={`M 0 ${zero} H ${width}`} stroke="currentColor" opacity="0.15" />
      <path d={areaPath} fill={color} fillOpacity="0.1" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={lastPoint.x}
        cy={lastPoint.y}
        r="2.5"
        fill={color}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export function KpiCards({
  metrics,
  label,
  pending,
  unavailable,
  showCharts = true,
  showStripIcons = false,
  animateValues = false,
  wrapLabels = false,
  variant = "default",
  valueWeight = "semibold",
  className,
}: {
  metrics: KpiMetric[]
  label: string
  pending: boolean
  unavailable: boolean
  showCharts?: boolean
  showStripIcons?: boolean
  animateValues?: boolean
  wrapLabels?: boolean
  variant?: KpiCardVariant
  valueWeight?: "medium" | "semibold"
  className?: string
}) {
  const isBlue = variant === "blue"
  const isCompact = variant === "compact"
  const isStrip = variant === "strip"
  const isGrouped = variant === "grouped"

  return (
    <section
      className={cn(
        "grid min-w-0 gap-3.5 @container",
        isStrip &&
          "gap-px overflow-hidden rounded-[13px] bg-[var(--portal-border,#dce3ee)]",
        isGrouped &&
          "portal-content-card grid-cols-2 gap-x-4 gap-y-5 rounded-xl border border-border bg-card p-4 max-[420px]:grid-cols-1 sm:p-5",
        className,
      )}
      aria-label={label}
      aria-busy={pending}
    >
      {metrics.map((metric, index) => {
        const Icon = metric.icon
        const hasMiniGraph = Boolean(
          metric.chartValues && metric.chartLabel && metric.chartColor,
        )
        const hasChart = Boolean(metric.chart || hasMiniGraph)

        return (
          <article
            key={metric.label}
            className={cn(
              "relative min-w-0 rounded-xl border border-[color:var(--portal-border,#dfe6eb)] bg-[var(--portal-elevated,#f8fafb)] p-4 shadow-[0_2px_8px_rgb(30_55_80_/_5%)]",
              !isBlue && !isStrip && !isGrouped && "portal-content-card",
              isCompact && "bg-background p-3.5",
              isGrouped &&
                "@container rounded-none border-0 bg-transparent p-0 shadow-none",
              isStrip &&
                "rounded-none border-0 bg-[var(--portal-selected,#e4ecfa)] p-5 shadow-none",
              isStrip &&
                index === 0 &&
                "bg-[var(--portal-brand,#294c96)] text-white",
              isBlue &&
                "overflow-hidden rounded-2xl border-0 bg-[var(--portal-brand,#294c96)] p-5 text-white shadow-[0_8px_24px_rgb(26_58_128_/_10%)] transition-shadow duration-300 hover:shadow-[0_14px_34px_rgb(26_58_128_/_22%)] motion-reduce:transition-none",
            )}
          >
            {isBlue && (
              <span
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(145deg,transparent_40%,rgb(20_54_129_/_42%))]"
                aria-hidden="true"
              />
            )}
            <div className="relative z-20 flex min-w-0 items-center gap-2.5">
              {isStrip || isGrouped ? null : isBlue || isCompact ? (
                <KpiIcon
                  icon={Icon}
                  variant={isBlue ? "blue" : "compact"}
                  iconClassName={metric.iconClassName}
                />
              ) : (
                <Icon
                  className={metric.iconClassName}
                  size={17}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              )}
              <h2
                className={cn(
                  "m-0 min-w-0 text-xs font-medium",
                  !isCompact && !isGrouped && !wrapLabels && "truncate",
                  isBlue || (isStrip && index === 0)
                    ? "text-white/85"
                    : isStrip
                      ? "text-[color:var(--portal-foreground,#101d35)]"
                      : "text-[color:var(--portal-muted-foreground,#65718a)]",
                )}
              >
                {metric.label}
              </h2>
            </div>
            {pending ? (
              <>
                <div
                  className={cn(
                    "mt-3 h-7 w-16 animate-pulse rounded-md motion-reduce:animate-none",
                    isBlue
                      ? "bg-[rgb(255_255_255_/_18%)]"
                      : "bg-[var(--portal-skeleton,#dfe6eb)]",
                  )}
                >
                  <span className="sr-only">Loading {metric.label}</span>
                </div>
                {showCharts && (
                  <div
                    className={cn(
                      "animate-pulse rounded-md motion-reduce:animate-none",
                      isBlue
                        ? "bg-[rgb(255_255_255_/_12%)]"
                        : "bg-[var(--portal-skeleton,#edf1f4)]",
                      hasChart
                        ? "absolute top-[41px] right-4 h-8 w-[72px]"
                        : "mt-3 h-10",
                    )}
                  />
                )}
              </>
            ) : (
              <>
                <p
                  className={cn(
                    "mt-3 mb-0 text-2xl leading-none tracking-[-0.025em] tabular-nums",
                    isStrip && showStripIcons && "flex items-center gap-2",
                    valueWeight === "medium" ? "font-medium" : "font-semibold",
                    isCompact &&
                      "mt-2 break-words leading-tight [overflow-wrap:anywhere]",
                    isBlue || (isStrip && index === 0)
                      ? "text-white"
                      : "text-foreground",
                    showCharts && hasChart && !isGrouped && "pr-[84px]",
                    isGrouped &&
                      "mt-2 text-[clamp(1rem,13cqw,1.5rem)] leading-tight [overflow-wrap:anywhere]",
                    isGrouped &&
                      typeof metric.formattedValue === "string" &&
                      metric.formattedValue.length > 15 &&
                      "text-[clamp(0.875rem,10cqw,1.25rem)]",
                  )}
                >
                  {isStrip && showStripIcons && (
                    <Icon
                      className={
                        index === 0 ? "text-white" : metric.iconClassName
                      }
                      size={19}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  )}
                  {unavailable
                    ? "—"
                    : (metric.formattedValue ??
                      (animateValues ? (
                        <CountUp value={metric.value} />
                      ) : (
                        metric.value.toLocaleString("en-US")
                      )))}
                </p>
                <p
                  className={cn(
                    "mt-1.5 mb-0",
                    isCompact || isGrouped ? "text-xs" : "truncate text-[11px]",
                    isBlue || (isStrip && index === 0)
                      ? "text-white/70"
                      : "text-[color:var(--portal-muted-foreground,#738096)]",
                  )}
                >
                  {unavailable ? "Data unavailable" : metric.description}
                </p>
                {isGrouped &&
                  (metric.trend || (showCharts && hasMiniGraph)) &&
                  !unavailable && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {metric.trend}
                      {showCharts && hasMiniGraph && (
                        <div className="min-w-10 flex-1">
                          <MiniGraph
                            values={metric.chartValues ?? []}
                            label={metric.chartLabel ?? metric.label}
                            color={metric.chartColor ?? "#4169bd"}
                            inline
                          />
                        </div>
                      )}
                    </div>
                  )}
                {!isGrouped && showCharts && metric.chart && (
                  <div className="absolute top-[41px] right-4 h-8 w-[72px]">
                    {unavailable ? (
                      <p className="m-0 text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                        Unavailable
                      </p>
                    ) : (
                      metric.chart
                    )}
                  </div>
                )}
                {!isGrouped && showCharts && !metric.chart && hasMiniGraph && (
                  <div className="absolute top-[41px] right-4 h-8 w-[72px]">
                    <MiniGraph
                      values={unavailable ? [] : (metric.chartValues ?? [])}
                      label={
                        unavailable
                          ? "Chart data unavailable"
                          : (metric.chartLabel ?? "KPI trend")
                      }
                      color={metric.chartColor ?? "#4169bd"}
                      inline
                    />
                  </div>
                )}
              </>
            )}
          </article>
        )
      })}
    </section>
  )
}
