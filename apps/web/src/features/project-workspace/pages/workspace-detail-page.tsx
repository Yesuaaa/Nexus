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
import { contentClass } from "@/components/layout/styles"
import {
  compactHeaderActionClass,
  PageHeader,
  PageHeaderButton,
} from "@/components/layout/page-header"
import { ProjectSummary } from "../components/project-summary"
import { ProjectSummarySkeleton } from "../components/project-summary-skeleton"
import { WorkspaceOverview } from "../components/workspace-overview"
import { WorkspacePlanSummary } from "../components/workspace-plan-summary"
import { WorkspaceBoard } from "../components/workspace-board"
import { WorkspaceNotes } from "../components/workspace-notes"
import { WorkspaceRequests } from "../components/workspace-requests"
import { PlanEditor, emptyPlan } from "../components/plan-editor"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { OverviewPanel, RowsSkeleton } from "@/components/ui/overview-panel"
import { Pill } from "@/components/ui/pill"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  statusLabel,
  statusTone,
} from "@/features/projects/model/project-status"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  dropdownItemClass,
  dropdownMenuClass,
} from "@/components/ui/dropdown-styles"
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
  return (
    <main className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}>
      {error && (
        <Alert variant="text" className="text-base">
          {error}
          {!workspace && loadError && (
            <Button
              className="ml-2"
              variant="outline"
              size="sm"
              onClick={project.retry}
            >
              Try again
            </Button>
          )}
        </Alert>
      )}
      {!workspace ? (
        project.loading ? (
          tab === "overview" ? (
            <ProjectSummarySkeleton />
          ) : (
            <>
              <PageHeader title="Project workspace" />
              <div className="mt-5" role="status">
                <span className="sr-only">Loading project…</span>
                <RowsSkeleton />
              </div>
            </>
          )
        ) : loadError ? null : (
          <EmptyState title="Project workspace not found" role="status" />
        )
      ) : (
        <>
          <PageHeader
            title={workspace.name}
            meta={
              <Pill tone={statusTone(workspace.status)}>
                {statusLabel(workspace.status)}
              </Pill>
            }
            mobileActions={chatWorkstreams.length > 1 ? "stack" : "icon"}
            actions={
              chatWorkstreams.length > 0 ||
              (workspace.canManage && !terminal) ? (
                <>
                  {chatWorkstreams.map((stream) => (
                    <Button
                      key={stream.id}
                      asChild
                      variant="outline"
                      size="header"
                      className={compactHeaderActionClass}
                    >
                      <Link
                        href={workspaceMessagesHref(stream.id, id)}
                        aria-label={`Chat with client · ${stream.name}`}
                      >
                        <MessageSquare size={15} aria-hidden="true" />
                        Chat with client
                      </Link>
                    </Button>
                  ))}
                  {workspace.canManage && !terminal && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <PageHeaderButton
                          type="button"
                          disabled={statusBusy}
                          aria-label="Manage project status"
                        >
                          <SlidersHorizontal size={15} aria-hidden="true" />
                          Manage status
                          <ChevronDown
                            size={14}
                            className="group-data-[compact]/header:max-[560px]:hidden"
                            aria-hidden="true"
                          />
                        </PageHeaderButton>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={6}
                        className={`${dropdownMenuClass} w-64 text-xs outline-none`}
                      >
                        {workstreams.some(
                          (stream) => stream.status === "IN_PROGRESS",
                        ) && (
                          <DropdownMenuItem
                            disabled={statusBusy}
                            className={dropdownItemClass}
                            onSelect={() =>
                              void changeWorkspaceStatus("ON_HOLD")
                            }
                          >
                            <span className="flex items-center gap-2">
                              <Pause size={14} aria-hidden="true" /> Put on hold
                            </span>
                          </DropdownMenuItem>
                        )}
                        {workstreams.some(
                          (stream) => stream.status === "ON_HOLD",
                        ) && (
                          <DropdownMenuItem
                            disabled={statusBusy}
                            className={dropdownItemClass}
                            onSelect={() =>
                              void changeWorkspaceStatus("RESUME")
                            }
                          >
                            <span className="flex items-center gap-2">
                              <Play size={14} aria-hidden="true" /> Resume
                              project
                            </span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          disabled={statusBusy || !!completionBlockReason}
                          className={dropdownItemClass}
                          onSelect={() => {
                            setError("")
                            setCompleting(true)
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <CheckCircle2 size={14} aria-hidden="true" /> Mark
                            complete
                          </span>
                        </DropdownMenuItem>
                        {completionBlockReason && (
                          <p className="m-0 px-2.5 py-2 text-[11px] leading-4 text-[color:var(--portal-muted-foreground,#65718a)]">
                            {completionBlockReason}
                          </p>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </>
              ) : undefined
            }
          />
          <div className="mt-[18px] min-w-0 max-[560px]:mt-[14px]">
            {tab === "overview" && (
              <ProjectSummary
                workspace={workspace}
                sectionHref={(section: ProjectOverviewSection) =>
                  tabHref(section)
                }
              />
            )}
            {tab === "work" &&
              (editing && canSavePlan ? (
                <div className="grid min-w-0 gap-5">
                  <WorkspacePlanSummary workstreams={workspace.workstreams} />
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
                <>
                  <div className="mb-4 flex justify-end">
                    {workViewSelector}
                  </div>
                  <WorkspaceOverview
                    workspace={workspace}
                    busy={busy}
                    onUpdated={updateWorkspaceAndNotify}
                    onEditPlan={(stream) => {
                      setError("")
                      setEditing({
                        projectId: stream.id,
                        name: stream.serviceName,
                        updatedAt: stream.updatedAt,
                        planVersion: stream.planVersion,
                        plan: structuredClone(stream.plan ?? emptyPlan()),
                      })
                    }}
                  />
                </>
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
            {tab === "messages" && (
              <OverviewPanel title="Messages">
                {chatWorkstreams.length ? (
                  <div className="flex flex-wrap gap-2">
                    {chatWorkstreams.map((stream) => (
                      <Button key={stream.id} asChild variant="outline">
                        <Link href={workspaceMessagesHref(stream.id, id)}>
                          <MessageSquare size={15} aria-hidden="true" />
                          {stream.name}
                        </Link>
                      </Button>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No project conversations available" />
                )}
              </OverviewPanel>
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
            {tab === "activity" && <WorkspaceActivity workspace={workspace} />}
          </div>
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
