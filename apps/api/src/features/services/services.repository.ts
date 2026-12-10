import type { Prisma } from "../../generated/prisma/client.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import {
  auditList,
  auditText,
  type ServiceLogChange,
} from "../service-operation-logs/audit-context.js"
import { getPrisma } from "../../lib/db.js"
import {
  activeStaff,
  departmentWithActiveHead,
} from "../../shared/query/accounts.js"
import type {
  ServicePackageInput,
  ServicePersistenceInput,
  ServiceUpdateInput,
} from "./services.schema.js"

export const departmentSelect = {
  id: true,
  name: true,
  code: true,
  color: true,
} as const
export const serviceInclude = {
  departments: {
    orderBy: { name: "asc" as const },
    select: departmentSelect,
  },
  pricingTemplate: true,
  keyBenefits: {
    orderBy: { displayOrder: "asc" as const },
  },
  packages: {
    orderBy: [{ displayOrder: "asc" as const }, { name: "asc" as const }],
  },
} satisfies Prisma.ServiceInclude

type ServiceAuditRecord = Prisma.ServiceGetPayload<{
  include: typeof serviceInclude
}>

function availability(value: boolean) {
  return value ? "Available" : "Unavailable"
}

function serviceChanges(
  before: ServiceAuditRecord,
  after: ServiceAuditRecord,
): ServiceLogChange[] {
  return [
    {
      field: "Name",
      before: auditText(before.name),
      after: auditText(after.name),
    },
    {
      field: "Availability",
      before: availability(before.isActive),
      after: availability(after.isActive),
    },
    {
      field: "Departments",
      before: auditList(before.departments.map(({ name }) => name)),
      after: auditList(after.departments.map(({ name }) => name)),
    },
    {
      field: "Pricing template",
      before: auditText(before.pricingTemplate?.name),
      after: auditText(after.pricingTemplate?.name),
    },
    {
      field: "Packages",
      before: auditList(before.packages.map(({ name }) => name)),
      after: auditList(after.packages.map(({ name }) => name)),
    },
    {
      field: "Key benefits",
      before: auditList(before.keyBenefits.map(({ title }) => title)),
      after: auditList(after.keyBenefits.map(({ title }) => title)),
    },
    {
      field: "Client requirements",
      before: auditList(before.clientRequirements),
      after: auditList(after.clientRequirements),
    },
    {
      field: "Consultation required",
      before: before.requiresConsultation,
      after: after.requiresConsultation,
    },
    {
      field: "Agreement required",
      before: before.requiresAgreement,
      after: after.requiresAgreement,
    },
    {
      field: "Payment required",
      before: before.requiresPayment,
      after: after.requiresPayment,
    },
    {
      field: "Quotation approval required",
      before: before.requiresQuotationApproval,
      after: after.requiresQuotationApproval,
    },
    {
      field: "Image",
      before: before.imagePath ? "Configured" : "Not configured",
      after: after.imagePath ? "Configured" : "Not configured",
    },
  ]
}

const availableServiceInclude = {
  ...serviceInclude,
  _count: {
    select: { departments: { where: departmentWithActiveHead } },
  },
  packages: {
    where: { isActive: true },
    orderBy: [{ displayOrder: "asc" as const }, { name: "asc" as const }],
  },
} satisfies Prisma.ServiceInclude

function packageData(item: ServicePackageInput) {
  return {
    name: item.name,
    description: item.description,
    includedFeatures: item.includedFeatures,
    pricingModel: item.pricingModel,
    currency: item.currency,
    amount: item.amount,
    billingInterval: item.billingInterval,
    isPricingPublic: item.isPricingPublic,
    isActive: item.isActive,
    displayOrder: item.displayOrder,
    isRecommended: item.isRecommended,
  }
}

