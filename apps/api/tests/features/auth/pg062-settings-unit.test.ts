import assert from "node:assert/strict"
import { test } from "node:test"
import type { Prisma } from "../../../src/generated/prisma/client.js"
import {
  deviceName,
  readPreferences,
} from "../../../src/features/auth/settings.service.js"

test("PG-062 T005 settings normalization and device projection", async (t) => {
  const defaults = {
    timeZone: "Asia/Manila",
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12h",
    workflowNotifications: true,
    appearance: "light",
  }
  const lanes: [string, Prisma.JsonValue, typeof defaults][] = [
    ["V063", null, defaults],
    ["V063", [], defaults],
    ["V064", {}, defaults],
    ["V065", { timeZone: "UTC" }, { ...defaults, timeZone: "UTC" }],
    [
      "V066",
      { dateFormat: "unknown", appearance: "dark" },
      { ...defaults, appearance: "dark" },
    ],
    [
      "V067",
      { profileAbout: "Synthetic biography", appearance: "dark" },
      { ...defaults, appearance: "dark" },
    ],
    ["V068", { unsupported: true }, defaults],
  ]
  for (const [id, input, expected] of lanes) {
    await t.test(id, () => {
      assert.deepEqual(readPreferences(structuredClone(input)), expected)
    })
  }
  for (const [id, input, expected] of [
    ["V069", null, "Unknown device"],
    ["V070", "Windows Chrome/131", "Windows · Chrome"],
    ["V071", "iPhone Safari/18", "iOS · Safari"],
    ["V072", "Windows Chrome/131 Edg/131", "Windows · Edge"],
  ] as const) {
    await t.test(id, () => assert.equal(deviceName(input), expected))
  }
})
