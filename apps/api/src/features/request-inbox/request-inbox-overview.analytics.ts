import type { Prisma } from "../../generated/prisma/client.js"

const dayMs = 86_400_000

export async function getInboxAnalytics(
  tx: Prisma.TransactionClient,
  scope: Prisma.ServiceRequestWhereInput,
  departmentId: string,
  asOf: Date,
  pendingTotal: number,
) {
  const today = new Date(asOf).setUTCHours(0, 0, 0, 0)
  const start = today - 27 * dayMs
  const pending = { ...scope, status: "SUBMITTED" } as const
  const [intake, olderThanDay, olderThanThreeDays, oldest, [acceptance]] =
    await Promise.all([
      Promise.all(
        Array.from({ length: 4 }, async (_, index) => {
          const week = start + index * 7 * dayMs
          const startDate = new Date(week)
          const endDate = new Date(week + 6 * dayMs)
          const count = await tx.serviceRequest.count({
            where: {
              ...scope,
              createdAt: {
                gte: startDate,
                lt: new Date(week + 7 * dayMs),
                lte: asOf,
              },
            },
          })
          return { startDate, endDate, count }
        }),
      ),
      tx.serviceRequest.count({
        where: {
          ...pending,
          createdAt: { lte: new Date(asOf.getTime() - dayMs) },
        },
      }),
      tx.serviceRequest.count({
        where: {
          ...pending,
          createdAt: { lte: new Date(asOf.getTime() - 3 * dayMs) },
        },
      }),
      tx.serviceRequest.findFirst({
        where: pending,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          referenceNumber: true,
          createdAt: true,
          service: { select: { name: true } },
        },
      }),
      tx.$queryRaw<{ count: number; medianSeconds: number | null }[]>`
        SELECT COUNT(*)::int AS "count",
          percentile_cont(0.5) WITHIN GROUP (
            ORDER BY EXTRACT(EPOCH FROM ("acceptedAt" - "createdAt"))::double precision
          ) AS "medianSeconds"
        FROM "ServiceRequest"
        WHERE "acceptedDepartmentId" = ${departmentId}
          AND "acceptedAt" >= ${new Date(start)}
          AND "acceptedAt" <= ${asOf}
          AND "acceptedAt" >= "createdAt"
      `,
    ])

  return {
    asOf,
    intake,
    aging: {
      underDay: pendingTotal - olderThanDay,
      oneToTwoDays: olderThanDay - olderThanThreeDays,
      threeOrMoreDays: olderThanThreeDays,
      oldest,
    },
    acceptance: acceptance ?? { count: 0, medianSeconds: null },
  }
}
