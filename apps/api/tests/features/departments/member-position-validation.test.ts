import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { validateDepartmentMemberUpdateInput } from "../../../src/features/departments/departments.schema.js"
import { validateEmployeeInput } from "../../../src/features/employees/employees.schema.js"
import type { Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"

const positionError =
  "Position must include a letter and use only letters, numbers, spaces, and . , : ' & / ( ) + # _ - – —"

test("department member positions follow the employee job-title rule", () => {
  for (const position of [
    "Senior Analyst",
    "UI/UX Designer",
    "C++ Developer",
    "R&D Lead",
    "Sr. Software Engineer (Backend)",
    "Head of Sales, APAC",
    "Engineer II – Platform",
    "Engineer — Platform",
    "Engineer: Platform",
    "QA_Lead",
    "Engineer Ⅱ",
    "Lead #2",
    "O’Brien's Assistant",
  ]) {
    // The "Edit member details" drawer resends the position with a team change.
    assert.deepEqual(
      validateDepartmentMemberUpdateInput({ position, teamId: "team-1" }),
      { value: { position, teamId: "team-1" } },
      position,
    )
    // Whatever Employee Management saves, Department Management accepts.
    assert.equal("value" in validateEmployeeInput({ position }, true), true)
  }

  for (const position of [
    "123",
    "--",
    "Ⅱ Ⅲ",
    "Dev@Ops",
    "Lead; Ops",
    "Lead!",
  ]) {
    assert.deepEqual(
      validateDepartmentMemberUpdateInput({ position }),
      { error: positionError },
      position,
    )
    assert.equal("error" in validateEmployeeInput({ position }, true), true)
  }

  assert.deepEqual(
    validateDepartmentMemberUpdateInput({ position: "  UI/UX Designer  " }),
    { value: { position: "UI/UX Designer", teamId: undefined } },
  )
  assert.deepEqual(validateDepartmentMemberUpdateInput({ position: "   " }), {
    value: { position: null, teamId: undefined },
  })
  for (const position of ["A", "A".repeat(101)])
    assert.deepEqual(validateDepartmentMemberUpdateInput({ position }), {
      error: "Position must be between 2 and 100 characters",
    })
})

test(
  "a member whose job title has symbols can have their team changed",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const account = (id: string, role: Role) =>
      prisma.user.create({
        data: {
          id,
          role,
          email: `${id}@member-position.test`,
          fullName: "Member Position",
          passwordHash: "test-only",
        },
      })
    const { token } = await issueSession(await account("hr-admin", "ADMIN"))
    await prisma.department.create({ data: { id: "design", name: "Design" } })
    await prisma.team.create({
      data: { id: "product", name: "Product", departmentId: "design" },
    })
    await account("designer", "STAFF")
    await prisma.user.update({
      where: { id: "designer" },
      data: { departmentId: "design", position: "UI/UX Designer" },
    })
    await prisma.employee.create({
      data: {
        id: "hr-designer",
        employeeId: "EXP-DESIGNER",
        userId: "designer",
        departmentId: "design",
        fullName: "Member Position",
        position: "UI/UX Designer",
      },
    })

    const patch = (body: object) =>
      fetch(`${base}/departments/design/members/hr-designer`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const moved = await patch({ position: "UI/UX Designer", teamId: "product" })
    assert.equal(moved.status, 200, await moved.clone().text())
    const renamed = await patch({
      position: "Engineer II – Platform",
      teamId: "product",
    })
    assert.equal(renamed.status, 200, await renamed.clone().text())
    assert.deepEqual(
      await prisma.employee.findUniqueOrThrow({
        where: { id: "hr-designer" },
        select: { teamId: true, position: true },
      }),
      { teamId: "product", position: "Engineer II – Platform" },
    )

    const refused = await patch({ position: "Dev@Ops", teamId: null })
    assert.equal(refused.status, 400)
    assert.deepEqual(await refused.json(), { error: positionError })
    assert.equal(
      (
        await prisma.employee.findUniqueOrThrow({
          where: { id: "hr-designer" },
        })
      ).teamId,
      "product",
    )
  },
)
