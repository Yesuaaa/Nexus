import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { PGlite } from "@electric-sql/pglite"
import {
  Role,
  ServiceRequestStatus,
  type User,
} from "../src/generated/prisma/client.js"
import { issueSession } from "../src/features/auth/auth.service.js"
import { readMigration, startPgliteApp } from "./support/pglite-app.js"
import {
  pg059Vertical,
  pg059OrderedHistory,
  pg059Cancellation,
  pg059Submission,
} from "./support/pg059-additive.js"

const historicalStatusLabels = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "AWAITING_CLIENT_INFO",
  "READY_FOR_QUOTATION",
  "ACTIVATED",
  "CONCLUDED",
  "CLOSED",
  "CANCELLED",
]

test("request lifecycle migration preserves legacy records and supports already upgraded databases", async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      CREATE TYPE "ServiceRequestStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
      CREATE TABLE requests (id integer, status "ServiceRequestStatus" DEFAULT 'PENDING');
      INSERT INTO requests VALUES (1, 'PENDING'), (2, 'IN_PROGRESS'), (3, 'COMPLETED'), (4, 'CANCELLED');
    `)
    const sql = await readMigration(
      "20261030220000_align_service_request_statuses",
    )
    await db.exec(sql)
    await db.exec(sql)
    await db.exec(
      await readMigration("20261117120000_align_project_request_statuses"),
    )
    await db.exec("INSERT INTO requests (id) VALUES (5)")
    const result = await db.query<{ status: string }>(
      "SELECT status::text FROM requests ORDER BY id",
    )
    assert.deepEqual(
      result.rows.map((row) => row.status),
      ["SUBMITTED", "UNDER_REVIEW", "CLOSED", "CANCELLED", "SUBMITTED"],
    )
    const statuses = await db.query<{ enumlabel: string }>(
      "SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'ServiceRequestStatus'",
    )
    assert.deepEqual(
      statuses.rows.map((row) => row.enumlabel).sort(),
      [...historicalStatusLabels].sort(),
    )
  } finally {
    await db.close()
  }
})

test("combined inbox and client lifecycle migrations preserve status history and defaults", async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      CREATE TYPE "ServiceRequestStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
      CREATE TABLE "ServiceRequest" (id integer PRIMARY KEY, status "ServiceRequestStatus" NOT NULL DEFAULT 'PENDING');
      CREATE TABLE "ServiceRequestHistory" (id integer, "fromStatus" "ServiceRequestStatus", "toStatus" "ServiceRequestStatus" DEFAULT 'IN_PROGRESS');
      CREATE INDEX history_status ON "ServiceRequestHistory" ("toStatus");
      INSERT INTO "ServiceRequest" VALUES (1, 'PENDING'), (2, 'IN_PROGRESS'), (3, 'COMPLETED');
      INSERT INTO "ServiceRequestHistory" VALUES (1, NULL, 'PENDING'), (2, 'PENDING', 'IN_PROGRESS'), (3, 'IN_PROGRESS', 'COMPLETED');
    `)
    await db.exec(
      await readMigration("20261030153000_department_request_inbox"),
    )
    await db.exec(
      `INSERT INTO "ServiceRequest" VALUES (4, 'UNDER_REVIEW'); INSERT INTO "ServiceRequestHistory" VALUES (4, 'IN_PROGRESS', 'UNDER_REVIEW');`,
    )
    const reconciliation = await readMigration(
      "20261030215900_reconcile_inbox_request_statuses",
    )
    await db.exec(reconciliation)
    await db.exec(reconciliation)
    await db.exec(
      await readMigration("20261030220000_align_service_request_statuses"),
    )
    await db.exec(
      await readMigration("20261117120000_align_project_request_statuses"),
    )
    await db.exec(
      `INSERT INTO "ServiceRequest" (id) VALUES (5); INSERT INTO "ServiceRequestHistory" (id) VALUES (5);`,
    )
    const statuses = await db.query<{ status: string }>(
      `SELECT status::text FROM "ServiceRequest" ORDER BY id`,
    )
    assert.deepEqual(
      statuses.rows.map((row) => row.status),
      ["SUBMITTED", "UNDER_REVIEW", "CLOSED", "UNDER_REVIEW", "SUBMITTED"],
    )
    const history = await db.query<{
      fromStatus: string | null
      toStatus: string
    }>(
      `SELECT "fromStatus"::text, "toStatus"::text FROM "ServiceRequestHistory" ORDER BY id`,
    )
    assert.deepEqual(history.rows, [
      { fromStatus: null, toStatus: "SUBMITTED" },
      { fromStatus: "SUBMITTED", toStatus: "UNDER_REVIEW" },
      { fromStatus: "UNDER_REVIEW", toStatus: "CLOSED" },
      { fromStatus: "UNDER_REVIEW", toStatus: "UNDER_REVIEW" },
      { fromStatus: null, toStatus: "UNDER_REVIEW" },
    ])
    const labels = await db.query<{ enumlabel: string }>(
      `SELECT enumlabel FROM pg_enum WHERE enumtypid = to_regtype('"ServiceRequestStatus"')`,
    )
    assert.deepEqual(
      labels.rows.map((row) => row.enumlabel).sort(),
      [...historicalStatusLabels].sort(),
    )
  } finally {
    await db.close()
  }
})

