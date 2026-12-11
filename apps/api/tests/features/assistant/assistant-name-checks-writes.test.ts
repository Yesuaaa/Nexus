/*
 * The checks in assistant-name-checks.test.ts, for the write tools that don't
 * delete anything: pay, employee, department, account, message, service,
 * billing and leave cards. A card shows a name next to an id, so a real id
 * with another record's name must be refused before any card, and a lookup
 * that fails or is refused must refuse the card instead of skipping the check.
 */

import assert from "node:assert/strict"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { assistantTools } from "../../../src/features/assistant/assistant-tools.js"
import type { Args } from "../../../src/features/assistant/tools/kit.js"
import {
  startAssistantSmoke,
  type ToolRun,
} from "../../support/assistant-smoke.js"

const mismatch = /the id and name don't match/

function refused(result: ToolRun, pattern: RegExp) {
  assert.equal(
    result.status,
    0,
    `${result.tool.name} was not refused (${JSON.stringify(result.body)})`,
  )
  assert.match(result.problem ?? "", pattern)
}

type Schema = {
  type?: unknown
  enum?: readonly unknown[]
  items?: Schema
  properties?: Record<string, Schema>
  description?: string
}

/** A plausible value for a tool argument, never null. */
function example(schema: Schema, key = ""): unknown {
  if (schema.enum) return schema.enum.find((value) => value !== null)
  const type = Array.isArray(schema.type)
    ? schema.type.find((value) => value !== "null")
    : schema.type
  if (type === "object")
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([name, inner]) => [
        name,
        example(inner, name),
      ]),
    )
  if (type === "array") return [example(schema.items ?? {}, key)]
  if (type === "integer" || type === "number") return 1
  if (type === "boolean") return false
  if (schema.description?.includes("YYYY-MM-DD")) return "2026-11-28"
  if (/email/i.test(key)) return "someone@example.test"
  if (/ids?$/i.test(key) || /\bid\b/i.test(schema.description ?? ""))
    return "record-1"
  return "Sample"
}

test("a write card is refused when its lookup fails or is refused", async () => {
  const unchecked: string[] = []
  const neverLooked = new Set<string>()
  for (const tool of assistantTools.filter(({ kind }) => kind === "write")) {
    if (!tool.verify) {
      unchecked.push(tool.name)
      continue
    }
    for (const status of [403, 500]) {
      let lookups = 0
      const problem = await tool
        .verify(example(tool.parameters as Schema) as Args, () => {
          lookups += 1
          return Promise.resolve({ status, body: { error: "Refused" } })
        })
        .catch((error: unknown) => String(error))
      assert.ok(problem, `${tool.name} skipped its check on a ${status}`)
      if (!lookups) neverLooked.add(`${tool.name}: ${problem}`)
    }
  }
  assert.deepEqual([...neverLooked], [])
  // Only tools that name no existing record, or that can only touch the
  // signed-in person's own open shift or leave, may go without a re-check.
  assert.deepEqual(unchecked.sort(), [
    "add_payment_method",
    "clock_in_my_attendance",
    "clock_out_my_attendance",
    "create_attendance_policy",
    "create_department",
    "create_expense",
    "create_payroll_schedule_version",
    "create_project_showcase_entry",
    "end_my_attendance_break",
    "generate_payroll_periods",
    "mark_all_workflow_notifications_read",
    "request_my_attendance_adjustment",
    "start_my_attendance_break",
    "submit_my_leave_request",
    "update_payroll_preferences",
  ])
})

