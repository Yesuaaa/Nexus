import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  assertPg057Unchanged,
  pg057Snapshot,
  seedPg057,
} from "../../support/pg057-inbox.js"
import { startPgliteApp, testImageStorage } from "../../support/pglite-app.js"

async function fixture(t: TestContext) {
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.equal(process.env[key], "pg036-owned-embedded", `Unverified ${key}`)
  }
  for (const key of [
    "PAYROLL_LOCAL_SIMULATOR",
    "PAYROLL_XENDIT_TEST_ENABLED",
    "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
    "WORKFLOW_XENDIT_TEST_ENABLED",
    "WORKFLOW_XENDIT_LIVE_ENABLED",
  ]) {
    assert.equal(process.env[key], "false", `Unverified ${key}`)
  }
  return startPgliteApp(t, { imageStorage: testImageStorage })
}

async function submissionFixture(t: TestContext) {
  const app = await fixture(t)
  const { prisma } = app
  const seed = await seedPg057(prisma, "pg060-submit")
  const headless = await prisma.service.create({
    data: { name: "Headless", description: "No department head" },
  })
  const inactive = await prisma.service.create({
    data: { name: "Inactive", description: "Unavailable", isActive: false },
  })
  const packages = await Promise.all(
    [
      {
        name: "Public package",
        serviceId: seed.shared.id,
        isPricingPublic: true,
        isActive: true,
      },
      {
        name: "Private package",
        serviceId: seed.shared.id,
        isPricingPublic: false,
        isActive: true,
      },
      {
        name: "Inactive package",
        serviceId: seed.shared.id,
        isPricingPublic: true,
        isActive: false,
      },
      {
        name: "Foreign package",
        serviceId: seed.other.id,
        isPricingPublic: true,
        isActive: true,
      },
    ].map((data) =>
      prisma.servicePackage.create({
        data: {
          ...data,
          description: "Synthetic package",
          pricingModel: "FIXED",
          amount: "1250.50",
        },
      }),
    ),
  )
  const employee = (id: string, departmentId: string, userId: string) =>
    prisma.employee.create({
      data: {
        employeeId: id,
        fullName: id,
        position: "Specialist",
        status: "ACTIVE",
        departmentId,
        userId,
      },
    })
  const specialist = await employee(
    "PG060-LOCAL",
    seed.departmentA.id,
    seed.headA.id,
  )
  const foreignSpecialist = await employee(
    "PG060-FOREIGN",
    seed.departmentC.id,
    seed.headC.id,
  )
  function requestBody() {
    return {
      serviceId: seed.shared.id,
      packageId: packages[0].id,
      preferredSpecialistId: null as string | null,
      goals: "Synthetic goal",
      requirements: "Synthetic requirement",
      expectedTimeline: "Two weeks",
      additionalDetails: "",
      submissionKey: randomUUID(),
    }
  }
  const submit = (body: object, token = seed.owner.token) =>
    fetch(`${app.base}/client/service-requests`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    })
  return {
    ...app,
    ...seed,
    packages,
    inactive,
    headless,
    specialist,
    foreignSpecialist,
    requestBody,
    submit,
  }
}

test("PG-060 T008 client catalog enforces availability and price projection", async (t) => {
  const f = await submissionFixture(t)
  const response = await fetch(`${f.base}/client/services`, {
    headers: { authorization: `Bearer ${f.owner.token}` },
  })
  assert.equal(response.status, 200)
  const { services } = (await response.json()) as {
    services: {
      id: string
      bookingAvailable: boolean
      packages: { id: string; amount: string | null }[]
    }[]
  }
  assert.equal(
    services.find(({ id }) => id === f.shared.id)?.bookingAvailable,
    true,
    "V050",
  )
  assert.equal(
    services
      .find(({ id }) => id === f.shared.id)
      ?.packages.find(({ id }) => id === f.packages[1].id)?.amount,
    null,
    "V050",
  )
  assert.equal(
    services.find(({ id }) => id === f.headless.id)?.bookingAvailable,
    false,
    "V051",
  )
  assert.ok(!services.some(({ id }) => id === f.inactive.id), "V052")
  const specialists = await fetch(
    `${f.base}/client/services/${f.shared.id}/specialists`,
    { headers: { authorization: `Bearer ${f.owner.token}` } },
  )
  assert.equal(specialists.status, 200)
  const offering = (await specialists.json()) as {
    specialists: { id: string }[]
  }
  assert.deepEqual(
    offering.specialists.map(({ id }) => id),
    [f.specialist.id],
    "V053",
  )
  await f.prisma.user.update({
    where: { id: f.headC.id },
    data: { isActive: false },
  })
  const unavailable = await fetch(`${f.base}/client/services/${f.other.id}`, {
    headers: { authorization: `Bearer ${f.owner.token}` },
  })
  assert.equal(unavailable.status, 200)
  const detail = (await unavailable.json()) as {
    service: { bookingAvailable: boolean }
  }
  assert.equal(detail.service.bookingAvailable, false, "V054")
})

