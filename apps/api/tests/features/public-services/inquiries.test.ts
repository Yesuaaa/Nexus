import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { startPgliteDatabase } from "../../support/pglite-app.js"
import { publicServicesService } from "../../../src/features/public-services/public-services.service.js"

test("inquiry search and pagination retain global status counts", async (t) => {
  const { prisma } = await startPgliteDatabase(t)
  await prisma.service.create({
    data: { id: "design", name: "Graphic Design", description: "Design" },
  })
  for (let index = 0; index < 12; index++) {
    await prisma.serviceInquiry.create({
      data: {
        serviceId: "design",
        fullName: `Guest ${index}`,
        email: `guest${index}@example.com`,
        contactNumber: "09123456789",
        subject: index === 0 ? "Special project" : "General inquiry",
        message: "A complete inquiry message",
        submissionKey: randomUUID(),
        fingerprint: String(index),
        status: index === 0 ? "CONTACTED" : "PENDING",
      },
    })
  }
  const all = await publicServicesService.listInquiries("1", "ALL", "")
  assert.equal(all.pageSize, 10)
  assert.equal(all.inquiries.length, 10)
  assert.deepEqual(all.counts, {
    total: 12,
    PENDING: 11,
    CONTACTED: 1,
    CLOSED: 0,
    SPAM: 0,
  })
  const found = await publicServicesService.listInquiries(
    "1",
    "CONTACTED",
    "special",
  )
  assert.equal(found.total, 1)
  assert.equal(found.inquiries[0]?.subject, "Special project")
  assert.deepEqual(found.counts, all.counts)
  assert.equal(
    (await publicServicesService.listInquiries("1", "ALL", "graphic design"))
      .total,
    12,
  )
  assert.equal(
    (
      await publicServicesService.listInquiries(
        "1",
        "ALL",
        "guest0@example.com",
      )
    ).total,
    1,
  )
})

test("guest submission is stored once and appears under the selected service in the inbox", async (t) => {
  const { prisma } = await startPgliteDatabase(t)
  const service = await prisma.service.create({
    data: { name: "Website Design", description: "Design a website" },
  })
  const input = {
    fullName: "Alex Rivera",
    email: " Alex@example.com ",
    contactNumber: "09123456789",
    subject: "New website",
    message: "I would like to discuss a new website.",
    agreed: true,
    website: "",
    submissionKey: randomUUID(),
  }

  const created = await publicServicesService.submit(service.id, input)
  assert.equal(created.replayed, false)
  assert.equal(created.inquiry.status, "PENDING")
  assert.deepEqual(Object.keys(created.inquiry).sort(), [
    "createdAt",
    "id",
    "status",
  ])

  const retry = await publicServicesService.submit(service.id, input)
  assert.equal(retry.replayed, true)
  assert.equal(retry.inquiry.id, created.inquiry.id)

  const inbox = await publicServicesService.listInquiries("1", "PENDING")
  assert.equal(inbox.total, 1)
  const [inquiry] = inbox.inquiries
  assert.equal(inquiry?.id, created.inquiry.id)
  assert.deepEqual(inquiry?.service, { id: service.id, name: service.name })
  assert.equal(inquiry?.fullName, input.fullName)
  assert.equal(inquiry?.email, "alex@example.com")
  assert.equal(inquiry?.contactNumber, input.contactNumber)
  assert.equal(inquiry?.message, input.message)
})
