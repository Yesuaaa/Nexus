import { randomUUID } from "node:crypto"
import { Router } from "express"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { requirePermission } from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import {
  encryptPayrollDestination,
  requirePayrollDestinationEncryption,
} from "./payroll-destination-encryption.js"

export const staffDestinationsRouter = Router()
export const adminDestinationsRouter = Router()

const testDestinations = {
  GCASH_TEST: { channel: "PH_GCASH", identifier: "TEST-GCASH-0001" },
  BPI_TEST: { channel: "PH_BPI", identifier: "TEST-BPI-0001" },
} as const

const destinationSelect = {
  id: true,
  employeeId: true,
  channel: true,
  environment: true,
  holderName: true,
  masked: true,
  status: true,
  submittedBy: true,
  reviewedBy: true,
  reviewedAt: true,
  reason: true,
  createdAt: true,
  updatedAt: true,
} as const

function testRegistrationAvailable() {
  return ["development", "test"].includes(process.env.NODE_ENV ?? "")
}

async function employeeFor(userId: string) {
  const employee = await getPrisma()!.employee.findUnique({ where: { userId } })
  if (!employee) fail(403, "An employee account is required")
  return employee
}

staffDestinationsRouter.use((_request, response, next) => {
  response.set("Cache-Control", "private, no-store")
  next()
})

staffDestinationsRouter.use("/destinations", (_request, _response, next) => {
  requirePayrollDestinationEncryption()
  next()
})

adminDestinationsRouter.use(
  "/disbursements/destinations",
  (_request, _response, next) => {
    requirePayrollDestinationEncryption()
    next()
  },
)

staffDestinationsRouter.get("/destinations", async (request, response) => {
  const employee = await employeeFor(request.auth!.user.id)
  const destinations = await getPrisma()!.payrollEmployeeDestination.findMany({
    where: { employeeId: employee.id },
    select: destinationSelect,
    orderBy: { createdAt: "desc" },
  })
  response.json({
    destinations,
    testRegistrationAvailable: testRegistrationAvailable(),
  })
})

staffDestinationsRouter.post("/destinations", async (request, response) => {
  const employee = await employeeFor(request.auth!.user.id)
  if (!testRegistrationAvailable()) {
    fail(403, "Destination registration is unavailable in this environment")
  }
  const { channel, holderName, identifier, environment } = readDestination(
    request.body,
  )
  const id = randomUUID()
  const encrypted = encryptPayrollDestination(identifier, employee.id, id)
  const destination = await getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${employee.id}))`
    const pending = await tx.payrollEmployeeDestination.findFirst({
      where: {
        employeeId: employee.id,
        environment,
        status: { in: ["DRAFT", "PENDING"] },
      },
    })
    if (pending) fail(409, "A destination is already awaiting review")
    const created = await tx.payrollEmployeeDestination.create({
      data: {
        id,
        employeeId: employee.id,
        channel,
        environment,
        holderName,
        masked: `•••• ${identifier.slice(-4)}`,
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        tag: encrypted.tag,
        keyVersion: encrypted.version,
        status: "DRAFT",
        submittedBy: request.auth!.user.id,
      },
      select: destinationSelect,
    })
    await tx.payrollDestinationEvent.create({
      data: {
        destinationId: id,
        employeeId: employee.id,
        actorId: request.auth!.user.id,
        action: "CREATED",
      },
    })
    return created
  })
  response.status(201).json({ destination })
})

function readDestination(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    fail(400, "Enter payout destination details")
  const input = body as Record<string, unknown>
  if (input.environment === "REAL") {
    fail(403, "Real payout destinations are unavailable")
  }
  const { fixture, testReference = "0001", holderName = "Payroll test" } = input
  if (
    typeof fixture !== "string" ||
    !Object.hasOwn(testDestinations, fixture) ||
    typeof testReference !== "string" ||
    !/^\d{4}$/.test(testReference) ||
    typeof holderName !== "string" ||
    (input.holderName !== undefined &&
      !/^Test [\p{L}][\p{L} .'-]{0,54}$/iu.test(holderName.trim())) ||
    Object.keys(input).some(
      (key) => !["fixture", "testReference", "holderName"].includes(key),
    )
  )
    fail(400, "Choose an available test destination")
  const selected = testDestinations[fixture as keyof typeof testDestinations]
  return {
    channel: selected.channel,
    holderName: holderName.trim(),
    identifier: selected.identifier.replace(/0001$/, testReference),
    environment: "XENDIT_TEST",
  }
}

staffDestinationsRouter.post(
  "/destinations/:id/submit",
  async (request, response) => {
    if (!testRegistrationAvailable()) {
      fail(403, "Test destinations are unavailable")
    }
    const employee = await employeeFor(request.auth!.user.id)
    const destination = await getPrisma()!.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${employee.id}))`
      const record = await tx.payrollEmployeeDestination.findFirst({
        where: { id: String(request.params.id), employeeId: employee.id },
      })
      if (!record) fail(404, "Destination not found")
      if (record.status !== "DRAFT") fail(409, "Destination is not a draft")
      const updated = await tx.payrollEmployeeDestination.update({
        where: { id: record.id },
        data: { status: "PENDING" },
        select: destinationSelect,
      })
      await tx.payrollDestinationEvent.create({
        data: {
          destinationId: record.id,
          employeeId: employee.id,
          actorId: request.auth!.user.id,
          action: "SUBMITTED",
        },
      })
      return updated
    })
    response.json({ destination })
  },
)

