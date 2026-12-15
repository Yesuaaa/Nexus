import { json, Router, type Response } from "express"
import { isRecordId, recordIdParam } from "../../shared/validation.js"
import { requireAuth, requirePermission } from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import { fail } from "../../shared/http-error.js"
import { parsePage } from "../../shared/query/pagination.js"
import { parseWorkspaceIdentity } from "./workspace-identity.js"
import {
  addProjectTask,
  mutateKanbanColumn,
  updateProjectTask,
  saveProjectPlan,
} from "./project-plan.service.js"
import {
  assignProjectTeamLead,
  cancelProjectWorkspace,
  updateProjectWorkspaceStatus,
} from "./workspace-lifecycle.service.js"
import {
  createProjectWorkspaces,
  listApprovedBookings,
  listProjectWorkspaceTemplates,
} from "./workspace-creation.service.js"
import {
  getProjectWorkspace,
  getAdminProjectManagementWorkspaceDetails,
} from "./workspace-details.service.js"
import {
  listProjectWorkspaces,
  listWorkspaceDirectory,
} from "./workspace-directory.service.js"
import { renameProjectWorkspace } from "./workspace-rename.service.js"
import {
  updateProjectDeliverable,
  reviewProjectDeliverable,
  sendProjectDeliverableToClient,
  escalateProjectDeliverable,
} from "./deliverables.service.js"
import {
  uploadProjectDeliverable,
  removeProjectDeliverableAttachment,
  downloadProjectDeliverable,
  downloadProjectDeliverableSubmission,
} from "./deliverable-files.service.js"
import {
  createProjectNote,
  createProjectNoteRevision,
  reviewProjectNoteRevision,
  escalateProjectNoteRevision,
  unpublishProjectNoteRevision,
} from "./project-notes.service.js"
import { getProjectWorkspaceOverview } from "./project-workspace-overview.service.js"

export const projectWorkspaceRouter = Router()
projectWorkspaceRouter.use(requireAuth)

projectWorkspaceRouter.param(
  "id",
  (_request, _response, next, value: string) => {
    parseWorkspaceIdentity(value)
    next()
  },
)

projectWorkspaceRouter.param(
  "departmentId",
  recordIdParam("Invalid department ID"),
)
projectWorkspaceRouter.param(
  "identity",
  (_request, _response, next, value: string) => {
    parseWorkspaceIdentity(value)
    next()
  },
)

for (const parameter of [
  "projectId",
  "taskId",
  "deliverableId",
  "submissionId",
  "noteId",
  "revisionId",
])
  projectWorkspaceRouter.param(
    parameter,
    recordIdParam("Invalid project workspace ID"),
  )

projectWorkspaceRouter.get("/", async (request, response) => {
  const limit = Number(request.query.limit)
  response.json(
    await listProjectWorkspaces(request.auth!.user.id, {
      sort: request.query.sort === "most-active" ? "most-active" : "recent",
      limit: Number.isInteger(limit) && limit > 0 ? limit : undefined,
    }),
  )
})

projectWorkspaceRouter.get("/directory", async (request, response) => {
  const rawDepartmentId = request.query.departmentId ?? ""
  const departmentId =
    typeof rawDepartmentId === "string"
      ? rawDepartmentId.trim()
      : rawDepartmentId
  const {
    page: inputPage,
    search = "",
    status = "",
    sort = "recent",
    view = "active",
  } = request.query
  const page = parsePage(inputPage)
  if (
    !page ||
    typeof search !== "string" ||
    search.length > 200 ||
    typeof departmentId !== "string" ||
    (departmentId !== "" && !isRecordId(departmentId)) ||
    typeof status !== "string" ||
    ![
      "",
      "PLANNED",
      "IN_PROGRESS",
      "CLIENT_REVIEW",
      "ON_HOLD",
      "COMPLETED",
      "CANCELLED",
    ].includes(status) ||
    (sort !== "recent" &&
      sort !== "name" &&
      sort !== "client" &&
      sort !== "projects") ||
    (view !== "active" && view !== "archive" && view !== "all")
  )
    fail(400, "Invalid workspace directory filters")
  response.json(
    await listWorkspaceDirectory(request.auth!.user.id, {
      page,
      search: search.trim(),
      departmentId,
      status,
      sort,
      view,
    }),
  )
})

