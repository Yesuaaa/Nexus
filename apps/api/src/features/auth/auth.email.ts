import { createHmac, randomBytes, randomInt, randomUUID } from "node:crypto"
import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { HttpError } from "../../shared/http-error.js"
import { assertStrongPassword } from "../../shared/password-policy.js"
import { activeAccount } from "../../shared/query/accounts.js"
import { isUuidV4, normalizedEmail } from "../../shared/validation.js"
import { revokeSessions } from "../users/account-lifecycle.js"
import { jwtKey } from "./auth.jwt.js"
import { hashPassword } from "./auth.password.js"
import { lockSessionIssuance } from "./auth.repository.js"
import { tokenHash } from "./auth.tokens.js"

const minute = 60_000
const registrationCodeLength = 6
const verificationMinutes = 15
const resetMinutes = 30
const emailCooldown = minute

export function authEmailEnabled() {
  return process.env.AUTH_EMAIL_ENABLED === "true"
}

export function authEmailConfiguration() {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.AUTH_EMAIL_FROM?.trim()
  const webOrigin = URL.parse(
    process.env.WEB_ORIGIN ||
      (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173"),
  )
  if (
    !apiKey ||
    !from ||
    !webOrigin ||
    webOrigin.username ||
    webOrigin.password ||
    (webOrigin.protocol !== "https:" &&
      !(
        webOrigin.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(webOrigin.hostname)
      ))
  ) {
    throw new HttpError(503, "Account email is temporarily unavailable")
  }
  return { apiKey, from, webOrigin: webOrigin.origin }
}

type MailConfiguration = ReturnType<typeof authEmailConfiguration>
type AccountEmail = { to: string; subject: string; text: string }
const recoverableAccount = { ...activeAccount, emailRecoveryBlocked: false }

async function sendAccountEmail(
  config: MailConfiguration,
  email: AccountEmail,
) {
  let response: Response
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...email, to: [email.to], from: config.from }),
      signal: AbortSignal.timeout(5_000),
      redirect: "error",
    })
  } catch {
    console.error("Resend account email request failed")
    throw new HttpError(503, "Account email is temporarily unavailable")
  }
  await response.body?.cancel().catch(() => {})
  if (!response.ok) {
    console.error("Resend rejected an account email", {
      status: response.status,
    })
    throw new HttpError(503, "Account email is temporarily unavailable")
  }
}

function verificationCodeHash(email: string, id: string, code: string) {
  return createHmac("sha256", jwtKey())
    .update(JSON.stringify(["registration-email", email, id, code]))
    .digest("hex")
}

export function registrationProof(email: string, id: unknown, code: unknown) {
  if (
    !isUuidV4(id) ||
    typeof code !== "string" ||
    code.length !== registrationCodeLength ||
    /\D/.test(code)
  ) {
    throw new HttpError(400, "Enter a valid verification code")
  }
  return { id, codeHash: verificationCodeHash(email, id, code) }
}

type PreviousChallenge = {
  id: string
  codeHash: string
  attemptsRemaining: number
  requestedAt: Date
  expiresAt: Date
}

export async function sendRegistrationCode(email: string) {
  const config = authEmailConfiguration()
  const prisma = getPrisma()!
  const id = randomUUID()
  const code = randomInt(10 ** registrationCodeLength)
    .toString()
    .padStart(registrationCodeLength, "0")
  const requestedAt = new Date()
  const expiresAt = new Date(
    requestedAt.getTime() + verificationMinutes * minute,
  )
  const resendCutoff = new Date(requestedAt.getTime() - emailCooldown)
  const codeHash = verificationCodeHash(email, id, code)

  await prisma.registrationEmailChallenge.deleteMany({
    where: { expiresAt: { lte: requestedAt } },
  })
  const { issued, previous } = await prisma.$transaction(async (tx) => {
    const [previous] = await tx.$queryRaw<PreviousChallenge[]>`
      SELECT "id", "codeHash", "attemptsRemaining", "requestedAt", "expiresAt"
      FROM "RegistrationEmailChallenge" WHERE "email" = ${email} FOR UPDATE
    `
    const issued = await tx.$executeRaw`
      INSERT INTO "RegistrationEmailChallenge"
        ("email", "id", "codeHash", "attemptsRemaining", "requestedAt", "expiresAt")
      VALUES (${email}, ${id}, ${codeHash}, 5, ${requestedAt}, ${expiresAt})
      ON CONFLICT ("email") DO UPDATE SET
        "id" = EXCLUDED."id", "codeHash" = EXCLUDED."codeHash",
        "attemptsRemaining" = EXCLUDED."attemptsRemaining",
        "requestedAt" = EXCLUDED."requestedAt", "expiresAt" = EXCLUDED."expiresAt"
      WHERE "RegistrationEmailChallenge"."requestedAt" <= ${resendCutoff}
    `
    return { issued, previous }
  })
  if (!issued)
    throw new HttpError(429, "Wait a minute before requesting a new code")

  try {
    await sendAccountEmail(config, {
      to: email,
      subject: "Verify your EXP Digital Solutions email",
      text: `Your EXP Digital Solutions verification code is ${code}. Enter it on the registration page within ${verificationMinutes} minutes.\n\nIf you didn't start a registration, you can ignore this email.`,
    })
  } catch (error) {
    // Nobody can use the new code, so keep the one already in the inbox and
    // let the client ask again without waiting out the cooldown.
    const unsent = { email, id }
    if (previous)
      await prisma.registrationEmailChallenge.updateMany({
        where: unsent,
        data: previous,
      })
    else await prisma.registrationEmailChallenge.deleteMany({ where: unsent })
    throw error
  }
  return { challengeId: id }
}

