"use client"
import { WorkspaceTeam } from "../components/workspace-team"
import { WorkspaceActivity } from "../components/workspace-activity"
import { WorkspaceDeliverables } from "../components/workspace-deliverables"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  CheckCircle2,
  ChevronDown,
  MessageSquare,
  Pause,
  Play,
  SlidersHorizontal,
} from "lucide-react"
import { contentClass, dashboardPageClass } from "@/components/layout/styles"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { ProjectSummary } from "../components/project-summary"
import { ProjectSummarySkeleton } from "../components/project-summary-skeleton"
import { WorkspaceOverview } from "../components/workspace-overview"
import { WorkspacePlanSummary } from "../components/workspace-plan-summary"
import { WorkspaceBoard } from "../components/workspace-board"
import { WorkspaceNotes } from "../components/workspace-notes"
import { WorkspaceRequests } from "../components/workspace-requests"
import { WorkspaceMessages } from "../components/workspace-messages"
import { PlanEditor, emptyPlan } from "../components/plan-editor"
import { Alert } from "@/components/ui/alert"
import { DataTableErrorState } from "@/components/ui/responsive-data-table"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { buttonVariants } from "@/components/ui/button-variants"
import {
  RowActionLabel,
  RowActionsMenu,
  type RowActionMenuItem,
} from "@/components/ui/row-actions-menu"
import {
  notifyProjectWorkspaceListChanged,
  onProjectWorkspaceListChanged,
  reloadAfterConflict,
  saveProjectPlan,
  updateProjectWorkspaceStatus,
  type ProjectWorkPlan,
} from "../api/project-workspace-api"
import {
  getProjectWorkspace,
  type ProjectWorkspaceDetail,
} from "../api/project-workspace-api"
import {
  completionBlocker,
  canEditProjectPlan,
  isProjectEnded,
  openClientItems,
} from "../model/project-editing"
import type { ProjectOverviewSection } from "../model/project-overview-summary"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { useBreadcrumbLabel } from "@/components/layout/breadcrumbs"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { workspaceMessagesHref } from "@/features/request-conversations/model/workspace-messages"

type DetailTab =
  | "overview"
  | "work"
  | "deliverables"
  | "notes"
  | "requests"
  | "messages"
  | "team"
  | "activity"

const detailTabTitles: Record<DetailTab, string> = {
  overview: "Overview",
  work: "Work",
  deliverables: "Deliverables",
  notes: "Notes",
  requests: "Requests",
  messages: "Messages",
  team: "Team",
  activity: "Activity",
}

const detailTabs: DetailTab[] = [
  "overview",
  "work",
  "deliverables",
  "notes",
  "requests",
  "messages",
  "team",
  "activity",
]

function readDetailTab(value: string | null): DetailTab {
  const normalized = value?.toLowerCase()
  return detailTabs.includes(normalized as DetailTab)
    ? (normalized as DetailTab)
    : "overview"
}

