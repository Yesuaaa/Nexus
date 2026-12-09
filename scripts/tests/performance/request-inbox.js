import { check } from "k6"
import { json, request } from "./http.js"
import { readOptions } from "./read-options.js"
import { signIn, signOut } from "./session.js"

const path =
  "/api/request-inbox?search=&view=all&page=1&sortBy=createdAt&sortDir=desc"

export const options = readOptions
export const teardown = signOut

function getInbox(token) {
  return request("GET", path, null, { Authorization: `Bearer ${token}` })
}

function isPopulatedInbox(response) {
  if (response.status !== 200) return false
  const body = json(response)
  return (
    typeof body?.department?.id === "string" &&
    body.page === 1 &&
    Array.isArray(body.serviceRequests) &&
    body.serviceRequests.length > 0 &&
    body.total >= body.serviceRequests.length &&
    body.serviceRequests.every(
      (item) => typeof item?.id === "string" && typeof item.status === "string",
    )
  )
}

export function verifyInboxFixture(token) {
  const inbox = getInbox(token)
  if (!isPopulatedInbox(inbox)) {
    throw new Error(
      `Use a department head with visible inbox requests (list returned HTTP ${inbox.status}).`,
    )
  }
}

export function setup() {
  const data = signIn("STAFF")
  try {
    verifyInboxFixture(data.token)
    return data
  } catch (error) {
    signOut(data)
    throw error
  }
}

export default function ({ token }) {
  check(getInbox(token), { "department inbox is populated": isPopulatedInbox })
}
