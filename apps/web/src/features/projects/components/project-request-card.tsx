import type { ReactNode } from "react"
import { Pill, type PillTone } from "@/components/ui/pill"
import type { ProjectChangeRequest } from "../api/projects-api"

const requestStatus: Record<
  ProjectChangeRequest["status"],
  { label: string; tone: PillTone }
> = {
  PENDING: { label: "Under review", tone: "warning" },
  ACCEPTED: { label: "Accepted", tone: "success" },
  NOT_APPROVED: { label: "Not approved", tone: "danger" },
}

export function ProjectRequestCard({
  request,
  formatDate,
  showRequester = false,
  className,
  children,
}: {
  request: ProjectChangeRequest
  formatDate: (value: string) => string
  showRequester?: boolean
  className?: string
  children?: ReactNode
}) {
  const isCancellation = request.kind === "CANCELLATION"
  const date = formatDate(request.createdAt)
  const status =
    isCancellation && request.status === "ACCEPTED"
      ? { label: "Cancelled", tone: "danger" as const }
      : requestStatus[request.status]

  return (
    <article className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={isCancellation ? "danger" : "brand"}>
            {isCancellation ? "Cancellation request" : "Change request"}
          </Pill>
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
        <p className="m-0 text-[11px] text-[color:var(--portal-muted-foreground,#738096)]">
          {showRequester
            ? `${request.requestedBy.fullName || "Client"} · `
            : "Sent "}
          <time dateTime={request.createdAt}>{date}</time>
        </p>
      </div>
      <p className="mt-3 mb-0 whitespace-pre-wrap text-xs leading-5 text-[color:var(--portal-foreground,#263247)] [overflow-wrap:anywhere]">
        {request.details}
      </p>
      {request.responseNote && (
        <p className="mt-3 mb-0 rounded-lg bg-[var(--portal-elevated,#f4f6fa)] p-3 text-xs leading-5 whitespace-pre-wrap text-[color:var(--portal-secondary-text,#52627a)] [overflow-wrap:anywhere]">
          <span className="font-medium">Department response:</span>{" "}
          {request.responseNote}
        </p>
      )}
      {children}
    </article>
  )
}
