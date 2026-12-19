import { pathToFileURL } from "node:url"
import {
  hashPassword,
  validPassword,
} from "../../src/features/auth/auth.password.js"
import { Role, type PrismaClient } from "../../src/generated/prisma/client.js"
import { getPrisma } from "../../src/lib/db.js"
import { normalizedEmail } from "../../src/shared/validation.js"

async function seedSuperadmin(
  prisma: PrismaClient,
  emailValue: string | undefined,
  password: string | undefined,
) {
  return prisma.$transaction(
    async (tx) => {
      const existingSuperadmin = await tx.user.findFirst({
        where: { role: Role.SUPERADMIN },
        select: { id: true },
      })
      if (existingSuperadmin) return null

      const email = normalizedEmail(emailValue)
      if (!email || !validPassword(password)) {
        throw new Error(
          "Set BOOTSTRAP_EMAIL and BOOTSTRAP_PASSWORD (at least 12 characters) to seed the first Superadmin",
        )
      }
      if (
        await tx.user.findUnique({ where: { email }, select: { id: true } })
      ) {
        throw new Error(
          "The bootstrap email already belongs to an account; use a new email",
        )
      }

      return tx.user.create({
        data: {
          email,
          passwordHash: await hashPassword(password),
          role: Role.SUPERADMIN,
        },
        select: { email: true },
      })
    },
    { isolationLevel: "Serializable" },
  )
}

async function main() {
  if (process.argv.length > 2) {
    throw new Error(
      "The seed takes no arguments and creates only the first Superadmin",
    )
  }
  await import("dotenv/config")

  const prisma = getPrisma()
  if (!prisma) throw new Error("Set DATABASE_URL before seeding")

  try {
    const admin = await seedSuperadmin(
      prisma,
      process.env.BOOTSTRAP_EMAIL,
      process.env.BOOTSTRAP_PASSWORD,
    )
    console.log(
      admin
        ? `Created Superadmin: ${admin.email}`
        : "A Superadmin already exists; seed skipped",
    )
  } finally {
    await prisma.$disconnect()
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    if (
      error instanceof Error &&
      /self-signed certificate in certificate chain|unable to get local issuer certificate/i.test(
        error.message,
      )
    ) {
      console.error(
        "Database TLS certificate is not trusted. Download the database CA certificate from Supabase Database Settings > SSL Configuration, then set sslmode=verify-full and sslrootcert in DATABASE_URL. See README.md.",
      )
    } else {
      console.error(error)
    }
    process.exitCode = 1
  })
}
