import assert from "node:assert/strict"
import { test } from "node:test"
import { assistantTools } from "../../../src/features/assistant/assistant-tools.js"
import {
  account,
  concernPath,
  error,
  json,
  request,
  seedConcern,
  selfPayroll,
} from "../../support/pg036-payroll-documents.js"
import { startPgliteApp } from "../../support/pglite-app.js"

// Neither text promises a My Payroll reply: an Admin no longer linked to the
// concern's employee record (byAdmin below) cannot reply there.
const selfReview =
  "You cannot review or update your own payroll concern. Another payroll administrator must review it."
// What the web form and Atlas say instead of offering a review.
const ownConcernNotice =
  "This is your own concern. Another payroll administrator must review it."

test(
  "Admins cannot resolve, close or flag their own payroll concern",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, origin } = await startPgliteApp(t)
    const raiser = await account(prisma, "self-review-admin")
    const reviewer = await account(prisma, "self-review-other-admin")
    const former = await account(prisma, "self-review-former", "STAFF")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "SELF-REVIEW-1",
        fullName: "Synthetic self reviewer",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        userId: raiser.user.id,
      },
    })
    const unlinked = await prisma.employee.create({
      data: {
        employeeId: "SELF-REVIEW-2",
        fullName: "Synthetic relinked worker",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    const raised = await json<{ id: string }>(
      await request(base, raiser, selfPayroll + "/requests", "POST", {
        type: "PAYROLL_DISCREPANCY",
        description: "My net pay looks short this cutoff.",
      }),
      201,
    )
    // Raised for the Admin's employee record by an earlier linked account.
    const forAdmin = await seedConcern(
      prisma,
      employee.id,
      former.user.id,
      "self-review-for",
      { type: "PAYROLL_DISCREPANCY" },
    )
    // Raised by the Admin while linked to an employee record they no longer own.
    const byAdmin = await seedConcern(
      prisma,
      unlinked.id,
      raiser.user.id,
      "self-review-by",
      { type: "PAYROLL_DISCREPANCY" },
    )
    const snapshot = (id: string) =>
      prisma.payrollEmployeeRequest.findUniqueOrThrow({
        where: { id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      })
    const attempts = [
      { status: "IN_REVIEW", message: "Starting my own review." },
      { status: "CLOSED", message: "Closing my own concern." },
      { needsFinancialCorrection: true, message: "Flagging a correction." },
      { message: "Official reply to myself." },
    ]

    for (const id of [raised.id, forAdmin.id, byAdmin.id]) {
      const before = await snapshot(id)
      for (const body of attempts)
        await error(
          await request(base, raiser, concernPath(id), "PATCH", body),
          403,
          selfReview,
        )
      assert.deepEqual(await snapshot(id), before)
    }
    const audit = await prisma.workforceManagementChange.findMany({
      where: { subjectId: { in: [raised.id, forAdmin.id, byAdmin.id] } },
      select: { changes: true },
    })
    assert.ok(
      audit.every(
        ({ changes }) => !JSON.stringify(changes).includes("REQUEST_UPDATED"),
      ),
    )

    // The admin reads say whose concern it is, with the PATCH guard's rule,
    // without exposing the account ids behind it.
    const others = await seedConcern(
      prisma,
      unlinked.id,
      former.user.id,
      "self-review-others",
      { type: "PAYROLL_DISCREPANCY" },
    )
    const superadmin = await account(
      prisma,
      "self-review-superadmin",
      "SUPERADMIN",
    )
    const own = new Set([raised.id, forAdmin.id, byAdmin.id])
    type AdminRead = {
      id: string
      viewerIsSubject: boolean
      employee: Record<string, unknown>
    }
    for (const viewer of [raiser, reviewer, superadmin]) {
      const expected = (id: string) => viewer === raiser && own.has(id)
      const list = await json<{ rows: AdminRead[] }>(
        await request(base, viewer, "/payroll/requests"),
      )
      assert.deepEqual(
        list.rows
          .map(({ id, viewerIsSubject }) => [id, viewerIsSubject])
          .sort(),
        [raised.id, forAdmin.id, byAdmin.id, others.id]
          .map((id) => [id, expected(id)])
          .sort(),
      )
      for (const id of [raised.id, forAdmin.id, byAdmin.id, others.id]) {
        const detail = await json<AdminRead>(
          await request(base, viewer, concernPath(id)),
        )
        assert.equal(detail.viewerIsSubject, expected(id), id)
        assert.deepEqual(Object.keys(detail.employee).sort(), [
          "employeeId",
          "fullName",
        ])
        assert.equal("createdBy" in detail, false)
      }
    }
    // Staff reads of one's own concern carry no reviewer flag.
    const mine = await json<Record<string, unknown>>(
      await request(base, raiser, selfPayroll + "/requests/" + raised.id),
    )
    assert.equal("viewerIsSubject" in mine, false)

    // Atlas refuses before showing a card that would fail on Confirm.
    const verify = assistantTools.find(
      (tool) => tool.name === "update_staff_payroll_request",
    )?.verify
    assert.ok(verify)
    const verifyAs = (actor: { token: string }, requestId: string) =>
      verify(
        {
          requestId,
          employeeName: [byAdmin.id, others.id].includes(requestId)
            ? "Synthetic relinked worker"
            : "Synthetic self reviewer",
          message: "Starting the review now.",
          status: "IN_REVIEW",
          needsFinancialCorrection: null,
        },
        async (path) => {
          const response = await fetch(origin + path, {
            headers: { authorization: "Bearer " + actor.token },
          })
          return { status: response.status, body: await response.json() }
        },
      )
    for (const id of own)
      assert.equal(await verifyAs(raiser, id), ownConcernNotice)
    assert.equal(await verifyAs(raiser, others.id), null)
    assert.equal(await verifyAs(reviewer, raised.id), null)

    // The Admin still talks about their own concern as the employee.
    const followUp = await json<{ messages: { isAdmin: boolean }[] }>(
      await request(
        base,
        raiser,
        selfPayroll + "/requests/" + raised.id + "/messages",
        "POST",
        { message: "Adding my timesheet details." },
      ),
    )
    assert.deepEqual(
      followUp.messages.map(({ isAdmin }) => isAdmin),
      [false, false],
    )

    // Another Admin reviews, flags and resolves it.
    const triaged = await json<{
      status: string
      needsFinancialCorrection: boolean
      viewerIsSubject: boolean
    }>(
      await request(base, reviewer, concernPath(raised.id), "PATCH", {
        status: "IN_REVIEW",
        needsFinancialCorrection: true,
        message: "Reviewing your discrepancy.",
      }),
    )
    assert.deepEqual(
      [
        triaged.status,
        triaged.needsFinancialCorrection,
        triaged.viewerIsSubject,
      ],
      ["IN_REVIEW", true, false],
    )
    await error(
      await request(base, raiser, concernPath(raised.id), "PATCH", {
        status: "RESOLVED",
        message: "Resolving it myself.",
      }),
      403,
      selfReview,
    )
    const resolved = await json<{ status: string }>(
      await request(base, reviewer, concernPath(raised.id), "PATCH", {
        status: "RESOLVED",
        message: "Corrected in the next cutoff.",
      }),
    )
    assert.equal(resolved.status, "RESOLVED")
    for (const id of [forAdmin.id, byAdmin.id])
      assert.equal(
        (
          await json<{ status: string }>(
            await request(base, reviewer, concernPath(id), "PATCH", {
              status: "CLOSED",
              message: "Closed by another administrator.",
            }),
          )
        ).status,
        "CLOSED",
      )
  },
)
