import assert from "node:assert/strict"
import { test } from "node:test"
import { actor, startDisbursements } from "../../support/pg035-disbursements.js"

test(
  "classification management preserves history and enforces payroll access",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "class-admin")
    const reader = await actor(prisma, "class-reader", "SUPERADMIN")
    const staff = await actor(prisma, "class-staff", "STAFF")
    const client = await actor(prisma, "class-client", "USER")
    const call = (who: typeof admin, path: string, body?: unknown) =>
      fetch(`${base}/payroll/settings/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...who.headers,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    const employee = await prisma.employee.create({
      data: { employeeId: "SYNTH-CLASS", fullName: "Synthetic Employee" },
    })
    const policy = await prisma.payrollPremiumPolicy.create({
      data: {
        name: "Synthetic",
        effectiveFrom: new Date("2098-01-01"),
        reason: "test",
        eligibilityGroups: [],
        eligibilityNotes: "test",
        policyReference: "test",
        status: "ACTIVE",
        createdBy: admin.user.id,
      },
    })
    const profile = {
      name: "Synthetic covered",
      eligibility: "ELIGIBLE",
      legallyConfirmed: true,
      legalReference: "Synthetic legal review",
      policyId: policy.id,
      reason: "Synthetic test",
    }
    assert.equal((await call(reader, "eligibility")).status, 200)
    for (const denied of [reader, staff, client])
      assert.equal(
        (await call(denied, "eligibility/profiles", profile)).status,
        403,
      )
    for (const denied of [staff, client])
      assert.equal((await call(denied, "eligibility")).status, 403)
    const profileResponse = await call(admin, "eligibility/profiles", profile)
    assert.equal(profileResponse.status, 201)
    const created = (await profileResponse.json()) as { id: string }
    const assignment = {
      profileId: created.id,
      effectiveFrom: "2099-01-01",
      locationCode: "PH-NCR",
      reason: "Synthetic assignment",
    }
    assert.equal(
      (await call(admin, `eligibility/employees/${employee.id}`, assignment))
        .status,
      201,
    )
    assert.equal(
      (await call(admin, `eligibility/employees/${employee.id}`, assignment))
        .status,
      409,
    )
    const schedule = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic schedule",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: weekday !== 0,
            requiredMinutes: weekday === 0 ? 0 : 480,
          })),
        },
      },
    })
    await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: employee.id,
        policyId: schedule.id,
        effectiveFrom: new Date("2099-01-01"),
      },
    })
    const holiday = {
      name: "Synthetic holiday",
      holidayDate: "2099-01-02",
      classification: "REGULAR",
      description: "",
      scope: "NATIONAL",
      locationCode: "PH",
      source: "Synthetic source",
      active: true,
      reason: "Synthetic test",
    }
    const holidayResponse = await call(admin, "holidays", holiday)
    assert.equal(holidayResponse.status, 201)
    const firstHoliday = (await holidayResponse.json()) as {
      id: string
      holidayId: string
    }
    assert.equal(
      (
        await call(admin, "holidays/coverage", {
          year: 2099,
          locationCode: "PH-NCR",
          source: "Synthetic coverage",
        })
      ).status,
      201,
    )
    const query = new URLSearchParams({
      employeeId: employee.id,
      start: "2099-01-01T15:00:00Z",
      end: "2099-01-01T18:00:00Z",
    })
    const result = await call(reader, `work-classification?${query}`)
    assert.equal(result.status, 200)
    const data = (await result.json()) as {
      segments: { workDate: string; classification: string }[]
    }
    assert.deepEqual(
      data.segments.map((row) => [row.workDate, row.classification]),
      [
        ["2099-01-01", "ORDINARY"],
        ["2099-01-02", "REGULAR_HOLIDAY"],
      ],
    )
    assert.equal(
      (await call(staff, `work-classification?${query}`)).status,
      403,
    )
    const ineligibleResponse = await call(admin, "eligibility/profiles", {
      name: "Synthetic not covered",
      eligibility: "INELIGIBLE",
      legallyConfirmed: true,
      legalReference: "Synthetic review",
      reason: "Synthetic change",
    })
    assert.equal(ineligibleResponse.status, 201)
    const ineligible = (await ineligibleResponse.json()) as { id: string }
    assert.equal(
      (
        await call(admin, `eligibility/employees/${employee.id}`, {
          ...assignment,
          profileId: ineligible.id,
          effectiveFrom: "2099-01-03",
        })
      ).status,
      201,
    )
    const historical = (await (
      await call(admin, `work-classification?${query}`)
    ).json()) as typeof data
    assert.equal(historical.segments[1].classification, "REGULAR_HOLIDAY")
    const laterQuery = new URLSearchParams({
      employeeId: employee.id,
      start: "2099-01-03T01:00:00Z",
      end: "2099-01-03T02:00:00Z",
    })
    const later = (await (
      await call(admin, `work-classification?${laterQuery}`)
    ).json()) as typeof data
    assert.equal(later.segments[0].classification, "INELIGIBLE")
    const missing = await prisma.employee.create({
      data: { employeeId: "SYNTH-NO-SCHEDULE", fullName: "Missing schedule" },
    })
    const missingQuery = new URLSearchParams({
      employeeId: missing.id,
      start: "2099-01-03T01:00:00Z",
      end: "2099-01-03T02:00:00Z",
    })
    const unresolved = (await (
      await call(admin, `work-classification?${missingQuery}`)
    ).json()) as { review: string }
    assert.equal(unresolved.review, "SCHEDULE_CLASSIFICATION_UNAVAILABLE")
    assert.equal(
      (
        await call(admin, "holidays", {
          ...holiday,
          holidayId: firstHoliday.holidayId,
          active: false,
          reason: "Deactivate synthetic",
        })
      ).status,
      201,
    )
    assert.equal(
      await prisma.payrollHolidayRevision.count({
        where: { holidayId: firstHoliday.holidayId },
      }),
      2,
    )
    await assert.rejects(
      prisma.payrollHolidayRevision.delete({ where: { id: firstHoliday.id } }),
    )
    await assert.rejects(
      prisma.payrollPremiumEligibilityProfile.update({
        where: { id: created.id },
        data: { name: "Overwrite" },
      }),
    )
  },
)
