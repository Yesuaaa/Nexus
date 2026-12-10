import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { activeAccount, activeStaff } from "../../shared/query/accounts.js"
import {
  isContactNumber,
  isPersonName,
  isPlainObject,
  normalizePersonName,
  safeHttpsUrl,
} from "../../shared/validation.js"
import { publicUser, publicUserInclude } from "../users/users.dto.js"
import { AuthError } from "./auth.service.js"
import { profileImagePublicUrl } from "../services/service-image-storage.js"

const employeeInclude = {
  department: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  socialLinks: { orderBy: { displayOrder: "asc" as const } },
  portfolioProjects: { orderBy: { displayOrder: "asc" as const } },
}

export async function getProfile(userId: string) {
  const prisma = getPrisma()
  if (!prisma) throw new AuthError(503, "Database unavailable")
  const user = await prisma.user.findFirst({
    where: { id: userId, ...activeAccount },
    include: publicUserInclude,
  })
  if (!user) throw new AuthError(404, "Account unavailable")
  const employee =
    user.role !== "USER"
      ? await prisma.employee.findUnique({
          where: { userId },
          include: employeeInclude,
        })
      : null
  const settings =
    user.settings &&
    typeof user.settings === "object" &&
    !Array.isArray(user.settings)
      ? user.settings
      : {}
  return {
    user: publicUser(user),
    about:
      user.role === "STAFF" && employee
        ? employee.profileBio || ""
        : typeof settings.profileAbout === "string"
          ? settings.profileAbout
          : "",
    imageUrl: profileImagePublicUrl(
      user.profileImagePath,
      user.role === "STAFF" ? employee?.profileImageUrl : null,
    ),
    bannerUrl: profileImagePublicUrl(
      user.profileBannerPath,
      user.role === "STAFF" ? employee?.profileBannerUrl : null,
    ),
    employee: employee
      ? {
          employeeId: employee.employeeId,
          position: employee.position,
          employmentType: employee.employmentType,
          status: employee.status,
          startDate: employee.startDate,
          department: employee.department,
          team: employee.team,
        }
      : null,
    specialist:
      employee && user.role === "STAFF"
        ? {
            bio: employee.profileBio || "",
            imageUrl: employee.profileImageUrl || "",
            specialties: employee.profileSpecialties,
            updatedAt: employee.updatedAt,
            socialLinks: employee.socialLinks.map(({ platform, url }) => ({
              platform,
              url,
            })),
            projects: employee.portfolioProjects.map(
              ({
                title,
                summary,
                contribution,
                thumbnailUrl,
                projectUrl,
                isPublished,
              }) => ({
                title,
                summary,
                contribution: contribution || "",
                thumbnailUrl: thumbnailUrl || "",
                projectUrl: projectUrl || "",
                isPublished,
              }),
            ),
          }
        : null,
  }
}

function object(value: unknown): Record<string, unknown> {
  if (!isPlainObject(value))
    throw new AuthError(400, "Provide valid profile details")
  return value
}
function text(
  value: unknown,
  label: string,
  max: number,
  required = false,
): string {
  if (
    typeof value !== "string" ||
    value.length > max ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0)
      return code < 32 && ![9, 10, 13].includes(code)
    }) ||
    (required && !value.trim())
  )
    throw new AuthError(400, `Provide a valid ${label}`)
  return value.trim()
}
function url(value: unknown, label: string, required = false) {
  const clean = text(value, label, 2048, required)
  if (!clean) return ""
  const safe = safeHttpsUrl(clean)
  if (!safe) throw new AuthError(400, `${label} must be an HTTPS URL`)
  // Percent-encoding can make the stored URL longer than the submitted one.
  if (safe.length > 2048) throw new AuthError(400, `Provide a valid ${label}`)
  return safe
}
function list(value: unknown, label: string, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit)
    throw new AuthError(400, `Provide at most ${limit} ${label}`)
  return value
}

