import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"

test(
  "native PostgreSQL protects employee and account application writers",
  { timeout: 120_000 },
  async () => {
    const url = process.env.EMPLOYEE_SOURCE_LOCK_NATIVE_URL
    assert.match(
      url ?? "",
      /^postgresql:\/\/postgres@127\.0\.0\.1:55441\/source_utf8(?:_\d+)?$/,
    )
    const pool = new pg.Pool({
      connectionString: url,
      options: "-c timezone=UTC",
      max: 4,
    })
    const holder = await pool.connect()
    const oldUrl = process.env.DATABASE_URL
    const oldSecret = process.env.JWT_SECRET
    let server: Awaited<ReturnType<typeof listen>>["server"] | undefined
    try {
      const location = await holder.query<{ directory: string }>(
        "SELECT current_setting('data_directory') AS directory",
      )
      assert.match(
        location.rows[0]!.directory.replaceAll("\\", "/"),
        /\/\.test-build\/phase426c2-disposable$/,
      )
      assert.equal(
        (
          await holder.query(
            "SELECT to_regclass('public.\"Employee\"') AS existing",
          )
        ).rows[0].existing,
        null,
      )
      for (const name of await migrationNames())
        await holder.query(await readMigration(name))
      process.env.DATABASE_URL = url
      process.env.JWT_SECRET = randomBytes(32).toString("base64url")
      const prisma = getPrisma()!
      const admin = await prisma.user.create({
        data: {
          id: "source-admin",
          role: "SUPERADMIN",
          email: "source-admin@synthetic.invalid",
          fullName: "Synthetic Admin",
          passwordHash: "synthetic",
        },
      })
      const staff = await prisma.user.create({
        data: {
          id: "source-staff",
          role: "STAFF",
          email: "source-staff@synthetic.invalid",
          fullName: "Synthetic Staff",
          passwordHash: "synthetic",
        },
      })
      await prisma.employee.create({
        data: {
          id: "source-employee",
          employeeId: "SOURCE-EMP",
          fullName: "Synthetic Staff",
          userId: staff.id,
          employmentType: "FULL_TIME",
          startDate: new Date("2026-01-01"),
        },
      })
      const policy = await prisma.attendancePolicy.create({
        data: {
          name: "Synthetic source lock schedule",
          timeZone: "Asia/Manila",
          days: {
            create: Array.from({ length: 7 }, (_, weekday) => ({
              weekday,
              isWorkingDay: true,
              requiredMinutes: 480,
            })),
          },
        },
      })
      await prisma.attendancePolicyAssignment.create({
        data: {
          employeeId: "source-employee",
          policyId: policy.id,
          effectiveFrom: new Date("2026-01-01"),
        },
      })
      const legacy = await prisma.user.create({
        data: {
          id: "source-legacy",
          role: "STAFF",
          email: "source-legacy@synthetic.invalid",
          fullName: "Synthetic Legacy",
          passwordHash: "synthetic",
        },
      })
      const head = await prisma.user.create({
        data: {
          id: "source-head",
          role: "STAFF",
          email: "source-head@synthetic.invalid",
          fullName: "Synthetic Head",
          passwordHash: "synthetic",
        },
      })
      await prisma.employee.create({
        data: {
          id: "source-head-employee",
          employeeId: "SOURCE-HEAD",
          fullName: "Synthetic Head",
          userId: head.id,
          status: "ACTIVE",
          startDate: new Date("2026-01-01"),
        },
      })
      const second = await prisma.user.create({
        data: {
          id: "source-staff2",
          role: "STAFF",
          email: "source-staff2@synthetic.invalid",
          fullName: "Synthetic Other",
          passwordHash: "synthetic",
        },
      })
      await prisma.employee.create({
        data: {
          id: "source-employee2",
          employeeId: "SOURCE-EMP2",
          fullName: "Synthetic Other",
          userId: second.id,
          startDate: new Date("2026-01-01"),
        },
      })
      await prisma.department.create({
        data: { id: "source-department", name: "Synthetic Department" },
      })
      const { token } = await issueSession(admin)
      const staffToken = (await issueSession(staff)).token
      const listening = await listen(createApp())
      server = listening.server
      const request = (path: string, method: string, body: unknown) =>
        fetch(`${listening.origin}/api${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        })
      const clockIn = await fetch(
        `${listening.origin}/api/attendance/me/clock-in`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${staffToken}`,
            "Content-Type": "application/json",
          },
          body: "{}",
        },
      )
      assert.equal(clockIn.status, 201, await clockIn.text())
      const shift = await prisma.attendanceWorkSession.findFirstOrThrow({
        where: { employeeId: "source-employee", endedAt: null },
      })
      async function blockedWrite(path: string, method: string, body: unknown) {
        await holder.query("BEGIN")
        await holder.query('LOCK TABLE "PayrollPremiumPolicy" IN SHARE MODE')
        const pending = request(path, method, body)
        try {
          let waiting = false
          for (let attempt = 0; attempt < 40 && !waiting; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 50))
            const result = await pool.query(
              "SELECT 1 FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND wait_event_type = 'Lock' AND query LIKE '%LOCK TABLE %PayrollPremiumPolicy%ROW EXCLUSIVE%' LIMIT 1",
            )
            waiting = result.rowCount === 1
          }
          assert.equal(waiting, true, `source writer did not wait: ${path}`)
        } finally {
          await holder.query("COMMIT")
        }
        const response = await pending
        assert.equal(
          response.ok,
          true,
          `${path}: ${response.status} ${await response.text()}`,
        )
      }
      await holder.query("BEGIN")
      await holder.query('LOCK TABLE "PayrollPremiumPolicy" IN SHARE MODE')
      let profileResponse: Response | undefined
      try {
        profileResponse = await Promise.race([
          request("/employees/source-employee", "PUT", {
            fullName: "Synthetic Renamed",
          }),
          new Promise<never>((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new Error("Profile-only edit waited for payroll source lock"),
                ),
              3000,
            ),
          ),
        ])
      } finally {
        await holder.query("COMMIT")
      }
      assert.equal(
        profileResponse.ok,
        true,
        `profile update: ${profileResponse.status}`,
      )
      await blockedWrite("/employees/source-employee", "PUT", {
        employmentType: "PART_TIME",
      })
      assert.equal(
        (
          await prisma.employee.findUniqueOrThrow({
            where: { id: "source-employee" },
          })
        ).employmentType,
        "PART_TIME",
      )
      await blockedWrite("/employees/source-employee/account/status", "PATCH", {
        isActive: false,
      })
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: staff.id } }))
          .isActive,
        false,
      )
      assert.ok(
        (
          await prisma.attendanceWorkSession.findUniqueOrThrow({
            where: { id: shift.id },
          })
        ).suspendedAt,
      )
      await blockedWrite("/users/source-staff2/status", "PATCH", {
        isActive: false,
      })
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: second.id } }))
          .isActive,
        false,
      )
      await blockedWrite("/departments/source-department/members", "POST", {
        userIds: [legacy.id],
      })
      assert.ok(
        await prisma.employee.findUnique({ where: { userId: legacy.id } }),
      )
      await blockedWrite("/departments", "POST", {
        name: "Synthetic Headed",
        headId: head.id,
      })
      assert.ok(
        await prisma.employee.findUnique({ where: { userId: head.id } }),
      )
    } finally {
      if (server) await closeServer(server)
      await disconnectPrisma()
      if (oldUrl === undefined) delete process.env.DATABASE_URL
      else process.env.DATABASE_URL = oldUrl
      if (oldSecret === undefined) delete process.env.JWT_SECRET
      else process.env.JWT_SECRET = oldSecret
      holder.release()
      await pool.end()
    }
  },
)
