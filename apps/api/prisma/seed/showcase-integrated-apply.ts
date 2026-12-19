import { getPrisma } from "../../src/lib/db.js"
import { bootstrapShowcase } from "../demo-seed/showcase-phase2-foundation.js"
import { seedShowcaseClientCatalog } from "./showcase-client-catalog.js"
import { showcaseId } from "../demo-seed/showcase-plan.js"
import { assertShowcaseRealtimeDisabled } from "../demo-seed/showcase-realtime.js"

const backupOversightEmail = "oversight.backup@showcase.invalid"

/** Shared apply path. The CLI separately restricts deployable database targets. */
export async function applyIntegratedShowcase(
  password: string,
  database: string,
  december2026 = false,
) {
  const prisma = getPrisma()
  if (!prisma) throw new Error("Database configuration is required")
  const fresh = await prisma.$transaction(async (tx) => {
    const [identity] = await tx.$queryRaw<
      { name: string }[]
    >`SELECT current_database() AS name`
    if (identity?.name !== database)
      throw new Error(
        "The connected database differs from the confirmed target",
      )
    await assertShowcaseRealtimeDisabled(tx)
    const users = await tx.user.findMany({
      select: { id: true, email: true },
    })
    const allowedIds = new Set([
      "showcase-bootstrap-head",
      ...Array.from({ length: 34 }, (_, i) => showcaseId("user", i)),
    ])
    if (
      users.some(
        ({ id, email }) =>
          !allowedIds.has(id) &&
          email !== "payroll.reviewer@showcase.invalid" &&
          email !== backupOversightEmail,
      )
    )
      throw new Error(
        "This database contains accounts outside the integrated showcase fixture",
      )
    if (
      users.length &&
      !users.some(({ id }) => id === "showcase-bootstrap-head")
    )
      throw new Error(
        "Start with an empty migrated nexus_showcase database for the integrated fixture",
      )
    return users.length === 0
  })
  if (fresh) await bootstrapShowcase(prisma, password)
  const { seedShowcase } = await import("../demo-seed/showcase-core.js")
  const { seedShowcaseAttendance } =
    await import("./showcase-integrated-attendance.js")
  const { applyPayrollDashboard } =
    await import("../demo-seed/showcase-payroll-dashboard.js")
  const fixtureDate = december2026
    ? new Date("2027-01-12T00:00:00Z")
    : new Date()
  const billing = await seedShowcase(prisma, password, fixtureDate, "HOURLY")
  await seedShowcaseClientCatalog(prisma)
  await prisma.$transaction(async (tx) => {
    const primary = await tx.user.findUniqueOrThrow({
      where: { email: "oversight@showcase.invalid" },
      select: { passwordHash: true },
    })
    const backup = await tx.user.upsert({
      where: { email: backupOversightEmail },
      create: {
        email: backupOversightEmail,
        fullName: "Showcase Backup Superadmin",
        role: "SUPERADMIN",
        passwordHash: primary.passwordHash,
      },
      update: {},
    })
    if (
      backup.role !== "SUPERADMIN" ||
      !backup.isActive ||
      backup.accountDeletedAt ||
      backup.passwordHash !== primary.passwordHash
    )
      throw new Error(
        "The existing backup showcase superadmin differs from the fixture",
      )
  })
  const attendance = await seedShowcaseAttendance(prisma)
  const payroll = await applyPayrollDashboard(
    password,
    database,
    false,
    true,
    december2026,
  )
  const accounts = await prisma.user.findMany({
    where: {
      email: { endsWith: "@showcase.invalid" },
      isActive: true,
      accountDeletedAt: null,
    },
    select: { email: true, role: true },
    orderBy: [{ role: "asc" }, { email: "asc" }],
  })
  return { accounts, billing, attendance, payroll }
}