export function requestPasswordReset(value: unknown) {
  if (!authEmailEnabled())
    throw new HttpError(404, "Email recovery is unavailable")
  const config = authEmailConfiguration()
  const email = normalizedEmail(value)
  if (!email) throw new HttpError(400, "Provide a valid email address")
  const prisma = getPrisma()
  if (!prisma) throw new HttpError(503, "Database unavailable")

  // Account lookup and delivery run independently of the public response.
  void preparePasswordReset(prisma, config, email).catch(() => {
    console.error("Unable to prepare a password reset email")
  })
}

async function preparePasswordReset(
  prisma: NonNullable<ReturnType<typeof getPrisma>>,
  config: MailConfiguration,
  email: string,
) {
  const account = await prisma.user.findUnique({
    where: { email, ...recoverableAccount },
    select: { id: true },
  })
  if (!account) return

  const token = randomBytes(32).toString("base64url")
  const recipient = await prisma.$transaction(async (tx) => {
    await lockRows(tx, "User", account.id)
    const user = await tx.user.findUnique({
      where: { id: account.id, email, ...recoverableAccount },
      select: {
        role: true,
        passwordResetChallenge: { select: { requestedAt: true } },
      },
    })
    if (!user) return
    const now = Date.now()
    const requested = user.passwordResetChallenge?.requestedAt.getTime() ?? 0
    if (now - requested < emailCooldown) return

    const data = {
      tokenHash: tokenHash(token),
      requestedAt: new Date(now),
      expiresAt: new Date(now + resetMinutes * minute),
    }
    await tx.passwordResetChallenge.upsert({
      where: { userId: account.id },
      create: { userId: account.id, ...data },
      update: data,
    })
    return user.role
  })
  if (!recipient) return

  const link = new URL("/reset-password", config.webOrigin)
  if (recipient !== "USER") link.searchParams.set("portal", "workforce")
  // URL fragments stay in the browser, outside request URLs and referrers.
  link.hash = `token=${token}`
  await sendAccountEmail(config, {
    to: email,
    subject: "Reset your EXP Digital Solutions password",
    text: `Open this link within ${resetMinutes} minutes to set a new EXP Digital Solutions password:\n\n${link.href}\n\nIf you didn't request a reset, you can ignore this email.`,
  }).catch(() => {})
}

export async function resetPassword(token: unknown, password: unknown) {
  if (!authEmailEnabled())
    throw new HttpError(404, "Email recovery is unavailable")
  const invalidLink = new HttpError(
    400,
    "This reset link is invalid or expired",
  )
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw invalidLink
  assertStrongPassword(password, (message) => new HttpError(400, message))
  const prisma = getPrisma()
  if (!prisma) throw new HttpError(503, "Database unavailable")
  const hash = tokenHash(token)
  const challenge = await prisma.passwordResetChallenge.findUnique({
    where: { tokenHash: hash, expiresAt: { gt: new Date() } },
    select: { userId: true },
  })
  if (!challenge) throw invalidLink

  const { userId } = challenge
  const passwordHash = await hashPassword(password)
  await prisma.$transaction(async (tx) => {
    await lockSessionIssuance(tx, userId)
    await lockRows(tx, "User", userId)
    const now = new Date()
    const consumed = await tx.passwordResetChallenge.deleteMany({
      where: { userId, tokenHash: hash, expiresAt: { gt: now } },
    })
    if (consumed.count !== 1) throw invalidLink
    const user = await tx.user.findUnique({
      where: { id: userId, ...recoverableAccount },
      select: { emailVerifiedAt: true },
    })
    if (!user) throw invalidLink
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? now },
    })
    await revokeSessions(tx, userId)
  })
}