test(
  "Atlas refuses write cards whose id and name don't match",
  { timeout: 600_000 },
  async (t) => {
    const smoke = await startAssistantSmoke(t)
    const { prisma, ok, run } = smoke
    const passwordHash = smoke.users.ADMIN.passwordHash

    /** Runs `verify` the way the server does and returns the names shown. */
    const shown = async (name: string, input: Args) => {
      const tool = assistantTools.find((candidate) => candidate.name === name)
      const names: Record<string, string> = {}
      const problem = await tool?.verify?.(
        input,
        (path) => smoke.read("ADMIN", path),
        (key, value) => {
          names[key] = value
        },
      )
      assert.equal(problem, null)
      return names
    }

    const staff = async (fullName: string, email: string, code: string) => {
      const user = await prisma.user.create({
        data: { fullName, email, role: Role.STAFF, passwordHash },
      })
      const employee = await prisma.employee.create({
        data: { employeeId: code, fullName, email, userId: user.id },
      })
      return { user, employee }
    }
    const lara = await staff("Lara Dizon", "lara.writes@example.test", "EXP-W1")
    const miguel = await staff(
      "Miguel Abad",
      "miguel.writes@example.test",
      "EXP-W2",
    )

    await t.test("update_employee", async () => {
      const change = {
        fullName: null,
        email: null,
        contactNumber: null,
        position: "Video Editor",
        employmentType: null,
        status: null,
        departmentId: null,
        teamId: null,
        removeTeam: false,
      }
      const position = async () =>
        (
          await prisma.employee.findUniqueOrThrow({
            where: { id: lara.employee.id },
          })
        ).position
      const before = await position()
      const swapped = await run(
        "update_employee",
        {
          ...change,
          employeeId: lara.employee.id,
          employeeName: "Miguel Abad",
        },
        "ADMIN",
      )
      refused(swapped, mismatch)
      assert.match(swapped.problem ?? "", /Lara Dizon/)
      refused(
        await run(
          "update_employee",
          { ...change, employeeId: "missing", employeeName: "Lara Dizon" },
          "ADMIN",
        ),
        /no longer exists/,
      )
      assert.equal(await position(), before)
      await ok(
        "update_employee",
        { ...change, employeeId: lara.employee.id, employeeName: "Lara Dizon" },
        "ADMIN",
      )
      assert.equal(await position(), "Video Editor")
    })

    await t.test("departments and their new members", async () => {
      const department = await prisma.department.create({
        data: { name: "Writes Alpha" },
      })
      const members = {
        departmentId: department.id,
        userIds: [lara.user.id, miguel.user.id],
      }
      refused(
        await run(
          "add_department_members",
          { ...members, departmentName: "Existing Department" },
          "ADMIN",
        ),
        mismatch,
      )
      assert.ok(
        (
          await run(
            "add_department_members",
            {
              departmentId: department.id,
              departmentName: "Writes Alpha",
              userIds: ["missing"],
            },
            "ADMIN",
          )
        ).problem,
      )
      assert.equal(
        await prisma.employee.count({ where: { departmentId: department.id } }),
        0,
      )
      // The card names the people; the request still carries their ids.
      assert.equal(
        (
          await shown("add_department_members", {
            ...members,
            departmentName: "Writes Alpha",
          })
        ).userIds,
        "Lara Dizon, Miguel Abad",
      )
      await ok(
        "add_department_members",
        { ...members, departmentName: "Writes Alpha" },
        "ADMIN",
      )

      const rename = {
        departmentId: department.id,
        name: "Writes Beta",
        code: null,
        description: null,
        color: null,
        headUserId: null,
        removeHead: false,
      }
      refused(
        await run(
          "update_department",
          { ...rename, departmentName: "Existing Department" },
          "ADMIN",
        ),
        mismatch,
      )
      const head = await shown("update_department", {
        ...rename,
        departmentName: "Writes Alpha",
        name: null,
        headUserId: lara.user.id,
      })
      assert.deepEqual(Object.values(head), ["Lara Dizon"])
      await ok(
        "update_department",
        { ...rename, departmentName: "Writes Alpha" },
        "ADMIN",
      )
    })

    await t.test("update_service", async () => {
      const create = (name: string) =>
        prisma.service.create({
          data: {
            name,
            description: "A live offer",
            departments: { connect: { id: "existing-department" } },
          },
        })
      const reels = await create("Writes Reels")
      await create("Writes Stories")
      const tool = assistantTools.find(({ name }) => name === "update_service")
      const input = {
        ...(example(tool?.parameters as Schema) as Args),
        serviceId: reels.id,
        description: "A live offer",
        departmentIds: ["existing-department"],
        isActive: true,
      }
      refused(
        await run(
          "update_service",
          { ...input, currentName: null, name: "Writes Stories" },
          "ADMIN",
        ),
        mismatch,
      )
      refused(
        await run(
          "update_service",
          { ...input, currentName: "Writes Stories", name: "Writes Clips" },
          "ADMIN",
        ),
        mismatch,
      )
      assert.deepEqual(
        await shown("update_service", {
          ...input,
          currentName: "Writes Reels",
          name: "Writes Clips",
        }),
        {
          name: "Writes Clips (now: Writes Reels)",
          departmentIds: "Existing Department",
        },
      )
    })

    await t.test("update_expense", async () => {
      const create = async (description: string, reference: string) => {
        await ok(
          "create_expense",
          {
            description,
            category: "Software",
            amount: "120.00",
            expenseDate: "2026-11-28",
            vendor: null,
            reference,
            note: null,
          },
          "ADMIN",
        )
        return prisma.expense.findFirstOrThrow({ where: { reference } })
      }
      const canva = await create("Canva seat (writes)", "WRITES-1")
      await create("Notion seat (writes)", "WRITES-2")
      const input = {
        expenseId: canva.id,
        version: canva.version,
        category: "Software",
        amount: "150.00",
        expenseDate: "2026-11-28",
        vendor: null,
        reference: "WRITES-1",
        note: null,
      }
      refused(
        await run(
          "update_expense",
          {
            ...input,
            currentDescription: null,
            description: "Notion seat (writes)",
          },
          "ADMIN",
        ),
        mismatch,
      )
      await ok(
        "update_expense",
        {
          ...input,
          currentDescription: null,
          description: "Canva seat (writes)",
        },
        "ADMIN",
      )
      assert.equal(
        String(
          (
            await prisma.expense.findUniqueOrThrow({
              where: { id: canva.id },
            })
          ).amount,
        ),
        "150",
      )
    })

    await t.test("assign_attendance_policy", async () => {
      await ok(
        "create_attendance_policy",
        {
          name: "Writes Day Shift",
          timeZone: "Asia/Manila",
          scheduleMode: "FLEXIBLE",
          unpaidBreaksEnabled: false,
          overnightRequiresReview: false,
          days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
            weekday,
            isWorkingDay: weekday >= 1 && weekday <= 5,
            requiredMinutes: weekday >= 1 && weekday <= 5 ? 480 : null,
            scheduledStartMinute: null,
            scheduledEndMinute: null,
            scheduledUnpaidBreakMinutes: null,
          })),
        },
        "ADMIN",
      )
      const policy = await prisma.attendancePolicy.findFirstOrThrow({
        where: { name: "Writes Day Shift" },
      })
      const count = () =>
        prisma.attendancePolicyAssignment.count({
          where: { employeeId: lara.employee.id },
        })
      const before = await count()
      const input = { policyId: policy.id, effectiveFrom: "2027-01-04" }
      refused(
        await run(
          "assign_attendance_policy",
          {
            ...input,
            policyName: policy.name,
            employeeId: lara.employee.id,
            employeeName: "Miguel Abad",
          },
          "ADMIN",
        ),
        mismatch,
      )
      refused(
        await run(
          "assign_attendance_policy",
          {
            ...input,
            policyName: "Another Shift",
            employeeId: lara.employee.id,
            employeeName: "Lara Dizon",
          },
          "ADMIN",
        ),
        mismatch,
      )
      assert.equal(await count(), before)
    })

    await t.test("update_client_account", async () => {
      const client = (fullName: string, email: string) =>
        prisma.user.create({
          data: { fullName, email, role: Role.USER, passwordHash },
        })
      const harbor = await client("Harbor Writes", "harbor.writes@example.test")
      await client("Summit Writes", "summit.writes@example.test")
      refused(
        await run(
          "update_client_account",
          {
            clientId: harbor.id,
            clientName: "Summit Writes",
            fullName: "Harbor Works",
            email: "harbor.writes@example.test",
            contactNumber: "09171234567",
            isActive: true,
          },
          "SUPERADMIN",
        ),
        mismatch,
      )
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: harbor.id } }))
          .fullName,
        "Harbor Writes",
      )
    })

    await t.test("start_internal_conversation", async () => {
      const tool = assistantTools.find(
        ({ name }) => name === "start_internal_conversation",
      )
      const input = example(tool?.parameters as Schema) as Args
      const idKey = Object.keys(input).find((key) => /id$/i.test(key))
      const nameKey = Object.keys(input).find((key) => /name$/i.test(key))
      assert.ok(idKey && nameKey, JSON.stringify(input))
      const chats = await prisma.internalConversation.count()
      refused(
        await run(
          "start_internal_conversation",
          { ...input, [idKey]: lara.user.id, [nameKey]: "Miguel Abad" },
          "ADMIN",
        ),
        mismatch,
      )
      assert.equal(await prisma.internalConversation.count(), chats)
    })

    await t.test("update_user_account_details", async () => {
      const tool = assistantTools.find(
        ({ name }) => name === "update_user_account_details",
      )
      const input = example(tool?.parameters as Schema) as Args
      const idKey = Object.keys(input).find((key) => /id$/i.test(key))
      const nameKey = Object.keys(input).find(
        (key) => /name$/i.test(key) && key !== "fullName",
      )
      assert.ok(idKey && nameKey, JSON.stringify(input))
      refused(
        await run(
          "update_user_account_details",
          {
            ...input,
            [idKey]: lara.user.id,
            [nameKey]: "Miguel Abad",
            fullName: "Lara Dizon Reyes",
            email: "lara.writes@example.test",
            contactNumber: null,
          },
          "SUPERADMIN",
        ),
        mismatch,
      )
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: lara.user.id } }))
          .fullName,
        "Lara Dizon",
      )
    })
  },
)