staffDestinationsRouter.post(
  "/destinations/:id/withdraw",
  async (request, response) => {
    const employee = await employeeFor(request.auth!.user.id)
    const destination = await getPrisma()!.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${employee.id}))`
      const record = await tx.payrollEmployeeDestination.findFirst({
        where: { id: String(request.params.id), employeeId: employee.id },
      })
      if (!record) fail(404, "Destination not found")
      if (!["DRAFT", "PENDING", "APPROVED"].includes(record.status))
        fail(409, "Destination cannot be withdrawn")
      const updated = await tx.payrollEmployeeDestination.update({
        where: { id: record.id },
        data: { status: "INACTIVE" },
        select: destinationSelect,
      })
      await tx.payrollDestinationEvent.create({
        data: {
          destinationId: record.id,
          employeeId: employee.id,
          actorId: request.auth!.user.id,
          action: "WITHDRAWN",
        },
      })
      return updated
    })
    response.json({ destination })
  },
)

adminDestinationsRouter.get(
  "/disbursements/destinations",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const status =
      typeof request.query.status === "string" ? request.query.status : ""
    if (
      status &&
      !["DRAFT", "PENDING", "APPROVED", "REJECTED", "INACTIVE"].includes(status)
    )
      fail(400, "Invalid status")
    response.set("Cache-Control", "private, no-store")
    const search =
      typeof request.query.search === "string"
        ? request.query.search.trim().slice(0, 100)
        : ""
    const matchingEmployees = search
      ? await getPrisma()!.employee.findMany({
          where: {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { employeeId: { contains: search, mode: "insensitive" } },
            ],
          },
          select: { id: true },
        })
      : null
    const destinations = await getPrisma()!.payrollEmployeeDestination.findMany(
      {
        where: {
          ...(status ? { status } : {}),
          ...(matchingEmployees
            ? {
                employeeId: {
                  in: matchingEmployees.map((employee) => employee.id),
                },
              }
            : {}),
        },
        select: destinationSelect,
        orderBy: { createdAt: "desc" },
      },
    )
    const employees = await getPrisma()!.employee.findMany({
      where: { id: { in: destinations.map((item) => item.employeeId) } },
      select: { id: true, fullName: true, employeeId: true },
    })
    const actorIds = [
      ...new Set(
        destinations.flatMap((item) => [
          item.submittedBy,
          ...(item.reviewedBy ? [item.reviewedBy] : []),
        ]),
      ),
    ]
    const actors = await getPrisma()!.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, fullName: true },
    })
    const simulated = status
      ? []
      : await getPrisma()!.payrollSandboxDestination.findMany({
          where: matchingEmployees
            ? {
                item: {
                  payrollItem: {
                    employeeId: {
                      in: matchingEmployees.map((employee) => employee.id),
                    },
                  },
                },
              }
            : undefined,
          include: {
            item: {
              include: {
                payrollItem: {
                  select: {
                    employeeId: true,
                    employeeNameSnapshot: true,
                    employeeNumberSnapshot: true,
                  },
                },
              },
            },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        })
    response.json({
      destinations: [
        ...destinations.map((item) => ({
          ...item,
          employee: employees.find(
            (employee) => employee.id === item.employeeId,
          ),
          submitterName:
            actors.find((actor) => actor.id === item.submittedBy)?.fullName ??
            item.submittedBy,
          reviewerName:
            actors.find((actor) => actor.id === item.reviewedBy)?.fullName ??
            item.reviewedBy,
        })),
        ...simulated.map((destination) => ({
          id: destination.id,
          employeeId: destination.item.payrollItem.employeeId,
          employee: {
            fullName: destination.item.payrollItem.employeeNameSnapshot,
            employeeId: destination.item.payrollItem.employeeNumberSnapshot,
          },
          status: "SIMULATED",
          environment: "LOCAL_SIMULATOR",
          channel: destination.kind,
          institutionName: destination.institutionName,
          batchId: destination.item.batchId,
          masked: "•••• " + destination.lastFour,
          holderName: destination.holderName,
          submittedBy: destination.createdBy,
          reviewedBy: null,
          reviewedAt: null,
          reason: null,
          updatedAt: destination.createdAt,
        })),
      ],
    })
  },
)

adminDestinationsRouter.get(
  "/disbursements/destinations/:id/history",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const events = await getPrisma()!.payrollDestinationEvent.findMany({
      where: { destinationId: String(request.params.id) },
      orderBy: { createdAt: "asc" },
    })
    const actors = await getPrisma()!.user.findMany({
      where: { id: { in: [...new Set(events.map((event) => event.actorId))] } },
      select: { id: true, fullName: true },
    })
    response.set("Cache-Control", "private, no-store")
    response.json({
      events: events.map((event) => ({
        ...event,
        actorName:
          actors.find((actor) => actor.id === event.actorId)?.fullName ??
          event.actorId,
      })),
    })
  },
)

adminDestinationsRouter.post(
  "/disbursements/destinations/:id/decision",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const action = request.body?.action
    const reason =
      typeof request.body?.reason === "string" ? request.body.reason.trim() : ""
    if (
      !["APPROVE", "REJECT"].includes(action) ||
      (action === "REJECT" && (reason.length < 5 || reason.length > 500)) ||
      /\d[\d\s-]{5,}\d/.test(reason) ||
      /TEST-(?:GCASH|BPI)-\d{4}/i.test(reason) ||
      (action === "APPROVE" && reason)
    )
      fail(400, "Provide a valid decision and rejection reason")
    const actorId = request.auth!.user.id
    const result = await getPrisma()!.$transaction(async (tx) => {
      const initial = await tx.payrollEmployeeDestination.findUnique({
        where: { id: String(request.params.id) },
      })
      if (!initial) fail(404, "Destination not found")
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${initial.employeeId}))`
      const destination = await tx.payrollEmployeeDestination.findUniqueOrThrow(
        { where: { id: initial.id } },
      )
      if (destination.status !== "PENDING")
        fail(409, "Destination is no longer pending")
      if (destination.submittedBy === actorId)
        fail(403, "You cannot review your own destination")
      if (action === "APPROVE") {
        const previous = await tx.payrollEmployeeDestination.findMany({
          where: {
            employeeId: destination.employeeId,
            environment: destination.environment,
            status: "APPROVED",
          },
          select: { id: true },
        })
        await tx.payrollEmployeeDestination.updateMany({
          where: {
            employeeId: destination.employeeId,
            environment: destination.environment,
            status: "APPROVED",
          },
          data: { status: "INACTIVE" },
        })
        for (const item of previous)
          await tx.payrollDestinationEvent.create({
            data: {
              destinationId: item.id,
              employeeId: destination.employeeId,
              actorId,
              action: "REPLACED",
            },
          })
      }
      const updated = await tx.payrollEmployeeDestination.update({
        where: { id: destination.id },
        data: {
          status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          reviewedBy: actorId,
          reviewedAt: new Date(),
          reason: reason || null,
        },
        select: destinationSelect,
      })
      await tx.payrollDestinationEvent.create({
        data: {
          destinationId: destination.id,
          employeeId: destination.employeeId,
          actorId,
          action: updated.status,
          reason: reason || null,
        },
      })
      const employee = await tx.employee.findUniqueOrThrow({
        where: { id: destination.employeeId },
        select: { userId: true },
      })
      if (employee.userId)
        await tx.workflowNotification.create({
          data: {
            userId: employee.userId,
            payrollDestinationId: destination.id,
            type: "PAYROLL_DESTINATION_DECIDED",
            summary: `Your ${destination.environment === "XENDIT_TEST" ? "test " : ""}payout destination was ${updated.status.toLowerCase()}.`,
          },
        })
      return updated
    })
    response.set("Cache-Control", "private, no-store")
    response.json({ destination: result })
  },
)