export function WorkspaceDetailPage({ id }: { id: string }) {
  const searchParams = useSearchParams()
  const saved = useRef<{
    id: string
    workspace: ProjectWorkspaceDetail
  } | null>(null)
  const project = useAsyncResource(
    async (signal) => {
      const before = saved.current
      const loaded = await getProjectWorkspace(id, signal)
      // A save that finished meanwhile returned newer data than this request.
      const latest = saved.current
      return latest && latest !== before && latest.id === id
        ? latest.workspace
        : loaded
    },
    [id],
    { fallbackError: "Couldn't load project" },
  )
  const workspace = project.data
    ? {
        ...project.data,
        id: id.includes(":") ? id : project.data.id,
      }
    : null
  useEffect(
    () => onProjectWorkspaceListChanged(project.retry, { crossTabOnly: true }),
    [project.retry],
  )
  useBreadcrumbLabel(id, workspace?.name)
  const setWorkspace = (updated: ProjectWorkspaceDetail) => {
    saved.current = { id, workspace: updated }
    project.setData(updated)
  }
  function updateWorkspaceAndNotify(updated: ProjectWorkspaceDetail) {
    setWorkspace(updated)
    notifyProjectWorkspaceListChanged()
  }
  const [actionError, setError] = useState("")
  const loadError = project.error
  const error = actionError || (project.loading ? "" : loadError)
  const tab = readDetailTab(searchParams.get("tab"))
  const canManage = workspace?.canManage
  useEffect(() => {
    if (!project.loading && (tab === "deliverables" || canManage))
      return watchVisibleRefresh(project.retry, {
        poll: tab === "deliverables",
      })
  }, [canManage, tab, project.loading, project.retry])
  const [workView, setWorkView] = useState("list")
  const detailPath = `/project-workspace/${encodeURIComponent(id)}`
  function tabHref(next: DetailTab) {
    const query = new URLSearchParams(searchParams.toString())
    if (next === "overview") query.delete("tab")
    else query.set("tab", next)
    return `${detailPath}${query.size ? `?${query}` : ""}`
  }
  const [busy, setBusy] = useState(false)
  const [statusBusy, setStatusBusy] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [editing, setEditing] = useState<{
    projectId: string
    name: string
    updatedAt: string
    planVersion?: string
    plan: ProjectWorkPlan
  } | null>(null)
  const editingStream = workspace?.workstreams.find(
    (stream) => stream.id === editing?.projectId,
  )
  const canSavePlan = editingStream && canEditProjectPlan(editingStream)
  async function savePlan() {
    if (!editing || !canSavePlan || busy) return
    setBusy(true)
    try {
      updateWorkspaceAndNotify(
        await saveProjectPlan(id, editing.projectId, editing.plan, editing),
      )
      setEditing(null)
      setError("")
    } catch (reason) {
      let message = errorMessage(reason, "Couldn't save plan")
      const latest = await reloadAfterConflict(reason, id)
      const stream = latest?.workstreams.find(
        (item) => item.id === editing.projectId,
      )
      if (latest) setWorkspace(latest)
      if (
        stream &&
        stream.planVersion !== editing.planVersion &&
        canEditProjectPlan(stream)
      ) {
        setEditing({
          ...editing,
          updatedAt: stream.updatedAt,
          planVersion: stream.planVersion,
        })
        message =
          "Someone else changed this plan while you were editing. Your changes are still here. Save again to replace the latest plan with yours, or discard them to see it."
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }
  async function changeWorkspaceStatus(
    action: "ON_HOLD" | "RESUME" | "COMPLETE",
  ) {
    if (!workspace || statusBusy) return
    setStatusBusy(true)
    setError("")
    try {
      updateWorkspaceAndNotify(await updateProjectWorkspaceStatus(id, action))
      setCompleting(false)
    } catch (reason) {
      setError(errorMessage(reason, "Couldn't update project status"))
    } finally {
      setStatusBusy(false)
    }
  }
  const workstreams = workspace?.workstreams ?? []
  const chatWorkstreams = workstreams.filter(
    (stream) => stream.canUploadDeliverables && stream.startDate,
  )
  const terminal =
    workstreams.length > 0 &&
    workstreams.every((stream) => isProjectEnded(stream.status))
  const canChangeStatus = canManage && !terminal
  const completionBlockReason = completionBlocker(workstreams)
  const openItems = openClientItems(workstreams)
  const openWarnings = [
    openItems.changes > 0 &&
      `${openItems.changes} ${openItems.changes === 1 ? "change request" : "change requests"} waiting for your answer`,
    openItems.cancellations > 0 &&
      `${openItems.cancellations} ${openItems.cancellations === 1 ? "cancellation request" : "cancellation requests"} waiting for your answer`,
  ].filter((warning) => warning !== false)
  const workViewSelector = (
    <Tabs value={workView} onValueChange={setWorkView}>
      <TabsList aria-label="Work view">
        <TabsTrigger value="list">List</TabsTrigger>
        <TabsTrigger value="board">Board</TabsTrigger>
      </TabsList>
    </Tabs>
  )
  const boardOpen =
    tab === "work" && workView === "board" && !(editing && canSavePlan)
  const singleStream = workstreams.length === 1 ? workstreams[0] : undefined
  function editPlan(stream: ProjectWorkspaceDetail["workstreams"][number]) {
    setError("")
    setEditing({
      projectId: stream.id,
      name: stream.serviceName,
      updatedAt: stream.updatedAt,
      planVersion: stream.planVersion,
      plan: structuredClone(stream.plan ?? emptyPlan()),
    })
  }
  const statusItems: RowActionMenuItem<"ON_HOLD" | "RESUME" | "COMPLETE">[] = []
  if (
    workstreams.some((stream) =>
      ["IN_PROGRESS", "CLIENT_REVIEW"].includes(stream.status),
    )
  )
    statusItems.push({
      action: "ON_HOLD",
      label: <RowActionLabel icon={Pause}>Put on hold</RowActionLabel>,
    })
  if (workstreams.some((stream) => stream.status === "ON_HOLD"))
    statusItems.push({
      action: "RESUME",
      label: <RowActionLabel icon={Play}>Resume project</RowActionLabel>,
    })
  statusItems.push({
    action: "COMPLETE",
    disabled: Boolean(completionBlockReason),
    label: <RowActionLabel icon={CheckCircle2}>Mark complete</RowActionLabel>,
  })
  const headerActions =
    chatWorkstreams.length > 0 || canChangeStatus ? (
      <>
        {chatWorkstreams.map((stream) => (
          <Button key={stream.id} asChild variant="outline" size="header">
            <Link
              href={workspaceMessagesHref(stream.id, id)}
              aria-label={`Chat with client · ${stream.name}`}
            >
              <MessageSquare size={15} aria-hidden="true" />
              Chat with client
            </Link>
          </Button>
        ))}
        {canChangeStatus && (
          <RowActionsMenu
            triggerLabel="Manage project status"
            anchorToTrigger
            triggerClassName={buttonVariants({
              variant: "outline",
              size: "header",
              className: "size-auto inline-flex text-foreground",
            })}
            triggerContent={
              <>
                <SlidersHorizontal size={15} aria-hidden="true" />
                Manage status
                <ChevronDown size={14} aria-hidden="true" />
              </>
            }
            disabled={statusBusy}
            items={statusItems}
            onAction={(action) => {
              if (action === "COMPLETE") {
                setError("")
                setCompleting(true)
              } else void changeWorkspaceStatus(action)
            }}
            footer={
              completionBlockReason && (
                <p className="m-0 px-2.5 py-2 text-[11px] leading-4 text-muted-foreground">
                  {completionBlockReason}
                </p>
              )
            }
          />
        )}
      </>
    ) : undefined

  return (
    <main
      className={
        workspace && tab === "messages"
          ? "mt-2 flex h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] min-w-0 flex-col max-[767px]:mt-1.5 max-[767px]:h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]"
          : tab === "overview"
            ? dashboardPageClass
            : `${contentClass} p-[clamp(16px,2.1vw,32px)]`
      }
    >
      {error && (workspace || !loadError) && (
        <Alert className={tab === "overview" ? "mb-2" : undefined}>
          {error}
        </Alert>
      )}
      {!workspace ? (
        project.loading ? (
          tab === "overview" ? (
            <ProjectSummarySkeleton />
          ) : (
            <>
              <PageHeader title={detailTabTitles[tab]} />
              <div className="mt-5" role="status">
                <span className="sr-only">Loading project…</span>
                <RowsSkeleton />
              </div>
            </>
          )
        ) : loadError ? (
          <DataTableErrorState message={loadError} onRetry={project.retry} />
        ) : (
          <EmptyState title="Project workspace not found" role="status" />
        )
      ) : tab === "messages" ? (
        <WorkspaceMessages
          workspaceId={id}
          workstreams={chatWorkstreams}
          workstreamId={searchParams.get("workstream")}
          chat={searchParams.get("chat")}
        />
      ) : (
        <>
          {tab === "overview" ? (
            <ProjectSummary
              workspace={workspace}
              headerActions={headerActions}
              sectionHref={(section: ProjectOverviewSection) =>
                tabHref(section)
              }
            />
          ) : (
            <>
              {!boardOpen && tab !== "team" && (
                <PageHeader
                  title={detailTabTitles[tab]}
                  actions={
                    tab === "work" && !(editing && canSavePlan) ? (
                      <>
                        {workViewSelector}
                        {singleStream && canEditProjectPlan(singleStream) && (
                          <PageHeaderButton
                            disabled={busy}
                            onClick={() => editPlan(singleStream)}
                          >
                            Edit project plan
                          </PageHeaderButton>
                        )}
                      </>
                    ) : undefined
                  }
                />
              )}
              <div
                className={
                  boardOpen || tab === "team"
                    ? "min-w-0"
                    : "mt-[18px] min-w-0 max-[560px]:mt-[14px]"
                }
              >
                {tab === "work" &&
                  (editing && canSavePlan ? (
                    <div className="grid min-w-0 gap-5">
                      <WorkspacePlanSummary
                        workstreams={workspace.workstreams}
                      />
                      <OverviewPanel
                        title={`Edit plan · ${editing.name}`}
                        description="Rename phases and tasks, add work, or remove items. Removing a phase also removes its tasks when you save."
                      >
                        <PlanEditor
                          plan={editing.plan}
                          onChange={(plan) =>
                            setEditing((current) =>
                              current ? { ...current, plan } : null,
                            )
                          }
                          disabled={busy}
                        />
                        <div className="mt-4 flex justify-end gap-2">
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              setEditing(null)
                              setError("")
                            }}
                          >
                            Discard changes
                          </Button>
                          <Button
                            variant="brand"
                            disabled={busy}
                            onClick={() => void savePlan()}
                          >
                            {busy ? "Saving…" : "Save plan"}
                          </Button>
                        </div>
                      </OverviewPanel>
                    </div>
                  ) : workView === "board" ? (
                    <WorkspaceBoard
                      viewSwitcher={workViewSelector}
                      workspace={workspace}
                      onUpdated={updateWorkspaceAndNotify}
                    />
                  ) : (
                    <WorkspaceOverview
                      workspace={workspace}
                      busy={busy}
                      onUpdated={updateWorkspaceAndNotify}
                      onEditPlan={editPlan}
                      showPlanActions={!singleStream}
                    />
                  ))}
                {tab === "deliverables" && (
                  <WorkspaceDeliverables
                    workspace={workspace}
                    onUpdated={setWorkspace}
                  />
                )}
                {tab === "notes" && (
                  <WorkspaceNotes
                    workspace={workspace}
                    onUpdated={updateWorkspaceAndNotify}
                  />
                )}
                {tab === "requests" && (
                  <WorkspaceRequests
                    workspace={workspace}
                    onChanged={project.retry}
                  />
                )}
                {tab === "team" && (
                  <WorkspaceTeam
                    workspace={workspace}
                    onUpdated={updateWorkspaceAndNotify}
                    onChanged={project.retry}
                  />
                )}
                {tab === "activity" && (
                  <WorkspaceActivity workspace={workspace} />
                )}
              </div>
            </>
          )}
          <ConfirmationDialog
            open={completing}
            title="Mark this workspace complete?"
            subject={workspace.name}
            description="Every active service, its booking and its project chat will close. You can't reopen a completed workspace."
            confirmLabel="Mark complete"
            destructive={false}
            pendingLabel="Completing…"
            pending={statusBusy}
            error={actionError}
            onClose={() => {
              setCompleting(false)
              setError("")
            }}
            onConfirm={() => void changeWorkspaceStatus("COMPLETE")}
          >
            {openWarnings.length > 0 && (
              <div className="mt-3 rounded-lg bg-[var(--portal-warning-surface,#fff3df)] px-3 py-2 text-xs leading-5 text-[color:var(--portal-warning,#805316)]">
                <p className="m-0 font-medium">Still open with the client:</p>
                <ul className="my-1 list-disc pl-4">
                  {openWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
                <p className="m-0">
                  Answer these requests in Client requests before completing the
                  workspace.
                </p>
              </div>
            )}
          </ConfirmationDialog>
        </>
      )}
    </main>
  )
}
