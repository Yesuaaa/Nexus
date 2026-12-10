import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { validateServiceInput } from "../../../src/features/services/services.schema.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "service persistence keeps request history and honors validated pricing limits",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "services-admin@example.test",
        fullName: "Services Admin",
        role: "ADMIN",
        passwordHash: "unused-test-hash",
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "services-client@example.test",
        fullName: "Services Client",
        role: "USER",
        passwordHash: "unused-test-hash",
      },
    })
    const department = await prisma.department.create({
      data: { name: "Services Test Department", code: "SVC" },
    })
    const token = (await issueSession(admin)).token

    async function request(path: string, method: string, body?: unknown) {
      return fetch(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    }

    await t.test(
      "inactive services remain undeletable while service requests reference them",
      async () => {
        const created = await request("/services", "POST", {
          name: "History Retained Service",
          description: "Service with a historical request",
          departmentIds: [department.id],
          isActive: true,
        })
        assert.equal(created.status, 201)
        const { service } = (await created.json()) as {
          service: { id: string }
        }
        const serviceRequest = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "Previously submitted request",
          },
        })

        const deactivated = await request(
          `/services/${service.id}/status`,
          "PATCH",
          {
            isActive: false,
          },
        )
        assert.equal(deactivated.status, 200)

        const rejectedDeletion = await request(
          `/services/${service.id}`,
          "DELETE",
        )
        assert.equal(rejectedDeletion.status, 409)
        assert.deepEqual(await rejectedDeletion.json(), {
          error:
            "This service cannot be deleted because existing records use it",
        })
        assert.equal(
          (await prisma.service.findUnique({ where: { id: service.id } }))?.id,
          service.id,
        )
        assert.equal(
          (
            await prisma.serviceRequest.findUnique({
              where: { id: serviceRequest.id },
            })
          )?.serviceId,
          service.id,
        )

        await prisma.serviceRequest.delete({ where: { id: serviceRequest.id } })
        const deleted = await request(`/services/${service.id}`, "DELETE")
        assert.equal(deleted.status, 200)
        assert.equal(
          await prisma.service.findUnique({ where: { id: service.id } }),
          null,
        )
      },
    )

    const fixedPackage = (amount: number) => ({
      name: "Fixed price package",
      description: "Service at the pricing boundary",
      includedFeatures: ["One deliverable"],
      pricingModel: "FIXED",
      currency: "PHP",
      amount,
      billingInterval: null,
      isPricingPublic: true,
      isActive: true,
      isRecommended: false,
      displayOrder: 0,
    })

    await t.test(
      "package pricing at the Decimal(12,2) maximum persists",
      async () => {
        const input = {
          name: "Database Decimal Maximum Service",
          description: "Pricing at the database decimal maximum",
          departmentIds: [department.id],
          isActive: true,
          packages: [fixedPackage(9_999_999_999.99)],
        }
        assert.equal(validateServiceInput(input).error, undefined)

        const response = await request("/services", "POST", input)
        const result = {
          status: response.status,
          serviceCount: await prisma.service.count({
            where: { name: input.name },
          }),
          packageCount: await prisma.servicePackage.count({
            where: { service: { name: input.name } },
          }),
        }
        assert.deepEqual(result, {
          status: 201,
          serviceCount: 1,
          packageCount: 1,
        })
      },
    )

    await t.test(
      "pricing above the Decimal(12,2) maximum is rejected before persistence",
      async () => {
        const input = {
          name: "Out of Range Service",
          description: "Pricing above the database decimal maximum",
          departmentIds: [department.id],
          isActive: true,
          packages: [fixedPackage(10_000_000_000)],
        }
        assert.equal(validateServiceInput(input).error, undefined)

        const response = await request("/services", "POST", input)
        const result = {
          status: response.status,
          serviceCount: await prisma.service.count({
            where: { name: input.name },
          }),
          packageCount: await prisma.servicePackage.count({
            where: { service: { name: input.name } },
          }),
        }
        assert.deepEqual(
          result,
          { status: 400, serviceCount: 0, packageCount: 0 },
          "Out-of-range pricing should be rejected as invalid input instead of failing during persistence",
        )
      },
    )

    const create = async (name: string, packageNames: string[]) => {
      const response = await request("/services", "POST", {
        name,
        description: "Original description",
        departmentIds: [department.id],
        isActive: true,
        packages: packageNames.map((packageName, displayOrder) => ({
          ...fixedPackage(1000),
          name: packageName,
          displayOrder,
        })),
      })
      assert.equal(response.status, 201, await response.clone().text())
      return ((await response.json()) as { service: SavedService }).service
    }
    const packageInput = (item: SavedService["packages"][number]) => ({
      ...item,
      amount: Number(item.amount),
    })

    await t.test(
      "a stale edit is refused and changes nothing another admin saved",
      async () => {
        const opened = await create("Stale Edit Service", ["Basic"])
        const path = `/services/${opened.id}`
        const newer = await request(path, "PUT", {
          updatedAt: opened.updatedAt,
          packages: [
            { ...packageInput(opened.packages[0]!), amount: 1500 },
            { ...fixedPackage(3000), name: "Gold", displayOrder: 1 },
          ],
        })
        assert.equal(newer.status, 200, await newer.clone().text())
        assert.equal(
          (await request(`${path}/status`, "PATCH", { isActive: false }))
            .status,
          200,
        )

        const stale = await request(path, "PUT", {
          updatedAt: opened.updatedAt,
          description: "Typed on the old version",
          packages: opened.packages.map(packageInput),
        })
        assert.equal(stale.status, 409)
        assert.equal(
          ((await stale.json()) as { code?: string }).code,
          "SERVICE_CHANGED",
        )
        const latest = (
          (await (await request(path, "GET")).json()) as {
            service: SavedService
          }
        ).service
        assert.equal(latest.description, "Original description")
        assert.equal(latest.isActive, false)
        assert.deepEqual(
          latest.packages.map(({ name, amount }) => [name, Number(amount)]),
          [
            ["Basic", 1500],
            ["Gold", 3000],
          ],
        )

        // Saved again on the latest version: only the description changes.
        const saved = await request(path, "PUT", {
          updatedAt: latest.updatedAt,
          description: "Typed on the old version",
        })
        assert.equal(saved.status, 200, await saved.clone().text())
        const { service } = (await saved.json()) as { service: SavedService }
        assert.deepEqual(
          { ...service, updatedAt: null },
          {
            ...latest,
            description: "Typed on the old version",
            updatedAt: null,
          },
        )
      },
    )

    await t.test("two saves of the same version cannot both win", async () => {
      const opened = await create("Concurrent Edit Service", ["Basic"])
      const responses = await Promise.all(
        ["First", "Second"].map((description) =>
          request(`/services/${opened.id}`, "PUT", {
            updatedAt: opened.updatedAt,
            description: `${description} description`,
          }),
        ),
      )
      assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409])
    })

    await t.test("packages can swap names in one save", async () => {
      const opened = await create("Swap Service", ["Basic", "Standard"])
      const [basic, standard] = opened.packages.map(packageInput)
      const swapped = await request(`/services/${opened.id}`, "PUT", {
        updatedAt: opened.updatedAt,
        packages: [
          { ...basic, name: "Standard" },
          { ...standard, name: "Basic" },
        ],
      })
      assert.equal(swapped.status, 200, await swapped.clone().text())
      assert.deepEqual(
        ((await swapped.json()) as { service: SavedService }).service.packages
          .map(({ id, name }) => [id, name])
          .sort(),
        [
          [basic!.id, "Standard"],
          [standard!.id, "Basic"],
        ].sort(),
      )
    })

    await t.test(
      "older services over today's package limits stay editable",
      async () => {
        const service = await prisma.service.create({
          data: {
            name: "Older Service",
            description: "Saved before the limits",
            departments: { connect: { id: department.id } },
            packages: {
              create: ["A1", "B1", "C1", "D1"].map((name, displayOrder) => ({
                name,
                description: "Older package",
                pricingModel: "CUSTOM_QUOTE" as const,
                displayOrder,
              })),
            },
          },
          include: { packages: { orderBy: { displayOrder: "asc" } } },
        })
        const path = `/services/${service.id}`
        assert.equal(
          (await request(path, "PUT", { description: "Typo fixed" })).status,
          200,
        )
        const packages = service.packages.map((item) => ({
          ...item,
          amount: null,
        }))
        assert.equal(
          (
            await request(path, "PUT", {
              packages: packages.map((item) => ({
                ...item,
                description: "Reworded package",
              })),
            })
          ).status,
          200,
        )
        const added = { ...fixedPackage(1000), name: "E1" }
        for (const body of [
          { packages: [...packages, added] },
          { packages: [...packages.slice(1), added] },
          { packages: [{ ...added, includedFeatures: [] }] },
        ])
          assert.equal((await request(path, "PUT", body)).status, 400)
        assert.equal(
          await prisma.servicePackage.count({
            where: { serviceId: service.id },
          }),
          4,
        )
      },
    )
  },
)

type SavedService = {
  id: string
  description: string
  isActive: boolean
  updatedAt: string
  packages: { id: string; name: string; amount: string | null }[]
}
