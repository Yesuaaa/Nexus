import { ProjectSummaryLayout } from "./project-summary-layout"

export function ProjectSummarySkeleton() {
  return (
    <div role="status" aria-label="Loading project overview" aria-busy="true">
      <span className="sr-only">Loading project overview...</span>
      <div aria-hidden="true">
        <ProjectSummaryLayout />
      </div>
    </div>
  )
}
