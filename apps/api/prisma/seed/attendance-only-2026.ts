import { spawnSync } from "node:child_process"
import { config } from "dotenv"
import pg from "pg"
import { hashPassword } from "../../src/features/auth/auth.password.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { seedShowcaseAttendance } from "./showcase-integrated-attendance.js"
import {
  assertShowcasePassword,
  showcaseId,
} from "../demo-seed/showcase-plan.js"

const database = "nexus_attendance_2026"
const password = process.env.SHOWCASE_PASSWORD
assertShowcasePassword(password)
const { parsed } = config({
  path: [".env.local", ".env"],
  quiet: true,
  processEnv: {},
})
const url = new URL(parsed?.DATABASE_URL || parsed?.DIRECT_URL || "")
if (
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !["127.0.0.1", "localhost"].includes(url.hostname) ||
  url.port !== "5433" ||
  url.pathname !== "/nexus_dev" ||
  !["", "?sslmode=disable"].includes(url.search)
)
  throw new Error("Expected the local PostgreSQL configuration on port 5433")
url.pathname = "/postgres"
const admin = new pg.Client({
  connectionString: url.href,
  connectionTimeoutMillis: 5000,
})
await admin.connect()
try {
  const existing = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [database],
  )
  if (!existing.rowCount)
    await admin.query('CREATE DATABASE "nexus_attendance_2026"')
} finally {
  await admin.end()
}
url.pathname = "/" + database
process.env.DATABASE_URL = url.href
process.env.DIRECT_URL = url.href
const migration = spawnSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  {
    stdio: "inherit",
  },
)
if (migration.error) throw migration.error
if (migration.status !== 0)
  throw new Error("Attendance database migration failed")

const prisma = getPrisma()!
try {
  const passwordHash = await hashPassword(password)
  const startDate = new Date("2026-01-01T00:00:00Z")
  const adminId = showcaseId("user", 1)
  await prisma.$transaction(
    async (tx) => {
      const [identity] = await tx.$queryRaw<
        { name: string }[]
      >`SELECT current_database() AS name`
      if (identity?.name !== database || (await tx.payrollRun.count())) {
        throw new Error(
          "Expected attendance-only database with no payroll runs",
        )
      }
      const users = await tx.user.count()
      if (users) {
        if (users !== 21 || (await tx.employee.count()) !== 20) {
          throw new Error("Unexpected existing attendance database records")
        }
        return
      }
      await tx.user.create({
        data: {
          id: adminId,
          email: "operations@showcase.invalid",
          fullName: "Attendance Test Administrator",
          role: "ADMIN",
          passwordHash,
        },
      })
      for (let index = 0; index < 20; index++) {
        const email = `team${index + 1}@showcase.invalid`
        const fullName = `Attendance Test Employee ${index + 1}`
        const employee = await tx.employee.create({
          data: {
            id: showcaseId("employee", index),
            employeeId: `ATT-${String(index + 1).padStart(3, "0")}`,
            email,
            fullName,
            startDate,
            user: {
              create: {
                id: showcaseId("user", index + 2),
                email,
                fullName,
                role: "STAFF",
                passwordHash,
              },
            },
          },
        })
        await tx.employeeCompensation.create({
          data: {
            id: showcaseId("compensation", index),
            employeeId: employee.id,
            payType: "HOURLY",
            baseRate: "250.00",
            currency: "PHP",
            effectiveFrom: startDate,
            createdById: adminId,
            changeReason: "Synthetic attendance test baseline",
          },
        })
      }
    },
    { timeout: 30_000 },
  )
  await seedShowcaseAttendance(prisma)
  console.log({
    database,
    employees: await prisma.employee.count(),
    sessions: await prisma.attendanceWorkSession.count(),
    payrollRuns: await prisma.payrollRun.count(),
    payrollPeriods: await prisma.payrollPeriod.count(),
    payslips: await prisma.payrollPayslip.count(),
    disbursementBatches: await prisma.payrollDisbursementBatch.count(),
  })
} finally {
  await disconnectPrisma()
}
