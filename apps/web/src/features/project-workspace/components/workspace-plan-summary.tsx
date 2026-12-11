import { CheckCircle2, Flag, Layers3 } from "lucide-react"
import { StatStrip } from "@/components/ui/stat-strip"
import type { ProjectWorkspaceDetail } from "../api/project-workspace-api"
import { awaitsSubmission, isProjectEnded } from "../model/project-editing"

type Workstreams = ProjectWorkspaceDetail["workstreams"]

export function WorkspacePlanSummary({
  workstreams,
}: {
  workstreams: Workstreams
}) {
  const phases = workstreams.flatMap((stream) => stream.plan?.phases ?? [])
  const tasks = phases.flatMap((phase) => phase.tasks)
  const done = tasks.filter((task) => task.status === "DONE").length
  const completedPhases = phases.filter(
    (phase) =>
      phase.tasks.length > 0 &&
      phase.tasks.every((task) => task.status === "DONE"),
  ).length
  const isPending = (
    item: NonNullable<Workstreams[number]["milestones"]>[number],
  ) => item.deliveryStatus !== "SENT_TO_CLIENT" || awaitsSubmission(item)
  const nextWorkstream = workstreams.find(
    (stream) =>
      !isProjectEnded(stream.status) && stream.milestones?.some(isPending),
  )
  const milestone = nextWorkstream?.milestones?.find(isPending)

  return (
    <StatStrip
      label="Work plan summary"
      pending={false}
      unavailable={false}
      compact
      className="grid-cols-3 max-[1050px]:grid-cols-3 max-[650px]:grid-cols-1"
      items={[
        {
          label: "Tasks complete",
          value: `${done} / ${tasks.length}`,
          caption: `${tasks.length - done} remaining`,
          icon: CheckCircle2,
          tone: "bg-[var(--portal-success-surface,#e8f3ed)] text-[color:var(--portal-success,#267449)]",
        },
        {
          label: "Phases complete",
          value: `${completedPhases} / ${phases.length}`,
          caption: `${phases.length - completedPhases} remaining`,
          icon: Layers3,
          tone: "bg-[var(--portal-selected,#e7eefb)] text-[color:var(--portal-selected-text,#294c96)]",
        },
        {
          label: "Next deliverable",
          value: milestone?.title || "None pending",
          caption: nextWorkstream?.serviceName ?? "No pending milestone",
          icon: Flag,
          tone: "bg-[var(--portal-warning-surface,#fff2e2)] text-[color:var(--portal-warning,#986018)]",
        },
      ]}
    />
  )
}
