import { check } from "k6"
import { json, request } from "./http.js"

import { readOptions } from "./read-options.js"
import { signIn, signOut } from "./session.js"

export const options = readOptions
export const teardown = signOut

function getWorkspaces(token) {
  return request("GET", "/api/project-workspace?sort=recent", null, {
    Authorization: `Bearer ${token}`,
  })
}

function isPopulatedWorkspaceList(response) {
  if (response.status !== 200) return false
  const body = json(response)
  return (
    Array.isArray(body?.workspaces) &&
    body.workspaces.length > 0 &&
    body.workspaces.every(
      (workspace) =>
        typeof workspace?.id === "string" && typeof workspace.name === "string",
    )
  )
}

export function verifyWorkspaceFixture(token) {
  const workspaces = getWorkspaces(token)
  if (!isPopulatedWorkspaceList(workspaces)) {
    throw new Error(
      `Use a STAFF test account with visible project workspaces (list returned HTTP ${workspaces.status}).`,
    )
  }
}

export function setup() {
  const data = signIn("STAFF")
  try {
    verifyWorkspaceFixture(data.token)
    return data
  } catch (error) {
    signOut(data)
    throw error
  }
}

export default function ({ token }) {
  check(getWorkspaces(token), {
    "staff workspace list is populated": isPopulatedWorkspaceList,
  })
}
