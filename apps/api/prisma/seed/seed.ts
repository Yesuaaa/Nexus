import "dotenv/config"
import { Role } from "../../src/generated/prisma/client.js"
import {
  hashPassword,
  validPassword,
} from "../../src/features/auth/auth.password.js"
import { normalizedEmail } from "../../src/shared/validation.js"
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from "../../src/shared/password-policy.js"
import { getPrisma } from "../../src/lib/db.js"
import { assertDevSeedTarget, seedDevAccounts } from "./dev-accounts.js"
import { CATALOG_SERVICES, seedServiceCatalog } from "./service-catalog.js"

async function seedSuperadmin(
  prisma: NonNullable<ReturnType<typeof getPrisma>>,
) {
  const existingSuperadmin = await prisma.user.findFirst({
    where: { role: Role.SUPERADMIN },
    select: { id: true },
  })
  if (existingSuperadmin) {
    console.log("A Superadmin already exists; seed skipped")
    return
  }

  const email = normalizedEmail(process.env.BOOTSTRAP_EMAIL)
  const password = process.env.BOOTSTRAP_PASSWORD
  if (!email || !validPassword(password)) {
    throw new Error(
      "Set BOOTSTRAP_EMAIL and BOOTSTRAP_PASSWORD (at least 12 characters) to seed the first Superadmin",
    )
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    throw new Error(
      "The bootstrap email already belongs to an account; use a new email",
    )
  }

  await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      role: Role.SUPERADMIN,
    },
  })
  console.log(`Created Superadmin: ${email}`)
}

async function seedAdmin(prisma: NonNullable<ReturnType<typeof getPrisma>>) {
  const emailValue = process.env.ADMIN_BOOTSTRAP_EMAIL
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
  if (!emailValue && !password) return

  const email = normalizedEmail(emailValue)
  if (!email || !validPassword(password)) {
    throw new Error(
      "Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (at least 12 characters) to seed an Admin",
    )
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { role: true },
  })
  if (existing) {
    if (existing.role !== Role.ADMIN) {
      throw new Error("The Admin bootstrap email belongs to another role")
    }
    console.log(`Admin already exists: ${email}; seed skipped`)
    return
  }

  await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      role: Role.ADMIN,
    },
  })
  console.log(`Created Admin: ${email}`)
}

async function main() {
  const devAccountsOnly = process.argv.includes("--dev-accounts")
  if (devAccountsOnly) assertDevSeedTarget(process.env)
  const prisma = getPrisma()
  if (!prisma) throw new Error("Set DATABASE_URL before seeding")
  // Kept for existing scripts: the catalog now is the former additional set.
  const catalogDepartmentsOnly = process.argv.includes("--additional-services")
  const servicesOnly =
    catalogDepartmentsOnly || process.argv.includes("--services-only")

  try {
    if (devAccountsOnly) {
      const password = process.env.DEV_SEED_PASSWORD
      if (!isStrongPassword(password)) {
        throw new Error(`Set DEV_SEED_PASSWORD. ${PASSWORD_POLICY_MESSAGE}`)
      }
      await seedDevAccounts(prisma, password)
      console.log("Development accounts ready: SUPERADMIN, ADMIN, STAFF, USER")
      return
    }
    if (!servicesOnly) {
      await seedSuperadmin(prisma)
      await seedAdmin(prisma)
    }
    const created = await seedServiceCatalog(prisma, { catalogDepartmentsOnly })
    console.log(
      created
        ? `Created ${created} of ${CATALOG_SERVICES.length} catalog services`
        : "The service catalog is already set up; services were left unchanged",
    )
  } finally {
    await prisma.$disconnect()
  }
}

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
