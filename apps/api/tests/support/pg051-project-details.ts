import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { population, state, epoch } from "./pg050-client-projects.js"

export { api, embedded, epoch, json } from "./pg050-client-projects.js"
export const target = "/api/projects/p2"
export const details = "Synthetic client request"
export const fileName = "résumé (A)'s.txt"

export function request(
  origin: string,
  token?: string,
  path = target,
  method = "GET",
  body?: unknown,
) {
  return fetch(origin + path, {
    method,
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export async function fixture(db: PrismaClient) {
  const actors = await population(db)
  const { a, b, head } = actors
  await db.project.update({
    where: { id: "p2" },
    data: {
      workspaceGroupId: null,
      workPlan: {
        phases: [
          {
            tasks: [
              { status: "DONE" },
              { status: "DONE" },
              { status: "done" },
              {},
              null,
              [],
            ],
          },
          { tasks: 42 },
        ],
      },
      updatedAt: epoch,
    },
  })
  await db.projectStaff.create({
    data: {
      projectId: "p2",
      employeeId: "pg050-s",
      approvedById: head.user.id,
    },
  })
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=",
    "base64",
  )
  for (const [
    id,
    projectId,
    requestId,
    deliveryStatus,
    clientVisible,
    mimeType,
    displayOrder,
  ] of [
    ["m1", "p2", "r2", "SENT_TO_CLIENT", true, "text/plain", 1],
    ["m2", "p2", "r2", "SENT_TO_CLIENT", false, "text/plain", 1],
    ["m3", "p2", "r2", "SENT_TO_CLIENT", null, "text/plain", 2],
    ["m4", "p2", "r2", "APPROVED", true, "text/plain", 3],
    ["m5", "p2", "r2", "SENT_TO_CLIENT", true, "image/png", 4],
    ["mB", "p9", "r9", "SENT_TO_CLIENT", true, "text/plain", 0],
  ] as const) {
    const data = mimeType === "image/png" ? png : Buffer.from("abcde")
    const file =
      clientVisible === null
        ? null
        : await db.workflowFile.create({
            data: {
              id: "file-" + id,
              requestId,
              uploaderId: head.user.id,
              uploadId: id,
              name: mimeType === "image/png" ? "pixel.png" : fileName,
              mimeType,
              clientVisible,
              data,
              size: data.length,
              sha256: createHash("sha256").update(data).digest("hex"),
            },
          })
    await db.projectMilestone.create({
      data: {
        id,
        projectId,
        title: "Synthetic milestone " + id,
        displayOrder,
        deliveryStatus,
        workflowFileId: file?.id,
        sentToClientAt: epoch,
      },
    })
  }
  const prior = await db.workflowFile.create({
    data: {
      requestId: "r2",
      uploaderId: head.user.id,
      uploadId: "prior",
      name: "prior.txt",
      mimeType: "text/plain",
      data: Buffer.from("old"),
      size: 3,
      sha256: createHash("sha256").update("old").digest("hex"),
    },
  })
  for (const [id, clientId, workflowFileId, createdAt] of [
    ["review-old", a.user.id, prior.id, new Date("2026-02-27T00:00:00Z")],
    ["review-current", a.user.id, "file-m1", epoch],
    ["review-foreign", b.user.id, "file-m1", new Date("2026-03-02T00:00:00Z")],
  ] as const) {
    await db.projectDeliverableClientReview.create({
      data: {
        id,
        milestoneId: "m1",
        clientId,
        workflowFileId,
        createdAt,
        status: "APPROVED",
        note: id,
      },
    })
  }
  for (const [id, projectId, status, clientVisible] of [
    ["n1", "p2", "APPROVED", true],
    ["n2", "p2", "APPROVED", true],
    ["n3", "p2", "APPROVED", false],
    ["n4", "p2", "SUBMITTED", true],
    ["nB", "p9", "APPROVED", true],
  ] as const) {
    await db.projectNote.create({
      data: {
        projectId,
        createdById: head.user.id,
        revisions: {
          create: {
            id,
            revision: 1,
            content: "Synthetic note " + id,
            authorId: head.user.id,
            status,
            clientVisible,
            submittedAt: epoch,
          },
        },
      },
    })
  }
  await db.workflowEvent.create({
    data: {
      id: "pg051-baseline",
      requestId: "r2",
      type: "PG051_BASELINE",
      summary: "Synthetic history",
      actorId: a.user.id,
    },
  })
  return actors
}

export async function snapshot(db: PrismaClient) {
  const orderBy = { id: "asc" } as const
  return {
    ...(await state(db)),
    changes: await db.projectChangeRequest.findMany({ orderBy }),
    reviews: await db.projectDeliverableClientReview.findMany({ orderBy }),
    notifications: await db.workflowNotification.findMany({ orderBy }),
    workflows: await db.requestWorkflow.findMany({
      orderBy: { requestId: "asc" },
    }),
  }
}

export async function audit(
  db: PrismaClient,
  actorId: string,
  event: string,
  targetId?: string,
) {
  const rows = await db.projectManagementLog.findMany({
    where: { projectId: "p2", event },
  })
  assert.equal(rows.length, 1, event)
  assert.equal(rows[0]?.actorId, actorId)
  assert.equal(rows[0]?.outcome, "SUCCESS")
  if (targetId) assert.equal(rows[0]?.targetId, targetId)
  return rows[0]
}

export type Detail = {
  id: string
  name: string
  description: string | null
  request: unknown
  progress: { completed: number; total: number }
  canManage: boolean
  canReviewChanges: boolean
  milestones: { id: string }[]
  deliverables: {
    id: string
    workflowFile: Record<string, unknown>
    clientReviews: { note: string }[]
  }[]
  notes: { id: string; author: Record<string, string> }[]
  team?: {
    memberCount: number
    memberInitials: string[]
    leadInitials: string | null
  }
  changeRequests: { id: string }[]
}
