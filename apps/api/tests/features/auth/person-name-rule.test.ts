import assert from "node:assert/strict"
import { test } from "node:test"
import { hashPassword } from "../../../src/features/auth/auth.password.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  isPersonName,
  normalizePersonName,
} from "../../../src/shared/validation.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { mockRegistrationEmail } from "../../support/registration-email.js"

// Names people type: precomposed, with separately typed accents (combining
// marks), and scripts whose vowel signs are combining marks.
const accepted = [
  "María O’Neil-Santos Jr.",
  "Anne-Marie D'Souza",
  "Zoë Ng",
  "Jose\u0301 Rizal",
  "Nguye\u0302\u0303n Va\u0306n An",
  "Nguyễn Thị Minh Khai",
  "प्रिया शर्मा",
  "สมศักดิ์ ใจดี",
]
const rejected = [
  "Jane123",
  "Jane_Doe",
  "Jane (HR)",
  "-Jane",
  "Jane@Doe",
  "\u0301Jane",
  '<script>alert("x")</script>',
]

test("the shared person-name rule accepts combining marks after a letter", () => {
  for (const name of accepted)
    assert.equal(isPersonName(normalizePersonName(name)), true, name)
  for (const name of rejected)
    assert.equal(isPersonName(normalizePersonName(name)), false, name)
  assert.equal(normalizePersonName("  Jose\u0301 Rizal "), "Jos\u00e9 Rizal")
  assert.equal(
    normalizePersonName("Nguye\u0302\u0303n Va\u0306n An"),
    "Nguyễn Văn An",
  )
})

test(
  "registration and profile saves apply the name rule and store NFC names",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const codes = mockRegistrationEmail(t)
    const json = { "content-type": "application/json" }

    const register = (
      fullName: string,
      email: string,
      proof?: { challengeId: string; verificationCode: string },
    ) =>
      fetch(`${base}/auth/register`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({
          email,
          fullName,
          contactNumber: "09123456789",
          password: "Person-Name-Rule-123!",
          ...proof,
        }),
      })
    for (const [index, fullName] of [
      "Jose\u0301 Rizal",
      "प्रिया शर्मा",
      "Anne-Marie D'Souza",
    ].entries()) {
      const email = `name-${index}@person-name.test`
      const pending = await register(fullName, email)
      assert.equal(pending.status, 202, await pending.clone().text())
      assert.equal(await prisma.user.findUnique({ where: { email } }), null)
      const { challengeId } = (await pending.json()) as { challengeId: string }
      const verificationCode = codes.get(email)
      assert.ok(verificationCode)
      const response = await register(fullName, email, {
        challengeId,
        verificationCode,
      })
      assert.equal(response.status, 201, await response.clone().text())
      const user = await prisma.user.findUniqueOrThrow({ where: { email } })
      assert.equal(user.fullName, normalizePersonName(fullName))
      assert.ok(user.emailVerifiedAt)
    }
    for (const fullName of ["Jane123", "Jane@Doe"]) {
      const response = await register(fullName, "refused@person-name.test")
      assert.equal(response.status, 400, fullName)
      assert.deepEqual(await response.json(), {
        error: "Provide a valid name and contact number if provided",
      })
    }
    assert.equal(
      await prisma.user.count({
        where: { email: "refused@person-name.test" },
      }),
      0,
    )

    // Profile: a Staff member whose name predates the rule.
    const staff = await prisma.user.create({
      data: {
        email: "legacy@person-name.test",
        fullName: "Staff 1",
        role: "STAFF",
        passwordHash: await hashPassword("Person-Name-Rule-123!"),
      },
    })
    await prisma.employee.create({
      data: {
        employeeId: "EXP-NAME-RULE",
        fullName: "Staff 1",
        userId: staff.id,
      },
    })
    const { token } = await issueSession(staff)
    const save = (fullName: string, contactNumber = "09123456789") =>
      fetch(`${base}/auth/profile`, {
        method: "PATCH",
        headers: { ...json, authorization: `Bearer ${token}` },
        body: JSON.stringify({ fullName, contactNumber }),
      })
    const names = async () => [
      (await prisma.user.findUniqueOrThrow({ where: { id: staff.id } }))
        .fullName,
      (await prisma.employee.findUniqueOrThrow({ where: { userId: staff.id } }))
        .fullName,
    ]

    // The contact-only editor resends the saved name unchanged.
    const contact = await save("Staff 1", "09987654321")
    assert.equal(contact.status, 200, await contact.clone().text())
    for (const fullName of ["Staff 2", '<script>alert("x")</script>']) {
      const response = await save(fullName)
      assert.equal(response.status, 400, fullName)
      assert.deepEqual(await response.json(), {
        error:
          "Full name must use letters, spaces, hyphens, apostrophes, or periods",
      })
    }
    assert.deepEqual(await names(), ["Staff 1", "Staff 1"])

    for (const fullName of [
      "Anne-Marie D'Souza",
      "  Nguye\u0302\u0303n Va\u0306n An ",
      "สมศักดิ์ ใจดี",
    ]) {
      const response = await save(fullName)
      assert.equal(response.status, 200, await response.clone().text())
      const stored = normalizePersonName(fullName)
      assert.deepEqual(await names(), [stored, stored])
    }
    assert.deepEqual(
      (await names()).map((name) => name === "สมศักดิ์ ใจดี"),
      [true, true],
    )

    // A legacy name stored with a separately typed accent is still unchanged
    // when resent in either form, so a contact-only save succeeds.
    const decomposed = "Jose\u0301 Rizal 2"
    for (const fullName of [
      decomposed,
      "Jos\u00e9 Rizal 2",
      " Jos\u00e9 Rizal 2 ",
    ]) {
      await prisma.user.update({
        where: { id: staff.id },
        data: { fullName: decomposed },
      })
      await prisma.employee.update({
        where: { userId: staff.id },
        data: { fullName: decomposed },
      })
      const response = await save(fullName, "09111111111")
      assert.equal(response.status, 200, await response.clone().text())
      assert.deepEqual(await names(), [
        "Jos\u00e9 Rizal 2",
        "Jos\u00e9 Rizal 2",
      ])
    }
    const renamed = await save("Jos\u00e9 Rizal 3")
    assert.equal(renamed.status, 400, await renamed.clone().text())
    assert.deepEqual(await names(), ["Jos\u00e9 Rizal 2", "Jos\u00e9 Rizal 2"])
  },
)
