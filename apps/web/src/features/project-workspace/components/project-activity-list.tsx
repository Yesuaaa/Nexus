import { CheckCircle2, FilePenLine, UsersRound } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ProjectWorkspaceDetail } from "../api/project-workspace-api"

type ProjectActivity = ProjectWorkspaceDetail["activity"][number]

export function projectActivityCategory(type: string) {
  if (type === "STAFFING_APPROVED") return "staffing"
  if (type.includes("TASK") || type.includes("MILESTONE")) return "work"
  return "project"
}

const activityIcons = {
  staffing: UsersRound,
  work: CheckCircle2,
  project: FilePenLine,
}

export function ProjectActivityList({
  events,
  formatTimestamp,
  label,
  showProjectName = false,
  compact = false,
}: {
  events: ProjectActivity[]
  formatTimestamp: (value: string) => string
  label?: string
  showProjectName?: boolean
  compact?: boolean
}) {
  return (
    <ol
      aria-label={label}
      className="m-0 list-none divide-y divide-[color:var(--portal-border,#edf0f4)] p-0"
    >
      {events.map((event) => {
        const Icon = activityIcons[projectActivityCategory(event.type)]
        return (
          <li
            key={event.id}
            className={cn(
              "flex items-start gap-3",
              compact ? "py-2.5" : "px-5 py-4",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "shrink-0 text-[color:var(--portal-selected-text,#294c96)]",
                compact
                  ? "mt-0.5"
                  : "grid size-8 place-items-center rounded-full bg-[var(--portal-selected,#e9effc)]",
              )}
            >
              <Icon size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-xs font-semibold">
                {event.actor?.fullName || "System"}
              </p>
              <p className="mt-1 mb-0 whitespace-pre-wrap break-words text-xs leading-5 text-[color:var(--portal-muted-foreground,#60718c)]">
                {event.summary}
              </p>
              {showProjectName && (
                <p className="mt-1 mb-0 text-[10px] text-[color:var(--portal-muted-foreground,#65718a)]">
                  {event.projectName}
                </p>
              )}
            </div>
            <time
              dateTime={event.createdAt}
              className="shrink-0 text-[11px] text-[color:var(--portal-muted-foreground,#65718a)]"
            >
              {formatTimestamp(event.createdAt)}
            </time>
          </li>
        )
      })}
    </ol>
  )
}
