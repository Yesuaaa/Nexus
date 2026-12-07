import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

export const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex")

export async function seedPg052(prisma: PrismaClient, prefix = "pg052") {
  async function actor(
    id: string,
    role: "USER" | "STAFF" | "ADMIN" | "SUPERADMIN",
  ) {
    const user = await prisma.user.create({
      data: {
        id,
        email: `${id}@example.invalid`,
        fullName: id,
        role,
        passwordHash: "synthetic",
      },
    })
    return issueSession(user)
  }
  const owner = await actor(`${prefix}-owner`, "USER")
  const foreign = await actor(`${prefix}-foreign`, "USER")
  const staff = await actor(`${prefix}-staff`, "STAFF")
  const admin = await actor(`${prefix}-admin`, "ADMIN")
  const root = await actor(`${prefix}-root`, "SUPERADMIN")
  const service = await prisma.service.create({
    data: {
      name: `${prefix} synthetic service`,
      description: "Synthetic PG-052 fixture",
    },
  })
  async function project(id: string, clientId: string) {
    const request = await prisma.serviceRequest.create({
      data: {
        title: id,
        clientId,
        serviceId: service.id,
        status: "CLOSED",
        workflow: { create: {} },
      },
    })
    return prisma.project.create({
      data: {
        id,
        clientId,
        requestId: request.id,
        name: id,
        status: "IN_PROGRESS",
        startDate: new Date("2025-01-14T02:00:00Z"),
        updatedAt: new Date("2025-01-14T02:00:00Z"),
      },
    })
  }
  const p = await project(`${prefix}-pa`, owner.user.id)
  const sibling = await project(`${prefix}-pa2`, owner.user.id)
  const other = await project(`${prefix}-pb`, foreign.user.id)
  async function child(
    parent: typeof p,
    id: string,
    options: {
      bytes?: Buffer
      name?: string
      mimeType?: string
      visible?: boolean
      order?: number
    } = {},
  ) {
    assert.ok(parent.requestId)
    const bytes = options.bytes ?? Buffer.from(`PG-052 ${id}\n`)
    const file = await prisma.workflowFile.create({
      data: {
        requestId: parent.requestId,
        uploaderId: staff.user.id,
        uploadId: id.length > 36 ? digest(Buffer.from(id)).slice(0, 36) : id,
        name: options.name ?? `${id}.txt`,
        mimeType: options.mimeType ?? "text/plain",
        size: bytes.length,
        sha256: digest(bytes),
        clientVisible: options.visible ?? true,
        data: Uint8Array.from(bytes),
      },
    })
    const milestone = await prisma.projectMilestone.create({
      data: {
        id,
        projectId: parent.id,
        title: id,
        deliveryStatus: "SENT_TO_CLIENT",
        workflowFileId: file.id,
        displayOrder: options.order ?? 0,
      },
    })
    return {
      file,
      milestone,
      bytes,
      path: `/projects/${parent.id}/deliverables/${id}`,
    }
  }
  const a = await child(p, `${prefix}-ma`, {
    bytes: Buffer.from("PG-052 owner A v1\n"),
  })
  const b = await child(other, `${prefix}-mb`, {
    bytes: Buffer.from("PG-052 owner B only\n"),
  })
  const s = await child(sibling, `${prefix}-ma2`)
  return {
    p,
    sibling,
    other,
    a,
    b,
    s,
    owner,
    foreign,
    staff,
    admin,
    root,
    child,
  }
}
