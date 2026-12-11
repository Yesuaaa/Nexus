import type { ReactNode } from "react"
import Link from "next/link"
import { CheckCircle2, ClipboardList, Layers3, UsersRound } from "lucide-react"
import { dashboardGap } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import { Skeleton } from "@/components/ui/skeleton"
import { StatStrip, type StatStripItem } from "@/components/ui/stat-strip"
import {
  ProjectOverviewColumns,
  ProjectOverviewHeader,
  type ProjectOverviewHero,
} from "@/features/projects/components/project-overview-layout"
import { cn } from "@/lib/utils"
import type { ProjectOverviewSection } from "../model/project-overview-summary"

const summaryStats = {
  progress: { label: "Overall progress", icon: CheckCircle2 },
  phases: { label: "Phases", icon: Layers3 },
  deliverables: { label: "Deliverables", icon: ClipboardList },
  team: { label: "Assigned team", icon: UsersRound },
}

const summaryPanels = {
  phases: {
    title: "Phase progress",
    action: "View work",
    section: "work",
    rows: 3,
  },
  details: { title: "Project details", rows: 5 },
  tasks: {
    title: "Upcoming tasks",
    action: "View work",
    section: "work",
    rows: 3,
  },
  team: {
    title: "Assigned team",
    action: "View team",
    section: "team",
    rows: 3,
  },
  activity: {
    title: "Recent activity",
    action: "View all activity",
    section: "activity",
    rows: 3,
  },
} as const satisfies Record<
  string,
  {
    title: string
    action?: string
    section?: ProjectOverviewSection
    rows: number
  }
>

type StatValue = Pick<StatStripItem, "value" | "caption" | "meter">
type SummaryPanel = keyof typeof summaryPanels

export function ProjectSummaryLayout({
  data,
}: {
  data?: {
    stats: Record<keyof typeof summaryStats, StatValue>
    panels: Record<SummaryPanel, ReactNode>
    attentionTitle: string
    attention: ReactNode
    sectionHref: (section: ProjectOverviewSection) => string
    hero?: ProjectOverviewHero
    timeline?: ReactNode
  }
}) {
  const dashboard = !data || Boolean(data.hero)
  const stats = (
    Object.keys(summaryStats) as (keyof typeof summaryStats)[]
  ).map((key) => ({
    ...summaryStats[key],
    tone: "bg-[var(--portal-elevated,#edf3fc)] text-[color:var(--portal-selected-text,#294c96)]",
    ...(data?.stats[key] ?? { value: "", caption: "" }),
  }))

  function sectionLink(label: string, section: ProjectOverviewSection) {
    return data ? (
      <Button
        asChild
        variant={dashboard ? "link" : "ghost"}
        size={dashboard ? null : "sm"}
      >
        <Link href={data.sectionHref(section)}>{label}</Link>
      </Button>
    ) : (
      <Skeleton className="h-8 w-24 rounded-md" />
    )
  }

  function renderPanel(id: SummaryPanel) {
    const panel = summaryPanels[id]
    return (
      <OverviewPanel
        key={id}
        title={panel.title}
        variant={dashboard ? "dashboard" : "compact"}
        className={
          !dashboard && id === "activity" ? "lg:col-span-2" : undefined
        }
        action={"action" in panel && sectionLink(panel.action, panel.section)}
      >
        {data ? data.panels[id] : <RowsSkeleton rows={panel.rows} />}
      </OverviewPanel>
    )
  }

  const attention = (
    <OverviewPanel
      title={data?.attentionTitle ?? "Requires Attention"}
      variant={dashboard ? "dashboard" : "compact"}
    >
      {data ? data.attention : <RowsSkeleton rows={2} />}
    </OverviewPanel>
  )

  if (dashboard) {
    return (
      <div
        data-staff-project-overview=""
        className={cn("@container grid min-w-0", dashboardGap)}
      >
        <ProjectOverviewHeader
          hero={data?.hero}
          metrics={
            data ? { label: "Project summary", items: stats } : undefined
          }
        />
        {data ? data.timeline : <Skeleton className="h-28 rounded-xl" />}
        <ProjectOverviewColumns
          primary={
            <>
              {attention}
              {renderPanel("details")}
              {renderPanel("phases")}
              {renderPanel("tasks")}
            </>
          }
          secondary={
            <>
              {renderPanel("team")}
              {renderPanel("activity")}
            </>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <StatStrip
        label="Project summary"
        className="max-[560px]:grid-cols-2 [&>article>div]:h-full"
        wrapLabels
        pending={!data}
        unavailable={false}
        items={stats}
      />
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {(Object.keys(summaryPanels) as SummaryPanel[]).map(renderPanel)}
      </div>
      {attention}
      <div className="flex justify-end">
        {sectionLink("View deliverables", "deliverables")}
      </div>
    </div>
  )
}
