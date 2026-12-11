import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { CountUp } from "@/components/ui/count-up"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DataTableEmptyState,
  DataTableErrorState,
} from "@/components/ui/responsive-data-table"
import { SegmentMeter } from "@/components/ui/stat-strip"
import { cn } from "@/lib/utils"
import type { ClientProjectSummary } from "../api/projects-api"
import { isActiveProjectStatus } from "../model/project-status"

function deliverablesHref(id: string) {
  return `/projects/${encodeURIComponent(id)}?tab=deliverables`
}

function DeliverablesLink({ projects }: { projects: ClientProjectSummary[] }) {
  const className = cn(
    "inline-flex min-h-6 w-fit cursor-pointer items-center gap-1 rounded-sm text-xs font-medium text-[color:var(--portal-selected-text,#25468d)] hover:underline",
    focusRing,
  )
  const label = (
    <>
      View deliverables <ArrowRight size={12} aria-hidden="true" />
    </>
  )

  if (projects.length === 0) return null
  if (projects.length === 1)
    return (
      <Link href={deliverablesHref(projects[0].id)} className={className}>
        {label}
      </Link>
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={className}>{label}</DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {projects.map((project) => (
          <DropdownMenuItem key={project.id} variant="compact" asChild>
            <Link href={deliverablesHref(project.id)}>{project.name}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ClientProjectsSummary({
  projects,
  pending,
  unavailable,
}: {
  projects: ClientProjectSummary[]
  pending: boolean
  unavailable: boolean
}) {
  const active = projects.filter((project) =>
    isActiveProjectStatus(project.status),
  ).length
  const completed = projects.filter(
    (project) => project.status === "COMPLETED",
  ).length
  const other = projects.length - active - completed
  const sharedProjects = projects.filter(
    (project) => project.deliverableCount > 0,
  )
  const deliverableCount = sharedProjects.reduce(
    (total, project) => total + project.deliverableCount,
    0,
  )
  const segments = [
    {
      label: "Active",
      value: active,
      colorClass: "bg-[var(--portal-chart-series,#789bfa)]",
    },
    {
      label: "Completed",
      value: completed,
      colorClass: "bg-[var(--portal-chart-success,#2fa47a)]",
    },
    ...(other > 0
      ? [
          {
            label: "Planned or cancelled",
            value: other,
            colorClass: "bg-[#b7c9ec]",
          },
        ]
      : []),
  ]

  return (
    <section
      aria-label="Project summary"
      aria-busy={pending}
      className="grid min-w-0 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] [body[data-portal-appearance=dark]_&]:bg-background"
    >
      <div className="min-w-0 rounded-b-xl bg-[#25468d] px-[22px] py-4 text-blue-100 sm:rounded-bl-none sm:rounded-r-xl [body[data-portal-appearance=dark]_&]:bg-[#223862]">
        <h2 className="m-0 text-xs leading-4 font-semibold">
          Project overview
        </h2>
        {pending ? (
          <div className="mt-2 grid gap-3">
            <Skeleton className="h-9 w-32 bg-white/15" />
            <Skeleton className="h-3.5 w-full bg-white/15" />
            <Skeleton className="h-3 w-48 max-w-full bg-white/15" />
          </div>
        ) : (
          <>
            <p className="mt-2 mb-0 flex items-baseline gap-4 text-xs">
              <span className="text-[38px] leading-none font-semibold tracking-tight text-white tabular-nums">
                {unavailable ? (
                  "—"
                ) : (
                  <CountUp value={projects.length} minimumIntegerDigits={2} />
                )}
              </span>
              Total projects
            </p>
            {unavailable ? (
              <DataTableErrorState
                message="Project data unavailable"
                announce={false}
                className="min-h-0 px-0 py-3 text-blue-100"
              />
            ) : (
              <>
                <SegmentMeter
                  label="Projects by status"
                  segments={segments}
                  className="mt-3 h-3.5 rounded-[4px] bg-white/15"
                />
                <ul className="mt-4 mb-0 flex list-none flex-wrap gap-x-8 gap-y-1.5 p-0 text-xs leading-4 sm:gap-x-12">
                  {segments.map((segment) => (
                    <li key={segment.label} className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2 rounded-full",
                          segment.colorClass,
                        )}
                      />
                      <span>
                        {segment.value.toLocaleString("en-US")} {segment.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      <div className="min-w-0 px-[22px] py-4">
        <h2 className="m-0 text-xs leading-4 font-medium text-muted-foreground">
          Shared deliverables
        </h2>
        {pending ? (
          <div className="mt-3 grid gap-3">
            <Skeleton className="h-10 w-12" />
            <Skeleton className="h-3 w-36 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
        ) : (
          <>
            <p className="mt-3 mb-0 text-[44px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {unavailable ? (
                "—"
              ) : (
                <CountUp value={deliverableCount} minimumIntegerDigits={2} />
              )}
            </p>
            {unavailable ? (
              <DataTableErrorState
                message="Deliverable data unavailable"
                announce={false}
                className="min-h-0 px-0 py-3"
              />
            ) : deliverableCount > 0 ? (
              <p className="mt-2 mb-0 text-xs leading-4 text-muted-foreground">
                Files sent to you so far
              </p>
            ) : (
              <DataTableEmptyState
                title="No deliverables shared yet"
                className="min-h-0 px-0 pt-2 pb-0"
              />
            )}
            {!unavailable && (
              <div className="mt-2">
                <DeliverablesLink
                  projects={projects.length === 1 ? projects : sharedProjects}
                />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