test("PG-060 T009 persists request snapshots and exact audit attribution", async (t) => {
  const f = await submissionFixture(t)
  for (const [variant, serviceId, packageId, specialistId] of [
    ["V055", f.shared.id, f.packages[0].id, null],
    ["V056", f.shared.id, f.packages[1].id, null],
    ["V057", f.inactive.id, null, null],
    ["V058", f.shared.id, f.packages[0].id, f.specialist.id],
    ["V059", f.shared.id, f.packages[0].id, null],
  ] as const) {
    await t.test(variant, async () => {
      if (variant === "V057") {
        await f.prisma.service.update({
          where: { id: serviceId },
          data: {
            isActive: true,
            departments: { connect: { id: f.departmentA.id } },
          },
        })
      }
      const before = await pg057Snapshot(f.db)
      const response = await f.submit({
        ...f.requestBody(),
        serviceId,
        packageId,
        preferredSpecialistId: specialistId,
      })
      assert.equal(response.status, 201)
      const { serviceRequest: receipt } = (await response.json()) as {
        serviceRequest: { id: string; status: string }
      }
      assert.equal(receipt.status, "SUBMITTED")
      const row = await f.prisma.serviceRequest.findUniqueOrThrow({
        where: { id: receipt.id },
      })
      assert.equal(row.clientId, f.owner.id)
      assert.equal(row.serviceId, serviceId)
      assert.equal(row.packageId, packageId)
      assert.equal(row.preferredSpecialistId, specialistId)
      if (variant === "V055") {
        assert.equal(row.quotedPrice?.toFixed(2), "1250.50")
        assert.equal(row.currency, "PHP")
        assert.equal(row.packageName, "Public package")
      }
      if (variant === "V056") {
        assert.equal(row.quotedPrice, null)
        assert.equal(row.currency, null)
        assert.equal(row.pricingModel, "CUSTOM_QUOTE")
      }
      const audit = await f.prisma.serviceOperationLog.findMany({
        where: { event: "REQUEST_SUBMITTED", subjectId: row.id },
      })
      assert.equal(audit.length, 1)
      assert.equal(audit[0].actorId, f.owner.id)
      assert.equal(audit[0].requestId, row.id)
      const after = await pg057Snapshot(f.db)
      assert.equal(
        after.ServiceRequest.length,
        before.ServiceRequest.length + 1,
      )
      assert.equal(
        after.ServiceOperationLog.length,
        before.ServiceOperationLog.length + 1,
      )
      const withoutId = (rows: string[], id: string) =>
        rows.filter(
          (record) => (JSON.parse(record) as { id: string }).id !== id,
        )
      after.ServiceRequest = withoutId(after.ServiceRequest, row.id)
      after.ServiceOperationLog = withoutId(
        after.ServiceOperationLog,
        audit[0].id,
      )
      assertPg057Unchanged(before, after)
    })
  }
})

test("PG-060 T010 rejects stale foreign and malformed submission targets", async (t) => {
  const f = await submissionFixture(t)
  for (const [variant, changes, expected] of [
    ["V060", { packageId: f.packages[3].id }, 409],
    ["V061", { packageId: f.packages[2].id }, 409],
    ["V062", { preferredSpecialistId: f.foreignSpecialist.id }, 409],
    ["V063", { serviceId: f.inactive.id, packageId: null }, 409],
    ["V064", { serviceId: f.headless.id, packageId: null }, 409],
    ["V065", { requirements: " " }, 400],
  ] as const) {
    await t.test(variant, async () => {
      const before = await pg057Snapshot(f.db)
      const response = await f.submit({ ...f.requestBody(), ...changes })
      assert.equal(response.status, expected)
      await response.json()
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
    })
  }
  const maxima = {
    goals: 2000,
    requirements: 5000,
    expectedTimeline: 300,
    additionalDetails: 5000,
  }
  const stored = {
    goals: "projectGoals",
    requirements: "projectRequirements",
    expectedTimeline: "expectedTimeline",
    additionalDetails: "additionalDetails",
  } as const
  let index = 0
  for (const [field, max] of Object.entries(maxima) as [
    keyof typeof maxima,
    number,
  ][]) {
    for (const difference of [-1, 0, 1]) {
      await t.test(`V065-${++index}`, async () => {
        const before = await pg057Snapshot(f.db)
        const value = "x".repeat(max + difference)
        const response = await f.submit({ ...f.requestBody(), [field]: value })
        assert.equal(response.status, difference > 0 ? 400 : 201)
        if (difference > 0) {
          await response.json()
          assertPg057Unchanged(before, await pg057Snapshot(f.db))
        } else {
          const { serviceRequest } = (await response.json()) as {
            serviceRequest: { id: string; status: string }
          }
          assert.equal(serviceRequest.status, "SUBMITTED")
          const record = await f.prisma.serviceRequest.findUniqueOrThrow({
            where: { id: serviceRequest.id },
          })
          assert.equal(record.clientId, f.owner.id)
          assert.equal(record[stored[field]], value)
          assert.equal(
            (await pg057Snapshot(f.db)).ServiceRequest.length,
            before.ServiceRequest.length + 1,
          )
        }
      })
    }
  }
})

