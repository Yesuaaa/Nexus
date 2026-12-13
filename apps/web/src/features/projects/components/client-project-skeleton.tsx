import { Skeleton } from "@/components/ui/skeleton"
import { dashboardGap } from "@/components/layout/styles"
import { cn } from "@/lib/utils"
import {
  ProjectOverviewColumns,
  ProjectOverviewHeader,
} from "./project-overview-layout"

export function ClientProjectSkeleton() {
  return (
    <div role="status" aria-label="Loading project overview" aria-busy="true">
      <span className="sr-only">Loading project overview…</span>
      <div aria-hidden="true" className={cn("@container grid", dashboardGap)}>
        <ProjectOverviewHeader />
        <Skeleton className="h-28 rounded-xl" />
        <ProjectOverviewColumns
          primary={<Skeleton className="h-36 rounded-xl" />}
          secondary={<Skeleton className="h-28 rounded-xl" />}
        />
      </div>
    </div>
  )
}
