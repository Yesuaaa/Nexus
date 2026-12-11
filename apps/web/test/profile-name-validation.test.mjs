import assert from "node:assert/strict"
import { test } from "node:test"
import { getAuthCopy } from "../src/features/auth/content/auth-copy.ts"
import { validateAuth } from "../src/features/auth/model/schema.ts"
import {
  profileContactIssue,
  profileNameIssue,
} from "../src/features/profile/model/personal-details.ts"
import { normalizeName } from "../src/lib/validation.ts"

const nameRule = "Letters, spaces, hyphens, apostrophes and periods only."

test("the profile page accepts the names registration accepts", () => {
  const copy = getAuthCopy("en")
  const registration = {
    contactNumber: "09123456789",
    email: "anne@example.com",
    password: "ValidPassword1!",
    confirmPassword: "ValidPassword1!",
  }
  const registrationErrors = (firstName, lastName) =>
    validateAuth("register", { ...registration, firstName, lastName }, copy)
  for (const fullName of [
    "Anne-Marie D'Souza",
    "María O’Neil-Santos Jr.",
    "Jose\u0301 Rizal",
    "Nguye\u0302\u0303n Va\u0306n An",
    "प्रिया शर्मा",
    "สมศักดิ์ ใจดี",
  ]) {
    assert.equal(profileNameIssue(fullName, "Original Name"), "", fullName)
    const [firstName, ...familyName] = fullName.split(" ")
    assert.deepEqual(
      registrationErrors(firstName, familyName.join(" ")),
      {},
      fullName,
    )
  }
  for (const fullName of ["Jane123", "Jane_Doe", "Jane@Doe", "-Jane"]) {
    assert.equal(profileNameIssue(fullName, "Original Name"), nameRule)
    assert.equal(
      registrationErrors(fullName, "Doe").firstName,
      copy.nameInvalid,
    )
  }
  assert.equal(profileNameIssue(" A ", ""), "Enter at least 2 characters.")
})

test("the profile page accepts every contact number the API accepts", () => {
  for (const contact of [
    "",
    "09123456789",
    "+63 912 345 6789",
    "02-8123-4567",
    "+1 415 555 0132",
    " 09123456789 ",
  ])
    assert.equal(profileContactIssue(contact), "", contact)
  for (const contact of ["12345", "0912abc6789", "(02) 8123", "1".repeat(21)])
    assert.match(profileContactIssue(contact), /valid contact number/, contact)
})

test("a saved name that predates the rule can be kept unchanged", () => {
  assert.equal(profileNameIssue("Staff 1", "Staff 1"), "")
  assert.equal(profileNameIssue("  Staff 1 ", "Staff 1"), "")
  assert.equal(profileNameIssue("Staff 2", "Staff 1"), nameRule)
})

test("typed names are compared and saved in NFC form", () => {
  assert.equal(normalizeName("  Jose\u0301 Rizal "), "José Rizal")
  assert.equal(
    normalizeName("Nguye\u0302\u0303n Va\u0306n An"),
    "Nguyễn Văn An",
  )
  assert.equal(profileNameIssue("Jose\u0301 1", "José 1"), "")
})
