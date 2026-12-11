// Local account snapshot. Run from the repository root:
// pnpm --filter @nexus/api exec tsx prisma/seed/seed-local-accounts.ts
// Set LOCAL_ACCOUNT_SEED_DATABASE_URL and LOCAL_ACCOUNT_SEED_PASSWORD first.
import { randomBytes } from "node:crypto"
import { hashPassword } from "../../src/features/auth/auth.password.js"
import type { Role } from "../../src/generated/prisma/client.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from "../../src/shared/password-policy.js"

const accounts = [
  {
    id: "cmxhitzsp001168uzem9ejdi3",
    email: "admin2@nexus.test",
    fullName: "Local Admin The Second",
    position: "Admin",
    role: "ADMIN",
    isActive: true,
    accountDeletedAt: null,
  },
  {
    id: "cmxa6b9140001jsuzhc1904y9",
    email: "admin@nexus.test",
    fullName: "Local Admin",
    position: null,
    role: "ADMIN",
    isActive: true,
    accountDeletedAt: null,
  },
  {
    id: "cmxa6b94l0006jsuzokcj2gjg",
    email: "client@nexus.test",
    fullName: "Local Client",
    position: null,
    role: "USER",
    isActive: true,
    accountDeletedAt: null,
  },
  {
    id: "cmxa6b93i0004jsuzat7tf975",
    email: "head@nexus.test",
    fullName: "Local Department Head",
    position: null,
    role: "STAFF",
    isActive: true,
    accountDeletedAt: null,
  },
  {
    id: "cmxa6b92g0002jsuzsjai9gas",
    email: "staff@nexus.test",
    fullName: "Local Staff",
    position: null,
    role: "STAFF",
    isActive: true,
    accountDeletedAt: null,
  },
  {
    id: "cmxa6b8zt0000jsuz42god08r",
    email: "superadmin@nexus.test",
    fullName: "Local Superadmin",
    position: null,
    role: "SUPERADMIN",
    isActive: true,
    accountDeletedAt: null,
  },
] satisfies Array<{
  id: string
  email: string
  fullName: string | null
  position: string | null
  role: Role
  isActive: boolean
  accountDeletedAt: string | null
}>

async function main() {
  const connection = process.env.LOCAL_ACCOUNT_SEED_DATABASE_URL
  const url = new URL(connection ?? "")
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.searchParams.has("host") ||
    url.searchParams.has("hostaddr")
  ) {
    throw new Error(
      "LOCAL_ACCOUNT_SEED_DATABASE_URL must point to local PostgreSQL.",
    )
  }

  const password = process.env.LOCAL_ACCOUNT_SEED_PASSWORD
  if (!isStrongPassword(password)) throw new Error(PASSWORD_POLICY_MESSAGE)

  process.env.DATABASE_URL = url.toString()
  const prisma = getPrisma()
  if (!prisma) throw new Error("Could not initialize the database client.")

  const data = await Promise.all(
    accounts.map(async (account) => ({
      ...account,
      accountDeletedAt: account.accountDeletedAt
        ? new Date(account.accountDeletedAt)
        : null,
      passwordHash: await hashPassword(
        account.isActive && !account.accountDeletedAt
          ? password
          : randomBytes(32).toString("hex"),
      ),
    })),
  )
  const { count } = await prisma.user.createMany({ data, skipDuplicates: true })
  console.log(
    `Created ${count} accounts. Skipped ${accounts.length - count} existing accounts.`,
  )
}

void main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Account seed failed.",
    )
    process.exitCode = 1
  })
  .finally(disconnectPrisma)
