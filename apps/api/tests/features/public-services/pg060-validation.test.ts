import assert from "node:assert/strict"
import { test } from "node:test"
import { validateInquiry } from "../../../src/features/public-services/public-services.schema.js"

test("PG-060 T002 validates independent consent and guest intake fields", () => {
  const absentTerms = {
    website: "",
    agreed: true,
    termsVersion: "1",
    fullName: " Alex Rivera ",
    email: " ALEX.RIVERA@EXAMPLE.TEST ",
    contactNumber: " +639123456789 ",
    subject: " Website redesign ",
    message: " Please review the website redesign. ",
    submissionKey: "123e4567-e89b-42d3-a456-426614174000",
  }
  const fixture = { ...absentTerms, termsAccepted: true }
  for (const [variant, input, status, message] of [
    ["V009", absentTerms, 400, /agree to the Terms/],
    ["V010", { ...fixture, termsAccepted: false }, 400, /agree to the Terms/],
    ["V011", { ...fixture, termsAccepted: "true" }, 400, /agree to the Terms/],
    ["V012", { ...fixture, termsVersion: "0" }, 409, /current Terms/],
    ["V013", { ...fixture, website: "synthetic" }, 400, /Unable to submit/],
    ["V014", { ...fixture, agreed: false }, 400, /acknowledge/],
  ] as const) {
    assert.throws(() => validateInquiry(input), { status, message }, variant)
  }
  assert.deepEqual(
    validateInquiry(fixture),
    {
      fullName: "Alex Rivera",
      email: "alex.rivera@example.test",
      contactNumber: "+639123456789",
      subject: "Website redesign",
      message: "Please review the website redesign.",
      submissionKey: fixture.submissionKey,
      termsVersion: "1",
    },
    "V008",
  )
})
