import type { ReactNode } from "react"
import { ClientPageHeader } from "@/components/layout/client-page-header"
import {
  dashboardGap,
  dashboardHeroFrame,
  dashboardHeroSurface,
  dashboardHeroTitle,
  dashboardMetricGrid,
  dashboardSummaryGrid,
} from "@/components/layout/styles"
import { OverviewPanel } from "@/components/ui/overview-panel"
import { Skeleton } from "@/components/ui/skeleton"
import { StatStrip, type StatStripItem } from "@/components/ui/stat-strip"
import type { ProjectStatus } from "@/features/project-management/model/project-contracts"
import { cn } from "@/lib/utils"

export type ProjectOverviewHero = {
  title: string
  status: ReactNode
  description: ReactNode
  actions?: ReactNode
  metadata: ReactNode
}

export function ProjectOverviewHeader({
  hero,
  metrics,
}: {
  hero?: ProjectOverviewHero
  metrics?: { label: string; items: StatStripItem[] }
}) {
  const [title, ...subtitleParts] = hero?.title.split(" — ") ?? []
  const subtitle = subtitleParts.join(" — ")
  return (
    <div className={dashboardSummaryGrid}>
      <section
        data-project-overview-hero=""
        className={cn(
          "flex flex-col gap-5",
          dashboardHeroFrame,
          dashboardHeroSurface,
        )}
      >
        {hero ? (
          <>
            <ClientPageHeader
              layout="hero"
              className={dashboardHeroTitle}
              eyebrow={hero.status}
              title={
                <span className="[overflow-wrap:anywhere]">
                  {title}
                  {subtitle && (
                    <>
                      <span className="sr-only"> — </span>
                      <span className="block text-[color:var(--portal-selected-text,#2456b6)]">
                        {subtitle}
                      </span>
                    </>
                  )}
                </span>
              }
              description={hero.description}
              actions={hero.actions}
            />
            <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
              {hero.metadata}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-10 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        )}
      </section>
      {metrics ? (
        <StatStrip
          items={metrics.items}
          label={metrics.label}
          compact
          columns={2}
          layout="cards"
          appearance="dashboard"
          pending={false}
          unavailable={false}
          hoverEffects={false}
          className={cn(
            dashboardMetricGrid,
            "[&_article]:min-h-24 lg:[&_article]:aspect-square",
          )}
        />
      ) : (
        <div className={dashboardMetricGrid}>
          {[0, 1, 2, 3].map((metric) => (
            <Skeleton
              key={metric}
              className="min-h-24 rounded-xl lg:aspect-square"
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function ProjectOverviewColumns({
  primary,
  secondary,
}: {
  primary: ReactNode
  secondary: ReactNode
}) {
  return (
    <div
      className={cn(
        "grid items-start @2xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]",
        dashboardGap,
      )}
    >
      <div className={cn("grid min-w-0", dashboardGap)}>{primary}</div>
      <div className={cn("grid min-w-0", dashboardGap)}>{secondary}</div>
    </div>
  )
}

const projectSteps = ["Planning", "In progress", "Client review", "Complete"]

export function ProjectOverviewTimeline({
  status,
  awaitingClientReview,
}: {
  status: ProjectStatus
  awaitingClientReview: boolean
}) {
  const activeStep = {
    PLANNED: 0,
    IN_PROGRESS: awaitingClientReview ? 2 : 1,
    CLIENT_REVIEW: 2,
    COMPLETED: 3,
    ON_HOLD: null,
    CANCELLED: null,
  }[status]
  if (activeStep === null) return null

  return (
    <OverviewPanel title="Project timeline" variant="dashboard">
      <ol className="m-0 grid list-none grid-cols-4 p-0">
        {projectSteps.map((step, index) => {
          const current = index === activeStep
          const reached = index <= activeStep
          return (
            <li
              key={step}
              aria-current={current ? "step" : undefined}
              className="relative min-w-0 px-0.5 text-center"
            >
              {index < projectSteps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-1.5 left-1/2 h-px w-full",
                    index < activeStep
                      ? "bg-[var(--portal-brand,#244993)]"
                      : "bg-border",
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 mx-auto block size-3 rounded-full border-2",
                  reached
                    ? "border-[var(--portal-brand,#244993)] bg-[var(--portal-brand,#244993)]"
                    : "border-border bg-background",
                  current && "ring-2 ring-[var(--portal-brand,#244993)]/35",
                )}
              />
              <div className="mt-2 wrap-break-word">
                <p
                  className={cn(
                    "m-0 text-xs",
                    reached
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {step}
                </p>
                <p className="mt-0.5 mb-0 text-[11px] text-muted-foreground">
                  {index < activeStep || (current && status === "COMPLETED")
                    ? "Done"
                    : current
                      ? "You are here"
                      : "Up next"}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </OverviewPanel>
  )
}