test(
  "Client portal service request submission and dynamic requirements validation",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, db, origin } = await startPgliteApp(t)
    const base = `${origin}/api/client`

    // Seed roles and sessions
    const tokens = new Map<string, string>()
    const users = new Map<string, User>()
    for (const role of ["ADMIN", "STAFF", "USER"] as const) {
      const email = `${role.toLowerCase()}@example.com`
      const user = await prisma.user.create({
        data: {
          email,
          role,
          fullName: `${role} Account`,
          passwordHash: "hash",
          isActive: true,
        },
      })
      users.set(role, user)
      const { token } = await issueSession(user)
      tokens.set(role, token)
    }

    // Seed a second client to test multi-tenant request isolation
    const clientB = await prisma.user.create({
      data: {
        email: "client.b@example.com",
        role: Role.USER,
        fullName: "Client B",
        passwordHash: "hash",
        isActive: true,
      },
    })
    const { token: clientBToken } = await issueSession(clientB)
    tokens.set("CLIENT_B", clientBToken)

    // Seed Department
    const departmentA = await prisma.department.create({
      data: { name: "Design & Development", code: "DND", color: "blue" },
    })
    const departmentB = await prisma.department.create({
      data: { name: "Marketing", code: "MKT", color: "violet" },
    })

    // Seed Specialists (Employees)
    const specialistA = await prisma.employee.create({
      data: {
        employeeId: "EMP-001",
        fullName: "Alice Specialist",
        userId: users.get("STAFF")!.id,
        position: "Lead UI Designer",
        departmentId: departmentA.id,
        status: "ACTIVE",
      },
    })
    const specialistOtherDept = await prisma.employee.create({
      data: {
        employeeId: "EMP-002",
        fullName: "Bob Marketer",
        position: "SEO Specialist",
        departmentId: departmentB.id,
        status: "ACTIVE",
      },
    })
    const specialistInactive = await prisma.employee.create({
      data: {
        employeeId: "EMP-003",
        fullName: "Charlie OnLeave",
        position: "Staff Developer",
        departmentId: departmentA.id,
        status: "INACTIVE",
      },
    })

    // Seed Services
    const activeService = await prisma.service.create({
      data: {
        name: "Website Redesign",
        description: "Full service web redesign and revamp.",
        isActive: true,
        clientRequirements: ["brandGuidelines", "targetAudience"],
        departments: { connect: [{ id: departmentA.id }] },
      },
    })

    const inactiveService = await prisma.service.create({
      data: {
        name: "Legacy Flash Maintenance",
        description: "Legacy offering no longer available.",
        isActive: false,
        departments: { connect: [{ id: departmentA.id }] },
      },
    })

    // Seed Packages for active service
    const activePackage = await prisma.servicePackage.create({
      data: {
        serviceId: activeService.id,
        name: "Enterprise Overhaul",
        description: "Complete design and build with dedicated support.",
        includedFeatures: ["Wireframes", "Design System", "Custom Code"],
        pricingModel: "FIXED",
        amount: 150000.0,
        currency: "PHP",
        isActive: true,
        displayOrder: 1,
        isRecommended: true,
      },
    })

    const inactivePackage = await prisma.servicePackage.create({
      data: {
        serviceId: activeService.id,
        name: "Deprecated Starter",
        description: "Old tier.",
        pricingModel: "FIXED",
        amount: 20000.0,
        currency: "PHP",
        isActive: false,
      },
    })

    const request = (
      path: string,
      actor = "USER",
      method = "GET",
      body?: unknown,
    ) =>
      fetch(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${tokens.get(actor)}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })

    const input = {
      serviceId: activeService.id,
      packageId: activePackage.id,
      preferredSpecialistId: specialistA.id,
      submissionKey: randomUUID(),
      goals: "Improve accessibility and conversion.",
      requirements: "Build an accessible client portal.",
      expectedTimeline: "Within three months",
      additionalDetails: "Use the existing brand guidelines.",
    }
    await t.test(
      "client routes reject anonymous and non-client accounts",
      async (check) => {
        for (const path of [
          "/services",
          `/services/${activeService.id}`,
          `/services/${activeService.id}/specialists`,
          "/service-requests",
        ]) {
          assert.equal((await fetch(`${base}${path}`)).status, 401)
          for (const actor of ["ADMIN", "STAFF"])
            assert.equal((await request(path, actor)).status, 403)
        }
        assert.equal(
          (await request("/service-requests", "ADMIN", "POST", input)).status,
          403,
        )
        if (process.env.PG059_ADDITIVE === "1")
          await pg059Vertical(check, { prisma, db, origin })
      },
    )
    await t.test(
      "catalog and detail include benefits, image URLs and active packages",
      async () => {
        const list = await request("/services")
        assert.equal(list.status, 200)
        const data = (await list.json()) as {
          services: {
            id: string
            packages: { id: string }[]
            keyBenefits: unknown[]
            imageUrl: string | null
            bookingAvailable: boolean
          }[]
        }
        assert.equal(data.services.length, 1)
        assert.equal(data.services[0].id, activeService.id)
        assert.deepEqual(
          data.services[0].packages.map((item) => item.id),
          [activePackage.id],
        )
        assert.ok(Array.isArray(data.services[0].keyBenefits))
        assert.equal(data.services[0].imageUrl, null)
        assert.equal(data.services[0].bookingAvailable, false)
        const detail = await request(`/services/${activeService.id}`)
        assert.equal(detail.status, 200)
        assert.deepEqual(
          ((await detail.json()) as { service: unknown }).service,
          data.services[0],
        )
        assert.equal(
          (await request(`/services/${inactiveService.id}`)).status,
          404,
        )
      },
    )
    await t.test(
      "specialists require an active staff login in a responsible department",
      async () => {
        const noAccount = await prisma.employee.create({
          data: {
            employeeId: "EMP-NO-LOGIN",
            fullName: "No Login",
            departmentId: departmentA.id,
            status: "ACTIVE",
          },
        })
        const response = await request(
          `/services/${activeService.id}/specialists`,
        )
        assert.equal(response.status, 200)
        const { specialists } = (await response.json()) as {
          specialists: { id: string }[]
        }
        assert.deepEqual(
          specialists.map((item) => item.id),
          [specialistA.id],
        )
        assert.ok(
          !specialists.some((item) =>
            [
              noAccount.id,
              specialistInactive.id,
              specialistOtherDept.id,
            ].includes(item.id),
          ),
        )
      },
    )
    await t.test(
      "submission validates requirements, package and specialist eligibility",
      async () => {
        for (const change of [
          { goals: "" },
          { requirements: "" },
          { expectedTimeline: "" },
          { submissionKey: "invalid" },
        ]) {
          assert.equal(
            (
              await request("/service-requests", "USER", "POST", {
                ...input,
                ...change,
              })
            ).status,
            400,
          )
        }
        for (const change of [
          { serviceId: inactiveService.id },
          { packageId: inactivePackage.id },
          { packageId: null },
          { preferredSpecialistId: specialistOtherDept.id },
        ]) {
          assert.equal(
            (
              await request("/service-requests", "USER", "POST", {
                ...input,
                ...change,
              })
            ).status,
            409,
          )
        }
      },
    )
    await t.test(
      "new bookings require an active head in a linked department",
      async () => {
        async function bookingAvailable() {
          const response = await request(`/services/${activeService.id}`)
          assert.equal(response.status, 200)
          const { service } = (await response.json()) as {
            service: { bookingAvailable: boolean }
          }
          return service.bookingAvailable
        }

        async function expectUnavailable() {
          assert.equal(await bookingAvailable(), false)
          const response = await request(
            "/service-requests",
            "USER",
            "POST",
            input,
          )
          assert.equal(response.status, 409)
          assert.equal(
            ((await response.json()) as { error: string }).error,
            "Booking is temporarily unavailable",
          )
          assert.equal(
            await prisma.serviceRequest.count({
              where: { submissionKey: input.submissionKey },
            }),
            0,
          )
        }

        await expectUnavailable()
        const head = users.get("STAFF")!
        await prisma.department.update({
          where: { id: departmentB.id },
          data: { headId: head.id },
        })
        await expectUnavailable()
        await prisma.service.update({
          where: { id: activeService.id },
          data: { departments: { connect: { id: departmentB.id } } },
        })
        await prisma.user.update({
          where: { id: head.id },
          data: { isActive: false },
        })
        await expectUnavailable()
        await prisma.user.update({
          where: { id: head.id },
          data: { isActive: true },
        })
        assert.equal(await bookingAvailable(), true)
      },
    )
    let requestId = ""
    await t.test(
      "submission snapshots public pricing, preserves requirements and safely replays retries",
      async (check) => {
        const response = await request("/service-requests", "USER", "POST", {
          ...input,
          clientId: clientB.id,
        })
        assert.equal(response.status, 201)
        const receipt = (
          (await response.json()) as {
            serviceRequest: {
              id: string
              referenceNumber: string
              status: string
            }
          }
        ).serviceRequest
        requestId = receipt.id
        assert.match(receipt.referenceNumber, /^SR-[A-F0-9-]{36}$/)
        assert.equal(receipt.status, "SUBMITTED")
        const record = await prisma.serviceRequest.findUniqueOrThrow({
          where: { id: receipt.id },
        })
        assert.equal(record.clientId, users.get("USER")!.id)
        assert.equal(record.projectGoals, input.goals)
        assert.equal(record.projectRequirements, input.requirements)
        assert.equal(record.preferredSpecialistName, specialistA.fullName)
        assert.equal(record.packageName, activePackage.name)
        assert.equal(Number(record.quotedPrice), 150000)
        const detailsUrl =
          base.replace(/\/client$/, "") + "/service-requests/" + receipt.id
        const detailsResponse = await fetch(detailsUrl, {
          headers: { authorization: `Bearer ${tokens.get("USER")}` },
        })
        assert.equal(detailsResponse.status, 200)
        const details = (
          (await detailsResponse.json()) as {
            serviceRequest: {
              referenceNumber: string
              packageName: string
              preferredSpecialistName: string
              quotedPrice: string
              projectRequirements: string
              acceptedDepartmentId: string | null
              clientId?: string
            }
          }
        ).serviceRequest
        assert.equal(details.referenceNumber, receipt.referenceNumber)
        assert.equal(details.packageName, activePackage.name)
        assert.equal(details.preferredSpecialistName, specialistA.fullName)
        assert.equal(Number(details.quotedPrice), 150000)
        assert.equal(details.projectRequirements, input.requirements)
        assert.equal(details.acceptedDepartmentId, null)
        assert.equal(details.clientId, undefined)
        assert.equal(
          (
            await fetch(detailsUrl, {
              headers: { authorization: `Bearer ${tokens.get("CLIENT_B")}` },
            })
          ).status,
          404,
        )
        await prisma.department.update({
          where: { id: departmentB.id },
          data: { headId: null },
        })
        const replay = await request("/service-requests", "USER", "POST", input)
        assert.equal(replay.status, 201)
        assert.deepEqual(
          ((await replay.json()) as { serviceRequest: unknown }).serviceRequest,
          receipt,
        )
        await prisma.department.update({
          where: { id: departmentB.id },
          data: { headId: users.get("STAFF")!.id },
        })
        assert.equal(
          (
            await request("/service-requests", "USER", "POST", {
              ...input,
              goals: "Different goals",
            })
          ).status,
          409,
        )
        assert.equal(
          await prisma.serviceRequest.count({
            where: { clientId: users.get("USER")!.id },
          }),
          1,
        )
        if (process.env.PG059_ADDITIVE === "1")
          await pg059Submission(check, { prisma, db, origin })
      },
    )
    await t.test(
      "history scopes records, totals and summary to the signed-in client",
      async () => {
        const response = await request(
          "/service-requests?clientId=" + clientB.id,
        )
        assert.equal(response.status, 200)
        const history = (await response.json()) as {
          requests: {
            id: string
            projectGoals: string
            quotedPrice: string
            clientId?: string
          }[]
          total: number
          summary: { total: number; pending: number }
        }
        assert.equal(history.total, 1)
        assert.equal(history.requests[0].id, requestId)
        assert.equal(history.requests[0].projectGoals, input.goals)
        assert.equal(history.requests[0].clientId, undefined)
        assert.equal(history.summary.total, 1)
        assert.equal(history.summary.pending, 1)
        const other = await request("/service-requests", "CLIENT_B")
        assert.equal(((await other.json()) as { total: number }).total, 0)
      },
    )
    await t.test(
      "hidden prices stay hidden in list, detail, submission and history",
      async () => {
        const template = await prisma.pricingTemplate.create({
          data: {
            name: "Internal rate",
            pricingModel: "FIXED",
            amount: 99999,
            isPublic: false,
          },
        })
        await prisma.service.update({
          where: { id: activeService.id },
          data: { pricingTemplateId: template.id },
        })
        await prisma.servicePackage.update({
          where: { id: activePackage.id },
          data: {
            isPricingPublic: false,
            amount: 88888,
            billingInterval: "MONTHLY",
          },
        })
        for (const path of ["/services", `/services/${activeService.id}`]) {
          const data = (await (await request(path)).json()) as {
            services?: {
              pricingTemplate: unknown
              packages: { amount: unknown; billingInterval: unknown }[]
            }[]
            service?: {
              pricingTemplate: unknown
              packages: { amount: unknown; billingInterval: unknown }[]
            }
          }
          const service = data.service ?? data.services![0]
          assert.equal(service.pricingTemplate, null)
          assert.equal(service.packages[0].amount, null)
          assert.equal(service.packages[0].billingInterval, null)
        }
        const response = await request(
          "/service-requests",
          "CLIENT_B",
          "POST",
          { ...input, preferredSpecialistId: null },
        )
        assert.equal(response.status, 201)
        const history = (await (
          await request("/service-requests", "CLIENT_B")
        ).json()) as {
          requests: { quotedPrice: unknown; pricingModel: string }[]
        }
        assert.equal(history.requests[0].quotedPrice, null)
        assert.equal(history.requests[0].pricingModel, "CUSTOM_QUOTE")
      },
    )
    await t.test(
      "history validates filters, paginates, sorts and searches across all records",
      async (check) => {
        for (const query of [
          "page=0",
          "page=abc",
          "status=BAD",
          "sortOrder=bad",
          "status=SUBMITTED&status=CLOSED",
          "search=" + "x".repeat(101),
        ])
          assert.equal(
            (await request(`/service-requests?${query}`)).status,
            400,
          )
        for (let index = 0; index < 11; index++)
          await prisma.serviceRequest.create({
            data: {
              clientId: users.get("USER")!.id,
              serviceId: activeService.id,
              title: `Historical request ${index}`,
              status: "CONCLUDED",
              createdAt: new Date(2026, 0, index + 1),
            },
          })
        const first = (await (await request("/service-requests")).json()) as {
          total: number
          requests: { id: string }[]
          summary: { total: number; completed: number }
        }
        assert.equal(first.total, 12)
        assert.equal(first.requests.length, 10)
        assert.equal(first.summary.total, 12)
        assert.equal(first.summary.completed, 11)
        const second = (await (
          await request("/service-requests?page=2")
        ).json()) as { requests: { id: string }[] }
        assert.equal(second.requests.length, 2)
        assert.ok(
          !second.requests.some((item) =>
            first.requests.some((other) => other.id === item.id),
          ),
        )
        const filtered = (await (
          await request(
            "/service-requests?status=CONCLUDED&search=Historical%20request%201&sortOrder=asc",
          )
        ).json()) as {
          requests: { title: string }[]
          total: number
          summary: { total: number }
        }
        assert.equal(filtered.total, 2)
        assert.deepEqual(
          filtered.requests.map((item) => item.title),
          ["Historical request 1", "Historical request 10"],
        )
        assert.equal(filtered.summary.total, 12)
        const noMatch = (await (
          await request("/service-requests?search=another-client-secret")
        ).json()) as { total: number }
        assert.equal(noMatch.total, 0)
        if (process.env.PG059_ADDITIVE === "1")
          await pg059OrderedHistory(check, { prisma, db, origin })
      },
    )
    await t.test(
      "history reads and filters every manager lifecycle status with accurate totals",
      async () => {
        for (const status of Object.values(ServiceRequestStatus)) {
          await prisma.serviceRequest.create({
            data: {
              clientId: clientB.id,
              serviceId: activeService.id,
              title: `Lifecycle ${status}`,
              status,
            },
          })
        }
        for (const status of Object.values(ServiceRequestStatus)) {
          const response = await request(
            `/service-requests?status=${status}`,
            "CLIENT_B",
          )
          assert.equal(response.status, 200)
          const history = (await response.json()) as {
            requests: { status: string }[]
            total: number
            summary: {
              total: number
              pending: number
              inProgress: number
              completed: number
              cancelled: number
            }
          }
          assert.equal(history.total, status === "SUBMITTED" ? 2 : 1)
          assert.ok(history.requests.every((row) => row.status === status))
          assert.deepEqual(history.summary, {
            total: 9,
            pending: 2,
            inProgress: 4,
            completed: 1,
            cancelled: 2,
          })
        }
      },
    )
    await t.test(
      "client cancellation updates only owner-held requests in cancellable states",
      async (check) => {
        const cancellableStatuses = [
          ServiceRequestStatus.SUBMITTED,
          ServiceRequestStatus.UNDER_REVIEW,
          ServiceRequestStatus.AWAITING_CLIENT_INFO,
          ServiceRequestStatus.READY_FOR_QUOTATION,
        ]
        for (const status of cancellableStatuses) {
          const eligible = await prisma.serviceRequest.create({
            data: {
              clientId: users.get("USER")!.id,
              serviceId: activeService.id,
              title: "Eligible cancellation " + status,
              status,
            },
          })
          const response = await request(
            "/service-requests/" + eligible.id + "/cancel",
            "USER",
            "POST",
          )
          assert.equal(response.status, 200)
          assert.deepEqual(await response.json(), { success: true })
          const updated = await prisma.serviceRequest.findUniqueOrThrow({
            where: { id: eligible.id },
          })
          assert.equal(updated.status, ServiceRequestStatus.CANCELLED)
        }

        const otherClientRequest = await prisma.serviceRequest.create({
          data: {
            clientId: clientB.id,
            serviceId: activeService.id,
            title: "Other client's request",
            status: ServiceRequestStatus.SUBMITTED,
          },
        })
        const foreignResponse = await request(
          "/service-requests/" + otherClientRequest.id + "/cancel",
          "USER",
          "POST",
        )
        assert.equal(foreignResponse.status, 409)
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: otherClientRequest.id },
            })
          ).status,
          ServiceRequestStatus.SUBMITTED,
        )

        const acceptedRequest = await prisma.serviceRequest.create({
          data: {
            clientId: users.get("USER")!.id,
            serviceId: activeService.id,
            acceptedDepartmentId: departmentA.id,
            title: "Accepted request",
            status: ServiceRequestStatus.UNDER_REVIEW,
          },
        })
        const acceptedResponse = await request(
          "/service-requests/" + acceptedRequest.id + "/cancel",
          "USER",
          "POST",
        )
        assert.equal(acceptedResponse.status, 409)
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: acceptedRequest.id },
            })
          ).status,
          ServiceRequestStatus.UNDER_REVIEW,
        )

        const closedRequest = await prisma.serviceRequest.create({
          data: {
            clientId: users.get("USER")!.id,
            serviceId: activeService.id,
            title: "Closed request",
            status: ServiceRequestStatus.CLOSED,
          },
        })
        const closedResponse = await request(
          "/service-requests/" + closedRequest.id + "/cancel",
          "USER",
          "POST",
        )
        assert.equal(closedResponse.status, 409)
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: closedRequest.id },
            })
          ).status,
          ServiceRequestStatus.CLOSED,
        )
        if (process.env.PG059_ADDITIVE === "1")
          await pg059Cancellation(check, { prisma, db, origin })
      },
    )
  },
)
