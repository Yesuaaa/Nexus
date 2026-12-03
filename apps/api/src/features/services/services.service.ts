import {
  isForeignKeyViolation,
  isPrismaCode,
  isRecordNotFound,
  isUniqueConflict,
} from "../../lib/errors.js"
import { safeHttpsUrl } from "../../shared/validation.js"
import {
  ImageNormalizationError,
  normalizeImageDataUrlToWebp,
} from "../../shared/image-normalization.js"
import {
  getServiceImageStorage,
  ServiceImageStorageError,
  serviceImagePublicUrl,
  uploadLocalServiceImage,
  removeLocalServiceImage,
} from "./service-image-storage.js"
import { servicesRepository } from "./services.repository.js"
import {
  validateServiceInput,
  validatePricingTemplateInput,
  type ServiceInput,
  type ServicePersistenceInput,
} from "./services.schema.js"
import { HttpError as ServicesError } from "../../shared/http-error.js"
import { safeLog } from "../../shared/safe-logger.js"

/** Feature-named alias of the shared `HttpError`. */
export { ServicesError }

function presentService<T extends { imagePath: string | null }>(service: T) {
  const { imagePath, ...data } = service
  return { ...data, imageUrl: serviceImagePublicUrl(imagePath) }
}

function presentAvailableService(
  service: Awaited<ReturnType<typeof servicesRepository.findAvailable>>[number],
) {
  return presentService({
    ...service,
    pricingTemplateId: service.pricingTemplate?.isPublic
      ? service.pricingTemplateId
      : null,
    pricingTemplate: service.pricingTemplate?.isPublic
      ? service.pricingTemplate
      : null,
    packages: service.packages.map((item) =>
      item.isPricingPublic
        ? item
        : { ...item, amount: null, billingInterval: null },
    ),
  })
}

function persistenceInput(
  input: ServiceInput,
  imagePath: string | null,
): ServicePersistenceInput {
  const {
    imageDataUrl: _imageDataUrl,
    removeImage: _removeImage,
    ...data
  } = input
  void _imageDataUrl
  void _removeImage
  return {
    ...data,
    imagePath,
    imageAltText: imagePath ? data.imageAltText : null,
  }
}

async function uploadImage(dataUrl: string) {
  try {
    const normalized = await normalizeImageDataUrlToWebp(dataUrl, {
      maxInputBytes: 2 * 1024 * 1024,
      maxOutputBytes: 2 * 1024 * 1024,
      maxInputPixels: 25_000_000,
      maxWidth: 2560,
      maxHeight: 2560,
    })
    return process.env.SERVICE_IMAGE_STORAGE === "local"
      ? await uploadLocalServiceImage(
          `data:image/webp;base64,${normalized.data.toString("base64")}`,
        )
      : await getServiceImageStorage().uploadWebp(normalized.data)
  } catch (error) {
    if (error instanceof ImageNormalizationError) {
      throw new ServicesError(400, error.message)
    }
    if (error instanceof ServiceImageStorageError) {
      throw new ServicesError(503, error.message)
    }
    throw error
  }
}

async function removeImageBestEffort(path: string | null) {
  if (!path) return
  try {
    if (path.startsWith("local-services/")) await removeLocalServiceImage(path)
    else await getServiceImageStorage().remove(path)
  } catch (error) {
    safeLog("error", "storage.obsolete_service_image_cleanup_failed", {}, error)
  }
}

function uniqueConflict() {
  return new ServicesError(
    409,
    "A service, pricing template, or package with this name already exists",
  )
}

function pricingRangeError(error: unknown) {
  if (isPrismaCode(error, "P2020"))
    throw new ServicesError(
      400,
      "A service price is outside the supported range",
    )
}

function publicSocialLinks(
  links: { platform: string; url: string }[],
): { platform: string; url: string }[] {
  const seen = new Set<string>()
  const publicLinks: { platform: string; url: string }[] = []

  for (const link of links) {
    const platform = link.platform.trim().replace(/\s+/g, " ").slice(0, 40)
    const url = safeHttpsUrl(link.url)
    if (!platform || !url || seen.has(url)) continue
    seen.add(url)
    publicLinks.push({ platform, url })
    if (publicLinks.length === 10) break
  }

  return publicLinks
}

