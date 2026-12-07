export function workspaceMessagesHref(projectId: string, workspaceId: string) {
  return `/messages?${new URLSearchParams({ project: projectId, workspace: workspaceId })}`
}

export function readWorkspaceMessageContext(
  pathname: string,
  query: Pick<URLSearchParams, "get">,
  role: string,
) {
  if (pathname !== "/messages" || (role !== "USER" && role !== "STAFF"))
    return null
  const mode = query.get("mode")
  if (mode && mode !== "projects") return null
  const projectId = query.get("project")
  const workspaceId = query.get("workspace")
  if (
    !projectId ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(projectId) ||
    !workspaceId ||
    !/^(?:(?:group|ungrouped-project):)?[A-Za-z0-9_-]{1,80}$/.test(
      workspaceId,
    ) ||
    (role === "USER" && workspaceId !== projectId)
  )
    return null
  return {
    projectId,
    workspaceId,
    workspaceHref: `${role === "USER" ? "/projects" : "/project-workspace"}/${encodeURIComponent(workspaceId)}`,
  }
}
