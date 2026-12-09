import { timingSafeEqual } from "node:crypto"
import { Role, type Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { readDatabase } from "../../lib/database-read.js"
import { activeAccount } from "../../shared/query/accounts.js"
import { publicUserInclude } from "../users/users.dto.js"

export interface CreateUserData {
  email: string
  fullName: string
  contactNumber: string
  passwordHash: string
  role?: Role
}

export interface CreateSessionData {
  approximateLocation?: string | null
  userAgent?: string
  tokenHash: string
  userId: string
  passwordHash: string
  expiresAt: Date
}

export async function lockSessionIssuance(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  // Coordinate login and recovery while allowing login with read-only access to User.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"auth-session:" + userId}, 0))`
}

export const authRepository = {
  async touchSession(id: string) {
    await getPrisma()!.session.updateMany({
      where: { id },
      data: { lastActiveAt: new Date() },
    })
  },
  isDatabaseAvailable(): boolean {
    return Boolean(getPrisma())
  },

  async findUserByEmail(email: string) {
    const prisma = getPrisma()
    if (!prisma) return null
    return prisma.user.findUnique({
      where: { email },
      include: publicUserInclude,
    })
  },

  async createUser(
    data: CreateUserData,
    proof?: { id: string; codeHash: string },
  ) {
    const prisma = getPrisma()!
    const create = {
      data: { ...data, role: data.role ?? Role.USER },
      include: publicUserInclude,
    }
    if (!proof) return prisma.user.create(create)

    return prisma.$transaction(async (tx) => {
      const now = new Date()
      const [challenge] =
        await tx.registrationEmailChallenge.updateManyAndReturn({
          where: {
            email: data.email,
            id: proof.id,
            expiresAt: { gt: now },
            attemptsRemaining: { gt: 0 },
          },
          data: { attemptsRemaining: { decrement: 1 } },
          select: { codeHash: true },
        })
      if (
        !challenge ||
        !timingSafeEqual(
          Buffer.from(challenge.codeHash, "hex"),
          Buffer.from(proof.codeHash, "hex"),
        )
      )
        return null

      await tx.registrationEmailChallenge.delete({
        where: { email: data.email },
      })
      return tx.user.create({
        ...create,
        data: { ...create.data, emailVerifiedAt: now },
      })
    })
  },

  async createSession(data: CreateSessionData) {
    const prisma = getPrisma()!
    return prisma.$transaction(async (tx) => {
      // A login verified before a password reset must not create a session after it.
      await lockSessionIssuance(tx, data.userId)
      const user = await tx.user.findUnique({
        where: { id: data.userId, passwordHash: data.passwordHash },
        select: { id: true },
      })
      if (!user) return null
      return tx.session.create({
        data: {
          userAgent: data.userAgent,
          approximateLocation: data.approximateLocation,
          lastActiveAt: new Date(),
          tokenHash: data.tokenHash,
          userId: data.userId,
          expiresAt: data.expiresAt,
          refreshTokens: { create: { tokenHash: data.tokenHash } },
        },
      })
    })
  },

  async findSessionById(id: string) {
    const prisma = getPrisma()
    if (!prisma) return null
    return readDatabase(() =>
      prisma.session.findUnique({
        where: { id },
        include: { user: { include: publicUserInclude } },
      }),
    )
  },

  async rotateRefreshToken(currentHash: string, nextHash: string) {
    const prisma = getPrisma()!
    return prisma.$transaction(async (tx) => {
      const record = await tx.refreshToken.findUnique({
        where: { tokenHash: currentHash },
        include: { session: { include: { user: true } } },
      })
      if (!record) return null
      const { session } = record
      if (
        record.consumedAt ||
        session.expiresAt <= new Date() ||
        !session.user.isActive ||
        session.user.accountDeletedAt !== null
      ) {
        await tx.session.deleteMany({ where: { id: session.id } })
        return null
      }
      // Comparing the current hash serializes concurrent rotations of this family.
      const claimed = await tx.session.updateMany({
        where: {
          id: session.id,
          tokenHash: currentHash,
          expiresAt: { gt: new Date() },
          user: activeAccount,
        },
        data: { tokenHash: nextHash },
      })
      if (claimed.count !== 1) {
        await tx.session.deleteMany({ where: { id: session.id } })
        return null
      }
      await tx.refreshToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      })
      await tx.refreshToken.create({
        data: { tokenHash: nextHash, sessionId: session.id },
      })
      return session
    })
  },

  async deleteSession(sessionId: string) {
    const prisma = getPrisma()!
    return prisma.session.deleteMany({ where: { id: sessionId } })
  },

  async updatePassword(
    userId: string,
    currentPasswordHash: string,
    passwordHash: string,
  ) {
    return getPrisma()!.user.updateMany({
      where: {
        id: userId,
        passwordHash: currentPasswordHash,
        ...activeAccount,
      },
      data: { passwordHash },
    })
  },
}
