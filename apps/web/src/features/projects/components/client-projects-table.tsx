import { ClientRowTable } from "@/components/ui/client-row-table"
import { Pill } from "@/components/ui/pill"
import {
  RowActionLabel,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu"
import { ProgressMeter } from "@/components/ui/stat-strip"
import type { ServiceIconKey } from "@/features/services/api/services-api"
import { ServiceIcon } from "@/features/services/components/service-icon"
import { useRouter } from "next/navigation"
import { Eye } from "lucide-react"
import type { ClientProjectSummary } from "../api/projects-api"
import {
  projectProgress,
  statusLabel,
  statusTone,
} from "../model/project-status"

type ProjectRowVisual = {
  iconClassName: string
  iconKey: ServiceIconKey
}

function projectRowVisual(serviceName?: string): ProjectRowVisual {
  const normalizedName = serviceName?.toLocaleLowerCase() ?? ""

  if (
    normalizedName.includes("community") ||
    normalizedName.includes("social")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-success,#19864a)]",
      iconKey: "social",
    }
  }

  if (
    normalizedName.includes("marketing") ||
    normalizedName.includes("advertising") ||
    normalizedName.includes("campaign")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-chart-purple,#6547d7)]",
      iconKey: "advertising",
    }
  }

  if (
    normalizedName.includes("design") ||
    normalizedName.includes("creative")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-success,#19864a)]",
      iconKey: "design",
    }
  }

  if (normalizedName.includes("search") || normalizedName.includes("seo")) {
    return {
      iconClassName: "text-[color:var(--portal-selected-text,#245bc4)]",
      iconKey: "search",
    }
  }

  if (
    normalizedName.includes("web") ||
    normalizedName.includes("development") ||
    normalizedName.includes("code")
  ) {
    return {
      iconClassName: "text-[color:var(--portal-selected-text,#245bc4)]",
      iconKey: "code",
    }
  }

  return {
    iconClassName: "text-[color:var(--portal-chart-purple,#6547d7)]",
    iconKey: "business",
  }
}

function ProjectAction({ project }: { project: ClientProjectSummary }) {
  const router = useRouter()
  return (
    <RowActionsMenu
      triggerLabel={`More actions for ${project.name}`}
      items={[
        {
          action: "view",
          label: <RowActionLabel icon={Eye}>View project</RowActionLabel>,
        },
      ]}
      onAction={() =>
        router.push(`/projects/${encodeURIComponent(project.id)}`)
      }
    />
  )
}

export function ClientProjectsTable({
  projects,
  formatDate,
  viewKey,
  quickKey,
  onRowsSettled,
  error,
  onRetry,
  emptyMessage = "No projects match",
}: {
  projects: ClientProjectSummary[]
  formatDate: (value: Date | string) => string
  viewKey: string
  quickKey: string
  onRowsSettled?: () => void
  error?: string
  onRetry?: () => void
  emptyMessage?: string
}) {
  return (
    <ClientRowTable
      items={projects}
      viewKey={viewKey}
      quickKey={quickKey}
      caption="My projects"
      ariaLabel="My projects"
      variant="flat"
      columns={[
        { className: "w-[29%]", label: "Project" },
        { className: "w-[21%]", label: "Service and deliverables" },
        { className: "w-[18%]", label: "Progress" },
        { className: "w-[12%]", label: "Status" },
        { className: "w-[14%]", label: "Last updated" },
        { className: "w-[6%]", label: "Actions" },
      ]}
      rowClassName="h-[66px] align-middle"
      emptyContent={emptyMessage}
      error={error}
      onRetry={onRetry}
      onRowsSettled={onRowsSettled}
      renderRow={(project) => {
        const serviceName = project.request?.service.name || "Project"
        const visual = projectRowVisual(project.request?.service.name)
        const percent = projectProgress(project)
        return (
          <>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--portal-selected,#e8eef9)] ${visual.iconClassName}`}
                >
                  <ServiceIcon iconKey={visual.iconKey} size={19} />
                </span>
                <div className="min-w-0">
                  <span className="block break-words font-semibold text-[color:var(--portal-foreground,#17243b)]">
                    {project.name}
                  </span>
                  <p className="mt-1 mb-0 break-all text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                    {project.request?.referenceNumber || project.id}
                  </p>
                </div>
              </div>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <span className="block break-words font-medium">
                {serviceName}
              </span>
              <span className="mt-1 block text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                {project.deliverableCount}{" "}
                {project.deliverableCount === 1
                  ? "deliverable"
                  : "deliverables"}
              </span>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <div className="flex max-w-[220px] items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ProgressMeter
                    value={percent}
                    max={100}
                    label={`${project.name} progress`}
                    colorClass="bg-[var(--portal-brand,#294c96)]"
                  />
                </div>
                <span className="w-9 shrink-0 text-right text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
                  {percent}%
                </span>
              </div>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle">
              <Pill tone={statusTone(project.status)}>
                {statusLabel(project.status)}
              </Pill>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 align-middle text-[color:var(--portal-secondary-text,#52627a)]">
              <time dateTime={project.updatedAt}>
                {formatDate(project.updatedAt)}
              </time>
            </td>
            <td className="border-b border-[color:var(--portal-border,#e1e7ef)] px-4 py-3 text-right align-middle">
              <ProjectAction project={project} />
            </td>
          </>
        )
      }}
    />
  )
}
