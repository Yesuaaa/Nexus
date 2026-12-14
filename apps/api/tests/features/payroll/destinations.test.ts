import assert from "node:assert/strict"
import { test } from "node:test"
import { inspect } from "node:util"
import { actor, startDisbursements } from "../../support/pg035-disbursements.js"

test(
  "employee destinations require ownership and independent payroll review",
  { timeout: 120_000 },
  async (t) => {
    const capturedLogs: string[] = []
    t.mock.method(console, "error", (...args: unknown[]) => {
      capturedLogs.push(inspect(args, { depth: 8 }))
    })
    t.mock.method(console, "log", (...args: unknown[]) => {
      capturedLogs.push(inspect(args, { depth: 8 }))
    })
    t.mock.method(console, "warn", (...args: unknown[]) => {
      capturedLogs.push(inspect(args, { depth: 8 }))
    })
    const originalKey = process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    const originalMode = process.env.NODE_ENV
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "12".repeat(32)
    process.env.NODE_ENV = "test"
    t.after(() => {
      if (originalKey === undefined)
        delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
      else process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = originalKey
      if (originalMode === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = originalMode
    })
    const { prisma, base } = await startDisbursements(t)
    const employee = await actor(prisma, "destination-employee", "STAFF")
    const other = await actor(prisma, "destination-other", "STAFF")
    const admin = await actor(prisma, "destination-admin")
    const reader = await actor(prisma, "destination-reader", "SUPERADMIN")
    await prisma.employee.create({
      data: {
        employeeId: "DEST-1",
        fullName: "Synthetic employee",
        userId: employee.user.id,
      },
    })
    await prisma.employee.create({
      data: {
        employeeId: "DEST-2",
        fullName: "Synthetic other",
        userId: other.user.id,
      },
    })
    await prisma.employee.create({
      data: {
        employeeId: "DEST-ADMIN",
        fullName: "Synthetic administrator",
        userId: admin.user.id,
      },
    })
    async function request(
      path: string,
      headers: Record<string, string>,
      body?: object,
    ) {
      const response = await fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: {
          ...headers,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      return {
        status: response.status,
        data: (await response.json()) as Record<string, unknown>,
      }
    }
    const own = "/staff/my-payroll/destinations"
    const review = "/payroll/disbursements/destinations"
    delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    assert.equal((await request(own, employee.headers)).status, 500)
    assert.equal((await request(review, admin.headers)).status, 500)
    assert.equal(
      (await request(own, employee.headers, { fixture: "GCASH_TEST" })).status,
      500,
    )
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "invalid"
    assert.equal((await request(own, employee.headers)).status, 500)
    assert.equal((await request(review, admin.headers)).status, 500)
    assert.equal(
      (await request(own, employee.headers, { fixture: "GCASH_TEST" })).status,
      500,
    )
    assert.equal(await prisma.payrollEmployeeDestination.count(), 0)
    assert.equal(await prisma.payrollDestinationEvent.count(), 0)
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "12".repeat(32)
    const adminDraft = await request(own, admin.headers, {
      fixture: "GCASH_TEST",
    })
    assert.equal(adminDraft.status, 201)
    const adminDestinationId = (adminDraft.data.destination as { id: string })
      .id
    assert.equal(
      (await request(`${own}/${adminDestinationId}/submit`, admin.headers, {}))
        .status,
      200,
    )
    assert.equal(
      (
        await request(
          `${review}/${adminDestinationId}/decision`,
          admin.headers,
          { action: "APPROVE" },
        )
      ).status,
      403,
    )
    assert.equal(
      (
        await request(own, employee.headers, {
          fixture: "GCASH_TEST",
          accountNumber: "123456",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await request(own, employee.headers, {
          fixture: "GCASH_TEST",
          testReference: "09171234567",
        })
      ).status,
      400,
    )
    const submitted = await request(own, employee.headers, {
      fixture: "GCASH_TEST",
      testReference: "4826",
    })
    assert.equal(submitted.status, 201)
    const destination = submitted.data.destination as {
      id: string
      masked: string
      status: string
    }
    assert.equal(destination.status, "DRAFT")
    assert.equal(destination.masked, "•••• 4826")
    assert.equal(
      (await request(`${own}/${destination.id}/submit`, employee.headers, {}))
        .status,
      200,
    )
    delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    assert.equal(
      (await request(`${own}/${destination.id}/withdraw`, employee.headers, {}))
        .status,
      500,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, admin.headers, {
          action: "APPROVE",
        })
      ).status,
      500,
    )
    assert.equal(
      (await request(`${review}/${destination.id}/history`, admin.headers))
        .status,
      500,
    )
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "12".repeat(32)
    assert.equal(
      JSON.stringify(submitted.data).includes("TEST-GCASH-4826"),
      false,
    )
    const stored = await prisma.payrollEmployeeDestination.findUniqueOrThrow({
      where: { id: destination.id },
    })
    assert.notEqual(stored.ciphertext, "TEST-GCASH-4826")
    assert.equal(
      (await request(own, other.headers)).data.destinations instanceof Array,
      true,
    )
    assert.deepEqual((await request(own, other.headers)).data.destinations, [])
    assert.equal(
      (await request(`${own}/${destination.id}/withdraw`, other.headers, {}))
        .status,
      404,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, reader.headers, {
          action: "APPROVE",
        })
      ).status,
      403,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, admin.headers, {
          action: "REJECT",
          reason: "Check TEST-GCASH-0001",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, admin.headers, {
          action: "REJECT",
          reason: "Check TEST-BPI-0001",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, admin.headers, {
          action: "REJECT",
          reason: "",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await request(`${review}/${destination.id}/decision`, admin.headers, {
          action: "APPROVE",
        })
      ).status,
      200,
    )
    const historyBefore = await prisma.payrollDestinationEvent.findMany({
      where: { destinationId: destination.id },
      orderBy: { createdAt: "asc" },
    })
    const eventId = historyBefore[0].id
    for (const channel of ["PH_GCASH", "PH_BPI"]) {
      const denied = await request(own, employee.headers, {
        environment: "REAL",
        channel,
        holderName: "Test Person",
        identifier: "12345678901",
      })
      assert.equal(denied.status, 403)
    }
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: destination.id },
        })
      ).status,
      "APPROVED",
    )
    await assert.rejects(() =>
      prisma.payrollDestinationEvent.update({
        where: { id: eventId },
        data: { action: "ALTERED" },
      }),
    )
    await assert.rejects(() =>
      prisma.payrollDestinationEvent.delete({ where: { id: eventId } }),
    )
    assert.deepEqual(
      await prisma.payrollDestinationEvent.findMany({
        where: { destinationId: destination.id },
        orderBy: { createdAt: "asc" },
      }),
      historyBefore,
    )
    const replacement = await request(own, employee.headers, {
      fixture: "GCASH_TEST",
    })
    assert.equal(replacement.status, 201)
    const replacementId = (replacement.data.destination as { id: string }).id
    assert.equal(
      (await request(`${own}/${replacementId}/submit`, employee.headers, {}))
        .status,
      200,
    )
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: destination.id },
        })
      ).status,
      "APPROVED",
    )
    assert.equal(
      (
        await request(`${review}/${replacementId}/decision`, admin.headers, {
          action: "REJECT",
          reason: "Test requires review",
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: destination.id },
        })
      ).status,
      "APPROVED",
    )
    assert.equal(
      await prisma.workflowNotification.count({
        where: {
          userId: employee.user.id,
          type: "PAYROLL_DESTINATION_DECIDED",
        },
      }),
      2,
    )
    const inbox = await request(
      "/request-workflows/notifications",
      employee.headers,
    )
    assert.equal(inbox.status, 200)
    assert.equal(
      (inbox.data.notifications as { type: string }[]).filter(
        (item) => item.type === "PAYROLL_DESTINATION_DECIDED",
      ).length,
      2,
    )
    const output = JSON.stringify([
      await request(own, employee.headers),
      await request(review, admin.headers),
      await request(`${review}/${destination.id}/history`, admin.headers),
      inbox,
    ])
    for (const raw of ["TEST-GCASH-0001", "TEST-BPI-0001", "TEST-GCASH-4826"])
      assert.equal(output.includes(raw), false)
    const events = await prisma.payrollDestinationEvent.findMany()
    const notifications = await prisma.workflowNotification.findMany({
      where: { type: "PAYROLL_DESTINATION_DECIDED" },
    })
    for (const raw of ["TEST-GCASH-0001", "TEST-BPI-0001", "TEST-GCASH-4826"]) {
      assert.equal(JSON.stringify(events).includes(raw), false)
      assert.equal(JSON.stringify(notifications).includes(raw), false)
      assert.equal(
        capturedLogs.some((entry) => entry.includes(raw)),
        false,
      )
    }
    const third = await request(own, employee.headers, {
      fixture: "BPI_TEST",
      testReference: "5789",
    })
    assert.equal(third.status, 201)
    assert.equal(
      (third.data.destination as { channel: string }).channel,
      "PH_BPI",
    )
    const thirdId = (third.data.destination as { id: string }).id
    assert.equal(
      (await request(`${own}/${thirdId}/submit`, employee.headers, {})).status,
      200,
    )
    const decisions = await Promise.all([
      request(`${review}/${thirdId}/decision`, admin.headers, {
        action: "APPROVE",
      }),
      request(`${review}/${thirdId}/decision`, admin.headers, {
        action: "APPROVE",
      }),
    ])
    assert.deepEqual(
      decisions.map((decision) => decision.status).sort(),
      [200, 409],
    )
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: destination.id },
        })
      ).status,
      "INACTIVE",
    )
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: thirdId },
        })
      ).status,
      "APPROVED",
    )
    assert.equal(
      (await request(`${own}/${thirdId}/withdraw`, employee.headers, {}))
        .status,
      200,
    )
    assert.equal(
      (
        await prisma.payrollEmployeeDestination.findUniqueOrThrow({
          where: { id: thirdId },
        })
      ).status,
      "INACTIVE",
    )
    const preserved = await prisma.payrollDestinationEvent.findMany({
      where: { id: { in: historyBefore.map((event) => event.id) } },
      orderBy: { createdAt: "asc" },
    })
    assert.deepEqual(
      preserved.sort((first, second) => first.id.localeCompare(second.id)),
      historyBefore.sort((first, second) => first.id.localeCompare(second.id)),
    )
    const finalEvents = await prisma.payrollDestinationEvent.findMany()
    for (const action of [
      "CREATED",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
      "REPLACED",
      "WITHDRAWN",
    ]) {
      assert.equal(
        finalEvents.some((event) => event.action === action),
        true,
      )
    }
    const finalNotifications = await prisma.workflowNotification.findMany({
      where: { type: "PAYROLL_DESTINATION_DECIDED" },
    })
    const finalResponses = JSON.stringify([
      await request(own, employee.headers),
      await request(review, admin.headers),
      await request(`${review}/${thirdId}/history`, admin.headers),
      await request("/request-workflows/notifications", employee.headers),
    ])
    for (const raw of [
      "09123456789",
      "1234509876",
      "TEST-GCASH-0001",
      "TEST-BPI-0001",
      "TEST-GCASH-4826",
      "TEST-BPI-5789",
    ]) {
      assert.equal(finalResponses.includes(raw), false)
      assert.equal(JSON.stringify(finalEvents).includes(raw), false)
      assert.equal(JSON.stringify(finalNotifications).includes(raw), false)
      assert.equal(
        capturedLogs.some((entry) => entry.includes(raw)),
        false,
      )
    }
    await assert.rejects(
      prisma.payrollEmployeeDestination.update({
        where: { id: destination.id },
        data: { holderName: "Changed recipient" },
      }),
      /Replace the payout destination/,
    )
  },
)
