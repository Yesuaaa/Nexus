export type KpiDistributionSegment = {
  label: string
  value: number
  color: string
}

export function KpiDistributionChart({
  label,
  segments,
}: {
  label: string
  segments: KpiDistributionSegment[]
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)

  return (
    <div
      role="img"
      aria-label={label}
      tabIndex={0}
      className="relative h-full w-full rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--portal-ring,#203f8c)]"
    >
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-[var(--portal-skeleton,#e3e9ef)]">
        {segments
          .filter((segment) => segment.value > 0)
          .map((segment) => (
            <span
              key={segment.label}
              className="h-full"
              style={{
                width: `${total ? (segment.value / total) * 100 : 0}%`,
                backgroundColor: segment.color,
              }}
            />
          ))}
      </div>
    </div>
  )
}