test("PG-060 T007 independently enforces the client API role and session", async (t) => {
  const { base, prisma, db } = await fixture(t)
  const seed = await seedPg057(prisma, "pg060-auth")
  const extra = async (role: "USER" | "SUPERADMIN", id: string) => {
    const user = await prisma.user.create({
      data: {
        id,
        email: `${id}@example.test`,
        fullName: "Synthetic actor",
        passwordHash: "unused",
        role,
      },
    })
    return { id, token: (await issueSession(user)).token }
  }
  const high = await extra("SUPERADMIN", "pg060-high")
  const expired = await extra("USER", "pg060-expired")
  const disabled = await extra("USER", "pg060-disabled")
  await prisma.session.updateMany({
    where: { userId: expired.id },
    data: { expiresAt: new Date(0) },
  })
  await prisma.user.update({
    where: { id: disabled.id },
    data: { isActive: false },
  })
  const readPaths = ["client/services", `client/services/${seed.shared.id}`]
  for (const [variant, token, expected] of [
    ["V043", seed.owner.token, 200],
    ["V044", seed.headA.token, 403],
    ["V045", seed.admin.token, 403],
    ["V046", high.token, 403],
    ["V047", undefined, 401],
    ["V048", expired.token, 401],
    ["V049", disabled.token, 401],
  ] as const) {
    await t.test(variant, async () => {
      const before = await pg057Snapshot(db)
      const headers = new Headers()
      if (token) headers.set("authorization", `Bearer ${token}`)
      for (const path of readPaths) {
        const response = await fetch(`${base}/${path}`, { headers })
        assert.equal(response.status, expected)
        await response.json()
      }
      if (expected !== 200) {
        headers.set("content-type", "application/json")
        const response = await fetch(`${base}/client/service-requests`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            serviceId: seed.shared.id,
            packageId: null,
            preferredSpecialistId: null,
            submissionKey: randomUUID(),
            goals: "Synthetic goal",
            requirements: "Synthetic requirement",
            expectedTimeline: "Two weeks",
          }),
        })
        assert.equal(response.status, expected)
        await response.json()
      }
      assertPg057Unchanged(before, await pg057Snapshot(db))
    })
  }
})

test("PG-060 T011 request replay is owner scoped and audit failure rolls back", async (t) => {
  const f = await submissionFixture(t)
  const body = f.requestBody()
  let originalId = ""
  await t.test("V066 exact normalized replay", async () => {
    const first = await f.submit(body)
    assert.equal(first.status, 201)
    const payload = (await first.json()) as { serviceRequest: { id: string } }
    originalId = payload.serviceRequest.id
    const before = await pg057Snapshot(f.db)
    const replay = await f.submit({ ...body, goals: ` ${body.goals} ` })
    assert.equal(replay.status, 201)
    assert.deepEqual(await replay.json(), payload)
    assertPg057Unchanged(before, await pg057Snapshot(f.db))
  })
  await t.test("V067 conflicting replay", async () => {
    const before = await pg057Snapshot(f.db)
    const conflict = await f.submit({
      ...body,
      requirements: "Different synthetic details",
    })
    assert.equal(conflict.status, 409)
    await conflict.json()
    assertPg057Unchanged(before, await pg057Snapshot(f.db))
  })
  await t.test("V068 separate owner key", async () => {
    assert.ok(originalId)
    const second = await f.submit(body, f.foreign.token)
    assert.equal(second.status, 201)
    const { serviceRequest } = (await second.json()) as {
      serviceRequest: { id: string }
    }
    assert.notEqual(serviceRequest.id, originalId)
    const persisted = await f.prisma.serviceRequest.findMany({
      where: { submissionKey: body.submissionKey },
    })
    assert.equal(persisted.length, 2)
    assert.equal(
      persisted.find(({ id }) => id === originalId)?.clientId,
      f.owner.id,
    )
    assert.equal(
      persisted.find(({ id }) => id === serviceRequest.id)?.clientId,
      f.foreign.id,
    )
  })
  await t.test("V069 induced audit insert failure", async () => {
    const before = await pg057Snapshot(f.db)
    const failed = f.requestBody()
    await f.db.exec(`
      CREATE FUNCTION pg060_reject_success_log() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'PG060 synthetic audit failure'; END; $$;
      CREATE TRIGGER pg060_reject_success_log BEFORE INSERT ON "ServiceOperationLog"
      FOR EACH ROW WHEN (NEW.event = 'REQUEST_SUBMITTED') EXECUTE FUNCTION pg060_reject_success_log();
    `)
    try {
      const response = await f.submit(failed)
      assert.equal(response.status, 500)
      await response.json()
      assert.equal(
        await f.prisma.serviceRequest.count({
          where: { submissionKey: failed.submissionKey },
        }),
        0,
      )
      const after = await pg057Snapshot(f.db)
      assert.deepEqual(after.ServiceRequest, before.ServiceRequest)
      const successRows = (rows: string[]) =>
        rows.filter(
          (row) =>
            (JSON.parse(row) as { event: string }).event ===
            "REQUEST_SUBMITTED",
        )
      assert.deepEqual(
        successRows(after.ServiceOperationLog),
        successRows(before.ServiceOperationLog),
      )
    } finally {
      await f.db.exec(
        'DROP TRIGGER pg060_reject_success_log ON "ServiceOperationLog"; DROP FUNCTION pg060_reject_success_log();',
      )
    }
  })
})

