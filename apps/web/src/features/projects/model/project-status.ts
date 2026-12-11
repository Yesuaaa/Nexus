import type { PillTone } from "@/components/ui/pill"
import type { ProjectStatus } from "@/features/project-management/model/project-contracts"
import { humanizeEnum } from "@/lib/format"

const projectStatusTones: Record<ProjectStatus, PillTone> = {
  PLANNED: "neutral",
  IN_PROGRESS: "warning",
  CLIENT_REVIEW: "info",
  ON_HOLD: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
}

/** "IN_PROGRESS" → "In progress". */
export function statusLabel(status: string): string {
  return humanizeEnum(status)
}

export function isActiveProjectStatus(status: ProjectStatus): boolean {
  return ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(status)
}

/** Pill tone for a project status; unknown statuses are neutral. */
export function statusTone(status: string): PillTone {
  return Object.hasOwn(projectStatusTones, status)
    ? projectStatusTones[status as ProjectStatus]
    : "neutral"
}

/** Completed-task percentage, 0–100. Reaches 100 only when every task is done. */
export function projectProgress(project: {
  taskCount: number
  completedTasks: number
}): number {
  return project.taskCount
    ? Math.min(
        project.completedTasks < project.taskCount ? 99 : 100,
        Math.round((project.completedTasks / project.taskCount) * 100),
      )
    : 0
}
