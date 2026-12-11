import type {
  Prisma,
  ServiceRequestStatus,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { insensitive, paginate } from "../../shared/query/pagination.js"
import type { ClientRequestFilters } from "./client-services.schema.js"

export const clientRequestSelect = {
  id: true,
  referenceNumber: true,
  title: true,
  description: true,
  status: true,
  packageName: true,
  preferredSpecialistName: true,
  projectGoals: true,
  acceptedDepartmentId: true,
  projectRequirements: true,
  expectedTimeline: true,
  additionalDetails: true,
  pricingModel: true,
  quotedPrice: true,
  currency: true,
  billingInterval: true,
  createdAt: true,
  updatedAt: true,
  service: { select: { id: true, name: true } },
  package: { select: { id: true, name: true } },
  project: { select: { id: true } },
  preferredSpecialist: { select: { id: true, fullName: true, position: true } },
} satisfies Prisma.ServiceRequestSelect

/**
 * A request the department declined is stored as CLOSED but shown as
 * "Cancelled" everywhere, so the Cancelled filter covers both.
 */
export function requestStatusFilter(
  status: ServiceRequestStatus | "",
): Prisma.ServiceRequestWhereInput {
  if (!status) return {}
  return status === "CANCELLED"
    ? { status: { in: ["CANCELLED", "CLOSED"] } }
    : { status }
}

/**
 * Search shared by both client-facing lists of a client's service requests
 * (`/api/client/service-requests` and `/api/service-requests`).
 */
export function clientRequestSearch(search: string) {
  return insensitive<Prisma.ServiceRequestWhereInput>(search, [
    "referenceNumber",
    "title",
    "id",
    "packageName",
    (text) => ({ service: { name: text } }),
  ])
}

export const clientServicesRepository = {
  async findClientRequests(clientId: string, filters: ClientRequestFilters) {
    const { page, search, status, sortOrder } = filters
    const where: Prisma.ServiceRequestWhereInput = {
      clientId,
      ...requestStatusFilter(status),
      ...clientRequestSearch(search),
    }
    const { requests, total, pageSize, groups } =
      await getPrisma()!.$transaction(
        async (tx) => {
          const { rows, ...result } = await paginate(
            page,
            {
              rows: (db, window) =>
                db.serviceRequest.findMany({
                  where,
                  orderBy: [{ createdAt: sortOrder }, { id: sortOrder }],
                  select: clientRequestSelect,
                  ...window,
                }),
              count: (db) => db.serviceRequest.count({ where }),
            },
            { tx },
          )
          const groups = await tx.serviceRequest.groupBy({
            by: ["status"],
            where: { clientId },
            orderBy: { status: "asc" },
            _count: { _all: true },
          })
          return { requests: rows, ...result, groups }
        },
        { isolationLevel: "RepeatableRead" },
      )
    const summary = {
      total: 0,
      pending: 0,
      inProgress: 0,
      underConsultation: 0,
      activated: 0,
      completed: 0,
      cancelled: 0,
    }
    for (const group of groups) {
      const count = group._count._all
      summary.total += count
      if (group.status === "SUBMITTED") summary.pending += count
      if (
        group.status === "UNDER_REVIEW" ||
        group.status === "AWAITING_CLIENT_INFO" ||
        group.status === "READY_FOR_QUOTATION"
      )
        summary.underConsultation += count
      if (group.status === "ACTIVATED") summary.activated += count
      if (group.status === "CONCLUDED") summary.completed += count
      if (group.status === "CLOSED") summary.cancelled += count
      if (group.status === "CANCELLED") summary.cancelled += count
    }
    summary.inProgress = summary.underConsultation + summary.activated
    return { requests, total, page, pageSize, summary }
  },
}