test("PG-060 T013 guest replay and inclusive sender windows", async (t) => {
  const previousProxy = process.env.TRUST_PROXY
  process.env.TRUST_PROXY = "127.0.0.1"
  t.after(() => {
    if (previousProxy === undefined) delete process.env.TRUST_PROXY
    else process.env.TRUST_PROXY = previousProxy
  })
  assert.equal(process.env.TRUST_PROXY, "127.0.0.1")
  const f = await fixture(t)
  const service = await f.prisma.service.create({
    data: {
      id: "pg060-budget",
      slug: "pg060-budget",
      name: "Inquiry budget",
      description: "Synthetic",
    },
  })
  const form = {
    website: "",
    agreed: true,
    termsAccepted: true,
    termsVersion: "1",
    fullName: "Alex Rivera",
    email: "pg060-replay@example.test",
    contactNumber: "+639123456789",
    subject: "Website redesign",
    message: "Please review the website redesign.",
    submissionKey: randomUUID(),
  }
  let address = 39
  const submit = (body: object) =>
    fetch(`${f.base}/public/services/${service.id}/inquiries`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `192.0.2.${++address}`,
      },
      body: JSON.stringify(body),
    })
  let receipt: unknown
  await t.test("V076 exact guest replay", async () => {
    const first = await submit(form)
    assert.equal(first.status, 201)
    receipt = ((await first.json()) as { inquiry: object }).inquiry
    const second = await submit(form)
    assert.equal(second.status, 200)
    const result = (await second.json()) as {
      inquiry: object
      replayed: boolean
    }
    assert.equal(result.replayed, true)
    assert.deepEqual(result.inquiry, receipt)
    assert.equal(
      await f.prisma.serviceInquiry.count({ where: { email: form.email } }),
      1,
    )
  })
  await t.test("V077 changed fingerprint", async () => {
    const before = await f.prisma.serviceInquiry.findMany({
      where: { email: form.email },
    })
    const conflict = await submit({ ...form, subject: "Different subject" })
    assert.equal(conflict.status, 409)
    await conflict.json()
    assert.deepEqual(
      await f.prisma.serviceInquiry.findMany({ where: { email: form.email } }),
      before,
    )
  })
  for (const [variant, age, hourly, expected] of [
    ["V078-1", 599999, false, 409],
    ["V078-2", 600000, false, 409],
    ["V079-1", 600001, false, 201],
    ["V080-1", 3599999, true, 429],
    ["V080-2", 3600000, true, 429],
    ["V081-1", 3600001, true, 201],
  ] as const) {
    await t.test(variant, async (lane) => {
      const now = Date.now()
      const body = {
        ...form,
        email: `${variant.toLowerCase()}@example.test`,
        submissionKey: randomUUID(),
      }
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify([
            service.id,
            body.email,
            body.fullName,
            body.contactNumber,
            body.subject,
            body.message,
          ]),
        )
        .digest("hex")
      await f.prisma.serviceInquiry.createMany({
        data: Array.from({ length: hourly ? 5 : 1 }, (_, index) => ({
          serviceId: service.id,
          email: body.email,
          fullName: body.fullName,
          contactNumber: body.contactNumber,
          subject: body.subject,
          message: body.message,
          createdAt: new Date(now - (index === 0 ? age : 1200000 + index)),
          submissionKey: randomUUID(),
          fingerprint: hourly ? `pg060-window-${index}` : fingerprint,
        })),
      })
      lane.mock.timers.enable({ apis: ["Date"], now })
      const result = await submit(body)
      assert.equal(result.status, expected)
      await result.json()
      assert.equal(
        await f.prisma.serviceInquiry.count({ where: { email: body.email } }),
        (hourly ? 5 : 1) + (expected === 201 ? 1 : 0),
      )
    })
  }
})

