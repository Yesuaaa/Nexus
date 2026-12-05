import { Skeleton } from "@/components/ui/skeleton"

export function ClientProjectSkeleton() {
  return (
    <div role="status" aria-label="Loading project overview" aria-busy="true">
      <span className="sr-only">Loading project overview…</span>
      <div aria-hidden="true" className="grid gap-4">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          <div className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5 md:p-7">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-10 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4">
            {[0, 1, 2, 3].map((metric) => (
              <Skeleton key={metric} className="h-16 w-full" />
            ))}
          </div>
        </div>
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  )
}
