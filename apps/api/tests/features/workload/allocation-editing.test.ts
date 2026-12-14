import assert from "node:assert/strict"
import { test } from "node:test"
import type { ProjectStatus } from "../../../src/generated/prisma/client.js"
import { actor, on, seedWorkload } from "../../support/pg044-workload.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "editing an allocation keeps its earlier weeks and works while a project is on hold",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const seed = await seedWorkload(prisma)
    const other = await prisma.employee.create({
      data: {
        employeeId: "ALLOCATION-OTHER",
        fullName: "Bob",
        userId: (await actor(prisma, "Bob", "STAFF")).user.id,
        departmentId: seed.department.id,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Allocation service", description: "Synthetic" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: seed.client.user.id,
        serviceId: service.id,
        title: "Allocation editing",
        acceptedDepartmentId: seed.department.id,
        workflow: { create: { state: "ACTIVE_PROJECT" } },
      },
    })
    const project = await prisma.project.create({
      data: {
        clientId: seed.client.user.id,
        requestId: request.id,
        name: "Allocation editing",
        status: "IN_PROGRESS",
      },
    })
    const where = {
      projectId_employeeId: {
        projectId: project.id,
        employeeId: seed.staff.id,
      },
    }
    // Staff added from the Team tab have no hours or dates yet.
    await prisma.projectStaff.create({
      data: { ...where.projectId_employeeId, approvedById: seed.head.user.id },
    })
    const allocate = async (input: Record<string, unknown>) => {
      const response = await fetch(`${base}/workload/assignment`, {
        method: "PUT",
        headers: {
          authorization: `Bearer ${seed.head.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          employeeId: seed.staff.id,
          projectId: project.id,
          weeklyHours: 20,
          week: "2026-11-23",
          endDate: "2026-12-31",
          ...input,
        }),
      })
      return [response.status, await response.text()] as const
    }
    const saved = async () => {
      const row = await prisma.projectStaff.findUniqueOrThrow({ where })
      return [
        row.weeklyHours,
        row.allocationStart?.toISOString().slice(0, 10) ?? null,
        row.allocationEnd?.toISOString().slice(0, 10) ?? null,
      ]
    }

    assert.equal((await allocate({}))[0], 200)
    assert.deepEqual(await saved(), [20, null, "2026-12-31"])

    await prisma.projectStaff.update({
      where,
      data: { allocationStart: on("2026-11-09") },
    })
    assert.equal((await allocate({ weeklyHours: 12 }))[0], 200)
    assert.deepEqual(await saved(), [12, "2026-11-09", "2026-12-31"])

    // An allocation that already ended starts again from the chosen week.
    await prisma.projectStaff.update({
      where,
      data: { allocationEnd: on("2026-11-15") },
    })
    assert.equal((await allocate({}))[0], 200)
    assert.deepEqual(await saved(), [20, "2026-11-23", "2026-12-31"])

    // Only one period fits, so planning a later one asks before the weeks that
    // are still ahead disappear.
    const year = new Date().getUTCFullYear() + 1
    await prisma.projectStaff.update({
      where,
      data: {
        allocationStart: on(`${year}-03-01`),
        allocationEnd: on(`${year}-03-31`),
      },
    })
    const ahead = [20, `${year}-03-01`, `${year}-03-31`]
    const monday = new Date(Date.UTC(year, 5, 1))
    monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7))
    const later = {
      weeklyHours: 10,
      week: monday.toISOString().slice(0, 10),
      endDate: `${year}-06-30`,
    }
    const [status, body] = await allocate(later)
    assert.equal(status, 409)
    const refusal = JSON.parse(body) as { code: string; error: string }
    assert.equal(refusal.code, "ALLOCATION_REPLACED")
    assert.match(
      refusal.error,
      new RegExp(`20 hours .* Mar 1, ${year} to Mar 31`),
    )
    assert.deepEqual(await saved(), ahead)
    assert.equal((await allocate({ ...later, replaceCurrent: true }))[0], 200)
    assert.deepEqual(await saved(), [10, later.week, later.endDate])
    await prisma.projectStaff.update({
      where,
      data: {
        weeklyHours: 20,
        allocationStart: on("2026-11-23"),
        allocationEnd: on("2026-12-31"),
      },
    })

    const setStatus = (status: ProjectStatus) =>
      prisma.project.update({ where: { id: project.id }, data: { status } })
    await setStatus("ON_HOLD")
    assert.equal((await allocate({ weeklyHours: 8 }))[0], 200)
    assert.deepEqual(await saved(), [8, "2026-11-23", "2026-12-31"])
    // Nobody new joins while the project is on hold.
    for (const input of [
      { employeeId: other.id },
      { employeeId: other.id, previousEmployeeId: seed.staff.id },
    ])
      assert.deepEqual(await allocate(input), [
        409,
        JSON.stringify({
          error: "Service must be authorized before allocating staff",
        }),
      ])
    await setStatus("COMPLETED")
    assert.equal((await allocate({ weeklyHours: 4 }))[0], 409)
    assert.deepEqual(await saved(), [8, "2026-11-23", "2026-12-31"])
    assert.equal(
      await prisma.projectStaff.count({ where: { projectId: project.id } }),
      1,
    )
  },
)