export const servicesService = {
  async getSpecialistProfile(serviceId: string, specialistId: string) {
    const profile = await servicesRepository.findSpecialistProfile(
      serviceId,
      specialistId,
    )
    if (!profile)
      throw new ServicesError(
        404,
        "Specialist profile not found for this service",
      )
    const {
      profileBio,
      profileImageUrl,
      profileBannerUrl,
      profileSpecialties,
      portfolioProjects,
      socialLinks,
      ...identity
    } = profile
    return {
      ...identity,
      bio: profileBio,
      imageUrl: safeHttpsUrl(profileImageUrl),
      bannerUrl: safeHttpsUrl(profileBannerUrl),
      specialties: profileSpecialties
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20),
      socialLinks: publicSocialLinks(socialLinks),
      projects: portfolioProjects.map((project) => ({
        ...project,
        thumbnailUrl: safeHttpsUrl(project.thumbnailUrl),
        projectUrl: safeHttpsUrl(project.projectUrl),
      })),
    }
  },
  async getSpecialists(serviceId: string) {
    const service = await servicesRepository.findHeaderById(serviceId)
    if (!service?.isActive) throw new ServicesError(404, "Service not found")
    const specialists = await servicesRepository.findSpecialists(serviceId)
    return specialists.map(({ profileImageUrl, ...specialist }) => ({
      ...specialist,
      imageUrl: safeHttpsUrl(profileImageUrl),
    }))
  },

  async getAvailable() {
    const services = await servicesRepository.findAvailable()
    return services.map(presentAvailableService)
  },

  async getAvailableById(id: string) {
    const service = await servicesRepository.findAvailableById(id)
    if (!service)
      throw new ServicesError(404, "Service not found or is unavailable")
    return presentAvailableService(service)
  },

  async getAll() {
    return (await servicesRepository.findAll()).map(presentService)
  },

  async getPricingTemplates() {
    return servicesRepository.findPricingTemplates()
  },

  async updatePricingTemplate(id: string, body: unknown) {
    const parsed = validatePricingTemplateInput(body)
    if (!parsed.value) throw new ServicesError(400, parsed.error)
    try {
      return await servicesRepository.updatePricingTemplate(id, parsed.value)
    } catch (error) {
      if (isRecordNotFound(error))
        throw new ServicesError(404, "Pricing template not found")
      if (isUniqueConflict(error))
        throw new ServicesError(
          409,
          "A pricing template with this name already exists",
        )
      pricingRangeError(error)
      throw error
    }
  },

  async deletePricingTemplate(id: string) {
    const result = await servicesRepository.deletePricingTemplate(id)
    if (result === "not-found")
      throw new ServicesError(404, "Pricing template not found")
    if (result === "in-use")
      throw new ServicesError(
        409,
        "This pricing template is used by a service. Reassign or remove it from all services before deleting it.",
      )
    return { success: true }
  },

  async getById(id: string) {
    const service = await servicesRepository.findById(id)
    if (!service) {
      throw new ServicesError(404, "Service not found")
    }
    return presentService(service)
  },

  async create(body: unknown) {
    const parsed = validateServiceInput(body)
    if (!parsed.value) {
      throw new ServicesError(400, parsed.error)
    }

    const departments = await servicesRepository.findDepartmentsByIds(
      parsed.value.departmentIds,
    )
    if (departments.length !== parsed.value.departmentIds.length) {
      throw new ServicesError(
        400,
        "One or more selected departments do not exist",
      )
    }
    if (
      parsed.value.pricingTemplateId &&
      !(await servicesRepository.findPricingTemplateById(
        parsed.value.pricingTemplateId,
      ))
    ) {
      throw new ServicesError(
        400,
        "The selected pricing template does not exist",
      )
    }

    let uploadedPath: string | null = null
    try {
      if (parsed.value.imageDataUrl) {
        uploadedPath = await uploadImage(parsed.value.imageDataUrl)
      }
      return presentService(
        await servicesRepository.create({
          ...persistenceInput(parsed.value, uploadedPath),
          isActive: true,
        }),
      )
    } catch (error) {
      await removeImageBestEffort(uploadedPath)
      if (isUniqueConflict(error)) throw uniqueConflict()
      pricingRangeError(error)
      throw error
    }
  },

  async update(id: string, body: unknown) {
    const current = await servicesRepository.findById(id)
    if (!current) {
      throw new ServicesError(404, "Service not found")
    }
    const bodyRecord =
      body && typeof body === "object"
        ? (body as Record<string, unknown>)
        : null
    const keepsExistingPricing =
      bodyRecord !== null &&
      !Object.hasOwn(bodyRecord, "pricingTemplateId") &&
      !Object.hasOwn(bodyRecord, "pricingTemplate")
    const compatibleBody = bodyRecord
      ? {
          imageDataUrl: null,
          iconKey: current.iconKey,
          imageAltText: current.imageAltText,
          removeImage: false,
          clientRequirements: current.clientRequirements,
          requiresConsultation: current.requiresConsultation,
          requiresAgreement: current.requiresAgreement,
          requiresPayment: current.requiresPayment,
          requiresQuotationApproval: current.requiresQuotationApproval,
          consultationNotes: current.consultationNotes,
          keyBenefits: current.keyBenefits.map((benefit) => ({
            title: benefit.title,
            description: benefit.description,
          })),
          pricingTemplateId: keepsExistingPricing
            ? current.pricingTemplateId
            : null,
          pricingTemplate: null,
          packages: current.packages.map((servicePackage) => ({
            id: servicePackage.id,
            name: servicePackage.name,
            description: servicePackage.description,
            includedFeatures: servicePackage.includedFeatures,
            pricingModel: servicePackage.pricingModel,
            currency: servicePackage.currency,
            amount:
              servicePackage.amount === null
                ? null
                : Number(servicePackage.amount),
            billingInterval: servicePackage.billingInterval,
            isPricingPublic: servicePackage.isPricingPublic,
            isActive: servicePackage.isActive,
            displayOrder: servicePackage.displayOrder,
            isRecommended: servicePackage.isRecommended,
          })),
          ...bodyRecord,
        }
      : body
    const parsed = validateServiceInput(compatibleBody)
    if (!parsed.value) {
      throw new ServicesError(400, parsed.error)
    }

    const [existing, departments, existingPackages] = await Promise.all([
      servicesRepository.findHeaderById(id),
      servicesRepository.findDepartmentsByIds(parsed.value.departmentIds),
      servicesRepository.findPackageIds(id),
    ])
    if (!existing) throw new ServicesError(404, "Service not found")
    if (departments.length !== parsed.value.departmentIds.length) {
      throw new ServicesError(
        400,
        "One or more selected departments do not exist",
      )
    }
    if (
      parsed.value.pricingTemplateId &&
      !(await servicesRepository.findPricingTemplateById(
        parsed.value.pricingTemplateId,
      ))
    ) {
      throw new ServicesError(
        400,
        "The selected pricing template does not exist",
      )
    }
    const existingPackageIds = new Set(
      existingPackages.map((servicePackage) => servicePackage.id),
    )
    if (
      parsed.value.packages.some(
        (servicePackage) =>
          servicePackage.id && !existingPackageIds.has(servicePackage.id),
      )
    ) {
      throw new ServicesError(
        400,
        "One or more packages do not belong to this service",
      )
    }

    let nextPath = parsed.value.removeImage ? null : current.imagePath
    let uploadedPath: string | null = null
    if (nextPath && !parsed.value.imageAltText) {
      throw new ServicesError(
        400,
        "Image alternative text must be between 2 and 160 characters",
      )
    }
    try {
      if (parsed.value.imageDataUrl) {
        uploadedPath = await uploadImage(parsed.value.imageDataUrl)
        nextPath = uploadedPath
      }
      const saved = await servicesRepository.update(
        id,
        persistenceInput(parsed.value, nextPath),
      )
      if (current.imagePath && current.imagePath !== nextPath) {
        await removeImageBestEffort(current.imagePath)
      }
      return presentService(saved)
    } catch (error) {
      await removeImageBestEffort(uploadedPath)
      if (isUniqueConflict(error)) throw uniqueConflict()
      pricingRangeError(error)
      throw error
    }
  },

  async updateStatus(id: string, isActive: unknown) {
    if (typeof isActive !== "boolean") {
      throw new ServicesError(400, "isActive must be a boolean")
    }

    const existing = await servicesRepository.findHeaderById(id)
    if (!existing) {
      throw new ServicesError(404, "Service not found")
    }

    return presentService(await servicesRepository.updateStatus(id, isActive))
  },

  async delete(id: string) {
    const existing = await servicesRepository.findHeaderById(id)
    if (!existing) {
      throw new ServicesError(404, "Service not found")
    }
    if (existing.isActive) {
      throw new ServicesError(409, "Deactivate the service before deleting it")
    }

    try {
      const deleted = await servicesRepository.deleteInactive(id)
      if (deleted.count === 0) {
        throw new ServicesError(
          409,
          "Deactivate the service before deleting it",
        )
      }
      await removeImageBestEffort(existing.imagePath)
      return { message: "Service deleted successfully" }
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ServicesError(
          409,
          "This service cannot be deleted because existing records use it",
        )
      }
      throw error
    }
  },
}
