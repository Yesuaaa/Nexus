import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { seedPg053 } from "./pg053-project-workspace.js"

export function pg055CalendarDay(add = 0) {
  return new Date(Date.now() + (8 + add * 24) * 3600000)
    .toISOString()
    .slice(0, 10)
}

export async function seedPg055(prisma: PrismaClient, prefix = "pg055-base") {
  const seed = await seedPg053(prisma, prefix)
  const pending = prefix + "-project-a-unassigned"
  const ids = [
    seed.assignedA.id,
    pending,
    ...[3, 4, 5, 6, 7].map((i) => prefix + "-p" + i),
  ]
  const client2 = await prisma.user.create({
    data: {
      id: prefix + "-client-2",
      email: prefix + "-client-2@example.test",
      fullName: "Synthetic Client Two",
      passwordHash: "test-only",
      role: "USER",
    },
  })
  await prisma.user.update({
    where: { id: seed.client.id },
    data: { fullName: "Synthetic Client One" },
  })
  const group = prefix + "-p3"
  await prisma.projectWorkspaceGroup.create({
    data: {
      id: group,
      name: "Synthetic shared workspace",
      clientId: seed.client.id,
      structure: "SEPARATE",
      createdById: seed.headA.id,
    },
  })
  const makeTask = (id: string, status: string, dueDate: string | null) => ({
    id,
    title: id,
    status,
    dueDate,
    role: "Reviewer",
  })
  const plan = (tasks: ReturnType<typeof makeTask>[]) => ({
    phases: [{ id: "phase", title: "Phase", tasks }],
  })
  const due = [
    pg055CalendarDay(-1),
    pg055CalendarDay(),
    pg055CalendarDay(14),
    pg055CalendarDay(15),
  ]
  const statuses = [
    "IN_PROGRESS",
    "ON_HOLD",
    "COMPLETED",
    "PLANNED",
    "PLANNED",
    "CANCELLED",
    "IN_PROGRESS",
  ] as const
  const plans = [
    plan([
      makeTask("a", "NOT_STARTED", due[0]),
      makeTask("b", "NOT_STARTED", due[1]),
      makeTask("c", "IN_PROGRESS", due[2]),
      makeTask("d", "DONE", due[1]),
    ]),
    plan([makeTask("e", "DONE", due[1]), makeTask("f", "NOT_STARTED", due[3])]),
    plan([makeTask("g", "DONE", null)]),
    plan([
      makeTask("invalid", "BROKEN", due[1]),
      makeTask("valid-but-in-invalid-plan", "DONE", due[1]),
    ]),
    { phases: [] },
    undefined,
    plan([]),
  ]
  for (const [index, id] of ids.entries()) {
    if (index >= 2)
      await seed.project(id, seed.departmentA.id, seed.serviceA.id, "PLANNED")
    await prisma.project.update({
      where: { id },
      data: {
        name: "Synthetic project " + (index + 1),
        status: statuses[index],
        clientId: [0, 1, 6].includes(index) ? seed.client.id : client2.id,
        workspaceGroupId: index < 2 ? group : null,
        workPlan: plans[index],
      },
    })
  }
  await prisma.project.update({
    where: { id: seed.assignedB.id },
    data: {
      status: "PLANNED",
      name: "Synthetic foreign project",
      workPlan: plan([makeTask("foreign-overdue", "NOT_STARTED", due[0])]),
    },
  })
  return { ...seed, ids, group, client2, due }
}

export const pg055BaseTotals = {
  totalProjects: 7,
  inProgress: 2,
  completed: 1,
  onHold: 1,
  planned: 2,
  cancelled: 1,
  workspaceGroups: 1,
  projectsWithTasks: 3,
  projectsWithoutTasks: 4,
  totalTasks: 7,
  completedTasks: 3,
  outstandingTasks: 4,
  upcomingTasks: 2,
  overdueTasks: 1,
}
