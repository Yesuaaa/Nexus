import { Skeleton } from "@/components/ui/skeleton"
import {
  dashboardGap,
  dashboardHeroFrame,
  dashboardHeroSurface,
  dashboardMetricGrid,
  dashboardSummaryGrid,
} from "@/components/layout/styles"
import { cn } from "@/lib/utils"

export function ClientProjectSkeleton() {
  return (
    <div role="status" aria-label="Loading project overview" aria-busy="true">
      <span className="sr-only">Loading project overview…</span>
      <div aria-hidden="true" className={cn("@container grid", dashboardGap)}>
        <div className={dashboardSummaryGrid}>
          <div
            className={cn(
              "space-y-4",
              dashboardHeroFrame,
              dashboardHeroSurface,
            )}
          >
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-10 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <div className={dashboardMetricGrid}>
            {[0, 1, 2, 3].map((metric) => (
              <Skeleton
                key={metric}
                className="min-h-24 rounded-xl lg:aspect-square"
              />
            ))}
          </div>
        </div>
        <Skeleton className="h-28 rounded-xl" />
        <div
          className={cn(
            "grid items-start @2xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]",
            dashboardGap,
          )}
        >
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      </div>
    </div>
  )
}
