import assert from "node:assert/strict"
import type { PrismaClient } from "../../src/generated/prisma/client.js"

export const endpoint = "/workforce-compliance-logs"
export const envelopeKeys = [
  "asOf",
  "events",
  "page",
  "pageSize",
  "retentionDays",
  "snapshot",
  "total",
]

export const history = (prisma: PrismaClient) =>
  Promise.all([
    prisma.attendanceAudit.findMany({ orderBy: { id: "asc" } }),
    prisma.leaveDecision.findMany({ orderBy: { id: "asc" } }),
    prisma.leaveRequest.findMany({ orderBy: { id: "asc" } }),
    prisma.attendanceWorkSession.findMany({ orderBy: { id: "asc" } }),
    prisma.employee.findMany({ orderBy: { id: "asc" } }),
  ])

export async function observe(response: Response) {
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  }
}

export function assertError(
  result: Awaited<ReturnType<typeof observe>>,
  status: number,
  error?: string,
) {
  assert.equal(result.status, status)
  assert.deepEqual(Object.keys(result.body).sort(), ["error"])
  if (error) assert.equal(result.body.error, error)
  else assert.equal(typeof result.body.error, "string")
}

export function auditRow(id: string, stamp: Date, operationId?: string) {
  return {
    id,
    actionId: `action-${id}`,
    entityId: `session-${id}`,
    entityType: "AttendanceWorkSession",
    action: "INSERT",
    reason: "pg032-private-note",
    createdAt: stamp,
    operationId,
    after: {
      startedAt: stamp.toISOString(),
      endedAt: null,
      requestKey: "pg032-private-key",
    },
  }
}