export async function updateProfile(userId: string, input: unknown) {
  const body = object(input)
  const prisma = getPrisma()
  if (!prisma) throw new AuthError(503, "Database unavailable")
  if (Object.hasOwn(body, "about")) {
    if (Object.keys(body).length !== 1)
      throw new AuthError(400, "Save About separately from personal details")
    const about = text(body.about, "about text", 2000)
    await prisma.$transaction(async (tx) => {
      await lockRows(tx, "User", userId)
      const user = await tx.user.findFirst({
        where: { id: userId, ...activeAccount },
        select: {
          role: true,
          settings: true,
          employee: { select: { id: true } },
        },
      })
      if (!user) throw new AuthError(404, "Account unavailable")
      if (user.role === "STAFF" && user.employee)
        throw new AuthError(409, "Update About through your specialist profile")
      const settings =
        user.settings &&
        typeof user.settings === "object" &&
        !Array.isArray(user.settings)
          ? user.settings
          : {}
      await tx.user.update({
        where: { id: userId },
        data: { settings: { ...settings, profileAbout: about } },
      })
    })
    return getProfile(userId)
  }
  const fullName = normalizePersonName(
    text(body.fullName, "full name", 100, true),
  )
  if (fullName.length < 2)
    throw new AuthError(400, "Full name must contain at least two characters")
  if (fullName.length > 100)
    throw new AuthError(400, "Provide a valid full name")
  const contactNumber = text(body.contactNumber, "contact number", 21)
  if (contactNumber && !isContactNumber(contactNumber))
    throw new AuthError(400, "Provide a valid contact number")
  await prisma.$transaction(async (tx) => {
    await lockRows(tx, "User", userId)
    const current = await tx.user.findFirst({
      where: { id: userId, ...activeAccount },
      select: { fullName: true },
    })
    if (!current) throw new AuthError(404, "Account unavailable")
    // Same rule as registration and Employee Management. A name saved before
    // the rule (e.g. through Account Management) may be resent unchanged, so
    // the contact-only editor never dead-ends. Both sides are compared in NFC,
    // so a legacy name stored with a separately typed accent is unchanged too.
    if (
      fullName !== normalizePersonName(current.fullName ?? "") &&
      !isPersonName(fullName)
    )
      throw new AuthError(
        400,
        "Full name must use letters, spaces, hyphens, apostrophes, or periods",
      )
    const changed = await tx.user.updateMany({
      where: { id: userId, ...activeAccount },
      data: { fullName, contactNumber: contactNumber || null },
    })
    if (!changed.count) throw new AuthError(404, "Account unavailable")
    await tx.employee.updateMany({
      where: { userId },
      data: { fullName, contactNumber: contactNumber || null },
    })
  })
  return getProfile(userId)
}

export async function updateSpecialistProfile(userId: string, input: unknown) {
  const body = object(input)
  const bio = text(body.bio, "bio", 2000)
  const imageUrl = url(body.imageUrl, "Profile image URL")
  const specialties = [
    ...new Set(
      list(body.specialties, "specialties", 20).map((value) =>
        text(value, "specialty", 80, true),
      ),
    ),
  ]
  const links = list(body.socialLinks, "social links", 10).map(
    (value, displayOrder) => {
      const item = object(value)
      return {
        platform: text(item.platform, "platform", 40, true),
        url: url(item.url, "Social link", true),
        displayOrder,
      }
    },
  )
  const projects = list(body.projects, "featured projects", 12).map(
    (value, displayOrder) => {
      const item = object(value)
      if (typeof item.isPublished !== "boolean")
        throw new AuthError(400, "Choose whether the project is published")
      return {
        title: text(item.title, "project title", 160, true),
        summary: text(item.summary, "project summary", 3000, true),
        contribution:
          text(item.contribution, "project contribution", 2000) || null,
        thumbnailUrl: url(item.thumbnailUrl, "Project image URL") || null,
        projectUrl: url(item.projectUrl, "Project URL") || null,
        isPublished: item.isPublished,
        displayOrder,
      }
    },
  )
  const updatedAt = text(body.updatedAt, "profile version", 40, true)
  if (!Number.isFinite(Date.parse(updatedAt)))
    throw new AuthError(400, "Invalid profile version")
  const prisma = getPrisma()
  if (!prisma) throw new AuthError(503, "Database unavailable")
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({
      where: {
        id: userId,
        ...activeStaff,
      },
      select: { id: true },
    })
    if (!user)
      throw new AuthError(403, "Only staff can edit a specialist profile")
    const employee = await tx.employee.findUnique({
      where: { userId },
      select: { id: true },
    })
    if (!employee)
      throw new AuthError(
        409,
        "Ask an administrator to link your employee record before editing your specialist profile",
      )
    const changed = await tx.employee.updateMany({
      where: { id: employee.id, userId, updatedAt: new Date(updatedAt) },
      data: {
        profileBio: bio || null,
        profileImageUrl: imageUrl || null,
        profileSpecialties: specialties,
      },
    })
    if (!changed.count)
      throw new AuthError(
        409,
        "Your profile changed. Reload the page before saving again",
      )
    await tx.specialistSocialLink.deleteMany({
      where: { employeeId: employee.id },
    })
    if (links.length)
      await tx.specialistSocialLink.createMany({
        data: links.map((link) => ({ ...link, employeeId: employee.id })),
      })
    await tx.specialistPortfolioProject.deleteMany({
      where: { employeeId: employee.id },
    })
    if (projects.length)
      await tx.specialistPortfolioProject.createMany({
        data: projects.map((project) => ({
          ...project,
          employeeId: employee.id,
        })),
      })
  })
  return getProfile(userId)
}