test("PG-060 T014 management routes enforce page and API permissions", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg057(f.prisma, "pg060-management")
  const permissionRole = await f.prisma.adminAccessRole.create({
    data: {
      name: "PG060 Legacy read",
      nameKey: "pg060-legacy-read",
      permissions: ["services:read"],
    },
  })
  async function actor(
    kind: string,
    access: string[] | null,
    role: "ADMIN" | "SUPERADMIN" = "ADMIN",
  ) {
    const user = await f.prisma.user.create({
      data: {
        email: `${kind}@example.test`,
        fullName: kind,
        role,
        passwordHash: "unused",
        ...(access ? { adminPageAccess: access } : {}),
        ...(kind === "legacy-read"
          ? { adminAccessRoles: { connect: { id: permissionRole.id } } }
          : {}),
      },
    })
    return (await issueSession(user)).token
  }
  const readOnly = await actor("read-only", ["services:read"])
  const editOnly = await actor("edit-only", ["services:read", "services:edit"])
  const legacyRead = await actor("legacy-read", null)
  const elevated = await actor("superadmin", null, "SUPERADMIN")
  const creator = await actor("create-only", [
    "services:read",
    "services:create",
  ])
  await t.test("V082/V083 independent create grant", async () => {
    const create = (token: string) =>
      fetch(`${f.base}/services`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "PG060 create grant",
          description: "Synthetic",
          isActive: true,
          departmentIds: [seed.departmentA.id],
        }),
      })
    const protectedEntry = await pg057Snapshot(f.db)
    for (const token of [readOnly, editOnly, seed.owner.token]) {
      const denied = await create(token)
      assert.equal(denied.status, 403)
      await denied.json()
    }
    assertPg057Unchanged(protectedEntry, await pg057Snapshot(f.db))
    const admitted = await create(creator)
    assert.equal(admitted.status, 201)
    const { service } = (await admitted.json()) as { service: { id: string } }
    const deniedEdit = await fetch(`${f.base}/services/${service.id}/status`, {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${creator}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ isActive: false }),
    })
    assert.equal(deniedEdit.status, 403)
    assert.equal(
      (await f.prisma.service.findUniqueOrThrow({ where: { id: service.id } }))
        .isActive,
      true,
    )
  })
  for (const [variant, token, getStatus, operation, error] of [
    ["V082", readOnly, 200, "PATCH", "Insufficient page permissions"],
    ["V083", editOnly, 200, "DELETE", "Insufficient page permissions"],
    ["V084", legacyRead, 200, "PATCH", "Insufficient permissions"],
    ["V085", seed.owner.token, 403, "PATCH", "Insufficient permissions"],
    ["V086", seed.headA.token, 403, "PATCH", "Insufficient permissions"],
    ["V087", elevated, 200, undefined, undefined],
  ] as const) {
    await t.test(variant, async () => {
      const before = await pg057Snapshot(f.db)
      const headers = {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      }
      const listed = await fetch(`${f.base}/services`, { headers })
      assert.equal(listed.status, getStatus)
      await listed.json()
      if (operation) {
        const denied = await fetch(
          `${f.base}/services/${seed.shared.id}${operation === "PATCH" ? "/status" : ""}`,
          {
            method: operation,
            headers,
            body:
              operation === "PATCH"
                ? JSON.stringify({ isActive: false })
                : undefined,
          },
        )
        assert.equal(denied.status, 403)
        assert.deepEqual(await denied.json(), { error })
      }
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
    })
  }
})

