import assert from "node:assert/strict"
import { test } from "node:test"
import { getAdministrativeModuleEntries } from "../src/features/workspaces/model/module-registry.ts"

test("PG-030-F021-A001-T021 filters disabled and nested registry entries", () => {
  const actor = {
    role: "SUPERADMIN",
    isActive: true,
    accountDeletedAt: null,
    permissions: ["modules:access-all"],
  }
  const entry = {
    title: "Fixture",
    description: "Synthetic",
    implemented: true,
    administrativePath: null,
    icon: "services",
    color: "#000",
  }
  const definitions = {
    disabled: { ...entry, implemented: false },
    own: { ...entry, staffOnly: true },
    nested: { ...entry, workspaceParent: "allowed" },
    allowed: entry,
  }
  const expected = {
    id: "allowed",
    title: "Fixture",
    description: "Synthetic",
    href: "/module/allowed",
  }
  assert.deepEqual(getAdministrativeModuleEntries(actor, definitions), [
    expected,
  ])
  assert.deepEqual(
    getAdministrativeModuleEntries(actor, {
      ...definitions,
      allowed: { ...entry, administrativePath: "/fixture" },
    }),
    [{ ...expected, href: "/fixture" }],
  )
})
