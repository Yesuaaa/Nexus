"use client"

import { usePathname, useSearchParams } from "next/navigation"
import {
  ClipboardList,
  FileText,
  FolderKanban,
  History,
  Layers3,
  MessageSquare,
  MoveLeft,
  UsersRound,
} from "lucide-react"
import { SidebarLink } from "@/components/layout/sidebar-link"
import {
  readWorkspaceMessageContext,
  workspaceMessagesHref,
} from "@/features/request-conversations/model/workspace-messages"

export function ClientProjectSidebarLinks({
  projectId,
  collapsed,
  onNavigate,
  showBackLink = true,
}: {
  projectId: string
  collapsed: boolean
  onNavigate: () => void
  showBackLink?: boolean
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const basePath = `/projects/${encodeURIComponent(projectId)}`
  const selectedTab = searchParams.get("tab")
  const messagesActive = Boolean(
    readWorkspaceMessageContext(pathname, searchParams, "USER"),
  )
  const isDeliverables =
    pathname.startsWith(`${basePath}/deliverables`) ||
    selectedTab === "deliverables"

  return (
    <>
      {showBackLink && (
        <SidebarLink
          href="/projects"
          label="Back to projects"
          icon={MoveLeft}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      )}
      <SidebarLink
        href={basePath}
        label="Overview"
        icon={FolderKanban}
        active={
          !messagesActive &&
          !isDeliverables &&
          selectedTab !== "notes" &&
          selectedTab !== "team"
        }
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
      <SidebarLink
        href={`${basePath}?tab=deliverables`}
        label="Deliverables"
        icon={Layers3}
        active={isDeliverables}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
      <SidebarLink
        href={`${basePath}?tab=notes`}
        label="Notes"
        icon={FileText}
        active={!isDeliverables && selectedTab === "notes"}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
      <SidebarLink
        href={`${basePath}?tab=team`}
        label="Team"
        icon={UsersRound}
        active={!isDeliverables && selectedTab === "team"}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
      <SidebarLink
        href={workspaceMessagesHref(projectId, projectId)}
        label="Messages"
        icon={MessageSquare}
        active={messagesActive}
        collapsed={collapsed}
        onNavigate={onNavigate}
      />
    </>
  )
}

export function StaffProjectSidebarLinks({
  projectId,
  collapsed,
  onNavigate,
  showBackLink,
}: {
  projectId: string
  collapsed: boolean
  onNavigate: () => void
  showBackLink?: boolean
}) {
  const searchParams = useSearchParams()
  const basePath = `/project-workspace/${encodeURIComponent(projectId)}`
  const backQuery = new URLSearchParams(searchParams.toString())
  backQuery.delete("tab")
  const backHref = `/project-workspace${backQuery.size ? `?${backQuery}` : ""}`

  return (
    <ProjectWorkspaceSidebarLinks
      projectBaseHref={basePath}
      backHref={backHref}
      collapsed={collapsed}
      onNavigate={onNavigate}
      showBackLink={showBackLink}
      showMessages
    />
  )
}

const workspaceSections = [
  { id: "overview", label: "Overview", icon: FolderKanban },
  { id: "work", label: "Work", icon: ClipboardList },
  { id: "deliverables", label: "Deliverables", icon: Layers3 },
  { id: "notes", label: "Notes", icon: FileText },
  { id: "requests", label: "Requests", icon: ClipboardList },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "team", label: "Team", icon: UsersRound },
  { id: "activity", label: "Activity", icon: History },
] as const

export function ProjectWorkspaceSidebarLinks({
  projectBaseHref,
  backHref,
  collapsed,
  onNavigate,
  showBackLink = true,
  showMessages = false,
}: {
  projectBaseHref: string
  backHref: string
  collapsed: boolean
  onNavigate: () => void
  showBackLink?: boolean
  showMessages?: boolean
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const messagesActive =
    showMessages &&
    Boolean(readWorkspaceMessageContext(pathname, searchParams, "STAFF"))
  const tab = messagesActive
    ? "messages"
    : searchParams.get("tab")?.toLowerCase()
  const sections = workspaceSections.filter(
    ({ id }) => id !== "messages" || showMessages,
  )
  const activeTab =
    sections.find((section) => section.id === tab)?.id ?? "overview"

  return (
    <>
      {showBackLink && (
        <SidebarLink
          href={backHref}
          label="Back to projects"
          icon={MoveLeft}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      )}
      {sections.map(({ id, label, icon: Icon }) => {
        const query = new URLSearchParams(searchParams.toString())
        if (messagesActive) {
          query.delete("project")
          query.delete("workspace")
        }
        if (id === "overview") query.delete("tab")
        else query.set("tab", id)
        const href = `${projectBaseHref}${query.size ? `?${query}` : ""}`
        return (
          <SidebarLink
            key={id}
            href={href}
            label={label}
            icon={Icon}
            active={activeTab === id}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        )
      })}
    </>
  )
}
