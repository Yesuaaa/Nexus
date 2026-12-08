import { clientRequestSelect } from "../client-services/client-services.repository.js"
import type { Prisma } from "../../generated/prisma/client.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { auditText } from "../service-operation-logs/audit-context.js"
import { randomUUID } from "node:crypto"
import { getPrisma } from "../../lib/db.js"
import { isUniqueConflict } from "../../lib/errors.js"
import {
  activeStaff,
  departmentWithActiveHead,
} from "../../shared/query/accounts.js"
import { PAGE_SIZE, paginate } from "../../shared/query/pagination.js"
import { clientRequestSearch } from "../client-services/client-services.repository.js"
import {
  validateServiceRequestInput,
  type ServiceRequestFilters,
  type ServiceRequestInput,
} from "./service-requests.schema.js"
import { HttpError as ServiceRequestsError } from "../../shared/http-error.js"

/** Feature-named alias of the shared `HttpError`. */
export { ServiceRequestsError }

const receiptSelect = {
  id: true,
  referenceNumber: true,
  status: true,
  createdAt: true,
} as const

const bookingSelect = {
  id: true,
  referenceNumber: true,
  title: true,
  status: true,
  packageName: true,
  expectedTimeline: true,
  preferredSpecialistName: true,
  createdAt: true,
  updatedAt: true,
  service: { select: { id: true, name: true } },
} as const satisfies Prisma.ServiceRequestSelect

