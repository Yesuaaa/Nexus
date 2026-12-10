import assert from "node:assert/strict"
import { test } from "node:test"
import {
  meetingInputValue,
  meetingIso,
  meetingStart,
} from "../src/features/request-conversations/model/meeting-time.ts"
import { mayHaveChanged } from "../src/features/request-conversations/model/message-window.ts"
import { serverNow, syncServerClock } from "../src/lib/server-clock.ts"

test("meeting times use the saved time zone on any device", (t) => {
  const deviceZone = process.env.TZ
  t.after(() => {
    if (deviceZone === undefined) delete process.env.TZ
    else process.env.TZ = deviceZone
  })
  for (const zone of ["Asia/Dubai", "America/Los_Angeles", "UTC"]) {
    process.env.TZ = zone
    assert.equal(
      meetingStart("2026-12-15T10:00", "Asia/Manila")?.toISOString(),
      "2026-12-15T02:00:00.000Z",
    )
    assert.equal(
      meetingInputValue("2026-12-15T02:00:00.000Z", "Asia/Manila"),
      "2026-12-15T10:00",
    )
  }
  assert.equal(
    meetingInputValue("2026-12-15T16:00:00.000Z", "Asia/Manila"),
    "2026-12-16T00:00",
  )
})

test("meeting times handle clock changes in the saved time zone", () => {
  const start = (value) =>
    meetingStart(value, "America/New_York")?.toISOString() ?? null
  assert.equal(start("2027-03-14T01:59"), "2027-03-14T06:59:00.000Z")
  assert.equal(start("2027-03-14T02:30"), null)
  assert.equal(start("2027-03-14T03:00"), "2027-03-14T07:00:00.000Z")
  // Repeated hour: the first one.
  assert.equal(start("2026-11-01T01:30"), "2026-11-01T05:30:00.000Z")
  assert.equal(start("2026-11-01T02:00"), "2026-11-01T07:00:00.000Z")
  assert.equal(start(""), null)
  assert.equal(start("not-a-date"), null)
  // The API refuses an empty time, so a skipped or missing one is never sent.
  assert.equal(meetingIso("2027-03-14T02:30", "America/New_York"), "")
  assert.equal(meetingIso(null, "Asia/Manila"), "")
  assert.equal(
    meetingIso("2026-12-15T10:00", "Asia/Manila"),
    "2026-12-15T02:00:00.000Z",
  )
})

test("only messages that can still change are read again", () => {
  const now = Date.parse("2026-12-10T12:00:00Z")
  const message = (minutesAgo, change = {}) => ({
    createdAt: new Date(now - minutesAgo * 60_000).toISOString(),
    deletedAt: null,
    purgeAt: null,
    ...change,
  })
  // Never checked before: read everything once.
  assert.equal(mayHaveChanged(message(60 * 24 * 365), 0, now), true)
  const checked = now - 5_000
  assert.equal(mayHaveChanged(message(5), checked, now), true)
  assert.equal(mayHaveChanged(message(15), checked, now), true)
  assert.equal(mayHaveChanged(message(17), checked, now), false)
  // After an hour away, an edit made in the meantime must still be picked up.
  assert.equal(mayHaveChanged(message(60), now - 60 * 60_000, now), true)
  assert.equal(mayHaveChanged(message(90), now - 60 * 60_000, now), false)

  const unsent = (purgeAt) =>
    message(60 * 24 * 30, {
      deletedAt: "2026-11-10T12:01:00.000Z",
      purgeAt: new Date(purgeAt).toISOString(),
    })
  assert.equal(mayHaveChanged(unsent(now + 60_000), checked, now), false)
  assert.equal(mayHaveChanged(unsent(now), checked, now), true)
})

test("time limits follow the server clock when the device clock is wrong", (t) => {
  const real = Date.parse("2026-12-10T12:00:00Z")
  t.mock.timers.enable({ apis: ["Date"], now: real + 20 * 60_000 })
  assert.equal(serverNow(), Date.now())
  syncServerClock(new Date(real).toUTCString())
  assert.equal(serverNow(), real)
  for (const value of [null, "", "not a date"]) syncServerClock(value)
  assert.equal(serverNow(), real)
  syncServerClock(new Date(Date.now()).toUTCString())
  assert.equal(serverNow(), Date.now())
})
