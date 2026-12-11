import assert from "node:assert/strict"
import { test } from "node:test"
import {
  changedClientFields,
  clientContactIssue,
  clientEmailIssue,
  clientNameIssue,
} from "../src/features/clients/model/client-input.ts"

test("client names accept what the API accepts", () => {
  for (const name of ["Anne-Marie D'Souza", "Dr. Juan P. Cruz 3rd", "李雷"])
    assert.equal(clientNameIssue(name), "", name)
  for (const name of ["", " A ", "A".repeat(101)])
    assert.notEqual(clientNameIssue(name), "", name)
})

test("client emails accept any domain", () => {
  for (const email of [
    "maria@company.net",
    "maria@startup.io",
    "maria@school.edu.ph",
    " maria@company.co ",
  ])
    assert.equal(clientEmailIssue(email), "", email)
  for (const email of ["", "maria", "maria@company", "ma ria@company.net"])
    assert.notEqual(clientEmailIssue(email), "", email)
})

test("client contact numbers accept what the API accepts", () => {
  for (const number of ["09171234567", "+63 917 123 4567", "02-8123-4567"])
    assert.equal(clientContactIssue(number), "", number)
  for (const number of ["", "12345", "call me"])
    assert.notEqual(clientContactIssue(number), "", number)
})

test("only edited client fields are sent", () => {
  const saved = {
    fullName: "Anne-Marie D'Souza",
    email: "anne@company.net",
    contactNumber: null,
  }
  const typed = {
    fullName: "Anne-Marie D'Souza",
    email: "anne@company.net",
    contactNumber: "",
  }
  assert.deepEqual(changedClientFields(saved, typed), {})
  assert.deepEqual(
    changedClientFields(saved, { ...typed, contactNumber: " 09171234567 " }),
    { contactNumber: "09171234567" },
  )
})