export async function listClientBookings(
  clientId: string,
  filters: ServiceRequestFilters,
) {
  const where: Prisma.ServiceRequestWhereInput = {
    clientId,
    ...(filters.status ? { status: filters.status } : {}),
    ...clientRequestSearch(filters.search),
  }
  return getPrisma()!.$transaction(
    async (tx) => {
      if (filters.status) {
        // Original and normalized databases use different subsets of these labels.
        const [membership] = await tx.$queryRaw<{ available: boolean }[]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_enum e
            JOIN pg_type t ON t.oid = e.enumtypid
            JOIN pg_namespace n ON n.oid = t.typnamespace
            WHERE t.typname = 'ServiceRequestStatus'
              AND n.nspname = current_schema()
              AND e.enumlabel = ${filters.status}
          ) AS available
        `
        if (!membership.available)
          return {
            serviceRequests: [],
            total: 0,
            page: filters.page,
            pageSize: PAGE_SIZE,
          }
      }
      const { rows: serviceRequests, ...page } = await paginate(
        filters.page,
        {
          rows: (db, window) =>
            db.serviceRequest.findMany({
              where,
              select: bookingSelect,
              orderBy: [{ createdAt: "desc" }, { id: "asc" }],
              ...window,
            }),
          count: (db) => db.serviceRequest.count({ where }),
        },
        { tx },
      )
      return { serviceRequests, ...page }
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function getClientBooking(clientId: string, id: string) {
  const serviceRequest = await getPrisma()!.serviceRequest.findFirst({
    where: { id, clientId },
    select: clientRequestSelect,
  })
  if (!serviceRequest)
    throw new ServiceRequestsError(404, "Booked service not found")
  return serviceRequest
}

async function findExisting(clientId: string, input: ServiceRequestInput) {
  const existing = await getPrisma()!.serviceRequest.findUnique({
    where: {
      clientId_submissionKey: { clientId, submissionKey: input.submissionKey },
    },
  })
  if (!existing) return null
  const packageMatches = input.packageId
    ? existing.packageId === input.packageId
    : input.packageTier
      ? existing.packageName?.toLowerCase() === input.packageTier.toLowerCase()
      : existing.packageId === null

  if (
    existing.serviceId !== input.serviceId ||
    !packageMatches ||
    existing.preferredSpecialistId !== input.preferredSpecialistId ||
    existing.projectGoals !== input.goals ||
    existing.projectRequirements !== input.requirements ||
    existing.expectedTimeline !== input.expectedTimeline ||
    (existing.additionalDetails ?? "") !== input.additionalDetails
  ) {
    throw new ServiceRequestsError(
      409,
      "This request was already submitted with different details. Start a new request to make changes.",
    )
  }
  return {
    id: existing.id,
    referenceNumber: existing.referenceNumber,
    status: existing.status,
    createdAt: existing.createdAt,
  }
}

export async function submitServiceRequest(clientId: string, body: unknown) {
  const validation = validateServiceRequestInput(body)
  if (!validation.value) throw new ServiceRequestsError(400, validation.error)
  const input = validation.value
  const existing = await findExisting(clientId, input)
  if (existing) return existing
  try {
    return await getPrisma()!.$transaction(
      async (tx) => {
        const service = await tx.service.findFirst({
          where: { id: input.serviceId, isActive: true },
          include: {
            pricingTemplate: true,
            packages: { where: { isActive: true } },
            _count: {
              select: { departments: { where: departmentWithActiveHead } },
            },
          },
        })
        if (!service)
          throw new ServiceRequestsError(
            409,
            "This service is no longer available. Choose another service.",
          )
        if (service._count.departments === 0)
          throw new ServiceRequestsError(
            409,
            "Booking is temporarily unavailable",
          )
        const selectedPackage = input.packageId
          ? service.packages.find((item) => item.id === input.packageId)
          : input.packageTier
            ? service.packages.find(
                (item) =>
                  item.name.toLowerCase() === input.packageTier!.toLowerCase(),
              )
            : null
        if (
          (input.packageId && !selectedPackage) ||
          (input.packageTier && !selectedPackage) ||
          (!input.packageId &&
            !input.packageTier &&
            service.packages.length > 0)
        )
          throw new ServiceRequestsError(
            409,
            "This package is no longer available. Go back and choose a current package.",
          )
        const specialist = input.preferredSpecialistId
          ? await tx.employee.findFirst({
              where: {
                id: input.preferredSpecialistId,
                status: "ACTIVE",
                department: { services: { some: { id: service.id } } },
                user: activeStaff,
              },
              select: { id: true, fullName: true },
            })
          : null
        if (input.preferredSpecialistId && !specialist)
          throw new ServiceRequestsError(
            409,
            "Your preferred specialist is no longer listed for this service. Choose another specialist or let the department assign one.",
          )
        const pricing = selectedPackage
          ? { ...selectedPackage, isPublic: selectedPackage.isPricingPublic }
          : service.pricingTemplate
        const publicPricing = pricing?.isPublic ? pricing : null
        const receipt = await tx.serviceRequest.create({
          data: {
            clientId,
            referenceNumber: `SR-${randomUUID().toUpperCase()}`,
            serviceId: service.id,
            title: `${service.name} request`,
            description: input.requirements,
            status: "SUBMITTED",
            packageId: selectedPackage?.id ?? null,
            packageName: selectedPackage?.name ?? "Standard service",
            projectGoals: input.goals,
            projectRequirements: input.requirements,
            expectedTimeline: input.expectedTimeline,
            additionalDetails: input.additionalDetails || null,
            preferredSpecialistId: specialist?.id ?? null,
            preferredSpecialistName: specialist?.fullName ?? null,
            pricingModel: publicPricing?.pricingModel ?? "CUSTOM_QUOTE",
            quotedPrice:
              publicPricing?.pricingModel === "CUSTOM_QUOTE"
                ? null
                : (publicPricing?.amount ?? null),
            currency: publicPricing?.currency ?? null,
            billingInterval: publicPricing?.billingInterval ?? null,
            submissionKey: input.submissionKey,
          },
          select: receiptSelect,
        })
        await writeServiceLog(
          tx,
          "REQUEST_SUBMITTED",
          receipt.id,
          receipt.id,
          clientId,
          undefined,
          {
            targetLabel: `${service.name} (${receipt.referenceNumber ?? receipt.id})`,
            changes: [
              { field: "Status", before: null, after: "Submitted" },
              {
                field: "Package",
                before: null,
                after: auditText(selectedPackage?.name ?? "Standard service"),
              },
              {
                field: "Preferred specialist",
                before: null,
                after: auditText(specialist?.fullName),
              },
            ],
          },
        )
        return receipt
      },
      { isolationLevel: "RepeatableRead" },
    )
  } catch (error) {
    if (isUniqueConflict(error)) {
      const replay = await findExisting(clientId, input)
      if (replay) return replay
    }
    throw error
  }
}
