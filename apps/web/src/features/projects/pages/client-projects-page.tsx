"use client"

import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import Link from "next/link"
import { useMemo, useState } from "react"
import { CheckCircle2, FileCheck2, FolderKanban } from "lucide-react"
import { contentClass } from "@/components/layout/styles"
import {
  PageHeader,
  PageHeaderButton,
  PageHeaderPlusIcon,
} from "@/components/layout/page-header"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { KpiCards } from "@/components/ui/kpi-cards"
import { ClientTableSkeleton } from "@/components/ui/client-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import { TablePaginationFooter } from "@/components/ui/table-pagination-footer"
import { useLocalTable } from "@/components/ui/use-local-table"
import { useAsyncResource } from "@/lib/use-async-resource"
import { cn } from "@/lib/utils"
import {
  listClientProjects,
  type ClientProjectSummary,
} from "../api/projects-api"
import { ClientProjectsTable } from "../components/client-projects-table"

type ProjectFilter = "ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED"
type ProjectSort = "NEWEST" | "OLDEST"

const filterOptions: { value: ProjectFilter; label: string }[] = [
  { value: "ALL", label: "All Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
]
const sortOptions: { value: ProjectSort; label: string }[] = [
  { value: "NEWEST", label: "Most recently updated" },
  { value: "OLDEST", label: "Least recently updated" },
]
const noProjects: ClientProjectSummary[] = []

function isActive(status: string) {
  return status === "IN_PROGRESS" || status === "ON_HOLD"
}

export function ClientProjectsPage() {
  const { formatDate } = useDatePreferences()
  const {
    data: projects = noProjects,
    loading,
    error,
    retry,
  } = useAsyncResource((signal) => listClientProjects(signal), [], {
    fallbackError: "Couldn't load your projects.",
  })
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<ProjectFilter>("ALL")
  const [sort, setSort] = useState<ProjectSort>("NEWEST")

  const activeCount = projects.filter((project) =>
    isActive(project.status),
  ).length
  const completedCount = projects.filter(
    (project) => project.status === "COMPLETED",
  ).length
  const deliverableCount = projects.reduce(
    (total, project) => total + project.deliverableCount,
    0,
  )
  const normalized = query.trim().toLocaleLowerCase()
  const visibleProjects = useMemo(() => {
    return projects
      .filter((project) => {
        const matchesFilter =
          filter === "ALL" ||
          (filter === "ACTIVE" && isActive(project.status)) ||
          project.status === filter
        const searchable = [
          project.name,
          project.request?.service.name,
          project.request?.referenceNumber,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase()
        return matchesFilter && (!normalized || searchable.includes(normalized))
      })
      .sort((first, second) => {
        const updatedDifference =
          new Date(second.updatedAt).getTime() -
          new Date(first.updatedAt).getTime()
        return sort === "NEWEST" ? updatedDifference : -updatedDifference
      })
  }, [filter, projects, normalized, sort])
  const table = useLocalTable(visibleProjects, {
    view: [filter, sort, normalized],
    loading,
    search: query,
  })

  const projectStats = [
    {
      label: "Active projects",
      value: activeCount,
      description: "Currently underway",
      icon: FolderKanban,
      iconClassName: "text-[color:var(--portal-selected-text,#2058d4)]",
    },
    {
      label: "Completed",
      value: completedCount,
      description: "Finished projects",
      icon: CheckCircle2,
      iconClassName: "text-[color:var(--portal-success,#159447)]",
    },
    {
      label: "Shared deliverables",
      value: deliverableCount,
      description: "Files sent to you so far",
      icon: FileCheck2,
      iconClassName: "text-[color:var(--portal-selected-text,#2058d4)]",
    },
  ]

  return (
    <main
      className={cn(contentClass, "p-[clamp(20px,2.1vw,32px)]")}
      aria-label="My projects"
    >
      <PageHeader
        eyebrow="Projects"
        title="My Projects"
        description="Follow project progress and review work shared with you."
        tone="client"
        mobileActions="stack"
        actions={
          <PageHeaderButton asChild>
            <Link href="/services">
              <PageHeaderPlusIcon />
              New Service Request
            </Link>
          </PageHeaderButton>
        }
      />

      <div className="mt-4 space-y-5">
        <KpiCards
          metrics={projectStats}
          label="Project summary"
          pending={loading}
          unavailable={Boolean(error)}
          showCharts={false}
          showStripIcons
          animateValues
          variant="strip"
          className="grid-cols-3 max-[900px]:grid-cols-2"
        />

        <section
          className="@container min-w-0 overflow-hidden rounded-[13px] border border-[color:var(--portal-border,#dce3ee)] bg-background"
          aria-label="Project history"
        >
          <div className={`${filterBarClass} p-4`}>
            <SearchField
              label="Search projects"
              containerClassName="flex-1 rounded-md bg-[var(--portal-canvas,#f4f7f9)]"
              placeholder="Search project, service or reference…"
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
            />
            <FilterSelect
              label="Filter projects by status"
              value={filter}
              options={filterOptions}
              triggerClassName="w-[165px]"
              onChange={setFilter}
            />
            <FilterSelect
              label="Sort projects"
              value={sort}
              options={sortOptions}
              triggerClassName="w-[180px]"
              onChange={setSort}
            />
          </div>

          {loading || table.searchPending ? (
            <ClientTableSkeleton
              label="your projects"
              columns={6}
              gridClassName="grid grid-cols-[minmax(180px,1.5fr)_minmax(180px,1.25fr)_minmax(145px,.9fr)_minmax(100px,.7fr)_minmax(130px,.9fr)_70px] items-center gap-3.5"
            />
          ) : (
            <>
              <ClientProjectsTable
                projects={table.visible}
                emptyMessage={
                  projects.length === 0
                    ? "No projects yet. Activated services will appear here."
                    : "No projects match your search or filters."
                }
                formatDate={formatDate}
                viewKey={table.viewKey}
                quickKey={`${filter}:${sort}:${query}`}
                onRowsSettled={table.onRowsSettled}
                error={error}
                onRetry={retry}
              />
              <TablePaginationFooter
                {...table.footer}
                label="My Projects pages"
                onPageChange={table.setPage}
                className="px-4 pb-4 text-[color:var(--portal-secondary-text,#52627a)]"
              />
            </>
          )}
        </section>
      </div>
    </main>
  )
}