projectWorkspaceRouter.get(
  "/admin/departments/:departmentId/workspaces/:identity",
  requirePermission(Permission.MODULES_ACCESS_ALL),
  requirePermission(Permission.ORGANIZATION_READ_ALL),
  requirePermission(Permission.DEPARTMENTS_READ),
  async (request, response) => {
    response.json(
      await getAdminProjectManagementWorkspaceDetails(
        request.auth!.user.id,
        String(request.params.departmentId),
        String(request.params.identity),
      ),
    )
  },
)

projectWorkspaceRouter.get("/overview", async (request, response) => {
  response.json(await getProjectWorkspaceOverview(request.auth!.user.id))
})

projectWorkspaceRouter.get("/templates", async (request, response) => {
  response.json(await listProjectWorkspaceTemplates(request.auth!.user.id))
})

projectWorkspaceRouter.get("/approved-bookings", async (request, response) => {
  response.json(await listApprovedBookings(request.auth!.user.id))
})

projectWorkspaceRouter.post("/", async (request, response) => {
  response
    .status(201)
    .json(
      await createProjectWorkspaces(
        request.auth!.user.id,
        request.body as unknown,
      ),
    )
})

projectWorkspaceRouter.get("/:id", async (request, response) => {
  response.json(
    await getProjectWorkspace(request.auth!.user.id, String(request.params.id)),
  )
})

projectWorkspaceRouter.patch("/:id", async (request, response) => {
  response.json(
    await renameProjectWorkspace(
      request.auth!.user.id,
      String(request.params.id),
      request.body as unknown,
    ),
  )
})

projectWorkspaceRouter.post("/:id/cancel", async (request, response) => {
  response.json(
    await cancelProjectWorkspace(
      request.auth!.user.id,
      String(request.params.id),
    ),
  )
})

projectWorkspaceRouter.post("/:id/status", async (request, response) => {
  const body = request.body as unknown
  const action =
    body && typeof body === "object" && "action" in body ? body.action : null
  if (action !== "ON_HOLD" && action !== "RESUME" && action !== "COMPLETE")
    fail(400, "Choose a valid project status action")
  response.json(
    await updateProjectWorkspaceStatus(
      request.auth!.user.id,
      String(request.params.id),
      action,
    ),
  )
})

projectWorkspaceRouter.put(
  "/:id/projects/:projectId/team-lead",
  json({ limit: "4kb" }),
  async (request, response) => {
    response.json(
      await assignProjectTeamLead(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        request.body?.employeeId,
      ),
    )
  },
)

projectWorkspaceRouter.put(
  "/:id/projects/:projectId/plan",
  async (request, response) => {
    response.json(
      await saveProjectPlan(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        request.body as unknown,
      ),
    )
  },
)

