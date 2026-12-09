import { createHash, randomBytes } from "node:crypto"
import { Role } from "../../generated/prisma/client.js"
import { isUniqueConflict } from "../../lib/errors.js"
import {
  assertStrongPassword,
  withinPasswordByteLimit,
} from "../../shared/password-policy.js"
import {
  isPersonName,
  normalizePersonName,
  normalizedEmail,
} from "../../shared/validation.js"
import { publicUser } from "../users/users.dto.js"
import { clearFailures, loginAllowed, recordFailure } from "./auth.limiter.js"
import { hashPassword, verifyPassword } from "./auth.password.js"
import { authRepository } from "./auth.repository.js"
import { validRegistrationProfile } from "./auth.schema.js"
import { signAccessToken, jwtKey } from "./auth.jwt.js"

import { approximateSessionLocation } from "./session-location.js"
import { HttpError as AuthError } from "../../shared/http-error.js"

export const SESSION_DAYS = 7
const DUMMY_PASSWORD_HASH = await hashPassword(randomBytes(32).toString("hex"))

/** Feature-named alias of the shared `HttpError`. */
export { AuthError }

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export async function issueSession(
  user: Parameters<typeof publicUser>[0],
  userAgent?: string,
  ip?: string,
) {
  jwtKey()
  const refreshToken = randomBytes(32).toString("base64url")
  const session = await authRepository.createSession({
    tokenHash: tokenHash(refreshToken),
    userAgent: userAgent?.slice(0, 512),
    approximateLocation: await approximateSessionLocation(ip),
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
  })
  return {
    ...(await signAccessToken(user.id, session.id, session.expiresAt)),
    refreshToken,
    user: publicUser(user),
  }
}

export const authService = {
  async refresh(refreshToken: unknown) {
    if (!authRepository.isDatabaseAvailable())
      throw new AuthError(503, "Database unavailable")
    if (
      typeof refreshToken !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(refreshToken)
    )
      throw new AuthError(401, "Invalid or expired session")
    jwtKey()
    const nextToken = randomBytes(32).toString("base64url")
    const session = await authRepository.rotateRefreshToken(
      tokenHash(refreshToken),
      tokenHash(nextToken),
    )
    if (!session) throw new AuthError(401, "Invalid or expired session")
    return {
      ...(await signAccessToken(session.userId, session.id, session.expiresAt)),
      refreshToken: nextToken,
    }
  },
  async register(input: {
    userAgent?: string
    ip?: string
    email?: unknown
    password?: unknown
    fullName?: unknown
    contactNumber?: unknown
  }) {
    if (!authRepository.isDatabaseAvailable()) {
      throw new AuthError(503, "Database unavailable")
    }
    const cleanEmail = normalizedEmail(input.email)
    const password = input.password
    const fullName =
      typeof input.fullName === "string"
        ? normalizePersonName(input.fullName)
        : input.fullName
    const contactNumber = input.contactNumber

    if (!cleanEmail) {
      throw new AuthError(400, "Provide a valid email address")
    }
    assertStrongPassword(password, (message) => new AuthError(400, message))
    if (
      !validRegistrationProfile(fullName, contactNumber) ||
      // The registration form's name rule, as in Employee Management.
      !isPersonName(fullName)
    ) {
      throw new AuthError(400, "Provide a valid name and contact number")
    }

    const existingUser = await authRepository.findUserByEmail(cleanEmail)
    if (existingUser) {
      throw new AuthError(409, "Email is already registered")
    }

    try {
      const user = await authRepository.createUser({
        email: cleanEmail,
        fullName,
        contactNumber: (contactNumber as string).trim(),
        passwordHash: await hashPassword(password),
        role: Role.USER,
      })
      return await issueSession(user, input.userAgent, input.ip)
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new AuthError(409, "Email is already registered")
      }
      throw error
    }
  },

  async login(input: {
    email?: unknown
    password?: unknown
    ip?: string
    userAgent?: string
  }) {
    if (!authRepository.isDatabaseAvailable()) {
      throw new AuthError(503, "Database unavailable")
    }
    const cleanEmail = normalizedEmail(input.email)
    const password = input.password
    if (
      !cleanEmail ||
      typeof password !== "string" ||
      password.length === 0 ||
      !withinPasswordByteLimit(password)
    ) {
      throw new AuthError(400, "Provide a valid email and password")
    }
    const attemptKey = `${input.ip ?? "unknown"}\0${cleanEmail}`
    if (!loginAllowed(attemptKey)) {
      throw new AuthError(429, "Too many login attempts. Try again later")
    }
    const user = await authRepository.findUserByEmail(cleanEmail)
    const passwordHash =
      user && user.isActive && user.accountDeletedAt === null
        ? user.passwordHash
        : DUMMY_PASSWORD_HASH
    const passwordMatches = await verifyPassword(password, passwordHash)
    if (
      !user ||
      !user.isActive ||
      user.accountDeletedAt !== null ||
      !passwordMatches
    ) {
      recordFailure(attemptKey)
      throw new AuthError(401, "Invalid email or password")
    }
    clearFailures(attemptKey)
    return await issueSession(user, input.userAgent, input.ip)
  },

  async logout(sessionId: string) {
    await authRepository.deleteSession(sessionId)
  },

  async changePassword(input: {
    userId: string
    currentPasswordHash: string
    currentPassword?: unknown
    newPassword?: unknown
  }) {
    const currentPassword = input.currentPassword
    const newPassword = input.newPassword
    if (
      typeof currentPassword !== "string" ||
      !withinPasswordByteLimit(currentPassword)
    ) {
      throw new AuthError(400, "Provide your current password")
    }
    assertStrongPassword(newPassword, (message) => new AuthError(400, message))
    if (!(await verifyPassword(currentPassword, input.currentPasswordHash))) {
      throw new AuthError(400, "Current password is incorrect")
    }
    const newPasswordHash = await hashPassword(newPassword)
    await authRepository.updatePassword(input.userId, newPasswordHash)
  },
}