async function savePackages(
  tx: Prisma.TransactionClient,
  serviceId: string,
  packages: ServicePackageInput[],
  saved: { id: string; name: string }[],
) {
  await tx.servicePackage.deleteMany({
    where: {
      serviceId,
      id: { notIn: packages.flatMap((item) => (item.id ? [item.id] : [])) },
    },
  })

  if (packages.some((item) => item.isRecommended)) {
    await tx.servicePackage.updateMany({
      where: { serviceId },
      data: { isRecommended: false },
    })
  }
  // Names are unique per service: free the old ones first so packages can
  // swap names.
  for (const { id, name } of saved) {
    if (packages.some((item) => item.id === id && item.name !== name))
      await tx.servicePackage.update({
        where: { id },
        data: { name: `renaming:${id}` },
      })
  }
  for (const item of packages) {
    if (item.id) {
      await tx.servicePackage.update({
        where: { id: item.id },
        data: packageData(item),
      })
    } else {
      await tx.servicePackage.create({
        data: { ...packageData(item), serviceId },
      })
    }
  }
}

function keyBenefitData(
  item: ServicePersistenceInput["keyBenefits"][number],
  displayOrder: number,
) {
  return {
    title: item.title,
    description: item.description,
    displayOrder,
  }
}

export const servicesRepository = {
  async findSpecialistProfile(serviceId: string, specialistId: string) {
    return getPrisma()!.employee.findFirst({
      where: {
        id: specialistId,
        status: "ACTIVE",
        department: { services: { some: { id: serviceId, isActive: true } } },
        user: activeStaff,
      },
      select: {
        id: true,
        fullName: true,
        position: true,
        department: { select: { id: true, name: true } },
        profileBio: true,
        profileImageUrl: true,
        profileBannerUrl: true,
        profileSpecialties: true,
        portfolioProjects: {
          where: { isPublished: true },
          orderBy: [
            { displayOrder: "asc" },
            { createdAt: "desc" },
            { id: "asc" },
          ],
          take: 12,
          select: {
            id: true,
            title: true,
            summary: true,
            contribution: true,
            thumbnailUrl: true,
            projectUrl: true,
          },
        },
        socialLinks: {
          orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
          take: 10,
          select: { platform: true, url: true },
        },
      },
    })
  },
  async findSpecialists(serviceId: string) {
    return getPrisma()!.employee.findMany({
      where: {
        status: "ACTIVE",
        department: { services: { some: { id: serviceId, isActive: true } } },
        user: activeStaff,
      },
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      select: {
        id: true,
        fullName: true,
        profileImageUrl: true,
        position: true,
        department: { select: { id: true, name: true } },
      },
    })
  },

  async findAvailable() {
    return getPrisma()!.service.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: availableServiceInclude,
    })
  },

  async findAvailableById(id: string) {
    return getPrisma()!.service.findFirst({
      where: { id, isActive: true },
      include: availableServiceInclude,
    })
  },

  async findAll() {
    return getPrisma()!.service.findMany({
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
      include: serviceInclude,
    })
  },

  async findById(id: string) {
    return getPrisma()!.service.findUnique({
      where: { id },
      include: serviceInclude,
    })
  },

  async findHeaderById(id: string) {
    return getPrisma()!.service.findUnique({
      where: { id },
      select: { id: true, isActive: true, imagePath: true },
    })
  },

  async findDepartmentsByIds(ids: string[]) {
    return getPrisma()!.department.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
  },

  async findPricingTemplateById(id: string) {
    return getPrisma()!.pricingTemplate.findUnique({
      where: { id },
      select: { id: true },
    })
  },

  async findPackageIds(serviceId: string) {
    return getPrisma()!.servicePackage.findMany({
      where: { serviceId },
      select: { id: true },
    })
  },

  async create(data: ServicePersistenceInput) {
    const prisma = getPrisma()!
    return prisma.$transaction(async (tx) => {
      const {
        departmentIds,
        packages,
        pricingTemplate,
        pricingTemplateId,
        keyBenefits,
        ...serviceInput
      } = data
      const createdTemplate = pricingTemplate
        ? await tx.pricingTemplate.create({ data: pricingTemplate })
        : null
      const result = await tx.service.create({
        data: {
          ...serviceInput,
          pricingTemplateId: createdTemplate?.id ?? pricingTemplateId,
          departments: {
            connect: departmentIds.map((id) => ({ id })),
          },
          keyBenefits: {
            create: keyBenefits.map(keyBenefitData),
          },
          packages: {
            create: packages.map(packageData),
          },
        },
        include: serviceInclude,
      })
      await writeServiceLog(
        tx,
        "SERVICE_CREATED",
        result.id,
        undefined,
        undefined,
        undefined,
        {
          targetLabel: result.name,
          changes: [
            { field: "Record", before: null, after: "Created" },
            {
              field: "Availability",
              before: null,
              after: availability(result.isActive),
            },
          ],
        },
      )
      return result
    })
  },

  /** Returns `null` when the service changed after `expectedUpdatedAt`. */
  async update(id: string, data: ServiceUpdateInput, expectedUpdatedAt: Date) {
    const prisma = getPrisma()!
    return prisma.$transaction(async (tx) => {
      // Also locks the row, so two saves of the same version can't both win.
      const claimed = await tx.service.updateMany({
        where: { id, updatedAt: expectedUpdatedAt },
        data: { updatedAt: new Date() },
      })
      if (!claimed.count) return null
      const before = await tx.service.findUniqueOrThrow({
        where: { id },
        include: serviceInclude,
      })
      const {
        departmentIds,
        packages,
        pricingTemplate,
        pricingTemplateId,
        keyBenefits,
        ...serviceInput
      } = data
      const createdTemplate = pricingTemplate
        ? await tx.pricingTemplate.create({ data: pricingTemplate })
        : null

      if (packages) await savePackages(tx, id, packages, before.packages)

      const result = await tx.service.update({
        where: { id },
        data: {
          ...serviceInput,
          pricingTemplateId: createdTemplate?.id ?? pricingTemplateId,
          departments: {
            set: departmentIds.map((departmentId) => ({ id: departmentId })),
          },
          keyBenefits: {
            deleteMany: {},
            create: keyBenefits.map(keyBenefitData),
          },
        },
        include: serviceInclude,
      })
      await writeServiceLog(
        tx,
        "SERVICE_UPDATED",
        id,
        undefined,
        undefined,
        undefined,
        {
          targetLabel: result.name,
          changes: serviceChanges(before, result),
        },
      )
      return result
    })
  },

  async updateStatus(id: string, isActive: boolean) {
    return getPrisma()!.$transaction(async (tx) => {
      const before = await tx.service.findUniqueOrThrow({
        where: { id },
        select: { name: true, isActive: true },
      })
      const result = await tx.service.update({
        where: { id },
        data: { isActive },
        include: serviceInclude,
      })
      await writeServiceLog(
        tx,
        "SERVICE_STATUS_CHANGED",
        id,
        undefined,
        undefined,
        undefined,
        {
          targetLabel: result.name,
          changes: [
            {
              field: "Availability",
              before: availability(before.isActive),
              after: availability(result.isActive),
            },
          ],
        },
      )
      return result
    })
  },

  async deleteInactive(id: string) {
    return getPrisma()!.$transaction(async (tx) => {
      const service = await tx.service.findFirst({
        where: { id, isActive: false },
        select: { name: true },
      })
      const result = await tx.service.deleteMany({
        where: { id, isActive: false },
      })
      if (result.count)
        await writeServiceLog(
          tx,
          "SERVICE_DELETED",
          id,
          undefined,
          undefined,
          undefined,
          {
            targetLabel: service?.name,
            changes: [
              { field: "Record", before: "Existing", after: "Deleted" },
            ],
          },
        )
      return result
    })
  },
}