projectWorkspaceRouter.post("/:id/columns", async (request, response) => {
  response.json(
    await mutateKanbanColumn(
      request.auth!.user.id,
      String(request.params.id),
      "create",
      null,
      request.body as unknown,
    ),
  )
})
projectWorkspaceRouter.patch(
  "/:id/columns/:columnId",
  async (request, response) => {
    response.json(
      await mutateKanbanColumn(
        request.auth!.user.id,
        String(request.params.id),
        "rename",
        String(request.params.columnId),
        request.body as unknown,
      ),
    )
  },
)
projectWorkspaceRouter.delete(
  "/:id/columns/:columnId",
  async (request, response) => {
    response.json(
      await mutateKanbanColumn(
        request.auth!.user.id,
        String(request.params.id),
        "delete",
        String(request.params.columnId),
        null,
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/tasks",
  async (request, response) => {
    response.json(
      await addProjectTask(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        request.body as unknown,
      ),
    )
  },
)

projectWorkspaceRouter.patch(
  "/:id/projects/:projectId/tasks/:taskId",
  async (request, response) => {
    const body = request.body as unknown
    const status =
      body && typeof body === "object" && "status" in body ? body.status : null
    if (
      status !== "NOT_STARTED" &&
      status !== "IN_PROGRESS" &&
      status !== "DONE"
    )
      return response.status(400).json({ error: "Choose a valid task status" })
    response.json(
      await updateProjectTask(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.taskId),
        status,
        body &&
          typeof body === "object" &&
          "columnId" in body &&
          typeof body.columnId === "string"
          ? body.columnId
          : null,
      ),
    )
  },
)

projectWorkspaceRouter.patch(
  "/:id/projects/:projectId/deliverables/:deliverableId",
  async (request, response) => {
    response.json(
      await updateProjectDeliverable(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
        request.body as unknown,
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables/:deliverableId/attachment",
  json({ limit: "7mb" }),
  async (request, response) => {
    response
      .status(201)
      .json(
        await uploadProjectDeliverable(
          request.auth!.user.id,
          String(request.params.id),
          String(request.params.projectId),
          String(request.params.deliverableId),
          request.body as unknown,
        ),
      )
  },
)

projectWorkspaceRouter.delete(
  "/:id/projects/:projectId/deliverables/:deliverableId/attachment",
  async (request, response) => {
    response.json(
      await removeProjectDeliverableAttachment(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables/:deliverableId/approve",
  async (request, response) => {
    response.json(
      await reviewProjectDeliverable(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
        "approve",
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables/:deliverableId/reject",
  json({ limit: "8kb" }),
  async (request, response) => {
    response.json(
      await reviewProjectDeliverable(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
        "reject",
        request.body as unknown,
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables/:deliverableId/escalate",
  async (request, response) => {
    response.json(
      await escalateProjectDeliverable(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables",
  async (request, response) => {
    response
      .status(201)
      .json(
        await sendProjectDeliverableToClient(
          request.auth!.user.id,
          String(request.params.id),
          String(request.params.projectId),
          null,
          request.body,
        ),
      )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/deliverables/:deliverableId/send",
  async (request, response) => {
    response.json(
      await sendProjectDeliverableToClient(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.deliverableId),
        request.body,
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/notes",
  json({ limit: "8kb" }),
  async (request, response) => {
    response
      .status(201)
      .json(
        await createProjectNote(
          request.auth!.user.id,
          String(request.params.id),
          String(request.params.projectId),
          request.body as unknown,
        ),
      )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/notes/:noteId/revisions",
  json({ limit: "8kb" }),
  async (request, response) => {
    response
      .status(201)
      .json(
        await createProjectNoteRevision(
          request.auth!.user.id,
          String(request.params.id),
          String(request.params.projectId),
          String(request.params.noteId),
          request.body as unknown,
        ),
      )
  },
)

projectWorkspaceRouter.patch(
  "/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/review",
  json({ limit: "8kb" }),
  async (request, response) => {
    response.json(
      await reviewProjectNoteRevision(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.noteId),
        String(request.params.revisionId),
        request.body as unknown,
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/escalate",
  async (request, response) => {
    response.json(
      await escalateProjectNoteRevision(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.noteId),
        String(request.params.revisionId),
      ),
    )
  },
)

projectWorkspaceRouter.post(
  "/:id/projects/:projectId/notes/:noteId/revisions/:revisionId/unpublish",
  async (request, response) => {
    response.json(
      await unpublishProjectNoteRevision(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.projectId),
        String(request.params.noteId),
        String(request.params.revisionId),
      ),
    )
  },
)

function sendDeliverableDownload(
  response: Response,
  file: { name: string; mimeType: string; size: number; data: Uint8Array },
) {
  const extensionByType: Record<string, string> = {
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      ".docx",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "text/plain": ".txt",
  }
  response.set({
    "Content-Type": file.mimeType,
    "Content-Disposition": `attachment; filename="download${extensionByType[file.mimeType] ?? ""}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()]/g, (character) => `%${character.charCodeAt(0).toString(16)}`)}`,
    "Content-Length": String(file.size),
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  })
  response.send(Buffer.from(file.data))
}

projectWorkspaceRouter.get(
  "/:id/projects/:projectId/deliverables/:deliverableId/submissions/:submissionId/attachment",
  async (request, response) => {
    const file = await downloadProjectDeliverableSubmission(
      request.auth!.user.id,
      String(request.params.id),
      String(request.params.projectId),
      String(request.params.deliverableId),
      String(request.params.submissionId),
    )
    sendDeliverableDownload(response, file)
  },
)

projectWorkspaceRouter.get(
  "/:id/projects/:projectId/deliverables/:deliverableId/attachment",
  async (request, response) => {
    const file = await downloadProjectDeliverable(
      request.auth!.user.id,
      String(request.params.id),
      String(request.params.projectId),
      String(request.params.deliverableId),
    )
    sendDeliverableDownload(response, file)
  },
)