test("PG-060 T015 management persistence respects active and referenced records", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg057(f.prisma, "pg060-lifecycle")
  const request = (method: string, path: string, body?: object) =>
    fetch(`${f.base}/services${path}`, {
      method,
      headers: {
        authorization: `Bearer ${seed.admin.token}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const input = {
    name: "PG060 lifecycle",
    description: "Synthetic lifecycle",
    departmentIds: [seed.departmentA.id],
    isActive: true,
  }
  let id = ""
  async function audit(event: string, expected: number) {
    const records = await f.prisma.serviceOperationLog.findMany({
      where: { subjectId: id, event },
    })
    assert.equal(records.length, expected)
    assert.ok(
      records.every(
        (record) =>
          record.actorId === seed.admin.id && record.outcome === "SUCCESS",
      ),
    )
  }
  await t.test("V088 create", async () => {
    const response = await request("POST", "", input)
    assert.equal(response.status, 201)
    id = ((await response.json()) as { service: { id: string } }).service.id
    const row = await f.prisma.service.findUniqueOrThrow({
      where: { id },
      include: { departments: true },
    })
    assert.equal(row.name, input.name)
    assert.equal(row.description, input.description)
    assert.equal(row.imagePath, null)
    assert.equal(row.isActive, true)
    assert.deepEqual(
      row.departments.map(({ id }) => id),
      [seed.departmentA.id],
    )
    await audit("SERVICE_CREATED", 1)
  })
  await t.test("V089 update", async () => {
    assert.ok(id)
    const response = await request("PUT", `/${id}`, {
      ...input,
      description: "Updated synthetic lifecycle",
    })
    assert.equal(response.status, 200)
    await response.json()
    assert.equal(
      (await f.prisma.service.findUniqueOrThrow({ where: { id } })).description,
      "Updated synthetic lifecycle",
    )
    await audit("SERVICE_UPDATED", 1)
  })
  for (const [variant, isActive] of [
    ["V089-1", false],
    ["V089-2", true],
  ] as const) {
    await t.test(variant, async () => {
      assert.ok(id)
      const response = await request("PATCH", `/${id}/status`, { isActive })
      assert.equal(response.status, 200)
      await response.json()
      assert.equal(
        (await f.prisma.service.findUniqueOrThrow({ where: { id } })).isActive,
        isActive,
      )
      await audit("SERVICE_STATUS_CHANGED", isActive ? 2 : 1)
    })
  }
  await t.test("V089-3 active delete denial", async () => {
    const before = await pg057Snapshot(f.db)
    assert.equal((await request("DELETE", `/${id}`)).status, 409)
    assertPg057Unchanged(before, await pg057Snapshot(f.db))
  })
  await t.test("V089-4 unreferenced inactive delete", async () => {
    await f.prisma.service.update({ where: { id }, data: { isActive: false } })
    const before = await pg057Snapshot(f.db)
    assert.equal((await request("DELETE", `/${id}`)).status, 200)
    assert.equal(await f.prisma.service.findUnique({ where: { id } }), null)
    const event = await f.prisma.serviceOperationLog.findFirst({
      where: { subjectId: id, event: "SERVICE_DELETED" },
    })
    assert.equal(event?.actorId, seed.admin.id)
    assert.ok(event)
    const after = await pg057Snapshot(f.db)
    const key = (row: string) => (JSON.parse(row) as { id: string }).id
    before.Service = before.Service.filter((row) => key(row) !== id)
    before._ServiceDepartments = before._ServiceDepartments.filter(
      (row) =>
        !Object.values(JSON.parse(row) as Record<string, string>).includes(id),
    )
    after.ServiceOperationLog = after.ServiceOperationLog.filter(
      (row) => key(row) !== event.id,
    )
    assertPg057Unchanged(before, after)
  })
  await t.test("V089-5 referenced inactive delete denial", async () => {
    await f.prisma.service.update({
      where: { id: seed.shared.id },
      data: { isActive: false },
    })
    const related = await seed.booking("historical")
    const before = await pg057Snapshot(f.db)
    assert.equal((await request("DELETE", `/${seed.shared.id}`)).status, 409)
    assert.equal(
      (
        await f.prisma.serviceRequest.findUniqueOrThrow({
          where: { id: related.id },
        })
      ).serviceId,
      seed.shared.id,
    )
    assertPg057Unchanged(before, await pg057Snapshot(f.db))
  })
})

test("PG-060 T004 public catalog preserves ordered pages and filter scope", async (t) => {
  const { base, prisma } = await fixture(t)
  const names = Array.from(
    { length: 13 },
    (_, index) => `S${String(index + 1).padStart(2, "0")}`,
  )
  await prisma.service.createMany({
    data: [
      ...names.map((name) => ({
        id: name,
        slug: name.toLowerCase(),
        name,
        iconKey: "design",
        description: name === "S05" ? "Indigo" : "Public design",
      })),
      {
        id: "S00",
        slug: "s00",
        name: "S00",
        iconKey: "design",
        description: "Atlas Indigo",
        isActive: false,
      },
      {
        id: "D01",
        slug: "d01",
        name: "D01",
        iconKey: "sparkles",
        description: "Other category",
      },
    ],
  })
  for (const [variant, query, expected, total, page] of [
    ["V020", "category=design&page=1", names.slice(0, 12), 13, 1],
    ["V021", "category=design&page=2", ["S13"], 13, 2],
    ["V022", "category=design&page=3", [], 13, 3],
    ["V023", "q=Atlas", ["S03"], 1, 1],
    ["V024", "q=indigo", ["S05"], 1, 1],
    ["V025", "q=absent-token", [], 0, 1],
    ["V026", "category=sparkles", ["D01"], 1, 1],
  ] as const) {
    await t.test(variant, async () => {
      if (variant === "V023") {
        await prisma.service.update({
          where: { id: "S03" },
          data: { name: "S03 Atlas" },
        })
      }
      const response = await fetch(`${base}/public/services?${query}`)
      assert.equal(response.status, 200)
      const body = (await response.json()) as {
        services: { id: string }[]
        total: number
        page: number
        pageSize: number
      }
      assert.deepEqual(
        body.services.map(({ id }) => id),
        expected,
      )
      assert.equal(body.total, total)
      assert.equal(body.page, page)
      assert.equal(body.pageSize, 12)
    })
  }
})

test("PG-060 T012 guest terms and durable nonbooking boundaries", async (t) => {
  const previousProxy = process.env.TRUST_PROXY
  process.env.TRUST_PROXY = "127.0.0.1"
  t.after(() => {
    if (previousProxy === undefined) delete process.env.TRUST_PROXY
    else process.env.TRUST_PROXY = previousProxy
  })
  assert.equal(
    process.env.TRUST_PROXY,
    "127.0.0.1",
    "Expected fixture-only proxy policy",
  )
  const { base, prisma } = await fixture(t)
  const originalFetch = globalThis.fetch
  const notificationTargets: string[] = []
  globalThis.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.origin !== new URL(base).origin) {
      notificationTargets.push(url.origin)
      throw new Error(
        "PG-060 guest intake attempted an unowned outbound request",
      )
    }
    return originalFetch(input, options)
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })
  await prisma.service.createMany({
    data: [
      {
        id: "pg060-inquiry",
        slug: "pg060-inquiry",
        name: "Inquiry service",
        description: "Active service",
      },
      {
        id: "pg060-inactive",
        slug: "pg060-inactive",
        name: "Inactive inquiry service",
        description: "Inactive service",
        isActive: false,
      },
    ],
  })
  const input = {
    website: "",
    agreed: true,
    termsAccepted: true,
    termsVersion: "1",
    fullName: "Alex Rivera",
    email: "ALEX.RIVERA@EXAMPLE.TEST",
    contactNumber: "+639123456789",
    subject: "Website redesign",
    message: "Please review the website redesign.",
    submissionKey: randomUUID(),
  }
  const lanes = [
    ["V070", "pg060-inquiry", {}, 201],
    ["V071", "pg060-inquiry", { termsAccepted: undefined }, 400],
    ["V072", "pg060-inquiry", { termsAccepted: false }, 400],
    ["V073", "pg060-inquiry", { termsVersion: "0" }, 409],
    ["V074", "pg060-inactive", {}, 404],
    ["V075", "pg060-missing", {}, 404],
  ] as const
  for (const [index, [variant, service, changes, status]] of lanes.entries()) {
    await t.test(variant, async () => {
      const submissionKey = randomUUID()
      const before = new Date()
      const requestsBefore = await prisma.serviceRequest.findMany({
        orderBy: { id: "asc" },
      })
      const paymentsBefore = await prisma.workflowPayment.findMany({
        orderBy: { id: "asc" },
      })
      const notificationsBefore = await prisma.workflowNotification.findMany({
        orderBy: { id: "asc" },
      })
      const response = await fetch(
        `${base}/public/services/${service}/inquiries`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": `192.0.2.${index + 1}`,
          },
          body: JSON.stringify({ ...input, ...changes, submissionKey }),
        },
      )
      const after = new Date()
      assert.equal(response.status, status)
      assert.deepEqual(
        await prisma.serviceRequest.findMany({ orderBy: { id: "asc" } }),
        requestsBefore,
      )
      assert.deepEqual(
        await prisma.workflowPayment.findMany({ orderBy: { id: "asc" } }),
        paymentsBefore,
      )
      assert.deepEqual(
        await prisma.workflowNotification.findMany({ orderBy: { id: "asc" } }),
        notificationsBefore,
      )
      assert.deepEqual(notificationTargets, [])
      const row = await prisma.serviceInquiry.findUnique({
        where: { submissionKey },
      })
      if (status !== 201) {
        assert.equal(row, null)
        return
      }
      assert.ok(row)
      assert.equal(row.serviceId, service)
      assert.equal(row.email, "alex.rivera@example.test")
      assert.equal(row.termsVersion, "1")
      assert.ok(row.termsAcceptedAt)
      assert.ok(row.termsAcceptedAt >= before && row.termsAcceptedAt <= after)
      const body = (await response.json()) as {
        inquiry: object
        replayed: boolean
      }
      assert.deepEqual(body.inquiry, {
        id: row.id,
        status: "PENDING",
        createdAt: row.createdAt.toISOString(),
      })
      assert.equal(body.replayed, false)
    })
  }
})

test("PG-060 T005 public detail projects only eligible ordered fields", async (t) => {
  const { base, prisma } = await fixture(t)
  const service = await prisma.service.create({
    data: {
      id: "pg060-detail",
      slug: "public-detail",
      name: "Public Detail",
      description: "Synthetic detail",
      imagePath: "https://example.test/private-path",
      pricingTemplate: {
        create: {
          name: "PG060 private price",
          pricingModel: "FIXED",
          amount: "9999.99",
          isPublic: false,
        },
      },
    },
  })
  await prisma.service.create({
    data: {
      id: "pg060-hidden",
      slug: "hidden-detail",
      name: "Hidden Detail",
      description: "Inactive",
      isActive: false,
    },
  })
  const ids = Array.from({ length: 31 }, (_, index) =>
    String(index).padStart(2, "0"),
  )
  await prisma.servicePackage.createMany({
    data: [
      ...ids.map((suffix) => ({
        id: `pg060-package-${suffix}`,
        serviceId: service.id,
        name: `Package ${suffix}`,
        description: "Synthetic package",
        pricingModel: "FIXED" as const,
        amount: "1250.50",
        isPricingPublic: suffix !== "00",
        displayOrder: suffix === "05" ? -1 : 0,
      })),
      {
        id: "pg060-package-inactive",
        serviceId: service.id,
        name: "Inactive package",
        description: "Excluded",
        pricingModel: "CUSTOM_QUOTE",
        isActive: false,
        displayOrder: -2,
      },
    ],
  })
  await prisma.serviceBenefit.createMany({
    data: ids.map((suffix) => ({
      id: `pg060-benefit-${suffix}`,
      serviceId: service.id,
      title: `Benefit ${suffix}`,
      description: "Synthetic benefit",
      displayOrder: suffix === "05" ? -1 : 0,
    })),
  })
  const expected = [
    "05",
    ...ids.slice(0, 30).filter((suffix) => suffix !== "05"),
  ]
  for (const [variant, identifier, status] of [
    ["V027", service.id, 200],
    ["V028", service.slug, 200],
    ["V029", "pg060-hidden", 404],
    ["V030", "pg060-missing", 404],
  ] as const) {
    await t.test(variant, async () => {
      const response = await fetch(`${base}/public/services/${identifier}`)
      assert.equal(response.status, status)
      if (status !== 200) return
      const { service: record } = (await response.json()) as {
        service: {
          id: string
          pricing: unknown
          packages: { id: string; pricing: unknown }[]
          keyBenefits: { id: string }[]
        }
      }
      assert.equal(record.id, service.id)
      assert.deepEqual(Object.keys(record).sort(), [
        "clientRequirements",
        "description",
        "iconKey",
        "id",
        "imageAltText",
        "imageUrl",
        "keyBenefits",
        "name",
        "packages",
        "pricing",
        "slug",
      ])
      for (const key of ["imagePath", "employees", "inquiries"]) {
        assert.equal(Object.hasOwn(record, key), false)
      }
      assert.equal(record.pricing, null, "V031 private price")
      assert.equal(
        record.packages.find(({ id }) => id === "pg060-package-00")?.pricing,
        null,
      )
      assert.deepEqual(
        record.packages.find(({ id }) => id === "pg060-package-01")?.pricing,
        {
          amount: "1250.5",
          currency: "PHP",
          pricingModel: "FIXED",
          billingInterval: null,
        },
        "V032 public price",
      )
      assert.deepEqual(
        record.packages.map(({ id }) => id),
        expected.map((suffix) => `pg060-package-${suffix}`),
        "V033",
      )
      assert.deepEqual(
        record.keyBenefits.map(({ id }) => id),
        expected.map((suffix) => `pg060-benefit-${suffix}`),
        "V034",
      )
    })
  }
  for (const [ordinal, removed] of [
    [30, "30"],
    [29, "29"],
  ] as const) {
    await t.test(`V033/V034 exactly ${ordinal} eligible rows`, async () => {
      await prisma.servicePackage.update({
        where: { id: `pg060-package-${removed}` },
        data: { isActive: false },
      })
      await prisma.serviceBenefit.delete({
        where: { id: `pg060-benefit-${removed}` },
      })
      const response = await fetch(`${base}/public/services/${service.id}`)
      assert.equal(response.status, 200)
      const { service: record } = (await response.json()) as {
        service: { packages: { id: string }[]; keyBenefits: { id: string }[] }
      }
      assert.deepEqual(
        record.packages.map(({ id }) => id),
        expected.slice(0, ordinal).map((suffix) => `pg060-package-${suffix}`),
      )
      assert.deepEqual(
        record.keyBenefits.map(({ id }) => id),
        expected.slice(0, ordinal).map((suffix) => `pg060-benefit-${suffix}`),
      )
    })
  }
})

test("PG-060 T006 public directory validates raw query and page boundaries", async (t) => {
  const { base, prisma, db } = await fixture(t)
  await prisma.service.create({
    data: {
      id: "pg060-boundary",
      slug: "pg060-boundary",
      name: "Boundary",
      description: "Synthetic",
    },
  })
  for (const [variant, path, status] of [
    ["V035", "?page=1", 200],
    ["V036", "?page=99999", 200],
    ["V037", "?page=0", 400],
    ["V038", "?page=100000", 400],
    ["V039", `?q=${"q".repeat(120)}`, 200],
    ["V040", `?q=${"q".repeat(121)}`, 400],
    ["V041", "?q=a&q=b", 400],
    ["V042", "?category=unsupported", 400],
  ] as const) {
    await t.test(variant, async () => {
      const before = await pg057Snapshot(db)
      const response = await fetch(`${base}/public/services${path}`)
      assert.equal(response.status, status)
      await response.json()
      assertPg057Unchanged(before, await pg057Snapshot(db))
    })
  }
})
